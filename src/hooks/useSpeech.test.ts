import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { speakableText, useSpeech } from './useSpeech';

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

afterEach(() => vi.unstubAllGlobals());

describe('speakableText', () => {
  it('removes emoji and quotes', () => {
    expect(speakableText('🎉 "היק!" הוא צחק 😜')).toBe('היק! הוא צחק');
  });
});

describe('useSpeech', () => {
  it('reports unsupported browsers', () => {
    const { result } = renderHook(() => useSpeech());
    expect(result.current.supported).toBe(false);
  });

  it('speaks Hebrew (he-IL) and stops', () => {
    const spoken: FakeUtterance[] = [];
    const synth = {
      speak: vi.fn((u: FakeUtterance) => spoken.push(u)),
      cancel: vi.fn(),
      getVoices: () => [{ lang: 'he-IL', name: 'Hebrew' }],
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal('speechSynthesis', synth);
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);

    const { result } = renderHook(() => useSpeech());
    expect(result.current.supported).toBe(true);
    expect(result.current.hasHebrewVoice).toBe(true);

    act(() => result.current.speak('שלום 👋'));
    expect(spoken[0].lang).toBe('he-IL');
    expect(spoken[0].text).toBe('שלום');
    expect(result.current.speaking).toBe(true);

    act(() => spoken[0].onend?.());
    expect(result.current.speaking).toBe(false);

    act(() => result.current.stop());
    expect(synth.cancel).toHaveBeenCalled();
  });
});
