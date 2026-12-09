import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGeminiProvider, pcmToWav } from './gemini';
import { createOpenAiProvider } from './openai';
import { AiError, RETRY_DELAYS_MS, TEXT_TIMEOUT_MS } from './types';

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

afterEach(() => vi.unstubAllGlobals());

describe('Gemini provider', () => {
  const gemini = (imageModel = 'imagen-4.0-generate-001') =>
    createGeminiProvider({ apiKey: 'secret-key', textModel: 'gemini-test', imageModel });

  it('requests JSON text with the key in a header, not the URL', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ candidates: [{ content: { parts: [{ text: '{"a":1}' }] } }] }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(gemini().generateJson('rules', 'input')).resolves.toBe('{"a":1}');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent');
    expect(url).not.toContain('secret-key');
    expect(init.headers['x-goog-api-key']).toBe('secret-key');
    expect(JSON.parse(init.body).generationConfig.responseMimeType).toBe('application/json');
  });

  it('Imagen: returns a data URL from :predict', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ predictions: [{ bytesBase64Encoded: 'QUJD', mimeType: 'image/png' }] })));
    await expect(gemini().generateImage({ prompt: 'hero', aspectRatio: '16:9' })).resolves.toBe('data:image/png;base64,QUJD');
  });

  it('Gemini image model: sends the reference image inline', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: 'WFla' } }] } }] }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const out = await gemini('gemini-2.5-flash-image').generateImage({ prompt: 'scene', referenceImage: 'data:image/jpeg;base64,UkVG' });
    expect(out).toBe('data:image/png;base64,WFla');
    const parts = JSON.parse(fetchMock.mock.calls[0][1].body).contents[0].parts;
    expect(parts[1].inlineData).toEqual({ mimeType: 'image/jpeg', data: 'UkVG' });
  });

  it('Gemini image model: a second hero picture goes right after the first one', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: 'WFla' } }] } }] }),
    );
    vi.stubGlobal('fetch', fetchMock);
    await gemini('gemini-2.5-flash-image').generateImage({
      prompt: 'two heroes',
      referenceImage: 'data:image/jpeg;base64,T05F',
      extraReferenceImages: ['data:image/png;base64,VFdP'],
    });
    const parts = JSON.parse(fetchMock.mock.calls[0][1].body).contents[0].parts;
    expect(parts.slice(1).map((p: { inlineData: unknown }) => p.inlineData)).toEqual([
      { mimeType: 'image/jpeg', data: 'T05F' },
      { mimeType: 'image/png', data: 'VFdP' },
    ]);
  });

  it('retries a temporarily overloaded model (503) and then succeeds', async () => {
    vi.useFakeTimers();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: 'high demand' }, 503))
      .mockResolvedValueOnce(jsonResponse({ candidates: [{ content: { parts: [{ text: '{"ok":1}' }] } }] }));
    vi.stubGlobal('fetch', fetchMock);
    const pending = gemini().generateJson('r', 'i');
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0]);
    await expect(pending).resolves.toBe('{"ok":1}');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it('falls back to the backup text model when the main one is gone (404)', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: 'no longer available' }, 404))
      .mockResolvedValueOnce(jsonResponse({ candidates: [{ content: { parts: [{ text: '{"lite":1}' }] } }] }));
    vi.stubGlobal('fetch', fetchMock);
    const provider = createGeminiProvider({ apiKey: 'k', textModel: 'main-model', textFallbackModel: 'lite-model', imageModel: '' });
    await expect(provider.generateJson('r', 'i')).resolves.toBe('{"lite":1}');
    expect(fetchMock.mock.calls[1][0]).toContain('/lite-model:generateContent');
    expect(provider.canGenerateImages).toBe(false);
  });

  it('moves on to the backup model when the main one hangs (timeout)', async () => {
    vi.useFakeTimers();
    const hanging = (_url: string, init: RequestInit) =>
      new Promise<Response>((_, reject) =>
        init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))),
      );
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(hanging)
      .mockResolvedValueOnce(jsonResponse({ candidates: [{ content: { parts: [{ text: '{"backup":1}' }] } }] }));
    vi.stubGlobal('fetch', fetchMock);
    const provider = createGeminiProvider({ apiKey: 'k', textModel: 'slow', textFallbackModel: 'fast', imageModel: '' });
    const pending = provider.generateJson('r', 'i');
    await vi.advanceTimersByTimeAsync(TEXT_TIMEOUT_MS);
    await expect(pending).resolves.toBe('{"backup":1}');
    expect(fetchMock.mock.calls[1][0]).toContain('/fast:generateContent');
    vi.useRealTimers();
  });

  it('does not fall back on auth errors', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ error: 'bad key' }, 403));
    vi.stubGlobal('fetch', fetchMock);
    const provider = createGeminiProvider({ apiKey: 'k', textModel: 'main', textFallbackModel: 'lite', imageModel: '' });
    await expect(provider.generateJson('r', 'i')).rejects.toBeInstanceOf(AiError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("quality 'best' asks the stronger model first, with the given temperature (niqqud)", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => jsonResponse({ candidates: [{ content: { parts: [{ text: '{"text":"x"}' }] } }] }));
    vi.stubGlobal('fetch', fetchMock);
    const provider = createGeminiProvider({ apiKey: 'k', textModel: 'fast-lite', textFallbackModel: 'strong', imageModel: '' });
    await provider.generateJson('r', 'i', { quality: 'best', temperature: 0.1, thinking: 'low' });
    expect(fetchMock.mock.calls[0][0]).toContain('/strong:generateContent');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).generationConfig.temperature).toBe(0.1);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'low' });
    // default stays fast-first and creative
    await provider.generateJson('r', 'i');
    expect(fetchMock.mock.calls[1][0]).toContain('/fast-lite:generateContent');
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).generationConfig.temperature).toBe(0.9);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).generationConfig.thinkingConfig).toBeUndefined();
  });

  it('throws AiError on HTTP errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ error: 'bad key' }, 401)));
    await expect(gemini().generateJson('r', 'i')).rejects.toBeInstanceOf(AiError);
  });
});

describe('Gemini TTS', () => {
  const tts = (ttsModel = 'gemini-tts-test') => createGeminiProvider({ apiKey: 'k', textModel: 't', imageModel: '', ttsModel });

  it('is only offered when a TTS model is configured', () => {
    expect(tts('').generateSpeech).toBeUndefined();
    expect(tts().generateSpeech).toBeTypeOf('function');
  });

  it('requests AUDIO with the voice and puts the style before the text', async () => {
    const createObjectURL = vi.fn().mockReturnValue('blob:speech');
    URL.createObjectURL = createObjectURL;
    const fetchMock = vi.fn().mockImplementation(async () =>
      jsonResponse({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/wav', data: btoa('RIFF....WAVE') } }] } }] }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(tts().generateSpeech!({ text: 'שלום', voice: 'Puck', style: 'Say cheerfully' })).resolves.toBe('blob:speech');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('/gemini-tts-test:generateContent');
    const body = JSON.parse(init.body);
    expect(body.contents[0].parts[0].text).toBe('Say cheerfully: שלום');
    expect(body.generationConfig.responseModalities).toEqual(['AUDIO']);
    expect(body.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName).toBe('Puck');
    expect(body.generationConfig.speechConfig.languageCode).toBeUndefined();
    await tts().generateSpeech!({ text: 'שלום', voice: 'Kore', languageCode: 'he-IL' });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).generationConfig.speechConfig.languageCode).toBe('he-IL');
    expect((createObjectURL.mock.calls[0][0] as Blob).type).toBe('audio/wav');
  });

  it('wraps raw PCM in a valid WAV header', () => {
    const wav = pcmToWav(new Uint8Array([1, 2, 3, 4]), 24000);
    const view = new DataView(wav.buffer);
    expect(new TextDecoder().decode(wav.slice(0, 4))).toBe('RIFF');
    expect(new TextDecoder().decode(wav.slice(8, 12))).toBe('WAVE');
    expect(view.getUint32(24, true)).toBe(24000);
    expect(view.getUint32(40, true)).toBe(4);
    expect(wav.length).toBe(48);
  });
});

describe('OpenAI provider', () => {
  const openai = createOpenAiProvider({ apiKey: 'sk-test', textModel: 'gpt-test', imageModel: 'gpt-image-test' });

  it('uses JSON mode and bearer auth', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ choices: [{ message: { content: '{"ok":true}' } }] }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(openai.generateJson('rules', 'input')).resolves.toBe('{"ok":true}');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.openai.com/v1/chat/completions');
    expect(init.headers.Authorization).toBe('Bearer sk-test');
    expect(JSON.parse(init.body).response_format).toEqual({ type: 'json_object' });
  });

  it('generates 16:9 images at a landscape size', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ data: [{ b64_json: 'SU1H' }] }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(openai.generateImage({ prompt: 'scene', aspectRatio: '16:9' })).resolves.toBe('data:image/png;base64,SU1H');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).size).toBe('1536x1024');
  });

  it('uses /images/edits when a reference image is given', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ data: [{ b64_json: 'SU1H' }] }));
    vi.stubGlobal('fetch', fetchMock);
    await openai.generateImage({ prompt: 'scene', referenceImage: 'data:image/png;base64,QUJD' });
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.openai.com/v1/images/edits');
    expect(fetchMock.mock.calls[0][1].body).toBeInstanceOf(FormData);
  });
});

describe('gemini through the lab server (published site)', () => {
  it('calls the lab server with the session token and never sends an API key', async () => {
    const { createGeminiProvider, contentUrl } = await import('./gemini');
    const fetchSpy = vi.fn<typeof fetch>().mockImplementation(
      async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"ok":1}' }] } }] }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchSpy);
    const provider = createGeminiProvider({ apiKey: '', proxyUrl: '/api/lab?action=generate', authToken: 'session-token', textModel: 'text-model', imageModel: '', videoModel: 'veo' });
    await provider.generateJson('instructions', 'input');
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe('/api/lab?action=generate&model=text-model&method=generateContent');
    const headers = init?.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer session-token');
    expect(headers['x-goog-api-key']).toBeUndefined();
    expect(provider.generateVideo).toBeUndefined(); // video is never proxied
    expect(contentUrl({}, 'm')).toBe('https://generativelanguage.googleapis.com/v1beta/models/m:generateContent');
    vi.unstubAllGlobals();
  });
});
