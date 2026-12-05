import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';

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

  if (status === 403 || status === 400 || rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED')) {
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

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/ai/brain-dump', async (req, res) => {
    const dumpText = typeof req.body?.dumpText === 'string' ? req.body.dumpText.trim() : '';
    const activeDailyCount =
      typeof req.body?.activeDailyCount === 'number' && Number.isFinite(req.body.activeDailyCount)
        ? Math.max(0, Math.min(3, Math.floor(req.body.activeDailyCount)))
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
        error: 'Gemini API key is not configured. Please check Settings > Secrets, or add quests manually.',
      });
      return;
    }

    const remainingDailySlots = Math.max(0, 3 - activeDailyCount);

    try {
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: `Brain dump from user:\n"""\n${dumpText}\n"""\n\nOpen Daily Priority slots right now: ${remainingDailySlots}. Extract clear quests with tiny starter micro-steps.`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction:
              'You are a warm, grounded ADHD executive-function organizer inside an RPG quest app called Hearthquest. ' +
              'Turn messy thoughts into clear, concrete, calm quests. Rules: ' +
              '1. Create 1 to 6 distinct quests depending on how many tasks are in the dump. ' +
              '2. Tier assignment: assign "boss" to a dreaded, overdue, or large multi-step task (at most 1 boss per dump); assign "daily" to urgent or high-impact tasks today (respecting the remaining daily slots count); assign "side" to smaller errands or later tasks. ' +
              '3. Break EVERY quest into 2 to 5 concrete, non-overwhelming micro-steps (2 to 10 minutes each). The very first micro-step MUST be an ultra-low-friction starter action (e.g., "Open the document and write a rough title"). ' +
              '4. Use plain, clear everyday phrasing—no cringe roleplay jargon. ' +
              '5. Provide a short, compassionate 1-sentence encouragement note.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                encouragement: {
                  type: Type.STRING,
                  description: 'One calm, supportive sentence acknowledging the brain dump.',
                },
                quests: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING, description: 'Clear, concise task title.' },
                      notes: { type: Type.STRING, description: 'Optional brief context or gentle tip.' },
                      tier: {
                        type: Type.STRING,
                        description: 'Must be exactly one of: daily, boss, side',
                      },
                      estimatedMinutes: {
                        type: Type.INTEGER,
                        description: 'Total estimated minutes across all micro-steps.',
                      },
                      xpReward: {
                        type: Type.INTEGER,
                        description: 'XP reward: 50-75 for side, 90-120 for daily, 200-280 for boss.',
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
                    required: ['title', 'tier', 'estimatedMinutes', 'xpReward', 'microSteps'],
                  },
                },
              },
              required: ['encouragement', 'quests'],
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
      const quests = Array.isArray(parsed.quests)
        ? parsed.quests.map((q: Record<string, unknown>) => {
            const rawTier = String(q.tier ?? 'side').toLowerCase();
            const tier = rawTier === 'daily' || rawTier === 'boss' || rawTier === 'side' ? rawTier : 'side';
            const microSteps = Array.isArray(q.microSteps)
              ? q.microSteps
                  .map((s: Record<string, unknown>) => ({
                    label: String(s.label ?? '').trim(),
                    minutes: Math.max(1, Math.min(30, Number(s.minutes) || 5)),
                  }))
                  .filter((s: { label: string }) => s.label.length > 0)
              : [];

            return {
              title: String(q.title ?? 'Untitled Quest').trim(),
              notes: typeof q.notes === 'string' ? q.notes.trim() : '',
              tier,
              estimatedMinutes: Math.max(2, Math.min(180, Number(q.estimatedMinutes) || 15)),
              xpReward: Math.max(30, Math.min(300, Number(q.xpReward) || (tier === 'boss' ? 220 : tier === 'daily' ? 100 : 60))),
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
        quests,
      });
    } catch (err: unknown) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/shrink-step', async (req, res) => {
    const questTitle = typeof req.body?.questTitle === 'string' ? req.body.questTitle.trim() : '';
    const stepLabel = typeof req.body?.stepLabel === 'string' ? req.body.stepLabel.trim() : '';

    if (!questTitle || !stepLabel) {
      res.status(400).json({ error: 'Quest title and step label are required.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Please check Settings > Secrets.',
      });
      return;
    }

    try {
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: `Quest: "${questTitle}"\nStuck step: "${stepLabel}"\n\nBreak this single step into 3 ultra-tiny, effortless physical micro-actions (1-3 minutes each) that eliminate executive dysfunction.`,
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
    console.log(`Hearthquest server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start Hearthquest server:', err);
  process.exit(1);
});
