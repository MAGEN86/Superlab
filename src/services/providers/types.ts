import { t } from '../../i18n';
export type AspectRatio = '1:1' | '16:9';

export interface ImageRequest {
  prompt: string;
  negativePrompt?: string;
  aspectRatio?: AspectRatio;
  /** data: URL of the hero's base image, used for consistency when the model supports image input. */
  referenceImage?: string;
  /** More reference pictures after the first one (a second hero in a shared story). Gemini only. */
  extraReferenceImages?: string[];
  /**
   * The picture's own key (a book page "<book job>-<page>", a hero "<job>"). The lab server draws and charges a key only
   * once and keeps the picture, so asking again (the app was closed while it was drawn) returns it for free.
   */
  key?: string;
}

export interface VideoRequest {
  prompt: string;
  /** Raster data: URL of the hero image (image-to-video). */
  referenceImage?: string;
  /** Called while a long-running video job is polled. */
  onProgress?: (message: string) => void;
}

export interface SpeechRequest {
  /** Text to read aloud (Hebrew). */
  text: string;
  /** Prebuilt voice name, e.g. "Kore". */
  voice: string;
  /** English delivery style, e.g. "Say cheerfully, like a playful storyteller for kids". Not read aloud. */
  style?: string;
  /** BCP-47 language of the text, e.g. "he-IL" – keeps the voice on a native accent instead of guessing. */
  languageCode?: string;
}

export interface TextOptions {
  /** 'best' = the stronger (slower) text model first, e.g. for niqqud. Default: the fast model first. */
  quality?: 'fast' | 'best';
  /** Lower = more exact (niqqud); default 0.9 (creative stories). */
  temperature?: number;
  /**
   * 'low' = the model thinks little before answering (Gemini thinkingLevel). For mechanical jobs like niqqud: measured
   * ~3 s a page instead of 7–47 s, the same quality. Default: the model's own thinking.
   */
  thinking?: 'low';
}

/** Transport layer for one AI vendor. Higher-level logic (prompts, validation) lives in services/. */
export interface LiveProvider {
  name: 'gemini' | 'openai';
  /** False when live images are switched off (e.g. no billing) – callers use mock art without trying. */
  canGenerateImages: boolean;
  /** Returns the model's raw JSON text for the given instructions + user input. */
  generateJson(instructions: string, input: string, options?: TextOptions): Promise<string>;
  /** Returns a data: URL image. */
  generateImage(request: ImageRequest): Promise<string>;
  /** Optional AI text-to-speech. Returns a playable object URL (audio/wav). Absent → device voice. */
  generateSpeech?(request: SpeechRequest): Promise<string>;
  /** Optional Image-to-Video. Returns a playable URL (object URL). Absent → client-side fallback movie. */
  generateVideo?(request: VideoRequest): Promise<string>;
}

/** True for PNG/JPEG/WebP data URLs (SVG mock art can't be sent as a reference image). */
export function isRasterDataUrl(url: string | undefined): url is string {
  return Boolean(url && /^data:image\/(png|jpe?g|webp);base64,/.test(url));
}

/** The lab server refused a picture: not enough credits (HTTP 402). Never replaced by a mock picture. */
export const isOutOfCredits = (err: unknown): boolean => err instanceof AiError && err.status === 402;

/** Why an AI picture could not be drawn – picks the message the child sees. */
export type PictureFailReason = 'daily-limit' | 'busy' | 'no-image';

/**
 * A live AI picture failed (after its retries). Thrown instead of handing the child a demo (emoji) drawing.
 * The server gives the credits of a failed picture back, so nothing was paid for it.
 */
export class PictureFailedError extends Error {
  readonly reason: PictureFailReason;
  constructor(reason: PictureFailReason, cause?: unknown) {
    super(`AI picture failed (${reason})`, { cause });
    this.name = 'PictureFailedError';
    this.reason = reason;
  }
}

export function pictureFailReason(err: unknown): PictureFailReason {
  if (err instanceof AiError) {
    if (err.status === 429 && /daily/i.test(err.message)) return 'daily-limit';
    if (/returned no image/i.test(err.message)) return 'no-image';
  }
  return 'busy';
}

/** The message (in the app language) for a picture that could not be drawn (credits are never charged for it). */
export function pictureFailMessage(err: unknown): string {
  const reason = err instanceof PictureFailedError ? err.reason : pictureFailReason(err);
  if (reason === 'daily-limit') return t('picture.dailyLimit');
  if (reason === 'no-image') return t('picture.noImage');
  return t('picture.busy');
}

export class AiError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'AiError';
    this.status = status;
  }
}

const DEFAULT_TIMEOUT_MS = 90_000;
/** Text calls should be quick – a child is waiting. A hang moves on to the backup model. */
export const TEXT_TIMEOUT_MS = 30_000;
/** Temporary server-side errors worth retrying ("model is overloaded" = 503). */
const RETRY_STATUSES = new Set([500, 502, 503, 504]);
export const RETRY_DELAYS_MS = [1200, 3000];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** fetchJson with automatic retries on transient 5xx errors. */
export async function fetchJson<T>(url: string, init: RequestInit, timeoutMs = DEFAULT_TIMEOUT_MS, retryDelays = RETRY_DELAYS_MS): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fetchJsonOnce<T>(url, init, timeoutMs);
    } catch (err) {
      const retryable = err instanceof AiError && RETRY_STATUSES.has(err.status ?? 0);
      if (!retryable || attempt >= retryDelays.length) throw err;
      await sleep(retryDelays[attempt]);
    }
  }
}

/** fetch + JSON + timeout + readable errors (never leaks the API key into messages). */
async function fetchJsonOnce<T>(url: string, init: RequestInit, timeoutMs: number): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new AiError(`AI request failed (${res.status}): ${body.slice(0, 200)}`, res.status);
    }
    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof AiError) throw err;
    if (err instanceof Error && err.name === 'AbortError') throw new AiError('AI request timed out', 408);
    throw new AiError(err instanceof Error ? err.message : 'AI request failed');
  } finally {
    clearTimeout(timer);
  }
}

/** Splits "data:image/png;base64,AAAA" into mime + base64. */
export function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const match = /^data:([^;,]+);base64,(.+)$/.exec(dataUrl);
  return match ? { mimeType: match[1], base64: match[2] } : null;
}
