import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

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

    const remainingDailySlots = Math.max(0, dailyCap - activeDailyCount);
    const todayIso = new Date().toISOString().slice(0, 10);

    try {
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: `Today's date: ${todayIso}\nBrain dump from user:\n"""\n${dumpText}\n"""\n\nOpen Daily Priority slots right now: ${remainingDailySlots} (cap: ${dailyCap}). Extract clear tasks with tiny starter micro-steps, energy tags, optional gentle due dates, and recurrence if mentioned.`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction:
              'You are a warm, grounded ADHD executive-function organizer inside a calm task & focus app called Hearth. ' +
              'Turn messy thoughts into clear, concrete, calm tasks. Rules: ' +
              '1. Create 1 to 6 distinct tasks depending on how many items are in the dump. ' +
              '2. Category assignment: assign "project" to a dreaded, overdue, or large multi-step task (at most 1 big project per dump); assign "daily" to urgent or high-impact tasks today (respecting the remaining daily slots count); assign "later" to smaller errands or later items. ' +
              '3. Break EVERY task into 2 to 5 concrete, non-overwhelming micro-steps (2 to 10 minutes each). The very first micro-step MUST be an ultra-low-friction starter action (e.g., "Open the document and write a rough title"). ' +
              '4. Tag energyLevel as "low" (easy/quick/fog-friendly), "steady" (moderate focus), or "high" (deep focus or dreaded). ' +
              '5. If the user mentions a deadline or date (e.g. "today 4pm", "Thursday", "tomorrow"), put a short calm time note in dueLabel (e.g., "4pm" or "Thursday") AND resolve dueDate as YYYY-MM-DD based on today\'s date; otherwise empty strings. ' +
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
                        description: 'Optional short time/deadline note like "4pm" or empty string.',
                      },
                      dueDate: {
                        type: Type.STRING,
                        description: 'Optional resolved ISO date YYYY-MM-DD or empty string.',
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
        res.status(502).json({ error: 'Received an empty response from the AI service. Please try again.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      const tasks = Array.isArray(parsed.tasks)
        ? parsed.tasks.map((t: Record<string, unknown>) => {
            const rawCat = String(t.category ?? 'later').toLowerCase();
            const category =
              rawCat === 'daily' || rawCat === 'project' || rawCat === 'later'
                ? rawCat
                : rawCat === 'boss'
                ? 'project'
                : 'later';
            const rawEnergy = String(t.energyLevel ?? 'steady').toLowerCase();
            const energyLevel =
              rawEnergy === 'low' || rawEnergy === 'steady' || rawEnergy === 'high' ? rawEnergy : 'steady';
            const rawTimeBlock = String(t.timeBlock ?? 'anytime').toLowerCase();
            const timeBlock =
              rawTimeBlock === 'morning' ||
              rawTimeBlock === 'afternoon' ||
              rawTimeBlock === 'evening' ||
              rawTimeBlock === 'anytime'
                ? rawTimeBlock
                : 'anytime';
            const rawRec = String(t.recurrence ?? 'none').toLowerCase();
            const recurrence =
              rawRec === 'daily' || rawRec === 'weekdays' || rawRec === 'weekly' ? rawRec : 'none';
            const rawDueDate = typeof t.dueDate === 'string' ? t.dueDate.trim() : '';
            const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDueDate) ? rawDueDate : undefined;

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
              dueDate,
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

      res.json({
        encouragement:
          typeof parsed.encouragement === 'string' && parsed.encouragement.trim()
            ? parsed.encouragement.trim()
            : 'Everything is out of your head and sorted into small, doable steps.',
        tasks,
      });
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
