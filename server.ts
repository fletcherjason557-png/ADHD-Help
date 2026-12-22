import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { inferOfflineDueAt, splitBrainDumpPhrases } from './src/lib/brainDumpParser';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';
const SYNC_DIR = process.env.SYNC_DATA_DIR
  ? path.resolve(process.env.SYNC_DATA_DIR)
  : path.resolve(__dirname, '.hearthquest-sync');

// Simple in-memory sliding-window rate limiter for /api/sync/* to block brute-force enumeration
const syncRateBuckets = new Map<string, { count: number; resetAt: number }>();
const SYNC_RATE_LIMIT = 30;
const SYNC_RATE_WINDOW_MS = 60_000;

function checkSyncRateLimit(req: express.Request, res: express.Response): boolean {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const bucket = syncRateBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    syncRateBuckets.set(ip, { count: 1, resetAt: now + SYNC_RATE_WINDOW_MS });
    return true;
  }
  if (bucket.count >= SYNC_RATE_LIMIT) {
    res.status(429).json({
      error: 'Too many sync requests from this device. Please wait a minute and try again.',
    });
    return false;
  }
  bucket.count += 1;
  return true;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: unknown }).status)
          : 0;
      const retryable = status === 429 || (status >= 500 && status < 600);
      if (!retryable || attempt === maxRetries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  let rawMessage = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(rawMessage);
    if (parsed?.error?.message) {
      rawMessage = String(parsed.error.message);
    }
  } catch {
    // Raw message is already plain text
  }
  const status =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: unknown }).status)
      : 500;

  if (
    status === 403 ||
    status === 400 ||
    rawMessage.includes('API_KEY_INVALID') ||
    rawMessage.includes('PERMISSION_DENIED')
  ) {
    return {
      status: status === 403 ? 403 : 400,
      message: 'The Gemini API key appears invalid or lacks permission. Please verify it in Settings > Secrets.',
    };
  }
  if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'AI requests are temporarily rate-limited. Please wait a moment and try again.',
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: rawMessage || 'Could not reach the AI service right now. Please try again.',
  };
}

function sanitizeSyncCode(raw: string): string | null {
  const cleaned = raw.trim().toLowerCase();
  if (!/^[a-z0-9-]{8,64}$/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

function sanitizeSiriCode(raw: string): string | null {
  const cleaned = raw.trim().toLowerCase();
  if (!/^[a-z0-9-]{4,48}$/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

interface NormalizedDumpTask {
  title: string;
  notes: string;
  category: 'daily' | 'project' | 'later';
  energyLevel: 'low' | 'steady' | 'high';
  dueLabel: string;
  dueAt?: string;
  timeBlock: 'anytime' | 'morning' | 'afternoon' | 'evening';
  recurrence: 'none' | 'daily' | 'weekdays' | 'weekly';
  estimatedMinutes: number;
  microSteps: { label: string; minutes: number }[];
}

interface StoredSiriInboxItem {
  id: string;
  createdAt: string;
  rawText: string;
  encouragement: string;
  spokenResponse: string;
  usedFallback: boolean;
  tasks: NormalizedDumpTask[];
}

interface StoredSiriStatus {
  updatedAt: string;
  activeTasksCount: number;
  dailyRemainingCount: number;
  completedTodayCount: number;
  nextTaskTitle: string;
  nextStepLabel: string;
  nextStepMinutes: number;
}

function writeJsonAtomic(targetPath: string, data: unknown): void {
  fs.mkdirSync(SYNC_DIR, { recursive: true });
  const tempPath = `${targetPath}.${Date.now()}.${Math.random().toString(36).slice(2, 6)}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(data), 'utf-8');
  fs.renameSync(tempPath, targetPath);
}

function getSiriInboxPath(code: string): string {
  return path.join(SYNC_DIR, `siri-inbox-${code}.json`);
}

function getSiriStatusPath(code: string): string {
  return path.join(SYNC_DIR, `siri-status-${code}.json`);
}

function readSiriInbox(code: string): StoredSiriInboxItem[] {
  const target = getSiriInboxPath(code);
  if (!fs.existsSync(target)) return [];
  try {
    const raw = fs.readFileSync(target, 'utf-8');
    const parsed = JSON.parse(raw) as { items?: StoredSiriInboxItem[] };
    return Array.isArray(parsed.items) ? parsed.items : [];
  } catch {
    return [];
  }
}

function writeSiriInbox(code: string, items: StoredSiriInboxItem[]): void {
  writeJsonAtomic(getSiriInboxPath(code), { items: items.slice(0, 50) });
}

function buildServerFallbackBrainDump(
  dumpText: string,
  dailyCap = 3,
  activeDailyCount = 0
): { encouragement: string; tasks: NormalizedDumpTask[] } {
  const chunks = splitBrainDumpPhrases(dumpText, 6);

  const items = chunks.length > 0 ? chunks : [dumpText.trim().slice(0, 120)];
  let openDaily = Math.max(0, dailyCap - activeDailyCount);
  let assignedProject = false;

  const tasks: NormalizedDumpTask[] = items.map((phrase) => {
    const cleanTitle = phrase.charAt(0).toUpperCase() + phrase.slice(1).replace(/[.]+$/, '');
    const lower = phrase.toLowerCase();

    const isDreaded = /(dread|overdue|tax|expense|report|project|paperwork|avoid|putting off)/.test(lower);
    const isUrgent = /(today|tonight|asap|urgent|by \d|before \d|meeting|email|reply)/.test(lower);

    let category: 'daily' | 'project' | 'later' = 'later';
    if (isDreaded && !assignedProject) {
      category = 'project';
      assignedProject = true;
    } else if (openDaily > 0 && (isUrgent || items.length <= 3)) {
      category = 'daily';
      openDaily -= 1;
    }

    const dueMatch = phrase.match(
      /\b(today|tomorrow|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday|by \d{1,2}(?::\d{2})?\s?(?:am|pm)?)\b/i
    );
    const dueLabel = dueMatch ? dueMatch[0] : '';
    const dueAt = inferOfflineDueAt(phrase);

    const timeBlock: 'anytime' | 'morning' | 'afternoon' | 'evening' =
      /\b(morning|breakfast|\d{1,2}(?::\d{2})?\s?am)\b/.test(lower)
        ? 'morning'
        : /\b(afternoon|lunch|[1-5](?::\d{2})?\s?pm)\b/.test(lower)
        ? 'afternoon'
        : /\b(evening|tonight|dinner|night|bed|(?:[6-9]|1[0-1])(?::\d{2})?\s?pm)\b/.test(lower)
        ? 'evening'
        : 'anytime';

    const energyLevel: 'low' | 'steady' | 'high' = isDreaded
      ? 'high'
      : /(buy|water|text|call|wash|wipe|clear|fold|list|milk|pick up)/.test(lower)
      ? 'low'
      : 'steady';

    const microSteps = isDreaded
      ? [
          { label: `Open what you need for "${cleanTitle}" (no pressure to finish)`, minutes: 2 },
          { label: 'Spend 5 minutes on the easiest first piece', minutes: 5 },
          { label: 'Jot a 1-line note on what comes next and pause', minutes: 3 },
        ]
      : [
          { label: `Spend 2 minutes getting started on "${cleanTitle}"`, minutes: 2 },
          { label: `Finish or wrap up "${cleanTitle}"`, minutes: 5 },
        ];

    return {
      title: cleanTitle,
      notes: 'Captured via Siri driving brain dump (organized locally).',
      category,
      energyLevel,
      dueLabel,
      dueAt,
      timeBlock,
      recurrence: 'none',
      estimatedMinutes: microSteps.reduce((sum, s) => sum + s.minutes, 0),
      microSteps,
    };
  });

  return {
    encouragement: 'Captured safely while you drive and broken into calm starter steps.',
    tasks,
  };
}

function buildSiriSpokenConfirmation(taskTitles: string[]): string {
  if (taskTitles.length === 0) {
    return 'I received your note, but did not spot a clear task yet. Drive safe.';
  }
  const cleanTitles = taskTitles.map((t) => t.replace(/[.]+$/, '').trim()).filter(Boolean);
  if (cleanTitles.length === 1) {
    return `Saved 1 task to Hearth: ${cleanTitles[0]}. Drive safe.`;
  }
  if (cleanTitles.length === 2) {
    return `Saved 2 tasks to Hearth: ${cleanTitles[0]} and ${cleanTitles[1]}. Drive safe.`;
  }
  if (cleanTitles.length <= 4) {
    const head = cleanTitles.slice(0, -1).join(', ');
    const last = cleanTitles[cleanTitles.length - 1];
    return `Saved ${cleanTitles.length} tasks to Hearth: ${head}, and ${last}. Drive safe.`;
  }
  return `Saved ${cleanTitles.length} tasks to Hearth, starting with ${cleanTitles[0]} and ${cleanTitles[1]}. Drive safe.`;
}

async function organizeBrainDumpWithAI(
  ai: GoogleGenAI,
  dumpText: string,
  dailyCap: number,
  activeDailyCount: number
): Promise<{ encouragement: string; tasks: NormalizedDumpTask[] }> {
  const remainingDailySlots = Math.max(0, dailyCap - activeDailyCount);

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Brain dump from user:\n"""\n${dumpText}\n"""\n\nOpen Daily Priority slots right now: ${remainingDailySlots} (cap: ${dailyCap}). Extract clear tasks with tiny starter micro-steps, energy tags, optional gentle due dates, and recurrence if mentioned.`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'You are a warm, grounded ADHD executive-function organizer inside a calm task & focus app called Hearth. ' +
          'Turn messy thoughts into clear, concrete, calm tasks. Rules: ' +
          '1. Create 1 to 6 distinct tasks depending on how many items are in the dump. ' +
          '2. Category assignment: assign "project" to a dreaded, overdue, or large multi-step task (at most 1 big project per dump); assign "daily" to urgent or high-impact tasks today (respecting the remaining daily slots count); assign "later" to smaller errands or later items. ' +
          '3. Break EVERY task into 2 to 5 concrete, non-overwhelming micro-steps (2 to 10 minutes each). The very first micro-step MUST be an ultra-low-friction starter action (e.g., "Open the document and write a rough title"). ' +
          '4. Tag energyLevel as "low" (easy/quick/fog-friendly), "steady" (moderate focus), or "high" (deep focus or dreaded). ' +
          '5. If the user mentions a deadline or time (e.g. "by 4pm", "Thursday", "tomorrow"), put a short calm label in dueLabel (e.g., "Today · 4pm" or "Thursday"); otherwise empty string. ' +
          '6. Set timeBlock to "morning", "afternoon", "evening", or "anytime". Set recurrence to "daily", "weekdays", "weekly", or "none" if repeating is mentioned. ' +
          '7. Use plain, practical everyday phrasing—no gamification, XP, or roleplay language. ' +
          '8. Provide a short, compassionate 1-sentence encouragement note.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            encouragement: {
              type: Type.STRING,
              description: 'One calm, supportive sentence acknowledging the brain dump.',
            },
            tasks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING, description: 'Clear, concise task title.' },
                  notes: { type: Type.STRING, description: 'Optional brief context or gentle tip.' },
                  category: {
                    type: Type.STRING,
                    description: 'Must be exactly one of: daily, project, later',
                  },
                  energyLevel: {
                    type: Type.STRING,
                    description: 'Must be one of: low, steady, high',
                  },
                  dueLabel: {
                    type: Type.STRING,
                    description: 'Optional short deadline label like "Today 4pm" or empty string.',
                  },
                  timeBlock: {
                    type: Type.STRING,
                    description: 'One of: anytime, morning, afternoon, evening',
                  },
                  recurrence: {
                    type: Type.STRING,
                    description: 'One of: none, daily, weekdays, weekly',
                  },
                  estimatedMinutes: {
                    type: Type.INTEGER,
                    description: 'Total estimated minutes across all micro-steps.',
                  },
                  microSteps: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        label: { type: Type.STRING, description: 'Tiny concrete action step.' },
                        minutes: { type: Type.INTEGER, description: 'Estimated minutes (1-15).' },
                      },
                      required: ['label', 'minutes'],
                    },
                  },
                },
                required: ['title', 'category', 'estimatedMinutes', 'microSteps'],
              },
            },
          },
          required: ['encouragement', 'tasks'],
        },
      },
    })
  );

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Received an empty response from the AI service. Please try again.');
  }

  const parsed = JSON.parse(rawText);
  const tasks: NormalizedDumpTask[] = Array.isArray(parsed.tasks)
    ? parsed.tasks.map((t: Record<string, unknown>) => {
        const rawCat = String(t.category ?? 'later').toLowerCase();
        const category: 'daily' | 'project' | 'later' =
          rawCat === 'daily' || rawCat === 'project' || rawCat === 'later'
            ? rawCat
            : rawCat === 'boss'
            ? 'project'
            : 'later';
        const rawEnergy = String(t.energyLevel ?? 'steady').toLowerCase();
        const energyLevel: 'low' | 'steady' | 'high' =
          rawEnergy === 'low' || rawEnergy === 'steady' || rawEnergy === 'high' ? rawEnergy : 'steady';
        const rawTimeBlock = String(t.timeBlock ?? 'anytime').toLowerCase();
        const timeBlock: 'anytime' | 'morning' | 'afternoon' | 'evening' =
          rawTimeBlock === 'morning' ||
          rawTimeBlock === 'afternoon' ||
          rawTimeBlock === 'evening' ||
          rawTimeBlock === 'anytime'
            ? rawTimeBlock
            : 'anytime';
        const rawRec = String(t.recurrence ?? 'none').toLowerCase();
        const recurrence: 'none' | 'daily' | 'weekdays' | 'weekly' =
          rawRec === 'daily' || rawRec === 'weekdays' || rawRec === 'weekly' ? rawRec : 'none';

        const microSteps = Array.isArray(t.microSteps)
          ? t.microSteps
              .map((s: Record<string, unknown>) => ({
                label: String(s.label ?? '').trim(),
                minutes: Math.max(1, Math.min(30, Number(s.minutes) || 5)),
              }))
              .filter((s: { label: string }) => s.label.length > 0)
          : [];

        const totalStepMins = microSteps.reduce((acc: number, s: { minutes: number }) => acc + s.minutes, 0);

        return {
          title: String(t.title ?? 'Untitled Task').trim(),
          notes: typeof t.notes === 'string' ? t.notes.trim() : '',
          category,
          energyLevel,
          dueLabel: typeof t.dueLabel === 'string' ? t.dueLabel.trim().slice(0, 40) : '',
          timeBlock,
          recurrence,
          estimatedMinutes: Math.max(2, Math.min(180, totalStepMins || Number(t.estimatedMinutes) || 15)),
          microSteps:
            microSteps.length > 0
              ? microSteps
              : [{ label: 'Spend 2 minutes opening what you need to begin', minutes: 2 }],
        };
      })
    : [];

  return {
    encouragement:
      typeof parsed.encouragement === 'string' && parsed.encouragement.trim()
        ? parsed.encouragement.trim()
        : 'Everything is out of your head and sorted into small, doable steps.',
    tasks,
  };
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      model: MODEL_NAME,
      persistentSyncDirConfigured: Boolean(process.env.SYNC_DATA_DIR),
    });
  });

  // ============================================================================
  // Hardened Cross-Device Sync Vault (rate-limited + optimistic conflict checks)
  // ============================================================================
  app.put('/api/sync/:code', (req, res) => {
    if (!checkSyncRateLimit(req, res)) return;

    const code = sanitizeSyncCode(String(req.params.code || ''));
    if (!code) {
      res.status(400).json({
        error: 'Sync Code must be 8–64 lowercase letters, numbers, or hyphens (e.g. sage-lantern-a4f8c1d2).',
      });
      return;
    }

    const payload = typeof req.body?.payload === 'string' ? req.body.payload : '';
    const expectedUpdatedAt =
      typeof req.body?.expectedUpdatedAt === 'string' ? req.body.expectedUpdatedAt.trim() : '';

    if (!payload || payload.length > 2_000_000) {
      res.status(400).json({ error: 'Sync snapshot is empty or exceeds size limit.' });
      return;
    }

    try {
      fs.mkdirSync(SYNC_DIR, { recursive: true });
      const target = path.join(SYNC_DIR, `${code}.json`);

      // Optimistic concurrency check prevents silently overwriting newer device edits
      if (expectedUpdatedAt && fs.existsSync(target)) {
        try {
          const existing = JSON.parse(fs.readFileSync(target, 'utf-8')) as { updatedAt?: string };
          if (existing.updatedAt && existing.updatedAt > expectedUpdatedAt) {
            res.status(409).json({
              error: 'Another device saved a newer snapshot. Pull the latest version first, or click Force Save.',
              serverUpdatedAt: existing.updatedAt,
            });
            return;
          }
        } catch {
          // Ignore unreadable existing file
        }
      }

      const updatedAt = new Date().toISOString();
      const temp = path.join(SYNC_DIR, `${code}.${Date.now()}.tmp`);
      fs.writeFileSync(temp, JSON.stringify({ updatedAt, payload }), 'utf-8');
      fs.renameSync(temp, target);
      res.json({ ok: true, updatedAt });
    } catch {
      res.status(500).json({ error: 'Could not write sync vault on server.' });
    }
  });

  app.get('/api/sync/:code', (req, res) => {
    if (!checkSyncRateLimit(req, res)) return;

    const code = sanitizeSyncCode(String(req.params.code || ''));
    if (!code) {
      res.status(400).json({ error: 'Invalid Sync Code format (must be 8–64 chars).' });
      return;
    }

    const target = path.join(SYNC_DIR, `${code}.json`);
    if (!fs.existsSync(target)) {
      res.status(404).json({ error: 'No saved sync vault found for that Sync Code yet.' });
      return;
    }

    try {
      const raw = fs.readFileSync(target, 'utf-8');
      const parsed = JSON.parse(raw) as { updatedAt?: string; payload?: string };
      res.json({
        updatedAt: parsed.updatedAt || new Date().toISOString(),
        payload: parsed.payload || '',
      });
    } catch {
      res.status(500).json({ error: 'Could not read saved sync vault.' });
    }
  });

  // ============================================================================
  // AI Brain Dump (now extracts structured ISO dueDate alongside dueLabel)
  // ============================================================================
  app.post('/api/ai/brain-dump', async (req, res) => {
    const dumpText = typeof req.body?.dumpText === 'string' ? req.body.dumpText.trim() : '';
    const dailyCap =
      typeof req.body?.dailyCap === 'number' && Number.isFinite(req.body.dailyCap)
        ? Math.max(1, Math.min(3, Math.floor(req.body.dailyCap)))
        : 3;
    const activeDailyCount =
      typeof req.body?.activeDailyCount === 'number' && Number.isFinite(req.body.activeDailyCount)
        ? Math.max(0, Math.min(dailyCap, Math.floor(req.body.activeDailyCount)))
        : 0;

    if (!dumpText) {
      res.status(400).json({ error: 'Please write at least one thought before running Brain Dump.' });
      return;
    }
    if (dumpText.length > 4000) {
      res.status(400).json({ error: 'Brain dump is too long (maximum 4,000 characters).' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Use Organize Locally below, or add tasks manually.',
      });
      return;
    }

    try {
      const result = await organizeBrainDumpWithAI(ai, dumpText, dailyCap, activeDailyCount);
      res.json(result);
    } catch (err: unknown) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // ============================================================================
  // Siri / Apple Shortcuts Hands-Free Driving Brain Dump & Reminder Endpoints
  // ============================================================================
  app.post('/api/siri/brain-dump', async (req, res) => {
    const rawCode = String(req.body?.code ?? req.body?.syncCode ?? req.query?.code ?? '');
    const code = sanitizeSiriCode(rawCode);
    const dumpText = String(
      req.body?.text ?? req.body?.dumpText ?? req.body?.spokenText ?? req.query?.text ?? ''
    ).trim();

    if (!code) {
      res.status(400).json({
        ok: false,
        error: 'Invalid or missing Siri Link Code (4–48 lowercase letters, numbers, or hyphens).',
        spokenResponse: 'I could not connect to Hearth because the link code is missing or invalid.',
      });
      return;
    }

    if (!dumpText) {
      res.status(400).json({
        ok: false,
        error: 'No spoken text was provided.',
        spokenResponse: 'I did not hear anything to save. Try again when you are ready.',
      });
      return;
    }

    if (dumpText.length > 4000) {
      res.status(400).json({
        ok: false,
        error: 'Brain dump is too long (maximum 4,000 characters).',
        spokenResponse: 'That note was a little too long for one brain dump. Try splitting it in two.',
      });
      return;
    }

    const ai = getGeminiClient();
    let result: { encouragement: string; tasks: NormalizedDumpTask[] };
    let usedFallback = false;

    if (ai) {
      try {
        result = await organizeBrainDumpWithAI(ai, dumpText, 3, 0);
      } catch (err: unknown) {
        console.warn('Siri brain dump AI unavailable, falling back to local parser:', err);
        result = buildServerFallbackBrainDump(dumpText, 3, 0);
        usedFallback = true;
      }
    } else {
      result = buildServerFallbackBrainDump(dumpText, 3, 0);
      usedFallback = true;
    }

    const taskTitles = result.tasks.map((t) => t.title);
    const spokenResponse = buildSiriSpokenConfirmation(taskTitles);
    const item: StoredSiriInboxItem = {
      id: `siri-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
      rawText: dumpText,
      encouragement: result.encouragement,
      spokenResponse,
      usedFallback,
      tasks: result.tasks,
    };

    try {
      const existing = readSiriInbox(code);
      writeSiriInbox(code, [item, ...existing]);
    } catch {
      res.status(500).json({
        ok: false,
        error: 'Could not save Siri brain dump to inbox.',
        spokenResponse: 'Sorry, Hearth could not save that note right now. Drive safe.',
      });
      return;
    }

    res.json({
      ok: true,
      itemId: item.id,
      taskCount: result.tasks.length,
      taskTitles,
      encouragement: result.encouragement,
      spokenResponse,
      usedFallback,
      tasks: result.tasks,
    });
  });

  app.get('/api/siri/inbox/:code', (req, res) => {
    const code = sanitizeSiriCode(String(req.params.code || ''));
    if (!code) {
      res.status(400).json({ ok: false, error: 'Invalid Siri Link Code format.' });
      return;
    }
    res.json({ ok: true, items: readSiriInbox(code) });
  });

  app.post('/api/siri/inbox/:code/ack', (req, res) => {
    const code = sanitizeSiriCode(String(req.params.code || ''));
    if (!code) {
      res.status(400).json({ ok: false, error: 'Invalid Siri Link Code format.' });
      return;
    }
    const clearAll = Boolean(req.body?.clearAll);
    const itemIds = Array.isArray(req.body?.itemIds)
      ? req.body.itemIds.map((id: unknown) => String(id))
      : [];

    const existing = readSiriInbox(code);
    const remaining = clearAll
      ? []
      : existing.filter((item) => !itemIds.includes(item.id));

    try {
      writeSiriInbox(code, remaining);
      res.json({ ok: true, remaining: remaining.length });
    } catch {
      res.status(500).json({ ok: false, error: 'Could not update Siri inbox.' });
    }
  });

  app.put('/api/siri/status/:code', (req, res) => {
    const code = sanitizeSiriCode(String(req.params.code || ''));
    if (!code) {
      res.status(400).json({ ok: false, error: 'Invalid Siri Link Code format.' });
      return;
    }

    const status: StoredSiriStatus = {
      updatedAt: new Date().toISOString(),
      activeTasksCount: Math.max(0, Math.floor(Number(req.body?.activeTasksCount) || 0)),
      dailyRemainingCount: Math.max(0, Math.floor(Number(req.body?.dailyRemainingCount) || 0)),
      completedTodayCount: Math.max(0, Math.floor(Number(req.body?.completedTodayCount) || 0)),
      nextTaskTitle: typeof req.body?.nextTaskTitle === 'string' ? req.body.nextTaskTitle.trim().slice(0, 120) : '',
      nextStepLabel: typeof req.body?.nextStepLabel === 'string' ? req.body.nextStepLabel.trim().slice(0, 160) : '',
      nextStepMinutes: Math.max(1, Math.min(180, Math.floor(Number(req.body?.nextStepMinutes) || 5))),
    };

    try {
      writeJsonAtomic(getSiriStatusPath(code), status);
      res.json({ ok: true, updatedAt: status.updatedAt });
    } catch {
      res.status(500).json({ ok: false, error: 'Could not save reminder status.' });
    }
  });

  const handleGetNextReminder = (rawCode: string, res: express.Response) => {
    const code = sanitizeSiriCode(rawCode);
    if (!code) {
      res.status(400).json({
        ok: false,
        error: 'Invalid or missing Siri Link Code.',
        spokenResponse: 'Missing Hearth link code.',
      });
      return;
    }

    const statusPath = getSiriStatusPath(code);
    if (!fs.existsSync(statusPath)) {
      res.json({
        ok: true,
        hasTasks: false,
        activeTasksCount: 0,
        completedTodayCount: 0,
        title: 'Hearth · List Reminder',
        message: 'Open Hearth once to sync your active list for background reminders.',
        spokenResponse: 'Open Hearth once so I can read your active task list.',
      });
      return;
    }

    try {
      const status = JSON.parse(fs.readFileSync(statusPath, 'utf-8')) as StoredSiriStatus;
      if (status.activeTasksCount <= 0) {
        const msg =
          status.completedTodayCount > 0
            ? `Your Hearth list is clear! You completed ${status.completedTodayCount} mini-tasks today.`
            : 'Your Hearth list is clear right now.';
        res.json({
          ok: true,
          hasTasks: false,
          activeTasksCount: 0,
          completedTodayCount: status.completedTodayCount,
          title: 'Hearth · All Clear',
          message: msg,
          spokenResponse: msg,
        });
        return;
      }

      const progressPart =
        status.completedTodayCount > 0
          ? `You've finished ${status.completedTodayCount} mini-task${status.completedTodayCount === 1 ? '' : 's'} today. `
          : '';
      const countPart =
        status.dailyRemainingCount > 0
          ? `${status.dailyRemainingCount} daily priorit${status.dailyRemainingCount === 1 ? 'y' : 'ies'} (${status.activeTasksCount} total) left.`
          : `${status.activeTasksCount} task${status.activeTasksCount === 1 ? '' : 's'} left on your list.`;
      const nextPart = status.nextStepLabel
        ? ` Next mini-task: "${status.nextStepLabel}" (${status.nextStepMinutes}m).`
        : status.nextTaskTitle
        ? ` Next task: "${status.nextTaskTitle}".`
        : '';

      const message = `${progressPart}${countPart}${nextPart}`;
      const spokenResponse = status.nextStepLabel
        ? `${progressPart}${countPart} Your next mini-task is ${status.nextStepLabel}, about ${status.nextStepMinutes} minutes. Complete it to unlock 3 history of science facts.`
        : `${progressPart}${countPart} Open Hearth for your next mini-task.`;

      res.json({
        ok: true,
        hasTasks: true,
        activeTasksCount: status.activeTasksCount,
        completedTodayCount: status.completedTodayCount,
        title: `Hearth · ${status.activeTasksCount} left on your list`,
        message,
        spokenResponse,
      });
    } catch {
      res.status(500).json({
        ok: false,
        error: 'Could not read saved reminder status.',
        spokenResponse: 'Sorry, Hearth could not read your reminder status right now.',
      });
    }
  };

  app.get('/api/siri/next-reminder', (req, res) => {
    handleGetNextReminder(String(req.query?.code ?? ''), res);
  });

  app.get('/api/siri/next-reminder/:code', (req, res) => {
    handleGetNextReminder(String(req.params.code || ''), res);
  });

  // ============================================================================
  // AI Short & Sharp History, Philosophy & Science Rewards Generator
  // ============================================================================
  app.post('/api/ai/science-facts', async (req, res) => {
    const excludeTitles = Array.isArray(req.body?.excludeTitles)
      ? req.body.excludeTitles.map((t: unknown) => String(t).trim()).filter(Boolean).slice(0, 30)
      : [];
    const completedStep =
      typeof req.body?.completedStep === 'string' ? req.body.completedStep.trim().slice(0, 120) : '';
    const rawMode = typeof req.body?.topicMode === 'string' ? req.body.topicMode.trim().toLowerCase() : 'balanced';
    const topicMode =
      rawMode === 'science' || rawMode === 'history' || rawMode === 'philosophy' ? rawMode : 'balanced';

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Using curated History, Philosophy & Science deck.',
      });
      return;
    }

    const modeInstruction: Record<string, string> = {
      balanced:
        'Return EXACTLY 1 sharp Historical fact, 1 sharp Philosophical statement/idea, and 1 sharp Scientific fact (in that order).',
      history: 'Return EXACTLY 3 sharp, punchy Historical facts from different eras or regions.',
      philosophy: 'Return EXACTLY 3 sharp, punchy Philosophical ideas or core maxims from different thinkers.',
      science: 'Return EXACTLY 3 sharp, punchy Scientific milestones from different disciplines.',
    };

    try {
      const avoidLine =
        excludeTitles.length > 0
          ? `\nAvoid repeating these titles or topics: ${excludeTitles.join(', ')}.`
          : '';
      const stepLine = completedStep
        ? `\nThe user just completed: "${completedStep}".`
        : '';

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: `${modeInstruction[topicMode]} Make each item short, crisp, memorable, and strictly 1 sentence (max ~28 words).${stepLine}${avoidLine}`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction:
              'You are a razor-sharp historian, philosopher, and science writer crafting bite-sized dopamine-friendly task rewards. Every item MUST be accurate, punchy, and 1 short sentence (max ~28 words). Set category strictly to "History", "Philosophy", or "Science".',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                facts: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      category: {
                        type: Type.STRING,
                        description: 'Must be exactly one of: History, Philosophy, Science',
                      },
                      year: { type: Type.STRING, description: 'Year or approximate date, e.g., "1898" or "c. 170 CE".' },
                      field: {
                        type: Type.STRING,
                        description: 'Specific sub-field, e.g., "Stoicism", "British History", "Physics", "Astronomy".',
                      },
                      title: { type: Type.STRING, description: 'Short punchy headline (2-6 words).' },
                      fact: { type: Type.STRING, description: 'One crisp, sharp sentence (max ~28 words).' },
                    },
                    required: ['category', 'year', 'field', 'title', 'fact'],
                  },
                },
              },
              required: ['facts'],
            },
          },
        })
      );

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Received an empty response from the AI service.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      const validCategories = new Set(['History', 'Philosophy', 'Science']);
      const fallbackCat =
        topicMode === 'history' ? 'History' : topicMode === 'philosophy' ? 'Philosophy' : 'Science';

      const facts = Array.isArray(parsed.facts)
        ? parsed.facts
            .slice(0, 3)
            .map((f: Record<string, unknown>, idx: number) => {
              const rawCat = String(f.category ?? '').trim();
              const balancedCat = idx === 0 ? 'History' : idx === 1 ? 'Philosophy' : 'Science';
              const category = validCategories.has(rawCat)
                ? rawCat
                : topicMode === 'balanced'
                ? balancedCat
                : fallbackCat;
              return {
                category,
                year: String(f.year ?? category).trim(),
                field: String(f.field ?? category).trim() || category,
                title: String(f.title ?? 'Sharp Spark').trim(),
                fact: String(f.fact ?? '').trim(),
              };
            })
            .filter((f: { fact: string }) => f.fact.length > 0)
        : [];

      if (facts.length < 3) {
        res.status(502).json({ error: 'AI returned fewer than 3 reward sparks.' });
        return;
      }

      res.json({ facts });
    } catch (err: unknown) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // ============================================================================
  // AI Shrink Step
  // ============================================================================
  app.post('/api/ai/shrink-step', async (req, res) => {
    const taskTitle = typeof req.body?.taskTitle === 'string' ? req.body.taskTitle.trim() : '';
    const stepLabel = typeof req.body?.stepLabel === 'string' ? req.body.stepLabel.trim() : '';

    if (!taskTitle || !stepLabel) {
      res.status(400).json({ error: 'Task title and step label are required.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Use the local breakdown option or edit manually.',
      });
      return;
    }

    try {
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: `Task: "${taskTitle}"\nStuck step: "${stepLabel}"\n\nBreak this single step into 3 ultra-tiny, effortless physical micro-actions (1-3 minutes each) that reduce executive dysfunction.`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction:
              'You are a gentle ADHD coach. Split one intimidating step into 3 absurdly easy, concrete physical micro-actions (1 to 4 minutes each) using clear plain language.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                steps: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      label: { type: Type.STRING, description: 'Ultra-small concrete action.' },
                      minutes: { type: Type.INTEGER, description: '1 to 4 minutes.' },
                    },
                    required: ['label', 'minutes'],
                  },
                },
              },
              required: ['steps'],
            },
          },
        })
      );

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Received an empty response from the AI service.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      const steps = Array.isArray(parsed.steps)
        ? parsed.steps
            .map((s: Record<string, unknown>) => ({
              label: String(s.label ?? '').trim(),
              minutes: Math.max(1, Math.min(10, Number(s.minutes) || 2)),
            }))
            .filter((s: { label: string }) => s.label.length > 0)
        : [];

      res.json({ steps });
    } catch (err: unknown) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // ============================================================================
  // AI "I'm Stuck" Rescue
  // ============================================================================
  app.post('/api/ai/stuck-rescue', async (req, res) => {
    const taskTitle = typeof req.body?.taskTitle === 'string' ? req.body.taskTitle.trim() : '';
    const stepLabel = typeof req.body?.stepLabel === 'string' ? req.body.stepLabel.trim() : '';
    const rawReason = typeof req.body?.reason === 'string' ? req.body.reason.trim().toLowerCase() : 'too_big';
    const reason =
      rawReason === 'unclear' || rawReason === 'dreading' || rawReason === 'boring' ? rawReason : 'too_big';

    if (!taskTitle || !stepLabel) {
      res.status(400).json({ error: 'Task title and step label are required.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Use the local breakdown option below.',
      });
      return;
    }

    const reasonGuide: Record<string, string> = {
      too_big: 'Break this step into 3 absurdly easy 1–3 minute physical micro-actions.',
      unclear:
        'Give a short concrete starter template or first-sentence draft in starterDraft so the user does not face a blank page, plus 2 simple concrete micro-steps.',
      dreading:
        'Offer a warm, non-judgmental 1-sentence permission-to-do-it-badly reframe, and create 2 super-gentle 2-minute micro-steps that lower emotional dread.',
      boring:
        'Offer a quick, practical 5-minute sprint structure with 2 crisp, fast micro-steps.',
    };

    try {
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: `Task: "${taskTitle}"\nStuck step: "${stepLabel}"\nWhy the user is stuck: ${reason}\n\nInstruction: ${reasonGuide[reason]}`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction:
              'You are a warm, practical ADHD executive-function coach. Help the user get unstuck with plain, kind, concrete steps and zero preachiness or gamification.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                reframe: {
                  type: Type.STRING,
                  description: 'One calm, compassionate sentence tailored to why they feel stuck.',
                },
                starterDraft: {
                  type: Type.STRING,
                  description: 'Optional concrete opening line or quick checklist if reason is unclear, else empty string.',
                },
                suggestedMinutes: {
                  type: Type.INTEGER,
                  description: 'Suggested short focus timer duration (2 or 5 minutes).',
                },
                steps: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      label: { type: Type.STRING, description: 'Tiny concrete action.' },
                      minutes: { type: Type.INTEGER, description: '1 to 5 minutes.' },
                    },
                    required: ['label', 'minutes'],
                  },
                },
              },
              required: ['reframe', 'steps', 'suggestedMinutes'],
            },
          },
        })
      );

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Received an empty response from the AI service.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      const steps = Array.isArray(parsed.steps)
        ? parsed.steps
            .map((s: Record<string, unknown>) => ({
              label: String(s.label ?? '').trim(),
              minutes: Math.max(1, Math.min(10, Number(s.minutes) || 2)),
            }))
            .filter((s: { label: string }) => s.label.length > 0)
        : [];

      res.json({
        reframe:
          typeof parsed.reframe === 'string' && parsed.reframe.trim()
            ? parsed.reframe.trim()
            : 'Messy progress still counts—just start with the first tiny move.',
        starterDraft: typeof parsed.starterDraft === 'string' ? parsed.starterDraft.trim() : '',
        suggestedMinutes: Math.max(2, Math.min(10, Number(parsed.suggestedMinutes) || (reason === 'dreading' ? 2 : 5))),
        steps,
      });
    } catch (err: unknown) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // ============================================================================
  // AI Voice Transcription
  // ============================================================================
  app.post('/api/ai/transcribe', async (req, res) => {
    const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64.trim() : '';
    const rawMime = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim().toLowerCase() : 'audio/webm';

    if (!audioBase64) {
      res.status(400).json({ error: 'No audio recording was received. Please try recording again.' });
      return;
    }

    const baseMime = rawMime.split(';')[0].trim();
    const allowedMimes = new Set([
      'audio/webm',
      'audio/mp4',
      'audio/m4a',
      'audio/ogg',
      'audio/wav',
      'audio/mpeg',
      'audio/mp3',
    ]);
    const mimeType = allowedMimes.has(baseMime) ? baseMime : 'audio/webm';

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Please check Settings > Secrets.',
      });
      return;
    }

    try {
      const audioPart = {
        inlineData: {
          mimeType,
          data: audioBase64,
        },
      };

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: {
            parts: [
              audioPart,
              {
                text: 'Transcribe the human speech in this audio clip accurately into clean plain text with natural punctuation. If the audio contains only silence, static, or background noise with no intelligible human words, set hasSpeech to false and transcript to an empty string.',
              },
            ],
          },
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                hasSpeech: {
                  type: Type.BOOLEAN,
                  description: 'True only if clear human speech is audible in the clip.',
                },
                transcript: {
                  type: Type.STRING,
                  description: 'Exact verbatim transcription of spoken words, or empty string if silent.',
                },
              },
              required: ['hasSpeech', 'transcript'],
            },
          },
        })
      );

      const rawText = (response.text ?? '').trim();
      let transcript = '';
      let hasSpeech = false;
      try {
        const parsed = JSON.parse(rawText);
        hasSpeech = Boolean(parsed?.hasSpeech);
        transcript = typeof parsed?.transcript === 'string' ? parsed.transcript.trim() : '';
      } catch {
        transcript = rawText;
        hasSpeech = transcript.length > 0;
      }

      if (!hasSpeech || !transcript) {
        res.status(422).json({
          error: 'Could not detect clear speech in that recording. Please try speaking a little closer to your microphone.',
        });
        return;
      }

      res.json({ transcript });
    } catch (err: unknown) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Hearth server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start Hearth server:', err);
  process.exit(1);
});
