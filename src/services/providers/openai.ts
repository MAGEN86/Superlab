import { AiError, fetchJson, parseDataUrl, TEXT_TIMEOUT_MS, type ImageRequest, type LiveProvider } from './types';

const BASE = 'https://api.openai.com/v1';

interface ChatResponse {
  choices?: { message?: { content?: string } }[];
}
interface ImageResponse {
  data?: { b64_json?: string; url?: string }[];
}

export interface OpenAiConfig {
  apiKey: string;
  textModel: string;
  imageModel: string;
}

const SIZES = { '1:1': '1024x1024', '16:9': '1536x1024' } as const;

function dataUrlToBlob(dataUrl: string): Blob | null {
  const parsed = parseDataUrl(dataUrl);
  if (!parsed) return null;
  const bytes = Uint8Array.from(atob(parsed.base64), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: parsed.mimeType });
}

/** OpenAI chat (JSON mode) + image generation; uses /images/edits when a reference image is given. */
export function createOpenAiProvider(config: OpenAiConfig): LiveProvider {
  const auth = { Authorization: `Bearer ${config.apiKey}` };

  const toDataUrl = (data: ImageResponse): string => {
    const item = data.data?.[0];
    if (item?.b64_json) return `data:image/png;base64,${item.b64_json}`;
    if (item?.url) return item.url;
    throw new AiError('OpenAI returned no image');
  };

  return {
    name: 'openai',
    canGenerateImages: Boolean(config.imageModel),

    async generateJson(instructions, input) {
      const data = await fetchJson<ChatResponse>(`${BASE}/chat/completions`, {
        method: 'POST',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: config.textModel,
          response_format: { type: 'json_object' },
          temperature: 0.9,
          messages: [
            { role: 'system', content: instructions },
            { role: 'user', content: input },
          ],
        }),
      }, TEXT_TIMEOUT_MS);
      const text = data.choices?.[0]?.message?.content;
      if (!text) throw new AiError('OpenAI returned no text');
      return text;
    },

    async generateImage(request: ImageRequest) {
      const prompt = request.negativePrompt ? `${request.prompt} Avoid: ${request.negativePrompt}.` : request.prompt;
      const size = SIZES[request.aspectRatio ?? '1:1'];
      const reference = request.referenceImage ? dataUrlToBlob(request.referenceImage) : null;

      if (reference) {
        const form = new FormData();
        form.append('model', config.imageModel);
        form.append('prompt', prompt);
        form.append('size', size);
        form.append('image', reference, 'hero.png');
        return toDataUrl(await fetchJson<ImageResponse>(`${BASE}/images/edits`, { method: 'POST', headers: auth, body: form }));
      }

      return toDataUrl(
        await fetchJson<ImageResponse>(`${BASE}/images/generations`, {
          method: 'POST',
          headers: { ...auth, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: config.imageModel, prompt, size, n: 1 }),
        }),
      );
    },
  };
}
