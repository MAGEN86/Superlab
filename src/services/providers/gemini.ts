import { AiError, fetchJson, isRasterDataUrl, TEXT_TIMEOUT_MS, parseDataUrl, type ImageRequest, type LiveProvider, type VideoRequest } from './types';

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

interface GeminiPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
}
interface GeminiResponse {
  candidates?: { content?: { parts?: GeminiPart[] } }[];
}
interface ImagenResponse {
  predictions?: { bytesBase64Encoded?: string; mimeType?: string }[];
}

interface VeoOperation {
  name?: string;
  done?: boolean;
  error?: { message?: string };
  response?: { generateVideoResponse?: { generatedSamples?: { video?: { uri?: string } }[] } };
}

export interface GeminiConfig {
  apiKey: string;
  textModel: string;
  /** Backup text model used when the main one is overloaded / unavailable (e.g. a "-lite" model). */
  textFallbackModel?: string;
  /** Empty disables live images (e.g. no billing) → mock illustrations. */
  imageModel: string;
  /** Veo model for Image-to-Video; empty disables live video. */
  videoModel?: string;
  /** Poll interval for Veo long-running jobs (ms). */
  pollMs?: number;
}

const VIDEO_TIMEOUT_MS = 6 * 60_000;

/**
 * Google Gemini (text) + Imagen or Gemini-image models.
 * - `imagen-*` models use :predict (prompt only).
 * - `gemini-*image*` models use :generateContent and accept the hero's reference image.
 */
export function createGeminiProvider(config: GeminiConfig): LiveProvider {
  const headers = { 'Content-Type': 'application/json', 'x-goog-api-key': config.apiKey };

  return {
    name: 'gemini',
    canGenerateImages: Boolean(config.imageModel),

    async generateJson(instructions, input) {
      const models = [config.textModel, config.textFallbackModel].filter((m): m is string => Boolean(m));
      let lastError: unknown;
      for (const model of [...new Set(models)]) {
        try {
          const data = await fetchJson<GeminiResponse>(`${BASE}/${model}:generateContent`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: instructions }] },
              contents: [{ role: 'user', parts: [{ text: input }] }],
              generationConfig: { responseMimeType: 'application/json', temperature: 0.9 },
            }),
          }, TEXT_TIMEOUT_MS);
          const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
          if (!text) throw new AiError('Gemini returned no text');
          return text;
        } catch (err) {
          lastError = err;
          // Only fall through to the backup model when the main one is busy / gone / slow / rate-limited.
          if (!(err instanceof AiError) || ![404, 408, 429, 500, 502, 503, 504].includes(err.status ?? 0)) throw err;
        }
      }
      throw lastError;
    },

    async generateImage(request: ImageRequest) {
      const prompt = request.negativePrompt ? `${request.prompt} Avoid: ${request.negativePrompt}.` : request.prompt;

      if (config.imageModel.startsWith('gemini')) {
        const parts: GeminiPart[] = [{ text: prompt }];
        const ref = request.referenceImage ? parseDataUrl(request.referenceImage) : null;
        if (ref) parts.push({ inlineData: { mimeType: ref.mimeType, data: ref.base64 } });
        const data = await fetchJson<GeminiResponse>(`${BASE}/${config.imageModel}:generateContent`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            contents: [{ role: 'user', parts }],
            generationConfig: {
              responseModalities: ['IMAGE'],
              imageConfig: { aspectRatio: request.aspectRatio ?? '1:1' },
            },
          }),
        });
        const image = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData;
        if (!image) throw new AiError('Gemini returned no image');
        return `data:${image.mimeType};base64,${image.data}`;
      }

      const data = await fetchJson<ImagenResponse>(`${BASE}/${config.imageModel}:predict`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          instances: [{ prompt }],
          parameters: { sampleCount: 1, aspectRatio: request.aspectRatio ?? '1:1' },
        }),
      });
      const prediction = data.predictions?.[0];
      if (!prediction?.bytesBase64Encoded) throw new AiError('Imagen returned no image');
      return `data:${prediction.mimeType ?? 'image/png'};base64,${prediction.bytesBase64Encoded}`;
    },

    ...(config.videoModel ? { generateVideo: (request: VideoRequest) => generateVeoVideo(config, headers, request) } : {}),
  };
}

/** Veo: start a long-running job, poll until done, then download the MP4 into an object URL. */
async function generateVeoVideo(config: GeminiConfig, headers: Record<string, string>, request: VideoRequest): Promise<string> {
  const ref = isRasterDataUrl(request.referenceImage) ? parseDataUrl(request.referenceImage) : null;
  const start = await fetchJson<VeoOperation>(`${BASE}/${config.videoModel}:predictLongRunning`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      instances: [{ prompt: request.prompt, ...(ref ? { image: { bytesBase64Encoded: ref.base64, mimeType: ref.mimeType } } : {}) }],
      parameters: { aspectRatio: '16:9' },
    }),
  });
  if (!start.name) throw new AiError('Veo did not start a job');

  const deadline = Date.now() + VIDEO_TIMEOUT_MS;
  let op = start;
  while (!op.done) {
    if (Date.now() > deadline) throw new AiError('Veo timed out');
    request.onProgress?.('🎞️ הסרטון עדיין בהכנה...');
    await new Promise((r) => setTimeout(r, config.pollMs ?? 8000));
    op = await fetchJson<VeoOperation>(`https://generativelanguage.googleapis.com/v1beta/${start.name}`, { headers });
  }
  if (op.error) throw new AiError(op.error.message ?? 'Veo failed');
  const uri = op.response?.generateVideoResponse?.generatedSamples?.[0]?.video?.uri;
  if (!uri) throw new AiError('Veo returned no video');

  const res = await fetch(uri, { headers: { 'x-goog-api-key': config.apiKey } });
  if (!res.ok) throw new AiError(`Video download failed (${res.status})`, res.status);
  return URL.createObjectURL(await res.blob());
}
