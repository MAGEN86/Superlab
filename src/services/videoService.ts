import { VIDEO_ACTIONS, VIDEO_MOODS } from '../data/adventureOptions';
import type { Hero, VideoClip, VideoSettings } from '../types/hero';
import { getLiveProvider } from './aiService';
import { buildVideoPrompt } from './promptBuilder';
import type { LiveProvider } from './providers/types';
import { newId } from './random';
import { softenText } from './safety';
import { translatePhrase } from './translate';

/**
 * Short hero video (16:9, ~10s).
 * Live: Image-to-Video (Veo) with the hero image as the first frame.
 * Otherwise / on failure: `isFallback` → the UI plays the client-side animated movie with these captions.
 */

export function videoCaptions(hero: Hero, settings: VideoSettings): string[] {
  const n = hero.name;
  switch (settings.action) {
    case 'fly':
      return ['🚀 שלוש... שתיים... אחת... המראה!', `☁️ ${n} עף מעל העננים!`, '🌀 סיבוב באוויר – ווווּש!', `🌟 ${n} – גיבור השמיים!`];
    case 'victory-dance':
      return ['🎵 המוזיקה מתחילה...', `💃 ${n} רוקד ריקוד ניצחון!`, '🕺 צעד לכאן, צעד לשם – סיבוב!', '🎉 כולם רוקדים יחד!'];
    case 'fight-villain':
      return ['😜 אוי! נבל שובב הופיע!', `🦸 ${n} לא מפחד!`, '💥 פּוֹף! קסם נוצץ!', `🏆 ${n} ניצח – והנבל נהיה חבר!`];
    case 'custom':
    default: {
      const action = softenText(settings.customAction?.trim() || 'עושה משהו מדהים');
      return ['🎬 אקשן!', `🦸 ${n} ${action}!`, '✨ איזה רגע מדהים!', `🌟 ${n} – הגיבור שלנו!`];
    }
  }
}

export function videoScene(settings: VideoSettings) {
  const mood = VIDEO_MOODS.find((m) => m.id === settings.mood) ?? VIDEO_MOODS[0];
  const preset = VIDEO_ACTIONS.find((a) => a.id === settings.action);
  const action = preset?.actionEn ?? translatePhrase(softenText(settings.customAction ?? '')) ?? 'doing an amazing heroic move';
  return { action, setting: mood.settingEn, mood: mood.moodEn };
}

export interface VideoOptions {
  provider?: LiveProvider | null;
  mockDelayMs?: number;
  onProgress?: (message: string) => void;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function generateVideo(hero: Hero, settings: VideoSettings, options: VideoOptions = {}): Promise<VideoClip> {
  const provider = options.provider === undefined ? getLiveProvider() : options.provider;
  let videoUrl: string | undefined;

  if (provider?.generateVideo) {
    try {
      videoUrl = await provider.generateVideo({
        prompt: buildVideoPrompt(hero.characterBible, videoScene(settings)),
        referenceImage: hero.imageUrl,
        onProgress: options.onProgress,
      });
    } catch {
      videoUrl = undefined;
    }
  } else {
    await wait(options.mockDelayMs ?? 1800);
  }

  return {
    id: newId(),
    heroId: hero.id,
    settings,
    videoUrl,
    isFallback: !videoUrl,
    captions: videoCaptions(hero, settings),
    createdAt: new Date().toISOString(),
  };
}
