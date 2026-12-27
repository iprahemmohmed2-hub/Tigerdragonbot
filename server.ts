import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { buildZipBuffer, collectDirectoryEntries, type ZipEntryInput } from './server/zipBuilder';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('401') || raw.includes('403')) {
    return {
      status: 403,
      message: 'API key is invalid or unauthorized. Please verify your key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'AI quota limit reached. Please retry shortly or check Settings > Secrets.',
    };
  }
  return {
    status: 500,
    message: `AI request failed: ${raw}`,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(getGeminiClient()),
    });
  });

  app.get('/api/download-android-project', (_req: Request, res: Response) => {
    try {
      const entries: ZipEntryInput[] = [];
      const androidDir = path.resolve(__dirname, 'android');
      const distDir = path.resolve(__dirname, 'dist');

      entries.push(...collectDirectoryEntries(androidDir, 'android'));

      // Bundle compiled web app directly inside android/app/src/main/assets/web when available
      if (fs.existsSync(distDir)) {
        const hasWebAlready = entries.some((e) => e.entryName.startsWith('android/app/src/main/assets/web/'));
        if (!hasWebAlready) {
          entries.push(...collectDirectoryEntries(distDir, 'android/app/src/main/assets/web'));
        }
      }

      const singleFiles: Array<[string, string]> = [
        ['capacitor.config.json', 'capacitor.config.json'],
        ['.github/workflows/build-apk.yml', '.github/workflows/build-apk.yml'],
        ['scripts/sync-android.mjs', 'scripts/sync-android.mjs'],
      ];

      for (const [diskRel, zipPath] of singleFiles) {
        const full = path.resolve(__dirname, diskRel);
        if (fs.existsSync(full)) {
          entries.push({ entryName: zipPath, data: fs.readFileSync(full) });
        }
      }

      if (entries.length === 0) {
        res.status(404).json({ error: 'Android project files were not found on disk.' });
        return;
      }

      const zipBuf = buildZipBuffer(entries);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="dragon-tiger-ai-bot-android-project.zip"');
      res.setHeader('Content-Length', String(zipBuf.length));
      res.send(zipBuf);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate Android project ZIP.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/recognize-frame', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Check Settings > Secrets to enable automatic screenshot recognition.',
      });
      return;
    }

    const { imageBase64, mimeType } = req.body ?? {};
    if (typeof imageBase64 !== 'string' || !imageBase64.trim()) {
      res.status(400).json({ error: 'imageBase64 is required.' });
      return;
    }

    const allowedMimes = ['image/png', 'image/jpeg', 'image/webp'];
    const safeMime = allowedMimes.includes(mimeType) ? mimeType : 'image/jpeg';
    const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '');

    if (cleanBase64.length > 10_000_000) {
      res.status(413).json({ error: 'Image frame is too large. Please crop the capture region.' });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are a precision computer vision parser for Dragon Tiger card game screenshots. Inspect the image carefully for Dragon and Tiger cards, winner banners, or result badges. If a clear completed result is visible (DRAGON win, TIGER win, or TIE/DRAW), report detected=true with exact outcome and cards if legible. If the image is mid-deal, blurred, unrelated, or ambiguous, report detected=false and outcome=null with a brief explanation. Never guess a winning result when unclear.',
        input: [
          {
            type: 'image',
            mime_type: safeMime,
            data: cleanBase64,
          },
          {
            type: 'text',
            text: 'Analyze this Dragon Tiger screen frame and extract the completed round outcome and visible cards.',
          },
        ],
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              detected: { type: 'boolean' },
              outcome: {
                type: 'string',
                enum: ['DRAGON', 'TIGER', 'TIE', 'NONE'],
              },
              dragonCard: { type: 'string' },
              tigerCard: { type: 'string' },
              confidence: { type: 'number' },
              notes: { type: 'string' },
            },
            required: ['detected', 'outcome', 'confidence', 'notes'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'AI returned an empty recognition response.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        detected: boolean;
        outcome: 'DRAGON' | 'TIGER' | 'TIE' | 'NONE';
        dragonCard?: string;
        tigerCard?: string;
        confidence: number;
        notes: string;
      };

      res.json({
        detected: Boolean(parsed.detected && parsed.outcome !== 'NONE'),
        outcome: parsed.outcome === 'NONE' ? null : parsed.outcome,
        dragonCard: parsed.dragonCard || null,
        tigerCard: parsed.tigerCard || null,
        confidence: Math.max(0, Math.min(100, Math.round(parsed.confidence || 0))),
        notes: parsed.notes || 'Frame analyzed.',
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/analyze-pattern', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Check Settings > Secrets to enable AI deep pattern reports.',
      });
      return;
    }

    const { recentOutcomes, stats, currentPrediction, accuracy } = req.body ?? {};
    if (!Array.isArray(recentOutcomes) || recentOutcomes.length === 0) {
      res.status(400).json({ error: 'At least one logged outcome is required for AI analysis.' });
      return;
    }

    const safeSequence = recentOutcomes.slice(-80).map((o) => String(o)).join(', ');

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are an objective statistical game analyst for Dragon Tiger. Be strictly honest about probability and randomness: standard 8-deck Dragon Tiger rounds are nearly independent (~46.27% Dragon, ~46.27% Tiger, ~7.47% Tie, ~3.73% house edge on D/T with half-loss on Tie, ~32.77% house edge on Tie). Never claim guaranteed wins or encourage chasing losses. Clearly distinguish descriptive historical streaks from true predictive edge, and recommend SKIP when chi-square p > 0.05 or sample size is small.',
        input: [
          {
            type: 'text',
            text: `Analyze this Dragon Tiger shoe state concisely and objectively.
Recent sequence (oldest to newest, last ${Math.min(80, recentOutcomes.length)} rounds): ${safeSequence}
Stats: ${JSON.stringify(stats ?? {})}
Current statistical ensemble output: ${JSON.stringify(currentPrediction ?? {})}
Prediction accuracy tracker: ${JSON.stringify(accuracy ?? {})}

Return a structured analytical report.`,
          },
        ],
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string' },
              patternAssessment: { type: 'string' },
              confidenceAdjustment: { type: 'number' },
              recommendedAction: {
                type: 'string',
                enum: ['SKIP', 'OBSERVE', 'LIGHT_UNIT'],
              },
              lean: {
                type: 'string',
                enum: ['DRAGON', 'TIGER', 'TIE', 'NONE'],
              },
              keyObservations: {
                type: 'array',
                items: { type: 'string' },
              },
              riskWarning: { type: 'string' },
            },
            required: [
              'summary',
              'patternAssessment',
              'confidenceAdjustment',
              'recommendedAction',
              'lean',
              'keyObservations',
              'riskWarning',
            ],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'AI returned an empty analysis report.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        summary: string;
        patternAssessment: string;
        confidenceAdjustment: number;
        recommendedAction: 'SKIP' | 'OBSERVE' | 'LIGHT_UNIT';
        lean: 'DRAGON' | 'TIGER' | 'TIE' | 'NONE';
        keyObservations: string[];
        riskWarning: string;
      };

      res.json({
        summary: parsed.summary,
        patternAssessment: parsed.patternAssessment,
        confidenceAdjustment: Math.max(-15, Math.min(10, Math.round(parsed.confidenceAdjustment || 0))),
        recommendedAction: parsed.recommendedAction,
        lean: parsed.lean,
        keyObservations: Array.isArray(parsed.keyObservations)
          ? parsed.keyObservations.slice(0, 5)
          : [],
        riskWarning:
          parsed.riskWarning ||
          'Predictions are statistical estimates only, not guaranteed outcomes.',
        generatedAt: new Date().toISOString(),
        model: 'gemini-helium',
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Dragon Tiger AI Bot server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
