import { AiError, fetchJson, isRasterDataUrl, TEXT_TIMEOUT_MS, parseDataUrl, type ImageRequest, type LiveProvider, type SpeechRequest, type VideoRequest } from './types';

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
  /** Direct mode (local development): the key is in the browser. Leave empty with `proxyUrl`. */
  apiKey: string;
  /** Safe mode (published site): calls go to our own server (/api/lab), which holds the key. */
  proxyUrl?: string;
  /** Signed-in user's session token for the lab server (Google account, approved by the owner). */
  authToken?: string;
  textModel: string;
  /** Backup text model used when the main one is overloaded / unavailable (e.g. a "-lite" model). */
  textFallbackModel?: string;
  /** Empty disables live images (e.g. no billing) → mock illustrations. */
  imageModel: string;
  /** Gemini TTS model ("…-tts"); empty disables AI voice → device voice. */
  ttsModel?: string;
  /** Veo model for Image-to-Video; empty disables live video. */
  videoModel?: string;
  /** Poll interval for Veo long-running jobs (ms). */
  pollMs?: number;
}

const VIDEO_TIMEOUT_MS = 6 * 60_000;

/** `generateContent` endpoint: Google directly, or our safe server. */
export function contentUrl(config: Pick<GeminiConfig, 'proxyUrl'>, model: string): string {
  return config.proxyUrl
    ? `${config.proxyUrl}${config.proxyUrl.includes('?') ? '&' : '?'}model=${encodeURIComponent(model)}&method=generateContent`
    : `${BASE}/${model}:generateContent`;
}

/**
 * Google Gemini (text) + Imagen or Gemini-image models.
 * - `imagen-*` models use :predict (prompt only).
 * - `gemini-*image*` models use :generateContent and accept the hero's reference image.
 */
export function createGeminiProvider(config: GeminiConfig): LiveProvider {
  const headers: Record<string, string> = config.proxyUrl
    ? { 'Content-Type': 'application/json', Authorization: `Bearer ${config.authToken ?? ''}` }
    : { 'Content-Type': 'application/json', 'x-goog-api-key': config.apiKey };

  return {
    name: 'gemini',
    canGenerateImages: Boolean(config.imageModel),

    async generateJson(instructions, input, options = {}) {
      const fast = [config.textModel, config.textFallbackModel];
      const models = (options.quality === 'best' ? fast.reverse() : fast).filter((m): m is string => Boolean(m));
      let lastError: unknown;
      for (const model of [...new Set(models)]) {
        try {
          const data = await fetchJson<GeminiResponse>(contentUrl(config, model), {
            method: 'POST',
            headers,
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: instructions }] },
              contents: [{ role: 'user', parts: [{ text: input }] }],
              generationConfig: {
                responseMimeType: 'application/json',
                temperature: options.temperature ?? 0.9,
                ...(options.thinking ? { thinkingConfig: { thinkingLevel: options.thinking } } : {}),
              },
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
        for (const extra of request.extraReferenceImages ?? []) {
          const more = parseDataUrl(extra);
          if (more) parts.push({ inlineData: { mimeType: more.mimeType, data: more.base64 } });
        }
        const data = await fetchJson<GeminiResponse>(contentUrl(config, config.imageModel), {
          method: 'POST',
          // The lab server keeps a keyed picture, so a repeated request never pays for it twice.
          headers: config.proxyUrl && request.key ? { ...headers, 'X-Picture-Key': request.key } : headers,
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

      if (config.proxyUrl) throw new AiError('Imagen is not available through the safe server');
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

    ...(config.ttsModel ? { generateSpeech: (request: SpeechRequest) => generateGeminiSpeech(config, headers, request) } : {}),
    // Video is not proxied (frozen feature): only in direct mode.
    ...(config.videoModel && !config.proxyUrl ? { generateVideo: (request: VideoRequest) => generateVeoVideo(config, headers, request) } : {}),
  };
}

/** Wraps raw 16-bit mono PCM (audio/L16) in a WAV header so <audio> can play it. */
export function pcmToWav(pcm: Uint8Array, sampleRate: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(44 + pcm.length);
  const view = new DataView(out.buffer);
  const text = (offset: number, value: string) => [...value].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + pcm.length, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, pcm.length, true);
  out.set(pcm, 44);
  return out;
}

/** Gemini TTS. Callers send plain text only – a "Say …:" style prefix is sometimes read aloud in English. */
async function generateGeminiSpeech(config: GeminiConfig, headers: Record<string, string>, request: SpeechRequest): Promise<string> {
  const prompt = request.style ? `${request.style}: ${request.text}` : request.text;
  const data = await fetchJson<GeminiResponse>(
    contentUrl(config, config.ttsModel ?? ''),
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: request.voice } },
            ...(request.languageCode ? { languageCode: request.languageCode } : {}),
          },
        },
      }),
    },
    TEXT_TIMEOUT_MS,
  );
  const audio = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData;
  if (!audio) throw new AiError('Gemini returned no audio');
  const bytes = Uint8Array.from(atob(audio.data), (c) => c.charCodeAt(0));
  const wav = /wav/i.test(audio.mimeType) ? bytes : pcmToWav(bytes, Number(/rate=(\d+)/.exec(audio.mimeType)?.[1] ?? 24000));
  return URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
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
