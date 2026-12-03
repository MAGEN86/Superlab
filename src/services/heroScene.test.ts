import { describe, expect, it } from 'vitest';
import { kikiDraft } from '../test/fixtures';
import type { HeroDraft } from '../types/hero';
import { pickHeroScene } from './heroScene';
import { buildCharacterBible, buildHeroImagePrompt } from './promptBuilder';

const animal = (id: string, nameHe: string, emoji = '🐾') => ({ id, nameHe, emoji });
const draft = (over: Partial<HeroDraft>): HeroDraft => ({ ...kikiDraft(), ...over });

describe('hero picture variety (pose / camera / setting)', () => {
  it('is stable for the same hero and seed', () => {
    const d = kikiDraft();
    expect(pickHeroScene(d, 42)).toEqual(pickHeroScene(d, 42));
  });

  it('different seeds (new drawings) give different moments', () => {
    const d = kikiDraft();
    const scenes = new Set(Array.from({ length: 12 }, (_, i) => JSON.stringify(pickHeroScene(d, i * 7919))));
    expect(scenes.size).toBeGreaterThan(6);
  });

  it('a flying hero is usually shown flying; a speedy one running', () => {
    const flyer = draft({ powers: ['תעופה'], personality: '' });
    const speedy = draft({ powers: ['מהירות על'], personality: '' });
    const flying = Array.from({ length: 20 }, (_, i) => pickHeroScene(flyer, i).pose).filter((p) => /soaring|flying/.test(p)).length;
    const running = Array.from({ length: 20 }, (_, i) => pickHeroScene(speedy, i).pose).filter((p) => /running|zooming/.test(p)).length;
    expect(flying).toBeGreaterThanOrEqual(12);
    expect(running).toBeGreaterThanOrEqual(12);
  });

  it('sea animals usually get a sea setting; birds the sky', () => {
    const sea = draft({ animals: [animal('shark', 'כריש'), animal('octopus', 'תמנון')] });
    const sky = draft({ animals: [animal('eagle', 'נשר'), animal('owl', 'ינשוף')] });
    const wet = Array.from({ length: 20 }, (_, i) => pickHeroScene(sea, i).setting).filter((s) => /underwater|beach/.test(s)).length;
    const airy = Array.from({ length: 20 }, (_, i) => pickHeroScene(sky, i).setting).filter((s) => /clouds|sky island/.test(s)).length;
    expect(wet).toBeGreaterThanOrEqual(10);
    expect(airy).toBeGreaterThanOrEqual(10);
  });

  it('the picture prompt keeps the bible and style and adds the moment (no fixed "centered" portrait)', () => {
    const d = kikiDraft();
    const bible = buildCharacterBible(d);
    const scene = pickHeroScene(d, 3);
    const prompt = buildHeroImagePrompt(bible, scene);
    expect(prompt).toContain(bible.visualSummary);
    expect(prompt).toContain(bible.artStyle);
    expect(prompt).toContain(`Pose: ${scene.pose}`);
    expect(prompt).toContain(`Setting: ${scene.setting}`);
    expect(prompt).not.toContain('centered, facing the viewer');
  });
});
