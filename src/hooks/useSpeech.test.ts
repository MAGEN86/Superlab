import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { speakableText, useSpeech } from './useSpeech';

const speech = vi.hoisted(() => ({
  liveSpeechAvailable: vi.fn(() => false),
  synthesizeSpeech: vi.fn<(text: string, options?: unknown) => Promise<string | null>>(),
}));
vi.mock('../services/speechService', () => speech);

class FakeUtterance {
  text: string;
  lang = '';
  rate = 1;
  pitch = 1;
  voice: unknown = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(text: string) {
    this.text = text;
  }
}

class FakeAudio {
  static last: FakeAudio | null = null;
  src: string;
  paused = true;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(src = '') {
    this.src = src;
    FakeAudio.last = this;
  }
  play() {
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
}

const fakeSynth = (voices: { lang: string; name: string }[] = []) => {
  const spoken: FakeUtterance[] = [];
  const synth = {
    speak: vi.fn((u: FakeUtterance) => spoken.push(u)),
    cancel: vi.fn(),
    getVoices: () => voices,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  vi.stubGlobal('speechSynthesis', synth);
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
  return { synth, spoken };
};

beforeEach(() => {
  speech.liveSpeechAvailable.mockReturnValue(false);
  speech.synthesizeSpeech.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe('speakableText', () => {
  it('removes emoji and quotes', () => {
    expect(speakableText('🎉 "היק!" הוא צחק 😜')).toBe('היק! הוא צחק');
  });
});

describe('useSpeech – device voice', () => {
  it('reports unsupported browsers', () => {
    const { result } = renderHook(() => useSpeech());
    expect(result.current.supported).toBe(false);
  });

  it('speaks Hebrew (he-IL) and stops', async () => {
    const { synth, spoken } = fakeSynth([{ lang: 'he-IL', name: 'Hebrew' }]);
    const { result } = renderHook(() => useSpeech());
    expect(result.current.supported).toBe(true);
    expect(result.current.mode).toBe('device');
    expect(result.current.hasHebrewVoice).toBe(true);

    await act(() => result.current.speak('שלום 👋'));
    expect(spoken[0].lang).toBe('he-IL');
    expect(spoken[0].text).toBe('שלום');
    expect(result.current.speaking).toBe(true);

    act(() => spoken[0].onend?.());
    expect(result.current.speaking).toBe(false);

    act(() => result.current.stop());
    expect(synth.cancel).toHaveBeenCalled();
  });
});

describe('useSpeech – AI voice', () => {
  it('uses the AI voice with the story tone, and stops it', async () => {
    speech.liveSpeechAvailable.mockReturnValue(true);
    speech.synthesizeSpeech.mockResolvedValue('blob:ai-voice');
    vi.stubGlobal('Audio', FakeAudio);

    const { result } = renderHook(() => useSpeech({ tone: 'bedtime' }));
    expect(result.current.mode).toBe('ai');
    expect(result.current.supported).toBe(true);

    await act(() => result.current.speak('לילה טוב 🌙'));
    expect(speech.synthesizeSpeech).toHaveBeenCalledWith('לילה טוב', { tone: 'bedtime', voice: undefined });
    expect(FakeAudio.last?.src).toBe('blob:ai-voice');
    expect(result.current.speaking).toBe(true);
    expect(result.current.loading).toBe(false);

    act(() => result.current.stop());
    expect(FakeAudio.last?.paused).toBe(true);
    expect(result.current.speaking).toBe(false);
  });

  it('falls back to a Hebrew device voice when the AI voice fails', async () => {
    speech.liveSpeechAvailable.mockReturnValue(true);
    speech.synthesizeSpeech.mockRejectedValue(new Error('quota'));
    vi.stubGlobal('Audio', FakeAudio);
    const { spoken } = fakeSynth([{ lang: 'he-IL', name: 'Hebrew' }]);

    const { result } = renderHook(() => useSpeech());
    await act(() => result.current.speak('שלום'));
    expect(spoken).toHaveLength(1);
    expect(spoken[0].text).toBe('שלום');
    expect(result.current.loading).toBe(false);
    expect(result.current.failed).toBe(false);
  });

  it('never reads Hebrew with a foreign device voice – reports failure instead', async () => {
    speech.liveSpeechAvailable.mockReturnValue(true);
    speech.synthesizeSpeech.mockRejectedValue(new Error('offline'));
    vi.stubGlobal('Audio', FakeAudio);
    const { spoken } = fakeSynth([{ lang: 'en-US', name: 'English' }]);

    const { result } = renderHook(() => useSpeech());
    await act(() => result.current.speak('שלום'));
    expect(spoken).toHaveLength(0);
    expect(result.current.failed).toBe(true);
    expect(result.current.speaking).toBe(false);
  });

  it('a device without a Hebrew voice and no AI voice is "unsupported"', () => {
    fakeSynth([{ lang: 'en-US', name: 'English' }]);
    const { result } = renderHook(() => useSpeech());
    expect(result.current.supported).toBe(false);
  });

  it('ignores a slow AI response after the child moved on', async () => {
    speech.liveSpeechAvailable.mockReturnValue(true);
    let resolve: (url: string) => void = () => {};
    speech.synthesizeSpeech.mockReturnValue(new Promise((r) => (resolve = r)));
    vi.stubGlobal('Audio', FakeAudio);
    FakeAudio.last = null;

    const { result } = renderHook(() => useSpeech());
    let pending: Promise<void> = Promise.resolve();
    act(() => {
      pending = result.current.speak('עמוד 1');
    });
    expect(result.current.loading).toBe(true);
    act(() => result.current.stop());
    await act(async () => {
      resolve('blob:late');
      await pending;
    });
    expect((FakeAudio.last as FakeAudio | null)?.src).not.toBe('blob:late');
    expect(result.current.speaking).toBe(false);
  });

  it('next page: while its voice loads, the PREVIOUS page is not heard again (the reused player gets silence first)', async () => {
    speech.liveSpeechAvailable.mockReturnValue(true);
    vi.stubGlobal('Audio', FakeAudio);
    speech.synthesizeSpeech.mockResolvedValueOnce('blob:page-1');
    const { result } = renderHook(() => useSpeech());
    await act(() => result.current.speak('עמוד 1'));
    expect(FakeAudio.last?.src).toBe('blob:page-1');

    // page 2: its voice is still being prepared
    let resolve: (url: string) => void = () => {};
    speech.synthesizeSpeech.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    act(() => result.current.stop());
    let pending: Promise<void> = Promise.resolve();
    act(() => {
      pending = result.current.speak('עמוד 2');
    });
    expect(result.current.loading).toBe(true);
    expect(FakeAudio.last?.src).not.toBe('blob:page-1');
    expect(FakeAudio.last?.src.startsWith('data:audio/wav')).toBe(true);

    await act(async () => {
      resolve('blob:page-2');
      await pending;
    });
    expect(FakeAudio.last?.src).toBe('blob:page-2');
  });
});
