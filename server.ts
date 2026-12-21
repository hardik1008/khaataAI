import express, { type Request, type Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_NAME = 'gemini-helium';
const PROVIDER_NAME = 'Google Gemini Interactions API';
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BASE64_BYTES = 14 * 1024 * 1024; // ~10MB decoded binary

function createAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const EXTRACTION_SYSTEM_INSTRUCTION = `You are a careful handwriting interpretation assistant for small business owners in India using Khaata AI.
Your job is to transcribe handwritten expense sheets into accurate, honest structured JSON.

Strict rules:
1. Preserve the original meaning of every written expense entry (support English, Hindi, Hinglish, and mixed numeric notation like "250/-", "Rs. 120", "₹80", or Devanagari digits).
2. NEVER invent expense descriptions or missing amounts. If an amount is unreadable or missing, set "amount": null and include "amount" in "uncertain_fields".
3. Do NOT confuse quantities (like "2kg", "5 pcs", "10 pack", "@ 40") with the monetary amount. Record the final monetary cost as "amount".
4. Do NOT include "Total", "Grand Total", "Subtotal", or "Balance" summary lines inside "entries". Put a written total into "written_total" so it is never double-counted.
5. If a line is crossed out or scratched over, include it with "is_crossed_out": true and add "crossed_out" to "uncertain_fields" so the owner can verify whether to exclude it.
6. If an entry looks like a refund, return, deduction, or negative amount (e.g. "-50", "less 50", "wapas 50"), preserve the negative sign and add "sign" to "uncertain_fields" if there is any doubt.
7. If handwriting is messy, smudged, shadowed, or ambiguous (e.g. "130" vs "180", "3" vs "8"), lower "confidence" (below 0.8), add the affected field to "uncertain_fields", and write a short plain-English explanation in "note".
8. Ignore stray scribbles, smudges, or background desk objects. If the sheet contains multiple columns or two open notebook pages, focus on the primary expense list and note if another partial list appears in "possible_missing_entries" or "notes".
9. For "source_region", provide normalized coordinates 0 to 1000 ({ y_min, x_min, y_max, x_max }) relative to the full image ONLY when you can visually localize the row clearly. Otherwise return null.
10. Set "sheet_legibility" honestly:
    - "clear": handwriting and amounts are mostly legible
    - "partial": some entries are readable, others uncertain or smudged
    - "blurry": image is too blurry, dark, or rotated to read expenses reliably
    - "no_expenses": image appears clear but contains no expense sheet or amounts
11. Never silently adjust written entries to match the sheet's written_total. Report both faithfully.`;

const EXTRACTION_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    currency: { type: 'string', description: 'ISO 4217 currency code, default INR.' },
    sheet_title: { type: ['string', 'null'], description: 'Heading written at top of sheet, if any.' },
    sheet_date: { type: ['string', 'null'], description: 'Date written on the sheet, if any.' },
    sheet_legibility: {
      type: 'string',
      enum: ['clear', 'partial', 'blurry', 'no_expenses'],
      description: 'Overall legibility assessment of the image.',
    },
    entries: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Sequential id such as row_1, row_2.' },
          description: { type: 'string', description: 'Plain readable description preserving original meaning.' },
          amount: { type: ['number', 'null'], description: 'Numeric monetary amount, or null if unreadable or missing.' },
          original_text: { type: 'string', description: 'Verbatim text transcribed from the handwritten line.' },
          category: {
            type: 'string',
            description: 'Simple category if reasonably inferable: Produce, Dairy, Groceries, Transport, Packaging, Tea & Snacks, Utilities, Supplies, Wages, Maintenance, or Other.',
          },
          confidence: { type: 'number', description: 'Estimated reading certainty between 0 and 1.' },
          uncertain_fields: {
            type: 'array',
            items: {
              type: 'string',
              enum: ['description', 'amount', 'sign', 'crossed_out', 'quantity_vs_amount', 'duplicate'],
            },
          },
          is_crossed_out: { type: 'boolean' },
          note: { type: ['string', 'null'], description: 'Brief plain-English explanation if uncertain.' },
          source_region: {
            type: ['object', 'null'],
            properties: {
              y_min: { type: 'number' },
              x_min: { type: 'number' },
              y_max: { type: 'number' },
              x_max: { type: 'number' },
            },
            required: ['y_min', 'x_min', 'y_max', 'x_max'],
          },
        },
        required: ['id', 'description', 'amount', 'original_text', 'confidence', 'uncertain_fields', 'is_crossed_out'],
      },
    },
    written_total: { type: ['number', 'null'], description: 'Total written on the sheet itself, if present.' },
    possible_missing_entries: {
      type: 'array',
      items: { type: 'string' },
      description: 'Notes about cropped edges, smudged lines, or secondary lists that might be missing.',
    },
    ambiguous_entries: {
      type: 'array',
      items: { type: 'string' },
      description: 'Short plain-English descriptions of lines that need human attention.',
    },
    notes: {
      type: 'array',
      items: { type: 'string' },
      description: 'Short helpful observations about the sheet (e.g., crossed-out item found, two pages visible).',
    },
  },
  required: [
    'currency',
    'sheet_legibility',
    'entries',
    'written_total',
    'possible_missing_entries',
    'ambiguous_entries',
    'notes',
  ],
};

function stripDataUrlPrefix(input: string): { base64: string; detectedMime: string | null } {
  const match = /^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/s.exec(input.trim());
  if (match) {
    return { detectedMime: match[1].toLowerCase(), base64: match[2].trim() };
  }
  return { detectedMime: null, base64: input.trim() };
}

function classifyGeminiError(err: unknown): { status: number; code: string; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('401') || lower.includes('403')) {
    return {
      status: 403,
      code: 'API_KEY_INVALID',
      message: 'The vision service rejected the configured key. Please check Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      code: 'RATE_LIMITED',
      message: 'The vision service is temporarily busy. Please wait a moment and try again.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 502,
      code: 'MODEL_NOT_FOUND',
      message: `The configured model (${MODEL_NAME}) could not be reached right now.`,
    };
  }
  if (lower.includes('timeout') || lower.includes('etimedout') || lower.includes('econnreset')) {
    return {
      status: 504,
      code: 'TIMEOUT',
      message: 'Reading this photo took too long. Please retry on a steadier connection.',
    };
  }
  return {
    status: 502,
    code: 'AI_REQUEST_FAILED',
    message: 'Something went wrong while reading your sheet. Your photo is safe—please retry.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      model: MODEL_NAME,
      provider: PROVIDER_NAME,
      hasApiKey: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.post('/api/extract-expenses', async (req: Request, res: Response) => {
    const startTime = Date.now();
    const { imageBase64, mimeType, fileName } = req.body ?? {};

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      res.status(400).json({
        errorCode: 'MISSING_IMAGE',
        message: 'No image data was received. Please select a photo and try again.',
      });
      return;
    }

    const { base64, detectedMime } = stripDataUrlPrefix(imageBase64);
    const resolvedMime = (typeof mimeType === 'string' && mimeType.trim() ? mimeType.trim().toLowerCase() : detectedMime) || '';

    if (!ALLOWED_MIME_TYPES.has(resolvedMime)) {
      res.status(400).json({
        errorCode: 'INVALID_FILE_TYPE',
        message: 'Please upload a JPG, JPEG, PNG, or WebP photo.',
      });
      return;
    }

    if (base64.length === 0 || base64.length > MAX_BASE64_BYTES) {
      res.status(400).json({
        errorCode: 'INVALID_FILE_SIZE',
        message: 'This image is too large (max 10 MB). Please upload a smaller photo.',
      });
      return;
    }

    const ai = createAiClient();
    if (!ai) {
      res.status(503).json({
        errorCode: 'API_KEY_MISSING',
        message: 'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to scan photos with AI.',
        runtimeModel: MODEL_NAME,
        provider: PROVIDER_NAME,
        durationMs: Date.now() - startTime,
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: EXTRACTION_SYSTEM_INSTRUCTION,
        input: [
          {
            type: 'image',
            mime_type: resolvedMime,
            data: base64,
          },
          {
            type: 'text',
            text: `Carefully transcribe all handwritten expense entries from this image${fileName ? ` (${String(fileName).slice(0, 80)})` : ''}. Follow the schema strictly, flag uncertain readings honestly, keep any written total separate from entries, and never guess unreadable numbers.`,
          },
        ],
        generation_config: {
          thinking_level: 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: EXTRACTION_RESPONSE_SCHEMA,
        },
        store: false,
      });

      const durationMs = Date.now() - startTime;
      const rawText = (interaction.output_text ?? '').trim();

      if (!rawText) {
        res.status(502).json({
          errorCode: 'EMPTY_RESPONSE',
          message: 'The vision model returned an empty response. Please retry with the same photo.',
          runtimeModel: MODEL_NAME,
          provider: PROVIDER_NAME,
          durationMs,
          rawResponse: '',
        });
        return;
      }

      let parsed: unknown;
      try {
        // Guard against stray markdown fences if ever emitted
        const cleaned = rawText
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '')
          .trim();
        parsed = JSON.parse(cleaned);
      } catch {
        res.status(502).json({
          errorCode: 'MALFORMED_RESPONSE',
          message: 'We couldn\'t organize the extracted entries cleanly. Your photo is preserved—please try again.',
          runtimeModel: MODEL_NAME,
          provider: PROVIDER_NAME,
          durationMs,
          rawResponse: rawText,
        });
        return;
      }

      res.json({
        ok: true,
        runtimeModel: MODEL_NAME,
        provider: PROVIDER_NAME,
        durationMs,
        rawResponse: rawText,
        data: parsed,
      });
    } catch (err) {
      const durationMs = Date.now() - startTime;
      const classified = classifyGeminiError(err);
      console.error('[extract-expenses]', classified.code, err);
      res.status(classified.status).json({
        errorCode: classified.code,
        message: classified.message,
        runtimeModel: MODEL_NAME,
        provider: PROVIDER_NAME,
        durationMs,
      });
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
    const distDir = path.resolve(__dirname, '.');
    const fallbackDist = path.resolve(process.cwd(), 'dist');
    const serveDir = fs.existsSync(path.join(distDir, 'index.html')) ? distDir : fallbackDist;
    app.use(express.static(serveDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(serveDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Khaata AI running on http://localhost:${PORT} (model: ${MODEL_NAME})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
