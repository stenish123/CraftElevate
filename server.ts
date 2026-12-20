import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Shared Gemini SDK clients (server-side only, free-tier models exclusively)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Audio transcription and TTS require v1beta
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const UPLOAD_DIR = path.resolve(__dirname, 'data', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED_IMAGE_MIMES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/ogg',
  'audio/flac',
]);

function normalizeMime(raw: string | undefined, fallback: string): string {
  if (!raw || typeof raw !== 'string') return fallback;
  return raw.split(';')[0].trim().toLowerCase() || fallback;
}

function stripDataUrlPrefix(input: string): { base64: string; mime?: string } {
  const trimmed = input.trim();
  if (trimmed.startsWith('data:')) {
    const commaIdx = trimmed.indexOf(',');
    if (commaIdx !== -1) {
      const header = trimmed.slice(5, commaIdx);
      const payload = trimmed.slice(commaIdx + 1).replace(/\s+/g, '');
      const mime = normalizeMime(header.replace(/;base64$/i, ''), '');
      return { mime, base64: payload };
    }
  }
  return { base64: trimmed.replace(/\s+/g, '') };
}

function extractJsonText(raw: string | undefined): string {
  if (!raw) return '{}';
  const trimmed = raw.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenced ? fenced[1].trim() : trimmed;
}

function requireApiKey(res: express.Response): boolean {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'AI service is not configured yet. Please try again later.',
    });
    return false;
  }
  return true;
}

function getErrorText(err: unknown): string {
  const parts: string[] = [];
  if (err instanceof Error) {
    parts.push(err.message);
  } else {
    parts.push(String(err));
  }
  if (err && typeof err === 'object') {
    const rec = err as { body?: unknown; statusCode?: unknown; status?: unknown };
    if (typeof rec.statusCode === 'number') parts.push(`HTTP ${rec.statusCode}`);
    if (typeof rec.status === 'number') parts.push(`HTTP ${rec.status}`);
    if (typeof rec.body === 'string' && rec.body.trim()) {
      parts.push(rec.body);
    } else if (rec.body && typeof rec.body === 'object') {
      try {
        parts.push(JSON.stringify(rec.body));
      } catch {
        // ignore serialization error
      }
    }
  }
  return parts.join(' | ');
}

function extractReadableApiError(err: unknown): string {
  if (err && typeof err === 'object') {
    const rec = err as { body?: unknown; statusCode?: unknown };
    const bodyStr =
      typeof rec.body === 'string'
        ? rec.body.trim()
        : rec.body && typeof rec.body === 'object'
          ? JSON.stringify(rec.body)
          : '';
    if (bodyStr) {
      try {
        const parsed = JSON.parse(bodyStr) as unknown;
        const entry = Array.isArray(parsed) ? parsed[0] : parsed;
        if (entry && typeof entry === 'object' && 'error' in entry) {
          const apiErr = (
            entry as {
              error?: {
                code?: number;
                message?: string;
                status?: string;
                details?: Array<{ reason?: string }>;
              };
            }
          ).error;
          if (apiErr?.message) {
            const reason = apiErr.details?.find((d) => d?.reason)?.reason || apiErr.status || '';
            return reason ? `${apiErr.message} (${reason})` : apiErr.message;
          }
        }
      } catch {
        // fall through to raw text
      }
    }
  }
  return err instanceof Error ? err.message : String(err);
}

function isAuthError(err: unknown): boolean {
  const raw = getErrorText(err);
  return (
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('API_KEY_INVALID') ||
    /API key not valid/i.test(raw) ||
    raw.includes('HTTP 403') ||
    raw.includes('403 Forbidden')
  );
}

function isTransientError(err: unknown): boolean {
  const msg = getErrorText(err);
  return (
    msg.includes('503') ||
    msg.includes('502') ||
    msg.includes('504') ||
    msg.includes('UNAVAILABLE') ||
    /high demand|overloaded|timeout|ECONNRESET|ETIMEDOUT/i.test(msg)
  );
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (isAuthError(err) || !isTransientError(err) || attempt === maxAttempts) break;
      await new Promise((r) => setTimeout(r, 700 * attempt));
    }
  }
  throw lastErr;
}

const PRIMARY_TEXT_MODEL = 'gemini-4-hydrogen' as const;
const LITE_TEXT_MODEL = 'gemini-3.5-flash-lite' as const;
const TTS_LITE_MODEL = 'gemini-3.8-flash-lite-tts' as const;
const TTS_FLASH_MODEL = 'gemini-3.8-flash-tts' as const;
const TTS_MODELS = [TTS_LITE_MODEL, TTS_FLASH_MODEL] as const;
const DEFAULT_COOLDOWN_MS = 30 * 60_000;
const DATA_DIR = path.resolve(__dirname, 'data');
const COOLDOWN_FILE = path.join(DATA_DIR, 'model-cooldown.json');
const I18N_CACHE_FILE = path.join(DATA_DIR, 'i18n-cache.json');
const TTS_CACHE_DIR = path.join(DATA_DIR, 'tts-cache');
const TTS_CACHE_INDEX_FILE = path.join(TTS_CACHE_DIR, 'index.json');
const MAX_TTS_CACHE_ENTRIES = 24;
const MAX_TTS_CACHE_TEXT_LEN = 320;

type CachedTranslation = {
  languageName?: string;
  isRtl?: boolean;
  translations: Record<string, string>;
};

type CachedTtsPayload = {
  audioBase64: string;
  mimeType: string;
};

type TtsCacheMeta = {
  file: string;
  mimeType: string;
  updatedAt: number;
};

type TtsRouteResult =
  | CachedTtsPayload
  | {
      fallback: 'browser-speech';
      reason: 'quota' | 'busy';
      retryAfterMs: number;
      message: string;
    };

function getApiKeyFingerprint(): string {
  return crypto
    .createHash('sha256')
    .update(process.env.GEMINI_API_KEY || '')
    .digest('hex')
    .slice(0, 12);
}

function parseRetryDelayMs(err: unknown): number {
  const raw = getErrorText(err);
  const match = /retry in ([0-9hms.\s]+)/i.exec(raw);
  if (!match) return DEFAULT_COOLDOWN_MS;
  const spec = match[1];
  const h = /(\d+(?:\.\d+)?)h/i.exec(spec);
  const m = /(\d+(?:\.\d+)?)m/i.exec(spec);
  const s = /(\d+(?:\.\d+)?)s/i.exec(spec);
  const totalMs =
    (h ? Number(h[1]) * 3600_000 : 0) +
    (m ? Number(m[1]) * 60_000 : 0) +
    (s ? Number(s[1]) * 1000 : 0);
  if (!Number.isFinite(totalMs) || totalMs <= 0) return DEFAULT_COOLDOWN_MS;
  return Math.min(24 * 3600_000, Math.max(60_000, Math.ceil(totalMs)));
}

function loadModelCooldowns(): Record<string, number> {
  const active: Record<string, number> = {};
  try {
    if (!fs.existsSync(COOLDOWN_FILE)) return active;
    const data = JSON.parse(fs.readFileSync(COOLDOWN_FILE, 'utf8')) as {
      keyFingerprint?: string;
      until?: number;
      models?: Record<string, number>;
    };
    if (data.keyFingerprint !== getApiKeyFingerprint()) return active;
    const now = Date.now();
    if (data.models && typeof data.models === 'object') {
      for (const [model, until] of Object.entries(data.models)) {
        if (typeof until === 'number' && until > now) {
          active[model] = until;
        }
      }
    }
    if (typeof data.until === 'number' && data.until > now && !active[PRIMARY_TEXT_MODEL]) {
      active[PRIMARY_TEXT_MODEL] = data.until;
    }
  } catch {
    // ignore corrupt cooldown file
  }
  return active;
}

const modelCooldowns: Record<string, number> = loadModelCooldowns();

function saveModelCooldowns() {
  try {
    const now = Date.now();
    const pruned: Record<string, number> = {};
    for (const [model, until] of Object.entries(modelCooldowns)) {
      if (until > now) pruned[model] = until;
    }
    fs.writeFileSync(
      COOLDOWN_FILE,
      JSON.stringify({ keyFingerprint: getApiKeyFingerprint(), models: pruned }),
      'utf8'
    );
  } catch {
    // ignore write failures
  }
}

function isModelCoolingDown(model: string): boolean {
  const until = modelCooldowns[model];
  if (!until) return false;
  if (until <= Date.now()) {
    delete modelCooldowns[model];
    return false;
  }
  return true;
}

function getModelCooldownRemainingMs(model: string): number {
  const until = modelCooldowns[model];
  if (!until) return 0;
  return Math.max(0, until - Date.now());
}

function setModelCooldown(model: string, delayMs: number) {
  modelCooldowns[model] = Date.now() + Math.max(60_000, delayMs);
  saveModelCooldowns();
}

function loadTranslationCache(): Map<string, CachedTranslation> {
  const map = new Map<string, CachedTranslation>();
  try {
    if (!fs.existsSync(I18N_CACHE_FILE)) return map;
    const parsed = JSON.parse(fs.readFileSync(I18N_CACHE_FILE, 'utf8')) as Record<
      string,
      CachedTranslation
    >;
    for (const [k, v] of Object.entries(parsed || {})) {
      if (v && typeof v.translations === 'object' && v.translations !== null) {
        map.set(k, v);
      }
    }
  } catch {
    // ignore corrupt cache file
  }
  return map;
}

function saveTranslationCache(cache: Map<string, CachedTranslation>) {
  try {
    const obj = Object.fromEntries(cache.entries());
    fs.writeFileSync(I18N_CACHE_FILE, JSON.stringify(obj), 'utf8');
  } catch {
    // ignore write failures
  }
}

const translationCache = loadTranslationCache();
const inFlightTranslations = new Map<string, Promise<CachedTranslation>>();

function isRateLimitError(err: unknown): boolean {
  const msg = getErrorText(err);
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('HTTP 429') ||
    /\b429\b/.test(msg) ||
    /rate limit exceeded/i.test(msg)
  );
}

type TextInteractionParams = {
  input: unknown;
  system_instruction?: string;
  generation_config?: Record<string, unknown>;
  response_format?: Record<string, unknown>;
  tools?: Array<Record<string, unknown>>;
  store?: boolean;
};

type TextInteractionResult = {
  output_text?: string;
  steps?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      annotations?: Array<{ type?: string; url?: string; title?: string }>;
    }>;
  }>;
};

async function createTextInteraction(
  params: TextInteractionParams,
  options: { preferLite?: boolean; liteOnly?: boolean; maxAttempts?: number } = {}
): Promise<TextInteractionResult> {
  const hydrogenCoolingDown = isModelCoolingDown(PRIMARY_TEXT_MODEL);
  const candidates =
    options.liteOnly || hydrogenCoolingDown
      ? [LITE_TEXT_MODEL]
      : options.preferLite
        ? [LITE_TEXT_MODEL, PRIMARY_TEXT_MODEL]
        : [PRIMARY_TEXT_MODEL, LITE_TEXT_MODEL];

  let lastErr: unknown;
  let firstTransientErr: unknown = null;
  for (let i = 0; i < candidates.length; i++) {
    const model = candidates[i];

    const payload: Record<string, unknown> = {
      ...params,
      model,
      stream: false,
      store: params.store ?? false,
    };

    // gemini-3.5-flash-lite defaults to minimal thinking; omit thinking_level for compatibility
    if (model === LITE_TEXT_MODEL && params.generation_config) {
      const restConfig = { ...params.generation_config };
      delete restConfig.thinking_level;
      if (Object.keys(restConfig).length > 0) {
        payload.generation_config = restConfig;
      } else {
        delete payload.generation_config;
      }
    }

    try {
      const result = await withRetry(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        () => ai.interactions.create(payload as any, { maxRetries: 0 }),
        options.maxAttempts ?? 3
      );
      return result as unknown as TextInteractionResult;
    } catch (err) {
      lastErr = err;
      const rateLimited = isRateLimitError(err);
      const transient = isTransientError(err);
      if (transient && !firstTransientErr) {
        firstTransientErr = err;
      }
      if (rateLimited && model === PRIMARY_TEXT_MODEL) {
        setModelCooldown(PRIMARY_TEXT_MODEL, parseRetryDelayMs(err));
      }
      if ((rateLimited || transient) && i < candidates.length - 1) {
        console.warn(
          `[AI Fallback] ${model} ${rateLimited ? 'rate-limited' : 'temporarily unavailable'}; switching to ${candidates[i + 1]}`
        );
        continue;
      }
      // Do not hide a primary transient 503 behind a secondary model's daily 429 quota
      if (rateLimited && model === PRIMARY_TEXT_MODEL && firstTransientErr) {
        throw firstTransientErr;
      }
      throw err;
    }
  }
  throw firstTransientErr || lastErr;
}

function sendAiError(
  res: express.Response,
  err: unknown,
  fallbackMessage: string,
  extra?: Record<string, unknown>
) {
  const fullText = getErrorText(err);
  const readable = extractReadableApiError(err);
  if (isAuthError(err)) {
    console.warn('[AI Route Auth]', fallbackMessage, readable.slice(0, 220));
    res.status(403).json({
      error: 'AI service authentication failed. Please try again later.',
      ...extra,
    });
    return;
  }
  if (isRateLimitError(err)) {
    console.warn('[AI Route Quota]', fallbackMessage, readable.slice(0, 220));
    const retryMatch = /retry in ([0-9hms.\s]+)/i.exec(fullText);
    const cleanedWait = retryMatch ? retryMatch[1].trim().replace(/\.+$/, '') : '';
    const waitHint = cleanedWait
      ? ` Please retry in ${cleanedWait}`
      : ' Please try again later';
    res.status(429).json({
      error: `Free-tier AI daily limit has been reached.${waitHint}.`,
      ...extra,
    });
    return;
  }
  if (isTransientError(err)) {
    console.warn('[AI Route Busy]', fallbackMessage, readable.slice(0, 220));
    res.status(503).json({
      error: 'The AI service is temporarily busy. Please try again in a few seconds.',
      ...extra,
    });
    return;
  }
  console.error('[AI Route Error]', fallbackMessage, readable);
  res.status(500).json({ error: `${fallbackMessage}: ${readable.slice(0, 240)}`, ...extra });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  // Serve public/assets (including the attached project PDF brief)
  app.use('/assets', express.static(path.resolve(__dirname, 'public', 'assets')));

  // ---------------------------------------------------------------------------
  // Local Media Upload (keeps Firestore documents small — never base64 blobs)
  // ---------------------------------------------------------------------------
  app.post('/api/media/upload', (req, res) => {
    try {
      const { dataUrl } = req.body as { dataUrl?: string };
      if (!dataUrl || typeof dataUrl !== 'string') {
        res.status(400).json({ error: 'Missing image dataUrl.' });
        return;
      }
      const { base64, mime } = stripDataUrlPrefix(dataUrl);
      const ext = mime ? ALLOWED_IMAGE_MIMES[mime] : undefined;
      if (!ext) {
        res.status(400).json({ error: 'Unsupported image format. Use PNG, JPEG, or WebP.' });
        return;
      }
      const buffer = Buffer.from(base64, 'base64');
      if (buffer.length === 0 || buffer.length > 6 * 1024 * 1024) {
        res.status(400).json({ error: 'Image must be smaller than 6 MB.' });
        return;
      }
      const filename = `${crypto.randomUUID()}.${ext}`;
      fs.writeFileSync(path.join(UPLOAD_DIR, filename), buffer);
      res.json({ url: `/api/media/${filename}` });
    } catch (err) {
      console.error('[Media Upload Error]', err);
      res.status(500).json({ error: 'Failed to save image.' });
    }
  });

  app.get('/api/media/:filename', (req, res) => {
    const filename = req.params.filename;
    if (!/^[a-f0-9-]{36}\.(png|jpg|webp)$/.test(filename)) {
      res.status(400).json({ error: 'Invalid filename.' });
      return;
    }
    const fullPath = path.join(UPLOAD_DIR, filename);
    if (!fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'Image not found.' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(fullPath);
  });

  // ---------------------------------------------------------------------------
  // 1. AI Image Studio Vision Analysis (Bounding box, lighting, background)
  // ---------------------------------------------------------------------------
  app.post('/api/ai/analyze-image', async (req, res) => {
    if (!requireApiKey(res)) return;
    try {
      const { imageDataUrl, language = 'English' } = req.body as {
        imageDataUrl?: string;
        language?: string;
      };
      if (!imageDataUrl) {
        res.status(400).json({ error: 'Please provide an image to analyze.' });
        return;
      }
      const { base64, mime } = stripDataUrlPrefix(imageDataUrl);
      const safeMime = mime && ALLOWED_IMAGE_MIMES[mime] ? mime : 'image/jpeg';

      const interaction = await createTextInteraction(
        {
          system_instruction: `You are an e-commerce studio photo analyst for handmade artisan crafts. Inspect the photo and return exact normalized bounding box coordinates (0 to 1000) tightly framing the main handcrafted product, the dominant outer background hex color, subtle lighting correction multipliers to achieve clean commercial white-background quality, and two concise practical tips in ${language}.`,
          input: [
            { type: 'image', mime_type: safeMime, data: base64 },
            {
              type: 'text',
              text: 'Analyze this product photo for auto-cropping, background removal threshold (15-85), dominant background hex color, and lighting adjustments (brightness 0.85-1.35, contrast 0.90-1.30, saturate 0.90-1.30, warmth -20 to 20).',
            },
          ],
          generation_config: { thinking_level: 'low' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                box: {
                  type: 'object',
                  properties: {
                    ymin: { type: 'number' },
                    xmin: { type: 'number' },
                    ymax: { type: 'number' },
                    xmax: { type: 'number' },
                  },
                  required: ['ymin', 'xmin', 'ymax', 'xmax'],
                },
                bgColorHex: { type: 'string' },
                adjustments: {
                  type: 'object',
                  properties: {
                    brightness: { type: 'number' },
                    contrast: { type: 'number' },
                    saturate: { type: 'number' },
                    warmth: { type: 'number' },
                  },
                  required: ['brightness', 'contrast', 'saturate', 'warmth'],
                },
                threshold: { type: 'number' },
                subjectLabel: { type: 'string' },
                lightingTip: { type: 'string' },
                cropTip: { type: 'string' },
              },
              required: [
                'box',
                'bgColorHex',
                'adjustments',
                'threshold',
                'subjectLabel',
                'lightingTip',
                'cropTip',
              ],
            },
          },
          store: false,
        },
        { preferLite: true }
      );

      const parsed = JSON.parse(extractJsonText(interaction.output_text));
      res.json(parsed);
    } catch (err) {
      sendAiError(res, err, 'Failed to analyze product photo');
    }
  });

  class AudioInputError extends Error {
    status: number;
    constructor(message: string, status = 400) {
      super(message);
      this.status = status;
    }
  }

  async function transcribeAudioDataUrl(
    audioDataUrl: string,
    promptHint: string
  ): Promise<string> {
    const { base64, mime } = stripDataUrlPrefix(audioDataUrl);
    if (!base64 || !/^[A-Za-z0-9+/=_-]+$/.test(base64)) {
      throw new AudioInputError(
        'Audio recording was empty or unreadable. Please record again or type your reply.'
      );
    }
    const audioBytes = Buffer.from(base64, 'base64');
    if (audioBytes.length < 256) {
      throw new AudioInputError(
        'Recording was too short. Please speak for a couple of seconds and try again.'
      );
    }
    const cleanBase64 = audioBytes.toString('base64');
    let safeMime = normalizeMime(mime, 'audio/webm');
    if (safeMime === 'audio/mp3') safeMime = 'audio/mpeg';
    if (!ALLOWED_AUDIO_MIMES.has(safeMime)) {
      safeMime = 'audio/webm';
    }
    const promptText = `Transcribe this spoken audio accurately in its original spoken language (${promptHint}). Return only the verbatim transcript text.`;
    let transcribeRes: TextInteractionResult;
    try {
      transcribeRes = (await withRetry(() =>
        audioAi.interactions.create(
          {
            model: 'gemini-3.5-transcribe',
            input: [
              { type: 'audio', data: cleanBase64, mime_type: safeMime },
              { type: 'text', text: promptText },
            ],
            store: false,
          },
          { maxRetries: 0 }
        )
      )) as unknown as TextInteractionResult;
    } catch (primaryErr) {
      if (isAuthError(primaryErr)) {
        throw primaryErr;
      }
      try {
        transcribeRes = await createTextInteraction(
          {
            input: [
              { type: 'audio', data: cleanBase64, mime_type: safeMime },
              { type: 'text', text: promptText },
            ],
            store: false,
          },
          { preferLite: true, maxAttempts: 2 }
        );
      } catch (fallbackErr) {
        if (isAuthError(fallbackErr) || isRateLimitError(fallbackErr) || isTransientError(fallbackErr)) {
          throw fallbackErr;
        }
        const errInfo = getErrorText(fallbackErr);
        if (errInfo.includes('HTTP 400') || errInfo.includes('INVALID_ARGUMENT')) {
          throw new AudioInputError(
            'Could not process that audio clip. Please record again clearly or type your reply.',
            400
          );
        }
        throw fallbackErr;
      }
    }
    const text = (transcribeRes.output_text || '').trim();
    if (!text) {
      throw new AudioInputError(
        'Could not hear speech clearly. Please record again or type your reply.'
      );
    }
    return text;
  }

  const CATALOG_JSON_SCHEMA = {
    type: 'object',
    properties: {
      detectedLanguage: { type: 'string' },
      titleEn: { type: 'string' },
      titleHi: { type: 'string' },
      descriptionEn: { type: 'string' },
      descriptionHi: { type: 'string' },
      craftStory: { type: 'string' },
      category: { type: 'string' },
      material: { type: 'string' },
      dimensions: { type: 'string' },
      careInstructions: { type: 'string' },
      hsnCode: { type: 'string' },
      tags: { type: 'array', items: { type: 'string' } },
    },
    required: [
      'detectedLanguage',
      'titleEn',
      'titleHi',
      'descriptionEn',
      'descriptionHi',
      'craftStory',
      'category',
      'material',
      'dimensions',
      'careInstructions',
      'hsnCode',
      'tags',
    ],
  };

  const CATALOG_SYSTEM_PROMPT =
    'You are a senior e-commerce catalog manager for Indian handicrafts (GeM, ONDC, Amazon Karigar, Flipkart Samarth). Given an artisan description in any regional language, translate and produce polished, authentic, SEO-optimized bilingual catalog metadata in BOTH English and Hindi (Devanagari script). Do not invent false certifications. Choose category strictly from: Handloom Textiles & Sarees, Pottery & Ceramics, Brass & Metalwork, Block Print & Embroidery, Woodcraft & Bamboo, Jewelry & Beadwork, Natural Home Decor, Leather & Footwear. Suggest the closest 6-digit Indian HSN code.';

  function normalizeCatalogTags<T extends { tags?: unknown }>(catalog: T): T {
    if (catalog && Array.isArray(catalog.tags)) {
      catalog.tags = catalog.tags.slice(0, 10).map((t: unknown) => String(t).slice(0, 48));
    }
    return catalog;
  }

  // ---------------------------------------------------------------------------
  // 2. Voice-First Multilingual Cataloger (Transcribe + Bilingual EN/HI SEO)
  // ---------------------------------------------------------------------------
  app.post('/api/ai/voice-catalog', async (req, res) => {
    if (!requireApiKey(res)) return;
    let transcript = '';
    try {
      const { audioDataUrl, textNote, spokenLanguage = 'Auto-detect' } = req.body as {
        audioDataUrl?: string;
        textNote?: string;
        spokenLanguage?: string;
      };

      transcript = (textNote || '').trim();

      if (audioDataUrl && !transcript) {
        transcript = await transcribeAudioDataUrl(audioDataUrl, `hint: ${spokenLanguage}`);
      }

      if (!transcript) {
        res.status(400).json({ error: 'Please record a voice note or enter a description.' });
        return;
      }

      const catalogRes = await createTextInteraction({
        system_instruction: CATALOG_SYSTEM_PROMPT,
        input: `Spoken language hint: ${spokenLanguage}\nArtisan description:\n"""${transcript}"""`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: CATALOG_JSON_SCHEMA,
        },
        store: false,
      });

      const parsed = normalizeCatalogTags(JSON.parse(extractJsonText(catalogRes.output_text)));
      parsed.transcript = transcript;
      res.json(parsed);
    } catch (err) {
      if (err instanceof AudioInputError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      sendAiError(
        res,
        err,
        'Failed to process voice catalog',
        transcript ? { transcript } : undefined
      );
    }
  });

  // ---------------------------------------------------------------------------
  // 2b. Guided AI Voice Interview (Ask Preferred Language -> Ask Details -> SEO)
  // ---------------------------------------------------------------------------
  app.post('/api/ai/voice-interview', async (req, res) => {
    if (!requireApiKey(res)) return;
    let userTranscript = '';
    try {
      const {
        phase = 'interview',
        selectedLanguage = '',
        audioDataUrl,
        textReply = '',
        history = [],
        photoHint = '',
        finalize = false,
      } = req.body as {
        phase?: 'detect-language' | 'interview';
        selectedLanguage?: string;
        audioDataUrl?: string;
        textReply?: string;
        history?: Array<{ role: 'assistant' | 'user'; text: string }>;
        photoHint?: string;
        finalize?: boolean;
      };

      userTranscript = (textReply || '').trim();
      if (audioDataUrl && !userTranscript) {
        const hint =
          phase === 'detect-language'
            ? 'the speaker is naming or speaking their preferred language'
            : `hint: ${selectedLanguage || 'Auto-detect'}`;
        userTranscript = await transcribeAudioDataUrl(audioDataUrl, hint);
      }

      if (phase === 'detect-language') {
        if (!userTranscript) {
          res.status(400).json({ error: 'Please say or pick your preferred language.' });
          return;
        }
        const photoLine = photoHint
          ? `The artisan already uploaded a photo detected as "${photoHint}". Briefly acknowledge it naturally if helpful.`
          : '';
        const langRes = await createTextInteraction(
          {
            system_instruction: `You are a warm, patient voice assistant helping Indian artisans list handmade products. The artisan just told you which language they want to use (they may have named it or spoken a sentence in it). Identify the exact language they prefer, its name in native script, a valid BCP-47 TTS locale code (e.g. hi-IN, gu-IN, ta-IN, bn-IN, mr-IN, te-IN, kn-IN, ml-IN, pa-IN, or-IN, ur-IN, as-IN, en-IN), whether it is right-to-left (isRtl), and write greetingAndFirstQuestion STRICTLY in that chosen language and native script: one warm short confirmation sentence + Question 1 asking what handmade product they want to list today and what craft style it is. Keep it short, friendly, simple everyday words, and easy to hear aloud (under 35 words). ${photoLine}`,
            input: `Artisan's language reply: """${userTranscript}"""`,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  language: { type: 'string' },
                  nativeName: { type: 'string' },
                  ttsLocale: { type: 'string' },
                  isRtl: { type: 'boolean' },
                  greetingAndFirstQuestion: { type: 'string' },
                },
                required: [
                  'language',
                  'nativeName',
                  'ttsLocale',
                  'isRtl',
                  'greetingAndFirstQuestion',
                ],
              },
            },
            store: false,
          },
          { preferLite: true }
        );

        const parsed = JSON.parse(extractJsonText(langRes.output_text)) as {
          language: string;
          nativeName: string;
          ttsLocale: string;
          isRtl: boolean;
          greetingAndFirstQuestion: string;
        };

        res.json({
          userTranscript,
          language: parsed.language || 'English',
          nativeName: parsed.nativeName || parsed.language || 'English',
          ttsLocale: parsed.ttsLocale || 'en-IN',
          isRtl: Boolean(parsed.isRtl),
          assistantMessage: parsed.greetingAndFirstQuestion,
          covered: { item: false, material: false, size: false, story: false, care: false },
          questionNumber: 1,
          totalQuestions: 5,
          isComplete: false,
        });
        return;
      }

      // Phase: interview
      const activeLang = (selectedLanguage || 'English').trim();
      const safeHistory = Array.isArray(history) ? history.slice(-14) : [];
      const updatedHistory = userTranscript
        ? [...safeHistory, { role: 'user' as const, text: userTranscript }]
        : safeHistory;

      const userTurns = updatedHistory.filter((m) => m.role === 'user').length;
      if (userTurns === 0) {
        res.status(400).json({ error: 'Please answer the question by voice or text.' });
        return;
      }

      const conversationText = updatedHistory
        .map((m) => `${m.role === 'assistant' ? 'Assistant' : 'Artisan'}: ${m.text}`)
        .join('\n');

      const shouldFinalize = Boolean(finalize) || userTurns >= 5;
      const photoContext = photoHint ? `Uploaded photo hint: ${photoHint}\n` : '';

      const interviewRes = await createTextInteraction(
        {
          system_instruction: shouldFinalize
            ? `You are a warm, respectful voice assistant helping Indian artisans list handmade products. The interview in ${activeLang} is now finishing.
1) Set isComplete to true.
2) Write assistantMessage strictly in ${activeLang} (native script): one warm, short thank-you sentence (under 28 words) saying you have prepared their English and Hindi product listing for review.
3) Mark each of the 5 covered booleans (item, material, size, story, care) based on what the artisan shared.
4) Generate the complete, polished, SEO-optimized bilingual catalog object in BOTH English and Hindi (Devanagari script). Do not invent false certifications. Choose category strictly from: Handloom Textiles & Sarees, Pottery & Ceramics, Brass & Metalwork, Block Print & Embroidery, Woodcraft & Bamboo, Jewelry & Beadwork, Natural Home Decor, Leather & Footwear. Suggest the closest 6-digit Indian HSN code.`
            : `You are a warm, respectful voice assistant interviewing an Indian artisan to gather product details for an online catalog. Speak STRICTLY in ${activeLang} (native script) using simple, everyday, encouraging words suitable for being read aloud.
Track 5 product details:
- item: what the product is and its craft type
- material: raw material, fabric, clay, metal, and colors/dyes
- size: approximate length, width, height, or weight
- story: how it is handmade, village/region, motif, time taken, or best occasion
- care: washing/cleaning care instructions or special packaging/variants

Mark each boolean in "covered" accurately based on the conversation so far (skip anything the artisan already answered).
If ALL 5 details are already covered (or 4+ are covered and the artisan said nothing else to add), set isComplete to true, write a short warm thank-you in ${activeLang}, and fill every field of "catalog" (both English and Hindi Devanagari SEO listing).
Otherwise, set isComplete to false, omit "catalog", and ask ONE short, friendly question in ${activeLang} (max 2 short sentences, under 32 words) briefly acknowledging what they just said and asking for the single most important missing detail.`,
          input: `${photoContext}Selected language: ${activeLang}\nUser answers so far: ${userTurns} of 5 max\nConversation:\n${conversationText}`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                assistantMessage: { type: 'string' },
                isComplete: { type: 'boolean' },
                covered: {
                  type: 'object',
                  properties: {
                    item: { type: 'boolean' },
                    material: { type: 'boolean' },
                    size: { type: 'boolean' },
                    story: { type: 'boolean' },
                    care: { type: 'boolean' },
                  },
                  required: ['item', 'material', 'size', 'story', 'care'],
                },
                catalog: CATALOG_JSON_SCHEMA,
              },
              required: shouldFinalize
                ? ['assistantMessage', 'isComplete', 'covered', 'catalog']
                : ['assistantMessage', 'isComplete', 'covered'],
            },
          },
          store: false,
        },
        { preferLite: !shouldFinalize }
      );

      const parsed = JSON.parse(extractJsonText(interviewRes.output_text)) as {
        assistantMessage: string;
        isComplete: boolean;
        covered?: { item: boolean; material: boolean; size: boolean; story: boolean; care: boolean };
        catalog?: Record<string, unknown>;
      };

      const isComplete = Boolean(parsed.isComplete || shouldFinalize);
      let catalog = parsed.catalog;

      // Guarantee a full bilingual catalog when the interview finishes
      if (isComplete && (!catalog || !catalog.titleEn)) {
        const fallbackCatalogRes = await createTextInteraction({
          system_instruction: CATALOG_SYSTEM_PROMPT,
          input: `Selected language: ${activeLang}\nFull artisan interview:\n"""${conversationText}"""`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: CATALOG_JSON_SCHEMA,
          },
          store: false,
        });
        catalog = JSON.parse(extractJsonText(fallbackCatalogRes.output_text));
      }

      if (catalog) {
        catalog = normalizeCatalogTags(catalog);
      }

      const covered = parsed.covered || {
        item: true,
        material: false,
        size: false,
        story: false,
        care: false,
      };
      const coveredCount = Object.values(covered).filter(Boolean).length;
      const questionNumber = isComplete ? 5 : Math.min(5, Math.max(userTurns + 1, coveredCount + 1));

      res.json({
        userTranscript,
        assistantMessage: parsed.assistantMessage,
        covered,
        questionNumber,
        totalQuestions: 5,
        isComplete,
        ...(catalog ? { catalog } : {}),
      });
    } catch (err) {
      if (err instanceof AudioInputError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      sendAiError(
        res,
        err,
        'Failed to continue voice interview',
        userTranscript ? { userTranscript } : undefined
      );
    }
  });

  // ---------------------------------------------------------------------------
  // 3. Smart Dynamic Pricing Assistant (Multimodal optional + INR breakdown)
  // ---------------------------------------------------------------------------
  app.post('/api/ai/pricing', async (req, res) => {
    if (!requireApiKey(res)) return;
    try {
      const {
        title = '',
        category = 'Handloom Textiles & Sarees',
        description = '',
        material = '',
        rawMaterialCost = 0,
        laborCost = 0,
        packagingCost = 0,
        moq = 10,
        qualityTier = 'Fine Craft',
        originState = 'India',
        language = 'English',
        imageDataUrl,
      } = req.body as Record<string, unknown>;

      const totalUnitCost =
        Math.max(0, Number(rawMaterialCost) || 0) +
        Math.max(0, Number(laborCost) || 0) +
        Math.max(0, Number(packagingCost) || 0);

      const promptText = `Compute a fair, realistic, competitive Indian Rupee (INR) pricing strategy for this handmade artisan product so the artisan earns a dignified profit after marketplace fees:
- Product: ${String(title)}
- Category: ${String(category)}
- Material: ${String(material)}
- Origin: ${String(originState)}
- Quality Tier: ${String(qualityTier)}
- Description: ${String(description).slice(0, 600)}
- Raw Material Cost: ₹${Number(rawMaterialCost) || 0}
- Artisan Labor Cost: ₹${Number(laborCost) || 0}
- Packaging & Domestic Prep: ₹${Number(packagingCost) || 0}
- Total Base Unit Cost: ₹${totalUnitCost}
- Wholesale MOQ: ${Number(moq) || 10} units

Write the reasoning and valueTips clearly in ${String(language)}. Return platformComparison for exactly 4 channels: Direct / WhatsApp, ONDC / Shared Storefront, GeM (B2B Govt), and Amazon / Flipkart. Ensure wholesaleRecommended >= totalUnitCost * 1.25 when totalUnitCost > 0 and retailRecommended > wholesaleRecommended.`;

      const inputBlocks: Array<Record<string, unknown>> = [];
      if (typeof imageDataUrl === 'string' && imageDataUrl.startsWith('data:image/')) {
        const { base64, mime } = stripDataUrlPrefix(imageDataUrl);
        if (mime && ALLOWED_IMAGE_MIMES[mime]) {
          inputBlocks.push({ type: 'image', mime_type: mime, data: base64 });
        }
      }
      inputBlocks.push({ type: 'text', text: promptText });

      const interaction = await createTextInteraction({
        system_instruction:
          'You are a fair-trade handicraft pricing economist advising Indian artisans. Return realistic, whole-rupee prices and practical guidance.',
        input: inputBlocks.length === 1 ? promptText : inputBlocks,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                totalUnitCost: { type: 'number' },
                retailMin: { type: 'number' },
                retailRecommended: { type: 'number' },
                retailMax: { type: 'number' },
                wholesaleMin: { type: 'number' },
                wholesaleRecommended: { type: 'number' },
                wholesaleMax: { type: 'number' },
                gemBenchmark: { type: 'number' },
                expectedRetailMarginPct: { type: 'number' },
                expectedWholesaleMarginPct: { type: 'number' },
                reasoning: { type: 'string' },
                platformComparison: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      platform: { type: 'string' },
                      estimatedFeePct: { type: 'number' },
                      suggestedPrice: { type: 'number' },
                      netPayout: { type: 'number' },
                    },
                    required: ['platform', 'estimatedFeePct', 'suggestedPrice', 'netPayout'],
                  },
                },
                valueTips: { type: 'array', items: { type: 'string' } },
              },
              required: [
                'totalUnitCost',
                'retailMin',
                'retailRecommended',
                'retailMax',
                'wholesaleMin',
                'wholesaleRecommended',
                'wholesaleMax',
                'gemBenchmark',
                'expectedRetailMarginPct',
                'expectedWholesaleMarginPct',
                'reasoning',
                'platformComparison',
                'valueTips',
              ],
            },
          },
          store: false,
      });

      const parsed = JSON.parse(extractJsonText(interaction.output_text));
      parsed.totalUnitCost = totalUnitCost;
      res.json(parsed);
    } catch (err) {
      sendAiError(res, err, 'Failed to calculate smart pricing');
    }
  });

  // ---------------------------------------------------------------------------
  // 3b. Live Category-Wise YouTube Shorts & Videos (No AI quota required)
  // ---------------------------------------------------------------------------
  const socialTrendsCache = new Map<
    string,
    {
      expiresAt: number;
      payload: {
        category: string;
        region: string;
        socialVideos: Array<{
          platform: 'youtube_shorts' | 'youtube_video';
          title: string;
          url: string;
          embedId: string;
          thumbnailUrl: string;
          channelOrHandle?: string;
          viewsText?: string;
          publishedText?: string;
        }>;
        socialSearchLinks: {
          shortsUrl: string;
          reelsUrl: string;
          youtubeUrl: string;
          hashtag: string;
        };
      };
    }
  >();

  async function fetchYouTubeSearchItems(
    query: string,
    extraParams = ''
  ): Promise<
    Array<{
      platform: 'youtube_shorts' | 'youtube_video';
      title: string;
      url: string;
      embedId: string;
      thumbnailUrl: string;
      channelOrHandle?: string;
      viewsText?: string;
      publishedText?: string;
    }>
  > {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const target = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=en&gl=IN${extraParams}`;
      const resp = await fetch(target, {
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          'Accept-Language': 'en-IN,en;q=0.9',
        },
      });
      if (!resp.ok) return [];
      const html = await resp.text();
      const match = html.match(/var ytInitialData = (\{.*?\});<\/script>/s);
      if (!match) return [];
      const data = JSON.parse(match[1]) as unknown;

      const results: Array<{
        platform: 'youtube_shorts' | 'youtube_video';
        title: string;
        url: string;
        embedId: string;
        thumbnailUrl: string;
        channelOrHandle?: string;
        viewsText?: string;
        publishedText?: string;
      }> = [];
      const seen = new Set<string>();

      const walk = (node: unknown) => {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) {
          for (const item of node) walk(item);
          return;
        }
        const rec = node as Record<string, unknown>;

        if (rec.shortsLockupViewModel && typeof rec.shortsLockupViewModel === 'object') {
          const s = rec.shortsLockupViewModel as {
            onTap?: { innertubeCommand?: { reelWatchEndpoint?: { videoId?: string } } };
            overlayMetadata?: {
              primaryText?: { content?: string };
              secondRow?: { metadataParts?: Array<{ text?: { content?: string } }> };
            };
            accessibilityText?: string;
          };
          const id = s.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId || '';
          if (/^[A-Za-z0-9_-]{11}$/.test(id) && !seen.has(id)) {
            seen.add(id);
            const title = (s.overlayMetadata?.primaryText?.content || s.accessibilityText || '').trim();
            const metaLine = (
              s.overlayMetadata?.secondRow?.metadataParts?.[0]?.text?.content || ''
            ).trim();
            const [viewsPart, publishedPart] = metaLine.split('·').map((p) => p.trim());
            results.push({
              platform: 'youtube_shorts',
              title: title || 'YouTube Short',
              url: `https://www.youtube.com/shorts/${id}`,
              embedId: id,
              thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
              viewsText: viewsPart || undefined,
              publishedText: publishedPart || undefined,
            });
          }
          return;
        }

        if (rec.reelItemRenderer && typeof rec.reelItemRenderer === 'object') {
          const r = rec.reelItemRenderer as {
            videoId?: string;
            headline?: { simpleText?: string };
            viewCountText?: { simpleText?: string };
          };
          const id = r.videoId || '';
          if (/^[A-Za-z0-9_-]{11}$/.test(id) && !seen.has(id)) {
            seen.add(id);
            results.push({
              platform: 'youtube_shorts',
              title: (r.headline?.simpleText || 'YouTube Short').trim(),
              url: `https://www.youtube.com/shorts/${id}`,
              embedId: id,
              thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
              viewsText: r.viewCountText?.simpleText?.trim() || undefined,
            });
          }
          return;
        }

        if (rec.videoRenderer && typeof rec.videoRenderer === 'object') {
          const v = rec.videoRenderer as {
            videoId?: string;
            title?: { runs?: Array<{ text?: string }> };
            ownerText?: { runs?: Array<{ text?: string }> };
            shortViewCountText?: { simpleText?: string };
            viewCountText?: { simpleText?: string };
            publishedTimeText?: { simpleText?: string };
            navigationEndpoint?: { commandMetadata?: { webCommandMetadata?: { url?: string } } };
          };
          const id = v.videoId || '';
          if (/^[A-Za-z0-9_-]{11}$/.test(id) && !seen.has(id)) {
            seen.add(id);
            const navUrl = v.navigationEndpoint?.commandMetadata?.webCommandMetadata?.url || '';
            const title = (v.title?.runs?.map((r) => r.text || '').join('') || '').trim();
            const isShort = navUrl.includes('/shorts/') || /\b#?shorts?\b/i.test(title);
            const rawViews = (
              v.shortViewCountText?.simpleText ||
              v.viewCountText?.simpleText ||
              ''
            ).trim();
            results.push({
              platform: isShort ? 'youtube_shorts' : 'youtube_video',
              title: title || (isShort ? 'YouTube Short' : 'YouTube Video'),
              url: isShort
                ? `https://www.youtube.com/shorts/${id}`
                : `https://www.youtube.com/watch?v=${id}`,
              embedId: id,
              thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
              channelOrHandle: v.ownerText?.runs?.[0]?.text?.trim() || undefined,
              viewsText: rawViews ? (rawViews.toLowerCase().includes('view') ? rawViews : `${rawViews} views`) : undefined,
              publishedText: v.publishedTimeText?.simpleText?.trim() || undefined,
            });
          }
          return;
        }

        for (const key of Object.keys(rec)) {
          walk(rec[key]);
        }
      };

      walk(data);
      return results;
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  app.get('/api/social-trends', async (req, res) => {
    try {
      const cleanCategory = String(req.query.category || 'Handloom Textiles & Sarees')
        .trim()
        .slice(0, 120);
      const cleanRegion = String(req.query.region || 'India').trim().slice(0, 60);
      const cacheKey = `${cleanCategory.toLowerCase()}::${cleanRegion.toLowerCase()}`;

      const cached = socialTrendsCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        res.json(cached.payload);
        return;
      }

      const hashtag =
        cleanCategory
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '')
          .slice(0, 28) || 'handmadecrafts';

      const socialSearchLinks = {
        shortsUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${cleanCategory} handmade ${cleanRegion} shorts`)}`,
        reelsUrl: `https://www.instagram.com/explore/tags/${hashtag}/`,
        youtubeUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(`trending handmade ${cleanCategory} ${cleanRegion}`)}`,
        hashtag,
      };

      const [shortsList, videosList] = await Promise.all([
        fetchYouTubeSearchItems(`${cleanCategory} handmade ${cleanRegion} shorts`),
        fetchYouTubeSearchItems(`handmade ${cleanCategory} making process ${cleanRegion}`, '&sp=EgIYAw%3D%3D'),
      ]);

      // Fallback for regular videos if the >4 min filter returned too few items
      const fallbackVideos =
        videosList.filter((v) => v.platform === 'youtube_video').length < 3
          ? await fetchYouTubeSearchItems(`handmade ${cleanCategory} ${cleanRegion} artisans`, '&sp=EgIYAg%3D%3D')
          : [];

      const merged = new Map<
        string,
        {
          platform: 'youtube_shorts' | 'youtube_video';
          title: string;
          url: string;
          embedId: string;
          thumbnailUrl: string;
          channelOrHandle?: string;
          viewsText?: string;
          publishedText?: string;
        }
      >();

      const pickedShorts = [...shortsList, ...videosList, ...fallbackVideos]
        .filter((v) => v.platform === 'youtube_shorts')
        .slice(0, 8);
      for (const s of pickedShorts) merged.set(s.embedId, s);

      const pickedVideos = [...videosList, ...fallbackVideos, ...shortsList]
        .filter((v) => v.platform === 'youtube_video' && !merged.has(v.embedId))
        .slice(0, 6);
      for (const v of pickedVideos) merged.set(v.embedId, v);

      const payload = {
        category: cleanCategory,
        region: cleanRegion,
        socialVideos: Array.from(merged.values()),
        socialSearchLinks,
      };

      socialTrendsCache.set(cacheKey, {
        expiresAt: Date.now() + 10 * 60 * 1000,
        payload,
      });

      res.json(payload);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Could not fetch live YouTube trends.',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // 4. AI Category Trend Analyzer (Grounded with Google Search + Shorts/Reels!)
  // ---------------------------------------------------------------------------
  app.post('/api/ai/trends', async (req, res) => {
    if (!requireApiKey(res)) return;
    try {
      const { category = 'Handloom Textiles & Sarees', region = 'India', language = 'English' } =
        req.body as { category?: string; region?: string; language?: string };

      const cleanCategory = String(category || 'Handloom Textiles & Sarees').trim().slice(0, 120);
      const cleanRegion = String(region || 'India').trim().slice(0, 60);

      const hashtag = cleanCategory
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '')
        .slice(0, 28) || 'handmadecrafts';

      const socialSearchLinks = {
        shortsUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${cleanCategory} handmade ${cleanRegion} shorts`)}`,
        reelsUrl: `https://www.instagram.com/explore/tags/${hashtag}/`,
        youtubeUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(`trending handmade ${cleanCategory} ${cleanRegion}`)}`,
        hashtag,
      };

      const extractCitations = (interaction: TextInteractionResult) => {
        const map = new Map<string, { url: string; title: string }>();
        for (const step of interaction.steps ?? []) {
          if (step.type === 'model_output') {
            for (const block of step.content ?? []) {
              if (block.type === 'text') {
                for (const ann of block.annotations ?? []) {
                  if (ann.type === 'url_citation' && ann.url && !map.has(ann.url)) {
                    map.set(ann.url, {
                      url: ann.url,
                      title: ann.title || ann.url,
                    });
                  }
                }
              }
            }
          }
        }
        return map;
      };

      const resolveGroundingRedirect = async (rawUrl: string): Promise<string> => {
        if (!rawUrl.startsWith('https://vertexaisearch.cloud.google.com/grounding-api-redirect/')) {
          return rawUrl;
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        try {
          const resp = await fetch(rawUrl, {
            method: 'GET',
            redirect: 'manual',
            signal: controller.signal,
            headers: { 'User-Agent': 'aistudio-build' },
          });
          const loc = resp.headers.get('location');
          if (loc && /^https:\/\//i.test(loc)) {
            return loc;
          }
        } catch {
          // keep original grounded redirect URL if lookup times out
        } finally {
          clearTimeout(timer);
        }
        return rawUrl;
      };

      type SocialPlatform = 'youtube_shorts' | 'instagram_reel' | 'youtube_video';
      const classifySocialUrl = (
        resolvedUrl: string,
        originalUrl: string,
        rawTitle: string
      ): {
        platform: SocialPlatform;
        title: string;
        url: string;
        embedId?: string;
        thumbnailUrl?: string;
      } | null => {
        let parsed: URL | null = null;
        try {
          parsed = new URL(resolvedUrl);
        } catch {
          parsed = null;
        }
        const host = (parsed?.hostname || '').toLowerCase();
        const pathname = parsed?.pathname || '';
        const cleanTitle = (rawTitle || '')
          .replace(/\s*[-|–]\s*(YouTube|Instagram)\s*$/i, '')
          .trim() || rawTitle;

        const isYouTubeHost =
          host === 'youtube.com' ||
          host === 'www.youtube.com' ||
          host === 'm.youtube.com' ||
          host === 'youtu.be';

        if (isYouTubeHost) {
          const shortsMatch = pathname.match(/^\/shorts\/([A-Za-z0-9_-]{11})/);
          if (shortsMatch) {
            const id = shortsMatch[1];
            return {
              platform: 'youtube_shorts',
              title: cleanTitle,
              url: `https://www.youtube.com/shorts/${id}`,
              embedId: id,
              thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
            };
          }
          const shortHostMatch = host === 'youtu.be' ? pathname.match(/^\/([A-Za-z0-9_-]{11})/) : null;
          const vParam = parsed?.searchParams.get('v') || '';
          const embedMatch = pathname.match(/^\/embed\/([A-Za-z0-9_-]{11})/);
          const videoId =
            (shortHostMatch && shortHostMatch[1]) ||
            (/^[A-Za-z0-9_-]{11}$/.test(vParam) ? vParam : '') ||
            (embedMatch && embedMatch[1]) ||
            '';
          if (videoId) {
            const looksLikeShort = /\b#?shorts?\b/i.test(rawTitle);
            return {
              platform: looksLikeShort ? 'youtube_shorts' : 'youtube_video',
              title: cleanTitle,
              url: looksLikeShort
                ? `https://www.youtube.com/shorts/${videoId}`
                : `https://www.youtube.com/watch?v=${videoId}`,
              embedId: videoId,
              thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            };
          }
          return null;
        }

        if (host === 'instagram.com' || host === 'www.instagram.com') {
          const reelMatch = pathname.match(/^\/(reel|reels|p)\/([A-Za-z0-9_-]{5,})/);
          if (reelMatch) {
            const kind = reelMatch[1] === 'p' ? 'p' : 'reel';
            const code = reelMatch[2];
            return {
              platform: 'instagram_reel',
              title: cleanTitle,
              url: `https://www.instagram.com/${kind}/${code}/`,
              embedId: kind === 'reel' ? code : undefined,
            };
          }
          return null;
        }

        // Fallback if Google Search returned a grounding redirect that didn't expose Location
        if (originalUrl.includes('vertexaisearch.cloud.google.com')) {
          if (/youtube\.com|shorts/i.test(rawTitle)) {
            return {
              platform: /shorts/i.test(rawTitle) ? 'youtube_shorts' : 'youtube_video',
              title: cleanTitle,
              url: originalUrl,
            };
          }
          if (/instagram|reel/i.test(rawTitle)) {
            return {
              platform: 'instagram_reel',
              title: cleanTitle,
              url: originalUrl,
            };
          }
        }
        return null;
      };

      // Step 1: Run e-commerce trend search + Shorts/Reels/Video social trend search in parallel
      const [marketResult, socialResult] = await Promise.allSettled([
        createTextInteraction({
          input: `Research current 2026 e-commerce and buyer demand trends for Indian handmade "${cleanCategory}" in ${cleanRegion} (including festive gifting, home decor, ONDC, Amazon Karigar, Flipkart, Myntra, and boutique exports). Identify: top-performing product styles and price bands in INR, trending colors with names, popular motifs/designs, upcoming seasonal demand windows, and practical tips for small artisans.`,
          tools: [{ type: 'google_search' }],
          store: false,
        }),
        createTextInteraction({
          input: `Find popular real YouTube Shorts, Instagram Reels, and YouTube videos showcasing trending Indian handmade "${cleanCategory}" in ${cleanRegion} (site:youtube.com/shorts OR site:youtube.com/watch OR site:instagram.com/reel). Summarize what visual hooks, styling ideas, packing/unboxing formats, and craft stories are going viral on Shorts and Reels right now.`,
          tools: [{ type: 'google_search' }],
          store: false,
        }),
      ]);

      if (marketResult.status === 'rejected') {
        throw marketResult.reason;
      }

      const grounded = marketResult.value;
      const marketCitations = extractCitations(grounded);
      const socialCitations =
        socialResult.status === 'fulfilled'
          ? extractCitations(socialResult.value)
          : new Map<string, { url: string; title: string }>();

      const sourcesMap = new Map<string, { url: string; title: string }>();
      for (const [u, item] of marketCitations) sourcesMap.set(u, item);
      for (const [u, item] of socialCitations) {
        if (!sourcesMap.has(u)) sourcesMap.set(u, item);
      }

      // Resolve social citations (capped to 14 to keep latency low) and classify real videos
      const candidateCitations = [
        ...Array.from(socialCitations.values()),
        ...Array.from(marketCitations.values()),
      ]
        .filter((c, idx, arr) => arr.findIndex((x) => x.url === c.url) === idx)
        .slice(0, 14);

      const resolvedPairs = await Promise.all(
        candidateCitations.map(async (c) => ({
          originalUrl: c.url,
          title: c.title,
          resolvedUrl: await resolveGroundingRedirect(c.url),
        }))
      );

      const socialVideosMap = new Map<
        string,
        {
          platform: SocialPlatform;
          title: string;
          url: string;
          embedId?: string;
          thumbnailUrl?: string;
        }
      >();
      for (const item of resolvedPairs) {
        const classified = classifySocialUrl(item.resolvedUrl, item.originalUrl, item.title);
        if (classified && !socialVideosMap.has(classified.url)) {
          socialVideosMap.set(classified.url, classified);
        }
      }
      const socialVideos = Array.from(socialVideosMap.values()).slice(0, 12);

      const researchText = [
        grounded.output_text || '',
        socialResult.status === 'fulfilled' && socialResult.value.output_text
          ? `\n\nSOCIAL VIDEO TRENDS (YouTube Shorts & Instagram Reels):\n${socialResult.value.output_text}`
          : '',
      ].join('');

      if (!researchText.trim()) {
        res.status(502).json({ error: 'No trend data returned. Please try again.' });
        return;
      }

      // Step 2: Structure strictly into JSON in the user's chosen language
      const structured = await createTextInteraction(
        {
          system_instruction: `Convert the provided grounded market & social video research into clean JSON in ${language}. Keep every insight faithful to the provided research. Provide accurate hex color codes for trendingColors (5 items), 4 topStyles, 5 popularDesigns, 3 seasonalWindows, 4 concise actionTips, a concise socialSummary (2 sentences summarizing what's trending on Shorts/Reels/YouTube), and 3 reelHooks (practical Short/Reel video ideas small artisans can film with a phone).`,
          input: researchText,
          generation_config: { thinking_level: 'low' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                summary: { type: 'string' },
                socialSummary: { type: 'string' },
                reelHooks: { type: 'array', items: { type: 'string' } },
                topStyles: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      name: { type: 'string' },
                      demandLevel: { type: 'string' },
                      whyItSells: { type: 'string' },
                      priceBand: { type: 'string' },
                    },
                    required: ['name', 'demandLevel', 'whyItSells', 'priceBand'],
                  },
                },
                trendingColors: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      name: { type: 'string' },
                      hex: { type: 'string' },
                      usage: { type: 'string' },
                    },
                    required: ['name', 'hex', 'usage'],
                  },
                },
                popularDesigns: { type: 'array', items: { type: 'string' } },
                seasonalWindows: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      season: { type: 'string' },
                      focus: { type: 'string' },
                      timing: { type: 'string' },
                    },
                    required: ['season', 'focus', 'timing'],
                  },
                },
                actionTips: { type: 'array', items: { type: 'string' } },
              },
              required: [
                'summary',
                'topStyles',
                'trendingColors',
                'popularDesigns',
                'seasonalWindows',
                'actionTips',
              ],
            },
          },
          store: false,
        },
        { preferLite: true }
      );

      const parsed = JSON.parse(extractJsonText(structured.output_text));
      parsed.sources = Array.from(sourcesMap.values()).slice(0, 10);
      parsed.socialVideos = socialVideos;
      parsed.socialSearchLinks = socialSearchLinks;
      res.json(parsed);
    } catch (err) {
      sendAiError(res, err, 'Failed to analyze category trends');
    }
  });

  // ---------------------------------------------------------------------------
  // 5. AI Advertisement Banner Designer (Structured Art Direction for Canvas)
  // ---------------------------------------------------------------------------
  app.post('/api/ai/banner-design', async (req, res) => {
    if (!requireApiKey(res)) return;
    try {
      const {
        prompt = '',
        productTitle = '',
        productPrice = '',
        productCategory = '',
        shopName = 'CraftElevate Artisan',
        contactInfo = '',
        aspectRatio = '16:9',
        language = 'English',
      } = req.body as Record<string, string>;

      if (!prompt && !productTitle) {
        res.status(400).json({ error: 'Please describe the banner or choose a product.' });
        return;
      }

      const interaction = await createTextInteraction(
        {
          system_instruction: `You are a refined print and digital advertisement designer for authentic Indian craft brands. Generate concise, punchy, dignified ad copy in ${language} and an accessible high-contrast color palette (WCAG AA >= 4.5:1 between bgColor and textColor, and between accentColor and accentTextColor). Keep headline under 42 characters, subheadline under 90 characters, offerText under 26 characters, ctaText under 22 characters. Pick layout from: editorial-split, centered-frame, diagonal-band, minimal-strip. Pick motif from: ikat-border, mandala-arc, blockprint-dots, jaali-arch, clean. Use valid 6-digit hex codes.`,
          input: `Request: ${prompt}\nProduct: ${productTitle}\nCategory: ${productCategory}\nPrice: ${productPrice}\nShop Name: ${shopName}\nContact: ${contactInfo}\nAspect Ratio: ${aspectRatio}\nTarget Banner Language: ${language}`,
          generation_config: { thinking_level: 'low' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                headline: { type: 'string' },
                subheadline: { type: 'string' },
                offerText: { type: 'string' },
                ctaText: { type: 'string' },
                footerLine: { type: 'string' },
                layout: {
                  type: 'string',
                  enum: ['editorial-split', 'centered-frame', 'diagonal-band', 'minimal-strip'],
                },
                motif: {
                  type: 'string',
                  enum: ['ikat-border', 'mandala-arc', 'blockprint-dots', 'jaali-arch', 'clean'],
                },
                bgColor: { type: 'string' },
                surfaceColor: { type: 'string' },
                textColor: { type: 'string' },
                accentColor: { type: 'string' },
                accentTextColor: { type: 'string' },
                rationale: { type: 'string' },
              },
              required: [
                'title',
                'headline',
                'subheadline',
                'offerText',
                'ctaText',
                'footerLine',
                'layout',
                'motif',
                'bgColor',
                'surfaceColor',
                'textColor',
                'accentColor',
                'accentTextColor',
                'rationale',
              ],
            },
          },
          store: false,
        },
        { preferLite: true }
      );

      const parsed = JSON.parse(extractJsonText(interaction.output_text));
      res.json(parsed);
    } catch (err) {
      sendAiError(res, err, 'Failed to design advertisement banner');
    }
  });

  // ---------------------------------------------------------------------------
  // 6. Low-Cost Marketing Coach (Also detects ad banner creation requests!)
  // ---------------------------------------------------------------------------
  app.post('/api/ai/marketing-coach', async (req, res) => {
    if (!requireApiKey(res)) return;
    try {
      const {
        message = '',
        productContext = '',
        budgetInr = 300,
        language = 'English',
        history = [],
      } = req.body as {
        message?: string;
        productContext?: string;
        budgetInr?: number;
        language?: string;
        history?: Array<{ role: string; text: string }>;
      };

      if (!message.trim()) {
        res.status(400).json({ error: 'Please ask a marketing question.' });
        return;
      }

      const historyText = history
        .slice(-6)
        .map((h) => `${h.role === 'user' ? 'Artisan' : 'Coach'}: ${h.text}`)
        .join('\n');

      const interaction = await createTextInteraction({
          system_instruction: `You are a practical, warm, plain-language low-cost marketing mentor for rural and small-town Indian artisans and weavers. Respond strictly in ${language}. Keep advice realistic for very small budgets (often ₹0 to ₹${Number(budgetInr) || 300}), focusing on WhatsApp Business, organic phone Reels, past mela contacts, local boutiques, corporate gifting, ONDC, and GeM. Avoid jargon. If the artisan asks you to make, design, or create an advertisement banner, poster, or flyer, set createBanner to true and write a crisp bannerPrompt capturing their request.`,
          input: `${historyText ? `Recent conversation:\n${historyText}\n\n` : ''}${productContext ? `Selected product: ${productContext}\n` : ''}Available budget: ₹${Number(budgetInr) || 0}\nArtisan asks: ${message}`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                reply: { type: 'string' },
                actionSteps: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      step: { type: 'string' },
                      estimatedCostInr: { type: 'string' },
                      channel: { type: 'string' },
                    },
                    required: ['step', 'estimatedCostInr', 'channel'],
                  },
                },
                createBanner: { type: 'boolean' },
                bannerPrompt: { type: 'string' },
              },
              required: ['reply', 'actionSteps', 'createBanner', 'bannerPrompt'],
            },
          },
          store: false,
      });

      const parsed = JSON.parse(extractJsonText(interaction.output_text));
      res.json(parsed);
    } catch (err) {
      sendAiError(res, err, 'Failed to get marketing guidance');
    }
  });

  // ---------------------------------------------------------------------------
  // 7. Full Website Any-Language UI Translator
  // ---------------------------------------------------------------------------
  app.post('/api/ai/translate-ui', async (req, res) => {
    if (!requireApiKey(res)) return;
    try {
      const { targetLanguage, strings } = req.body as {
        targetLanguage?: string;
        strings?: Record<string, string>;
      };
      if (!targetLanguage || !strings || typeof strings !== 'object') {
        res.status(400).json({ error: 'Missing targetLanguage or strings map.' });
        return;
      }
      const entries = Object.entries(strings).slice(0, 300);
      const compactMap = Object.fromEntries(entries);

      const keyHash = crypto
        .createHash('sha1')
        .update(Object.keys(compactMap).sort().join('|'))
        .digest('hex')
        .slice(0, 12);
      const cacheKey = `${targetLanguage.trim().toLowerCase()}::${entries.length}::${keyHash}`;
      const cached = translationCache.get(cacheKey);
      if (cached) {
        res.json(cached);
        return;
      }

      const existing = inFlightTranslations.get(cacheKey);
      if (existing) {
        res.json(await existing);
        return;
      }

      const runTranslation = async (): Promise<CachedTranslation> => {
        const CHUNK_SIZE = 80;
        const chunks: Array<Array<[string, string]>> = [];
        for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
          chunks.push(entries.slice(i, i + CHUNK_SIZE));
        }

        const translateChunk = async (chunkEntries: Array<[string, string]>) => {
          const chunkMap = Object.fromEntries(chunkEntries);
          const inputItems = chunkEntries.map(([k, v]) => ({ k, v }));
          const interaction = await createTextInteraction(
            {
              system_instruction:
                'You are a careful UI translator for a low-literacy-friendly artisan commerce web app. Translate every item.v into natural, simple, everyday language matching targetLanguage, keeping every item.k completely unchanged. Keep navigation/button labels very short (1-3 words where possible). Never rename proper brand/portal names: CraftElevate, ONDC, GeM, Amazon, Flipkart, WhatsApp, Google. Preserve any {placeholder} tokens unchanged.',
              input: `targetLanguage: ${targetLanguage}\nitems:\n${JSON.stringify(inputItems)}`,
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema: {
                  type: 'object',
                  properties: {
                    languageName: { type: 'string' },
                    isRtl: { type: 'boolean' },
                    items: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          k: { type: 'string' },
                          v: { type: 'string' },
                        },
                        required: ['k', 'v'],
                      },
                    },
                  },
                  required: ['languageName', 'isRtl', 'items'],
                },
              },
              store: false,
            },
            { preferLite: true, liteOnly: true, maxAttempts: 4 }
          );

          const parsed = JSON.parse(extractJsonText(interaction.output_text)) as {
            languageName?: string;
            isRtl?: boolean;
            items?: Array<{ k?: string; v?: string }>;
          };
          const out: Record<string, string> = {};
          for (const item of parsed.items || []) {
            if (item?.k && item.k in chunkMap && typeof item.v === 'string' && item.v.trim()) {
              out[item.k] = item.v;
            }
          }
          return {
            languageName: parsed.languageName,
            isRtl: Boolean(parsed.isRtl),
            translations: out,
          };
        };

        const cleanTranslations: Record<string, string> = {};
        let detectedName = targetLanguage;
        let detectedRtl = false;
        for (let idx = 0; idx < chunks.length; idx++) {
          const r = await translateChunk(chunks[idx]);
          Object.assign(cleanTranslations, r.translations);
          if (idx === 0) {
            if (r.languageName && r.languageName.trim()) {
              detectedName = r.languageName.trim();
            }
            detectedRtl = Boolean(r.isRtl);
          }
        }

        if (Object.keys(cleanTranslations).length === 0) {
          throw new Error('Translation response was empty. Please try again.');
        }

        const normalized: CachedTranslation = {
          languageName: detectedName,
          isRtl: detectedRtl,
          translations: cleanTranslations,
        };

        if (translationCache.size >= 40) {
          const oldestKey = translationCache.keys().next().value;
          if (oldestKey) translationCache.delete(oldestKey);
        }
        translationCache.set(cacheKey, normalized);
        saveTranslationCache(translationCache);
        return normalized;
      };

      const promise = runTranslation();
      inFlightTranslations.set(cacheKey, promise);
      try {
        const result = await promise;
        res.json(result);
      } finally {
        inFlightTranslations.delete(cacheKey);
      }
    } catch (err) {
      sendAiError(res, err, 'Failed to translate website language');
    }
  });

  // ---------------------------------------------------------------------------
  // 8. Accessible Read-Aloud TTS (free-tier Gemini TTS + persistent cache + cooldown)
  // ---------------------------------------------------------------------------
  const ttsMemCache = new Map<string, CachedTtsPayload>();
  const inFlightTts = new Map<string, Promise<TtsRouteResult>>();

  const loadTtsDiskIndex = (): Record<string, TtsCacheMeta> => {
    try {
      if (!fs.existsSync(TTS_CACHE_INDEX_FILE)) return {};
      const parsed = JSON.parse(fs.readFileSync(TTS_CACHE_INDEX_FILE, 'utf8')) as Record<
        string,
        TtsCacheMeta
      >;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  };

  const ttsDiskIndex: Record<string, TtsCacheMeta> = loadTtsDiskIndex();

  const saveTtsDiskIndex = () => {
    try {
      fs.mkdirSync(TTS_CACHE_DIR, { recursive: true });
      fs.writeFileSync(TTS_CACHE_INDEX_FILE, JSON.stringify(ttsDiskIndex), 'utf8');
    } catch {
      // ignore cache index write failures
    }
  };

  const hashTtsKey = (cacheKey: string) =>
    crypto.createHash('sha256').update(cacheKey).digest('hex').slice(0, 20);

  const readTtsCache = (cacheKey: string): CachedTtsPayload | null => {
    const inMem = ttsMemCache.get(cacheKey);
    if (inMem) return inMem;
    const keyHash = hashTtsKey(cacheKey);
    const meta = ttsDiskIndex[keyHash];
    if (!meta || !meta.file || path.basename(meta.file) !== meta.file) return null;
    try {
      const filePath = path.join(TTS_CACHE_DIR, meta.file);
      if (!fs.existsSync(filePath)) {
        delete ttsDiskIndex[keyHash];
        saveTtsDiskIndex();
        return null;
      }
      const audioBase64 = fs.readFileSync(filePath).toString('base64');
      const payload: CachedTtsPayload = { audioBase64, mimeType: meta.mimeType || 'audio/wav' };
      meta.updatedAt = Date.now();
      if (ttsMemCache.size >= 16) {
        const oldest = ttsMemCache.keys().next().value;
        if (oldest) ttsMemCache.delete(oldest);
      }
      ttsMemCache.set(cacheKey, payload);
      return payload;
    } catch {
      return null;
    }
  };

  const writeTtsCache = (cacheKey: string, payload: CachedTtsPayload) => {
    if (ttsMemCache.size >= 16) {
      const oldest = ttsMemCache.keys().next().value;
      if (oldest) ttsMemCache.delete(oldest);
    }
    ttsMemCache.set(cacheKey, payload);
    try {
      fs.mkdirSync(TTS_CACHE_DIR, { recursive: true });
      const keyHash = hashTtsKey(cacheKey);
      const fileName = `${keyHash}.wav`;
      fs.writeFileSync(path.join(TTS_CACHE_DIR, fileName), Buffer.from(payload.audioBase64, 'base64'));
      ttsDiskIndex[keyHash] = {
        file: fileName,
        mimeType: payload.mimeType || 'audio/wav',
        updatedAt: Date.now(),
      };
      const entries = Object.entries(ttsDiskIndex);
      if (entries.length > MAX_TTS_CACHE_ENTRIES) {
        entries.sort((a, b) => (a[1].updatedAt || 0) - (b[1].updatedAt || 0));
        const toRemove = entries.slice(0, entries.length - MAX_TTS_CACHE_ENTRIES);
        for (const [oldHash, oldMeta] of toRemove) {
          delete ttsDiskIndex[oldHash];
          if (oldMeta?.file && path.basename(oldMeta.file) === oldMeta.file) {
            try {
              fs.unlinkSync(path.join(TTS_CACHE_DIR, oldMeta.file));
            } catch {
              // ignore unlink failures
            }
          }
        }
      }
      saveTtsDiskIndex();
    } catch {
      // ignore disk cache write failures
    }
  };

  const buildTtsQuotaFallback = (): TtsRouteResult => {
    const remaining = TTS_MODELS.map(getModelCooldownRemainingMs).filter((ms) => ms > 0);
    const retryAfterMs = remaining.length > 0 ? Math.min(...remaining) : DEFAULT_COOLDOWN_MS;
    return {
      fallback: 'browser-speech',
      reason: 'quota',
      retryAfterMs,
      message: 'Free-tier Gemini voice daily limit reached. Using your device voice instead.',
    };
  };

  const synthesizeSpeech = async (
    clean: string,
    languageCode: string,
    cacheKey: string,
    cacheable: boolean
  ): Promise<TtsRouteResult> => {
    const candidates = TTS_MODELS.filter((m) => !isModelCoolingDown(m));
    if (candidates.length === 0) {
      return buildTtsQuotaFallback();
    }

    let sawRateLimit = false;
    let sawTransient = false;
    let lastErr: unknown = null;

    const callModel = (model: string, includeLanguage: boolean) =>
      audioAi.interactions.create(
        {
          model,
          input: [
            {
              type: 'text',
              text: clean,
              annotations: [
                {
                  type: 'speech_metadata',
                  style: 'Warm, clear, unhurried, helpful narrator',
                },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [
              includeLanguage && languageCode
                ? { language: languageCode, voice: 'Kore' }
                : { voice: 'Kore' },
            ],
          },
          store: false,
        },
        { maxRetries: 0 }
      );

    for (const model of candidates) {
      try {
        let interaction;
        try {
          interaction = await withRetry(() => callModel(model, true), 2);
        } catch (localeErr) {
          if (isAuthError(localeErr)) throw localeErr;
          const msg = getErrorText(localeErr);
          if (languageCode && (msg.includes('400') || /language|locale|invalid/i.test(msg))) {
            interaction = await withRetry(() => callModel(model, false), 2);
          } else {
            throw localeErr;
          }
        }
        const audio = interaction.output_audio;
        if (!audio?.data) {
          sawTransient = true;
          continue;
        }
        const payload: CachedTtsPayload = {
          audioBase64: audio.data,
          mimeType: audio.mime_type || 'audio/wav',
        };
        if (cacheable) {
          writeTtsCache(cacheKey, payload);
        }
        return payload;
      } catch (err) {
        lastErr = err;
        if (isAuthError(err)) throw err;
        const msg = getErrorText(err);
        if (isRateLimitError(err)) {
          sawRateLimit = true;
          setModelCooldown(model, parseRetryDelayMs(err));
          continue;
        }
        if (
          model !== TTS_LITE_MODEL &&
          (msg.includes('404') || msg.includes('NOT_FOUND'))
        ) {
          setModelCooldown(model, 6 * 3600_000);
          continue;
        }
        if (isTransientError(err)) {
          sawTransient = true;
          continue;
        }
        throw err;
      }
    }

    if (sawTransient) {
      return {
        fallback: 'browser-speech',
        reason: 'busy',
        retryAfterMs: 60_000,
        message: 'Gemini voice is temporarily busy. Using your device voice instead.',
      };
    }
    if (sawRateLimit || TTS_MODELS.every(isModelCoolingDown)) {
      return buildTtsQuotaFallback();
    }
    throw lastErr || new Error('No audio was returned by TTS service.');
  };

  app.post('/api/ai/tts', async (req, res) => {
    if (!requireApiKey(res)) return;
    try {
      const { text, languageCode = 'en-IN' } = req.body as {
        text?: string;
        languageCode?: string;
      };
      const clean = (text || '').trim().slice(0, 800);
      if (!clean) {
        res.status(400).json({ error: 'Missing text to read aloud.' });
        return;
      }

      const normalizedLang = (languageCode || 'en-IN').trim();
      const cacheable = clean.length <= MAX_TTS_CACHE_TEXT_LEN;
      const cacheKey = `${normalizedLang.toLowerCase()}::${clean}`;

      if (cacheable) {
        const cached = readTtsCache(cacheKey);
        if (cached) {
          res.json(cached);
          return;
        }
        const pending = inFlightTts.get(cacheKey);
        if (pending) {
          res.json(await pending);
          return;
        }
      }

      const task = synthesizeSpeech(clean, normalizedLang, cacheKey, cacheable);
      if (cacheable) {
        inFlightTts.set(cacheKey, task);
      }
      try {
        const result = await task;
        res.json(result);
      } finally {
        if (cacheable) {
          inFlightTts.delete(cacheKey);
        }
      }
    } catch (err) {
      sendAiError(res, err, 'Failed to generate speech audio');
    }
  });

  // ---------------------------------------------------------------------------
  // Vite Dev Middleware / Production Static Hosting
  // ---------------------------------------------------------------------------
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CraftElevate server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
