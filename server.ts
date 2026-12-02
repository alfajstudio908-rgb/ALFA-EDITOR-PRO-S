import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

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
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '35mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', app: 'ALFA EDITOR PRO' });
  });

  // Auto Captions: accepts base64 audio (wav/webm/mp3) and returns timestamped subtitle cues
  app.post('/api/auto-captions', async (req, res) => {
    try {
      const { audioBase64, mimeType, duration } = req.body as {
        audioBase64?: string;
        mimeType?: string;
        duration?: number;
      };

      if (!audioBase64 || typeof audioBase64 !== 'string') {
        res.status(400).json({ error: 'Missing audioBase64 payload for transcription.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured. Add your key in Settings > Secrets to run AI Auto Captions.',
        });
        return;
      }

      const audioPart = {
        inlineData: {
          mimeType: mimeType || 'audio/wav',
          data: audioBase64,
        },
      };

      const totalSec = typeof duration === 'number' && duration > 0 ? duration : 15;

      // Step 1: Transcribe audio using gemini-3.5-transcribe
      const transcribeResp = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            audioPart,
            {
              text: 'Transcribe all spoken dialogue accurately. If there is only music or ambient sound with no speech, respond with "[Instrumental / Ambient Audio]".',
            },
          ],
        },
      });

      const rawTranscript = (transcribeResp.text ?? '').trim();
      if (!rawTranscript || rawTranscript === '[Instrumental / Ambient Audio]') {
        res.json({
          transcript: rawTranscript || '',
          cues: [],
          message: 'No spoken dialogue detected in the selected audio segment.',
        });
        return;
      }

      // Step 2: Segment transcript into clean timestamped subtitle cues using gemini-4-hydrogen
      const cueResp = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Break this spoken transcript into concise, readable video subtitle cues (max 8 words per cue) spanning 0 to ${totalSec.toFixed(2)} seconds:\n\n"${rawTranscript}"`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                startTime: { type: Type.NUMBER, description: 'Cue start time in seconds' },
                endTime: { type: Type.NUMBER, description: 'Cue end time in seconds' },
                text: { type: Type.STRING, description: 'Subtitle line text' },
              },
              required: ['startTime', 'endTime', 'text'],
            },
          },
        },
      });

      const parsed = JSON.parse((cueResp.text ?? '[]').trim());
      res.json({
        transcript: rawTranscript,
        cues: Array.isArray(parsed) ? parsed : [],
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Auto caption transcription failed';
      console.error('[auto-captions] error:', message);
      res.status(500).json({ error: message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*all', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ALFA EDITOR PRO server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
