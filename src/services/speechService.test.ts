import { describe, expect, it, vi } from 'vitest';
import { getLiveProvider, getSpeechProvider } from './aiService';
import type { LiveProvider } from './providers/types';
import { addNiqqud, isSameTextWithNiqqud, liveSpeechAvailable, synthesizeSpeech } from './speechService';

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

  it('sends only the Hebrew text + chosen voice (no instruction that could be read aloud), and caches', async () => {
    const { provider, impl } = providerWithSpeech();
    await synthesizeSpeech('לילה טוב', { provider, tone: 'bedtime', voice: 'Aoede' });
    await synthesizeSpeech('לילה טוב', { provider, tone: 'bedtime', voice: 'Aoede' });
    expect(impl).toHaveBeenCalledTimes(1);
    expect(impl.mock.calls[0][0]).toEqual({ text: 'לילה טוב', voice: 'Aoede' });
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

  it('reads the page WITH niqqud (the child still sees plain text), one text call per page', async () => {
    const { provider, impl } = providerWithSpeech();
    const json = vi.fn<LiveProvider['generateJson']>().mockResolvedValue(JSON.stringify({ text: 'הַסֵּפֶר שֶׁל דָּנִי.' }));
    provider.generateJson = json;
    await synthesizeSpeech('הספר של דני.', { provider, voice: 'Kore' });
    await synthesizeSpeech('הספר של דני.', { provider, voice: 'Kore' });
    expect(json).toHaveBeenCalledTimes(1);
    expect(json.mock.calls[0][1]).toBe('הספר של דני.');
    expect(json.mock.calls[0][2]).toEqual({ quality: 'best', temperature: 0.1 });
    expect(impl).toHaveBeenCalledTimes(1);
    expect(impl.mock.calls[0][0]).toEqual({ text: 'הַסֵּפֶר שֶׁל דָּנִי.', voice: 'Kore' });
  });

  it('falls back to the plain text when the AI changed words, broke the JSON, failed or was too slow', async () => {
    const provider = providerWithSpeech().provider;
    provider.generateJson = vi.fn().mockResolvedValue(JSON.stringify({ text: 'הַסֵּפֶר שֶׁל יוֹסִי.' }));
    await expect(addNiqqud('הספר של דני.', provider)).resolves.toBe('הספר של דני.');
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
});
