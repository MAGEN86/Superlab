import { describe, expect, it, vi } from 'vitest';
import { getLiveProvider, getSpeechProvider } from './aiService';
import type { LiveProvider } from './providers/types';
import { addNiqqud, addNiqqudToPages, clearSpeechCache, isSameTextWithNiqqud, liveSpeechAvailable, onNiqqudAdded, prefetchAllSpeech, primeNiqqud, synthesizeSpeech } from './speechService';

type SpeechFn = NonNullable<LiveProvider['generateSpeech']>;

const providerWithSpeech = (impl = vi.fn<SpeechFn>().mockResolvedValue('blob:audio')) => ({
  provider: { name: 'gemini', canGenerateImages: false, generateJson: vi.fn(), generateImage: vi.fn(), generateSpeech: impl } as LiveProvider,
  impl,
});

describe('speechService', () => {
  it('tests never see a real API key (no live calls)', () => {
    expect(getLiveProvider()).toBeNull();
    expect(getSpeechProvider()).toBeNull();
    expect(liveSpeechAvailable()).toBe(false);
  });

  it('returns null without an AI voice (→ device voice)', async () => {
    await expect(synthesizeSpeech('שלום', { provider: null })).resolves.toBeNull();
    const noSpeech = { name: 'openai', canGenerateImages: true, generateJson: vi.fn(), generateImage: vi.fn() } as LiveProvider;
    await expect(synthesizeSpeech('שלום', { provider: noSpeech })).resolves.toBeNull();
  });

  it('sends only the Hebrew text + chosen voice + the he-IL language (no instruction that could be read aloud), and caches', async () => {
    const { provider, impl } = providerWithSpeech();
    await synthesizeSpeech('לילה טוב', { provider, tone: 'bedtime', voice: 'Aoede' });
    await synthesizeSpeech('לילה טוב', { provider, tone: 'bedtime', voice: 'Aoede' });
    expect(impl).toHaveBeenCalledTimes(1);
    expect(impl.mock.calls[0][0]).toEqual({ text: 'לילה טוב', voice: 'Aoede', languageCode: 'he-IL' });
    // a different voice is a different recording
    await synthesizeSpeech('לילה טוב', { provider, tone: 'bedtime', voice: 'Puck' });
    expect(impl).toHaveBeenCalledTimes(2);
  });

  it('retries once, and does not cache failures', async () => {
    vi.useFakeTimers();
    const impl = vi
      .fn<SpeechFn>()
      .mockRejectedValueOnce(new Error('503'))
      .mockRejectedValueOnce(new Error('503'))
      .mockRejectedValueOnce(new Error('busy'))
      .mockResolvedValue('blob:ok');
    const { provider } = providerWithSpeech(impl);
    const first = synthesizeSpeech('עמוד', { provider, voice: 'Kore' });
    const failed = expect(first).rejects.toThrow('503');
    await vi.runAllTimersAsync();
    await failed;
    expect(impl).toHaveBeenCalledTimes(2);
    // next tap: first try fails, the quiet retry succeeds
    const second = synthesizeSpeech('עמוד', { provider, voice: 'Kore' });
    await vi.runAllTimersAsync();
    await expect(second).resolves.toBe('blob:ok');
    expect(impl).toHaveBeenCalledTimes(4);
    vi.useRealTimers();
  });

  it('reads an old (plain) page WITH niqqud, one text call per page', async () => {
    const { provider, impl } = providerWithSpeech();
    const json = vi.fn<LiveProvider['generateJson']>().mockResolvedValue(JSON.stringify({ text: 'הַסֵּפֶר שֶׁל דָּנִי.' }));
    provider.generateJson = json;
    await synthesizeSpeech('הספר של דני.', { provider, voice: 'Kore' });
    await synthesizeSpeech('הספר של דני.', { provider, voice: 'Kore' });
    expect(json).toHaveBeenCalledTimes(1);
    expect(json.mock.calls[0][1]).toBe('הספר של דני.');
    expect(json.mock.calls[0][2]).toEqual({ quality: 'best', temperature: 0.1, thinking: 'low' });
    expect(impl).toHaveBeenCalledTimes(1);
    expect(impl.mock.calls[0][0]).toEqual({ text: 'הַסֵּפֶר שֶׁל דָּנִי.', voice: 'Kore', languageCode: 'he-IL' });
  });

  it('a book page that already carries its niqqud goes to the voice as it is – no second niqqud call', async () => {
    const { provider, impl } = providerWithSpeech();
    const json = vi.fn<LiveProvider['generateJson']>();
    provider.generateJson = json;
    await synthesizeSpeech('הַסֵּפֶר שֶׁל דָּנִי.', { provider, voice: 'Kore' });
    expect(json).not.toHaveBeenCalled();
    expect(impl.mock.calls[0][0].text).toBe('הַסֵּפֶר שֶׁל דָּנִי.');
  });

  it("a book's saved niqqud (title / end page) is read with no text call; a wrong entry is ignored", async () => {
    clearSpeechCache();
    const { provider, impl } = providerWithSpeech();
    const json = vi.fn<LiveProvider['generateJson']>().mockResolvedValue('{}');
    provider.generateJson = json;
    primeNiqqud({ 'הסוף. כל הכבוד, קיקי!': 'הַסּוֹף. כׇּל הַכָּבוֹד, קִיקִי!', 'קיקי בים': 'שָׁלוֹם' });
    await synthesizeSpeech('הסוף. כל הכבוד, קיקי!', { provider, voice: 'Kore' });
    expect(json).not.toHaveBeenCalled();
    expect(impl.mock.calls[0][0].text).toBe('הַסּוֹף. כׇּל הַכָּבוֹד, קִיקִי!');
    await synthesizeSpeech('קיקי בים', { provider, voice: 'Kore' }); // not the same letters → asked for
    expect(json).toHaveBeenCalled();
  });

  it('niqqud the voice had to ask for is announced once (an old book keeps it)', async () => {
    clearSpeechCache();
    const { provider } = providerWithSpeech();
    provider.generateJson = vi.fn<LiveProvider['generateJson']>().mockResolvedValue(JSON.stringify({ text: 'דָּג קָטָן' }));
    const heard = vi.fn();
    const stop = onNiqqudAdded(heard);
    await synthesizeSpeech('דג קטן', { provider, voice: 'Kore' });
    await synthesizeSpeech('דג קטן', { provider, voice: 'Puck' });
    stop();
    expect(heard.mock.calls).toEqual([['דג קטן', 'דָּג קָטָן']]);
  });

  it('addNiqqudToPages: every page in its place, at most 4 at a time; a failed page stays plain', async () => {
    let running = 0;
    let most = 0;
    const provider = providerWithSpeech().provider;
    provider.generateJson = vi.fn<LiveProvider['generateJson']>(async (_i, text) => {
      most = Math.max(most, ++running);
      await new Promise((r) => setTimeout(r, 5));
      running--;
      if (text === 'רע') throw new Error('429');
      return JSON.stringify({ text: text === 'דג' ? 'דָּג' : text === 'ים' ? 'יָם' : `${text}ָ` });
    });
    const pages = ['דג', 'רע', 'ים', 'אב', 'גד', 'הו'];
    await expect(addNiqqudToPages(pages, provider)).resolves.toEqual(['דָּג', 'רע', 'יָם', 'אבָ', 'גדָ', 'הוָ']);
    expect(most).toBe(4);
  });

  it('a word the AI changed stays plain (the rest gets its niqqud); broken JSON, a failure or a slow answer → the plain text', async () => {
    const provider = providerWithSpeech().provider;
    provider.generateJson = vi.fn().mockResolvedValue(JSON.stringify({ text: 'הַסֵּפֶר שֶׁל יוֹסִי.' }));
    await expect(addNiqqud('הספר של דני.', provider)).resolves.toBe('הַסֵּפֶר שֶׁל דני.');
    // What is still plain is asked for again, and only the missing word is filled in.
    provider.generateJson = vi
      .fn()
      .mockResolvedValueOnce(JSON.stringify({ text: 'הַסֵּפֶר שֶׁל יוֹסִי.' }))
      .mockResolvedValueOnce(JSON.stringify({ text: 'הספר של דָּנִי.' }));
    await expect(addNiqqud('הספר של דני.', provider)).resolves.toBe('הַסֵּפֶר שֶׁל דָּנִי.');
    expect(provider.generateJson).toHaveBeenCalledTimes(2);
    // Twice "corrected" inside the sentence → the last try asks for that word alone.
    provider.generateJson = vi.fn<LiveProvider['generateJson']>(async (_i, asked) => JSON.stringify({ text: asked === 'וקפא' ? 'וְקָפָא' : 'הוּא הִקְפִּיא מַיִם' }));
    await expect(addNiqqud('הוא וקפא מים', provider)).resolves.toBe('הוּא וְקָפָא מַיִם');
    provider.generateJson = vi.fn().mockResolvedValue('not json');
    await expect(addNiqqud('הספר של דני.', provider)).resolves.toBe('הספר של דני.');
    provider.generateJson = vi.fn().mockRejectedValue(new Error('429'));
    await expect(addNiqqud('הספר של דני.', provider)).resolves.toBe('הספר של דני.');
    provider.generateJson = vi.fn().mockReturnValue(new Promise(() => {}));
    await expect(addNiqqud('הספר של דני.', provider, 10)).resolves.toBe('הספר של דני.');
    // No Hebrew → no call at all.
    const json = vi.fn();
    provider.generateJson = json;
    await expect(addNiqqud('Hello 123', provider)).resolves.toBe('Hello 123');
    expect(json).not.toHaveBeenCalled();
  });

  it('isSameTextWithNiqqud accepts only added marks', () => {
    expect(isSameTextWithNiqqud('שָׁלוֹם', 'שָׁלוֹם')).toBe(false); // nothing added
    expect(isSameTextWithNiqqud('שלום, דני!', 'שָׁלוֹם, דָּנִי!')).toBe(true);
    expect(isSameTextWithNiqqud('שלום דני', 'שָׁלוֹם')).toBe(false); // a word dropped
    expect(isSameTextWithNiqqud('שלום', 'שלום')).toBe(false);
  });

  it('isSameTextWithNiqqud allows the pointed spelling to drop ו / י – and nothing else', () => {
    // Real answers from the model (ktiv haser): these must be accepted.
    expect(isSameTextWithNiqqud('אייל מקסים', 'אַיִל מַקְסִים')).toBe(true);
    expect(isSameTextWithNiqqud('קרני לייזר', 'קַרְנֵי לֵיזֶר')).toBe(true);
    expect(isSameTextWithNiqqud('בשמיים, לעזור לכולם', 'בַּשָּׁמַיִם, לַעֲזֹר לְכֻלָּם')).toBe(true);
    // A changed or added letter, a dropped letter that is not ו / י, or an added ו / י: rejected.
    expect(isSameTextWithNiqqud('הספר של דני', 'הַסֵּפֶר שֶׁל יוֹסִי')).toBe(false);
    expect(isSameTextWithNiqqud('הספר של דני', 'הַסֵּפֶר שֶׁל דָּן')).toBe(false); // נ dropped
    expect(isSameTextWithNiqqud('לביא', 'לָבִיא הַגִּבּוֹר')).toBe(false);
    expect(isSameTextWithNiqqud('לבא', 'לָבִיא')).toBe(false); // a י added
  });
  it('a page read before on this device is played from the saved recording – no AI call at all', async () => {
    const storage = await import('./storage');
    storage.resetStorageForTests();
    const data = new Map<string, unknown>();
    await storage.hydrateStorage({ get: async (k) => data.get(k), set: async (k, v) => void data.set(k, v) });
    data.set(storage.speechKey('Kore', 'עמוד שמור'), new Blob(['wav']));
    const createUrl = vi.fn(() => 'blob:kept');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: createUrl }));
    const { provider, impl } = providerWithSpeech();
    const json = vi.fn();
    provider.generateJson = json;
    await expect(synthesizeSpeech('עמוד שמור', { provider, voice: 'Kore' })).resolves.toBe('blob:kept');
    expect(impl).not.toHaveBeenCalled();
    expect(json).not.toHaveBeenCalled();
    storage.resetStorageForTests();
    vi.unstubAllGlobals();
  });
  it('prepares every page of a book in reading order, one at a time, and stops when the book closes', async () => {
    const order: string[] = [];
    let inFlight = 0;
    let maxInFlight = 0;
    const impl = vi.fn<SpeechFn>().mockImplementation(async ({ text }) => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((r) => setTimeout(r, 1));
      order.push(text);
      inFlight--;
      return `blob:${text}`;
    });
    const { provider } = providerWithSpeech(impl);
    await prefetchAllSpeech(['כריכה א', 'עמוד ב', 'עמוד ג'], { provider, voice: 'Kore' });
    expect(order).toEqual(['כריכה א', 'עמוד ב', 'עמוד ג']);
    expect(maxInFlight).toBe(1);

    // closed after the first page → the rest is not requested
    let closed = false;
    const calls = impl.mock.calls.length;
    const run = prefetchAllSpeech(['עמוד ד', 'עמוד ה', 'עמוד ו'], { provider, voice: 'Kore' }, () => closed);
    closed = true;
    await run;
    expect(impl.mock.calls.length - calls).toBeLessThanOrEqual(1);
  });

  it('slow pace while the pictures are drawn, full speed once the gap drops to 0; reports every page', async () => {
    const started: number[] = [];
    const impl = vi.fn<SpeechFn>().mockImplementation(async ({ text }) => {
      started.push(Date.now());
      return `blob:${text}`;
    });
    const { provider } = providerWithSpeech(impl);
    let drawing = true;
    const pages: number[] = [];
    const run = prefetchAllSpeech(['א', 'ב', 'ג'], { provider, voice: 'Kore' }, () => false, {
      gapMs: () => (drawing ? 300 : 0),
      onPage: (done, total) => pages.push(done * 10 + total),
    });
    await vi.waitFor(() => expect(started).toHaveLength(2), { timeout: 2000 });
    expect(started[1] - started[0]).toBeGreaterThanOrEqual(280); // waited for the gap
    drawing = false; // the pictures are done → no more waiting
    await run;
    expect(started[2] - started[1]).toBeLessThan(280);
    expect(pages).toEqual([13, 23, 33]);
  });

  it('a busy voice (429) is tried again a little later instead of skipping the page; niqqud is not paid twice', async () => {
    let busy = 3; // the first call + its quick retry fail, then once more → the third try works
    const impl = vi.fn<SpeechFn>().mockImplementation(async ({ text }) => {
      if (busy-- > 0) throw new Error('429');
      return `blob:${text}`;
    });
    const { provider } = providerWithSpeech(impl);
    const json = vi.fn().mockResolvedValue(JSON.stringify({ text: 'עַמּוּד עָסוּק' }));
    provider.generateJson = json;
    const pages: number[] = [];
    await prefetchAllSpeech(['עמוד עסוק'], { provider, voice: 'Kore' }, () => false, { retryWaitMs: 5, onPage: (d, _t, ok) => pages.push(ok ? d : -d) });
    expect(impl.mock.calls.length).toBe(4); // try (+ quick retry) → wait → try (+ quick retry) – the last one works
    await expect(synthesizeSpeech('עמוד עסוק', { provider, voice: 'Kore' })).resolves.toBe('blob:עַמּוּד עָסוּק');
    expect(json).toHaveBeenCalledTimes(1); // the niqqud was added once
    expect(pages).toEqual([1]);
  });

  it('a page that still fails after the retries is reported as not ok (the voice service is out)', async () => {
    const impl = vi.fn<SpeechFn>().mockRejectedValue(new Error('429 quota'));
    const { provider } = providerWithSpeech(impl);
    const pages: boolean[] = [];
    await prefetchAllSpeech(['אין מכסה'], { provider, voice: 'Kore' }, () => false, { retryWaitMs: 5, onPage: (_d, _t, ok) => pages.push(ok) });
    expect(impl.mock.calls.length).toBe(6); // 3 tries × (call + quick retry)
    expect(pages).toEqual([false]);
  });
});
