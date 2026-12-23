import { describe, expect, it } from 'vitest';
import { ART_STYLES, PICKER_STYLES } from '../data/options';
import { kikiDraft } from '../test/fixtures';
import { renderHeroSvg } from './mock/heroImage';
import {
  buildCharacterBible,
  buildHeroImagePrompt,
  buildScenePrompt,
  buildVideoPrompt, pageCamera,
  FALLBACK_ANIMAL,
  FALLBACK_POWER,
  PIXAR_STYLE_ANCHOR,
  STYLE_ANCHORS,
  STYLE_LEADS,
  styleLead,
} from './promptBuilder';
import { containsHebrew } from './safety';

describe('buildCharacterBible (Hebrew input → English bible)', () => {
  it('describes the exact fusion anatomy for top-bottom layout', () => {
    const bible = buildCharacterBible(kikiDraft());
    expect(bible.visualSummary).toContain('head, arms, big colorful wings and upper torso of a parrot');
    expect(bible.visualSummary).toContain('four-legged lower body of a deer');
  });

  it('swaps the body plan for bottom-top and blends for free layout', () => {
    // bottom-top: the parrot is the body now → it stands upright on bird legs, wings on the back
    expect(buildCharacterBible(kikiDraft({ fusionLayout: 'bottom-top' })).visualSummary).toMatch(/upright on two legs.*arms of a deer.*parrot feet.*parrot wings/);
    expect(buildCharacterBible(kikiDraft({ fusionLayout: 'free' })).visualSummary).toContain('blends a parrot and a deer');
  });

  it('translates powers, gear, colors and personality to English', () => {
    const bible = buildCharacterBible(kikiDraft());
    expect(bible.costumeAndGear).toContain('glowing pilot / night-vision goggles');
    expect(bible.costumeAndGear).toContain('glowing magic sword');
    expect(bible.costumeAndGear).toContain('red, royal blue and golden yellow color scheme');
    expect(bible.costumeAndGear).toContain('swirling fire and water magic');
    expect(bible.colorPalette).toEqual(['red', 'royal blue', 'golden yellow']);
    expect(bible.personality).toContain('mischievous');
  });

  it('never leaks Hebrew into any English field', () => {
    const bible = buildCharacterBible(
      kikiDraft({
        animals: [{ id: 'custom', nameHe: 'חילזון', emoji: '🐾' }, { id: 'custom', nameHe: 'יצור מוזר', emoji: '🐾' }],
        powers: ['קרח', 'כוח שאין לו שם'],
        outfit: ['כתר'],
      }),
    );
    for (const value of [bible.visualSummary, bible.costumeAndGear, bible.personality, bible.artStyle]) {
      expect(containsHebrew(value)).toBe(false);
    }
    expect(bible.visualSummary).toContain('snail');
    expect(bible.visualSummary).toContain(FALLBACK_ANIMAL);
    expect(bible.costumeAndGear).toContain('ice');
    expect(bible.costumeAndGear).toContain(FALLBACK_POWER);
    expect(bible.costumeAndGear).toContain('golden crown');
  });

  it('prefers live translations for free-text items', () => {
    const bible = buildCharacterBible(
      kikiDraft({ animals: [{ id: 'custom', nameHe: 'חד-קרן ים', emoji: '🐾' }, kikiDraft().animals[1]], powers: ['נשיפת בועות'] }),
      { animalsEn: ['narwhal', 'deer'], powersEn: ['blowing giant rainbow bubbles'] },
    );
    expect(bible.visualSummary).toContain('narwhal');
    expect(bible.costumeAndGear).toContain('giant rainbow bubbles');
  });

  it('uses the chosen style anchor (pixar = exact skill sentence)', () => {
    expect(buildCharacterBible(kikiDraft({ artStyle: 'pixar' })).artStyle).toBe(PIXAR_STYLE_ANCHOR);
    expect(buildCharacterBible(kikiDraft({ artStyle: 'comic' })).artStyle).toBe(STYLE_ANCHORS.comic);
  });

  it('has a kid-friendly English anchor and a picker option for every style', () => {
    for (const s of ART_STYLES) {
      const anchor = STYLE_ANCHORS[s.id];
      expect(anchor).toContain('kid-friendly');
      expect(containsHebrew(anchor)).toBe(false);
      expect(buildCharacterBible(kikiDraft({ artStyle: s.id })).artStyle).toBe(anchor);
    }
    expect(ART_STYLES.map((s) => s.id).sort()).toEqual(Object.keys(STYLE_ANCHORS).sort());
  });

  it('keeps every picker style apart: a lead sentence, its own anchor, no pose', () => {
    expect(PICKER_STYLES.map((s) => s.id)).not.toContain('watercolor');
    expect(PICKER_STYLES.map((s) => s.id)).toContain('plush');
    expect(PICKER_STYLES[0].id).toBe('epic');
    const anchors = PICKER_STYLES.map((s) => STYLE_ANCHORS[s.id]);
    expect(new Set(anchors).size).toBe(anchors.length);
    for (const s of PICKER_STYLES) {
      expect(STYLE_LEADS[s.id]).toMatch(/^[A-Z].*\.$/);
      expect(containsHebrew(STYLE_LEADS[s.id])).toBe(false);
      if (s.id !== 'pixar') expect(STYLE_ANCHORS[s.id]).not.toMatch(/pose/);
    }
    expect(STYLE_ANCHORS.epic).not.toMatch(/golden-hour|sunset/); // the time of day comes from heroScene
  });

  it('opens a new hero\'s prompts with its style lead; an older hero\'s prompts stay as before', () => {
    const bible = buildCharacterBible(kikiDraft({ artStyle: 'plush' }));
    expect(styleLead(bible)).toBe(`${STYLE_LEADS.plush} Art style: ${STYLE_ANCHORS.plush}. `);
    expect(buildHeroImagePrompt(bible).startsWith(STYLE_LEADS.plush)).toBe(true);
    expect(buildScenePrompt(bible, { action: 'flying', setting: 'a park' }).startsWith(STYLE_LEADS.plush)).toBe(true);
    const old = { ...bible, artStyle: 'cinematic semi-realistic superhero movie still, bright warm golden-hour lighting' };
    expect(styleLead(old)).toBe('');
    expect(styleLead({ artStyle: STYLE_ANCHORS.watercolor })).toBe('');
    expect(buildScenePrompt(old, { action: 'flying', setting: 'a park' })).not.toContain('Art style:');
  });

  it('renders a valid mock image for every style', () => {
    for (const s of ART_STYLES) {
      const svg = renderHeroSvg({ emojis: ['🦁', '🦅'], fusionLayout: 'top-bottom', artStyle: s.id, colors: ['#f00'], initial: 'K', extras: [], seed: 7 });
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg).not.toContain('NaN');
    }
  });

  it('is deterministic', () => {
    expect(buildCharacterBible(kikiDraft())).toEqual(buildCharacterBible(kikiDraft()));
  });

  it('softens violent free text before it reaches the bible', () => {
    const bible = buildCharacterBible(kikiDraft({ outfit: ['gun', 'bloody knife'] }));
    expect(bible.costumeAndGear).not.toMatch(/gun|blood|knife/i);
  });
});

describe('prompts reuse the bible verbatim (consistency)', () => {
  const bible = buildCharacterBible(kikiDraft());
  const scene = { action: 'flying over the rooftops', setting: 'a colorful futuristic city at sunset', mood: 'joyful' };

  it('hero portrait prompt contains bible + style anchor', () => {
    const prompt = buildHeroImagePrompt(bible);
    expect(prompt).toContain(bible.visualSummary);
    expect(prompt).toContain(bible.costumeAndGear);
    expect(prompt).toContain(bible.artStyle);
  });

  it('scene prompt adds only the new scene', () => {
    const prompt = buildScenePrompt(bible, scene);
    expect(prompt.startsWith(styleLead(bible))).toBe(true);
    expect(prompt).toContain(`${bible.visualSummary} ${bible.costumeAndGear}`);
    // The moment leads, and the hero picture is only a character sheet (else its pose is copied to every page).
    expect(prompt.indexOf('the hero is flying')).toBeLessThan(prompt.indexOf(bible.visualSummary));
    expect(prompt).toContain('do not reuse its pose');
    expect(prompt).toContain('flying over the rooftops in a colorful futuristic city at sunset, joyful mood');
    expect(prompt).toContain(bible.artStyle);
  });

  it('a book page: the cast of the page, its camera, a natural place phrase', () => {
    const prompt = buildScenePrompt(bible, { action: 'waving', setting: 'beside a tall tree', others: 'a tiny yellow snail', camera: pageCamera(0, 3) });
    expect(prompt).toContain('waving beside a tall tree');
    expect(prompt).toContain('Also in the picture: a tiny yellow snail.');
    expect(prompt).toContain(`Camera: ${pageCamera(0, 3)}.`);
    expect(new Set([0, 1, 2, 3, 4].map((i) => pageCamera(i, 5))).size).toBe(5);
  });

  it('video prompt is a 16:9 ~10s clip ending on a close-up', () => {
    const prompt = buildVideoPrompt(bible, scene);
    expect(prompt).toContain(bible.visualSummary);
    expect(prompt).toMatch(/10-second 16:9/);
    expect(prompt).toMatch(/close-up/);
  });

  it('scene text is sanitized (no Hebrew, no violence)', () => {
    const prompt = buildScenePrompt(bible, { action: 'fighting with a gun', setting: 'עיר destroyed ruins' });
    expect(containsHebrew(prompt)).toBe(false);
    expect(prompt).not.toMatch(/\bgun\b|destroyed|ruins/);
  });
});

describe('buildColoringPrompt', () => {
  it('is English line art of the same character, without the color style anchor', async () => {
    const { buildColoringPrompt, COLORING_PAGE_ANCHOR } = await import('./promptBuilder');
    const bible = buildCharacterBible(kikiDraft());
    const prompt = buildColoringPrompt(bible);
    expect(containsHebrew(prompt)).toBe(false);
    expect(prompt).toContain(bible.visualSummary);
    expect(prompt).toContain(COLORING_PAGE_ANCHOR);
    expect(prompt).not.toContain(bible.artStyle);
  });
});
