export type AspectRatio = '1:1' | '16:9';

export interface ImageRequest {
  prompt: string;
  negativePrompt?: string;
  aspectRatio?: AspectRatio;
  /** data: URL of the hero's base image, used for consistency when the model supports image input. */
  referenceImage?: string;
}

export interface VideoRequest {
  prompt: string;
  /** Raster data: URL of the hero image (image-to-video). */
  referenceImage?: string;
  /** Called while a long-running video job is polled. */
  onProgress?: (message: string) => void;
}

/** Transport layer for one AI vendor. Higher-level logic (prompts, validation) lives in services/. */
export interface LiveProvider {
  name: 'gemini' | 'openai';
  /** Returns the model's raw JSON text for the given instructions + user input. */
  generateJson(instructions: string, input: string): Promise<string>;
  /** Returns a data: URL image. */
  generateImage(request: ImageRequest): Promise<string>;
  /** Optional Image-to-Video. Returns a playable URL (object URL). Absent → client-side fallback movie. */
  generateVideo?(request: VideoRequest): Promise<string>;
}

/** True for PNG/JPEG/WebP data URLs (SVG mock art can't be sent as a reference image). */
export function isRasterDataUrl(url: string | undefined): url is string {
  return Boolean(url && /^data:image\/(png|jpe?g|webp);base64,/.test(url));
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

/** fetch + JSON + timeout + readable errors (never leaks the API key into messages). */
export async function fetchJson<T>(url: string, init: RequestInit, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<T> {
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
