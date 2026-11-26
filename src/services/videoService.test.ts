import { describe, expect, it, vi } from 'vitest';
import { kikiDraft } from '../test/fixtures';
import { generateHero } from './aiService';
import type { LiveProvider } from './providers/types';
import { containsHebrew } from './safety';
import { generateVideo, videoCaptions, videoScene } from './videoService';

const makeHero = () => generateHero(kikiDraft(), { mockDelayMs: 0, provider: null });

describe('generateVideo', () => {
  it('returns the client-side fallback with Hebrew captions when no Video API exists', async () => {
    const hero = await makeHero();
    const clip = await generateVideo(hero, { action: 'fly', mood: 'epic' }, { provider: null, mockDelayMs: 0 });
    expect(clip.isFallback).toBe(true);
    expect(clip.videoUrl).toBeUndefined();
    expect(clip.captions).toHaveLength(4);
    expect(clip.captions.join(' ')).toContain('קיקי');
  });

  it('uses Image-to-Video with a consistent, English-only 16:9 prompt', async () => {
    const hero = { ...(await makeHero()), imageUrl: 'data:image/jpeg;base64,SEVSTw==' };
    const generateVideoMock = vi.fn<NonNullable<LiveProvider['generateVideo']>>().mockResolvedValue('blob:video-1');
    const provider: LiveProvider = { name: 'gemini', canGenerateImages: true, generateJson: vi.fn(), generateImage: vi.fn(), generateVideo: generateVideoMock };

    const clip = await generateVideo(hero, { action: 'victory-dance', mood: 'funny' }, { provider });
    expect(clip.isFallback).toBe(false);
    expect(clip.videoUrl).toBe('blob:video-1');
    const request = generateVideoMock.mock.calls[0][0];
    expect(request.prompt).toContain(hero.characterBible.visualSummary);
    expect(request.prompt).toMatch(/16:9/);
    expect(request.referenceImage).toBe(hero.imageUrl);
    expect(containsHebrew(request.prompt)).toBe(false);
  });

  it('falls back when the Video API fails or the provider has no video support', async () => {
    const hero = await makeHero();
    const failing: LiveProvider = { name: 'gemini', canGenerateImages: true, generateJson: vi.fn(), generateImage: vi.fn(), generateVideo: vi.fn().mockRejectedValue(new Error('quota')) };
    expect((await generateVideo(hero, { action: 'fly', mood: 'calm' }, { provider: failing })).isFallback).toBe(true);
    const noVideo: LiveProvider = { name: 'openai', canGenerateImages: true, generateJson: vi.fn(), generateImage: vi.fn() };
    expect((await generateVideo(hero, { action: 'fly', mood: 'calm' }, { provider: noVideo, mockDelayMs: 0 })).isFallback).toBe(true);
  });
});

describe('captions and scenes', () => {
  it('softens a custom action in captions and translates it for the prompt', async () => {
    const hero = await makeHero();
    expect(videoCaptions(hero, { action: 'custom', customAction: 'יורה באקדח', mood: 'funny' }).join(' ')).not.toContain('אקדח');
    expect(videoScene({ action: 'custom', customAction: 'קפיצה', mood: 'calm' }).action).toBe('super jumping');
    expect(videoScene({ action: 'custom', customAction: 'משהו לא מוכר', mood: 'calm' }).action).toBe('doing an amazing heroic move');
  });
});
