import { describe, expect, it, vi } from 'vitest';
import { getLiveProvider } from './aiService';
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

  it('does not cache failures', async () => {
    const impl = vi.fn<SpeechFn>().mockRejectedValueOnce(new Error('503')).mockResolvedValue('blob:ok');
    const { provider } = providerWithSpeech(impl);
    await expect(synthesizeSpeech('עמוד', { provider, voice: 'Kore' })).rejects.toThrow('503');
    await expect(synthesizeSpeech('עמוד', { provider, voice: 'Kore' })).resolves.toBe('blob:ok');
  });

  it('every style uses the verified "Say …" form (not read aloud)', () => {
    Object.values(SPEECH_STYLES).forEach((style) => expect(style.startsWith('Say ')).toBe(true));
  });
});
