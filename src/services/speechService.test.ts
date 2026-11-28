import { describe, expect, it, vi } from 'vitest';
import { getLiveProvider, getSpeechProvider } from './aiService';
import type { LiveProvider } from './providers/types';
import { liveSpeechAvailable, SPEECH_STYLES, synthesizeSpeech } from './speechService';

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

  it('sends the tone style + chosen voice, and caches the same page', async () => {
    const { provider, impl } = providerWithSpeech();
    await synthesizeSpeech('לילה טוב', { provider, tone: 'bedtime', voice: 'Aoede' });
    await synthesizeSpeech('לילה טוב', { provider, tone: 'bedtime', voice: 'Aoede' });
    expect(impl).toHaveBeenCalledTimes(1);
    expect(impl.mock.calls[0][0]).toEqual({ text: 'לילה טוב', voice: 'Aoede', style: SPEECH_STYLES.bedtime });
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

  it('every style uses the verified "Say …" form (not read aloud)', () => {
    Object.values(SPEECH_STYLES).forEach((style) => expect(style.startsWith('Say ')).toBe(true));
  });
});
