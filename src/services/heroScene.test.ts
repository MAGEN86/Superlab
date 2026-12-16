import { describe, expect, it } from 'vitest';
import { kikiDraft } from '../test/fixtures';
import type { HeroDraft } from '../types/hero';
import { pickHeroScene } from './heroScene';
import { buildCharacterBible, buildHeroImagePrompt, styleLead } from './promptBuilder';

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

  it('a flying hero is often shown flying; a speedy one zooming', () => {
    const flyer = draft({ powers: ['תעופה'], personality: '' });
    const speedy = draft({ powers: ['מהירות על'], personality: '' });
    const flying = Array.from({ length: 20 }, (_, i) => pickHeroScene(flyer, i).pose).filter((p) => /soaring|flying/.test(p)).length;
    const running = Array.from({ length: 20 }, (_, i) => pickHeroScene(speedy, i).pose).filter((p) => /zooming/.test(p)).length;
    expect(flying).toBeGreaterThanOrEqual(7);
    expect(running).toBeGreaterThanOrEqual(7);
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
    expect(prompt.startsWith(`${styleLead(bible)}An action moment, not a standing pose: the hero is ${scene.pose}, ${scene.expression}.`)).toBe(true);
    expect(prompt).toContain(`Setting: ${scene.setting}`);
    expect(prompt).toContain(scene.framing);
    expect(prompt).not.toContain('centered, facing the viewer');
  });

  it('body poses fit the body plan (four legs gallop, sea heroes swim)', () => {
    const horse = draft({ animals: [animal('lion', 'אריה'), animal('horse', 'סוס')], powers: [], personality: '' });
    const shark = draft({ animals: [animal('lion', 'אריה'), animal('shark', 'כריש')], powers: [], personality: '' });
    const horsePoses = Array.from({ length: 20 }, (_, i) => pickHeroScene(horse, i).pose);
    const sharkPoses = Array.from({ length: 20 }, (_, i) => pickHeroScene(shark, i).pose);
    expect(horsePoses.some((p) => /four legs|hind legs|galloping|trotting|pounce/.test(p))).toBe(true);
    expect(horsePoses.some((p) => /knee|cartwheel|skateboard/.test(p))).toBe(false);
    expect(sharkPoses.some((p) => /water|bubbles|dolphin/.test(p))).toBe(true);
    expect(sharkPoses.some((p) => /legs|knee|running/.test(p))).toBe(false);
  });

  it('does not repeat the recent heroes\' pose and camera when there is another choice', () => {
    const d = draft({ powers: [], personality: '' });
    for (let seed = 0; seed < 15; seed++) {
      const before = pickHeroScene(d, seed);
      const after = pickHeroScene(d, seed, [before]);
      expect(after.pose).not.toBe(before.pose);
      expect(after.camera).not.toBe(before.camera);
    }
  });

  it('time of day only when the setting does not already say it', () => {
    for (let seed = 0; seed < 30; seed++) {
      const scene = pickHeroScene(kikiDraft(), seed);
      if (/sunrise|sunset|night|aurora|space|stars|neon|lab\b/.test(scene.setting)) expect(scene.light).toBeUndefined();
      else expect(scene.light).toBeTruthy();
    }
  });
});
