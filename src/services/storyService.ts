import type { Hero, Story, StoryPage, StorySettings } from '../types/hero';
import { getLiveProvider } from './aiService';
import { compressImage } from './imageUtils';
import { heroArtInput } from './mock/heroArt';
import { renderSceneImage } from './mock/sceneImage';
import { mockStoryPlan, type StoryPlan } from './mock/storyTexts';
import { buildDuoScenePrompt, buildScenePrompt } from './promptBuilder';
import { AiError, isOutOfCredits, isRasterDataUrl, PictureFailedError, pictureFailReason, type LiveProvider } from './providers/types';
import { hashString, newId } from './random';
import { containsHebrew, softenText } from './safety';

/**
 * Illustrated story generation.
 * Live: one text call writes the Hebrew pages + English scene actions, then each page image is
 * generated from the hero's CharacterBible (verbatim) + the page scene, with the hero image as reference.
 * The text falls back to the Mock plan. A page picture that still fails after its retries stops the whole book with
 * PictureFailedError – the child never gets demo (emoji) pages instead of AI pictures; failed pictures cost no credits.
 */

export const STORY_INSTRUCTIONS = `You write short illustrated picture-book stories in Hebrew for children aged 4-9.
You receive JSON describing the hero (name, animals, powers, personality), the setting, an optional villain/challenge,
the tone (funny / adventurous / bedtime / magical / mystery / friendship), an optional "plot" (the child's own idea of what happens) and the exact number of pages.
Return ONLY JSON: { "title": string (Hebrew), "pages": [ { "text": string (Hebrew, 2-3 short sentences),
"action": string (English, what the hero is doing in the illustration, 6-14 words) } ] } with exactly the requested number of pages.
Rules: use the hero's name and animals; give the story a beginning, a playful challenge, the hero using a power, and a happy ending.
If "plot" is not empty, build the whole story around it – it is the child's idea, so follow it closely (as a kid-safe, friendly version).
Villains are goofy and end up as friends. No violence, no blood, no fear, no death. Bedtime tone = calm and cozy ending with sleep.\nMagical = wonder and sparkly magic; mystery = a playful detective puzzle solved with clues (never scary); friendship = kindness and making a new friend.
"action" must be English only, kid-safe and visual.
If "friend" is given, it is a second hero who teams up with the main hero as a best friend: both heroes are in EVERY page,
each one uses their own power at least once, they solve the challenge together, and "action" describes what both are doing.`;

export interface StoryOptions {
  provider?: LiveProvider | null;
  mockDelayMs?: number;
  /** A second hero from the gallery who joins the adventure (both appear on every page). */
  friend?: Hero | null;
  /** Progress for the loading screen: pages illustrated so far. */
  onProgress?: (done: number, total: number) => void;
  /** The book's words are ready (before the pictures are drawn) – e.g. to start recording the read-aloud. */
  onText?: (text: { title: string; pages: string[] }) => void;
  /** Pauses before drawing a failed page again (tests pass short ones). */
  pictureRetryDelaysMs?: readonly number[];
}

/** A busy / rate-limited picture is drawn again after a pause (the per-minute quota frees up). */
export const PICTURE_RETRY_DELAYS_MS = [8_000, 20_000] as const;

/** Worth another try: busy / rate limit / timeout / an answer without a picture. Never: no credits, daily limit. */
function pictureRetryable(err: unknown): boolean {
  if (isOutOfCredits(err) || pictureFailReason(err) === 'daily-limit') return false;
  return !(err instanceof AiError) || err.status === undefined || [408, 429, 500, 502, 503, 504].includes(err.status) || /no image/i.test(err.message);
}

/** Merges untrusted model JSON into the mock plan page-by-page (invalid pages keep the mock version). */
export function parseStoryPlan(raw: string, fallback: StoryPlan): StoryPlan {
  let data: { title?: unknown; pages?: unknown };
  try {
    data = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, ''));
  } catch {
    return fallback;
  }
  const pages = Array.isArray(data.pages) ? data.pages : [];
  const title = typeof data.title === 'string' && containsHebrew(data.title) ? softenText(data.title.trim()) : fallback.title;

  return {
    ...fallback,
    title,
    pages: fallback.pages.map((mockPage, i) => {
      const page = pages[i] as { text?: unknown; action?: unknown } | undefined;
      const text = typeof page?.text === 'string' && containsHebrew(page.text) ? softenText(page.text.trim()) : null;
      const action = typeof page?.action === 'string' && page.action.trim() && !containsHebrew(page.action) ? softenText(page.action.trim()) : null;
      return {
        ...mockPage,
        text: text ?? mockPage.text,
        scene: action ? { ...mockPage.scene, action } : mockPage.scene,
      };
    }),
  };
}

/**
 * Letters from another script inside the Hebrew text – the model sometimes slips, e.g. "המצחיχη" (Greek) for
 * "המצחיק". Any non-Hebrew, non-Latin letter, or a Latin letter glued to a Hebrew one, counts.
 */
const FOREIGN_LETTER = /[^\P{L}\p{Script=Hebrew}\p{Script=Latin}]|\p{Script=Hebrew}\p{Script=Latin}|\p{Script=Latin}\p{Script=Hebrew}/u;

export function storyPlanGarbled(plan: StoryPlan): boolean {
  return FOREIGN_LETTER.test(plan.title) || plan.pages.some((p) => FOREIGN_LETTER.test(p.text));
}

/** Last resort: drops the stray letters (keeps Hebrew, Latin words, digits, punctuation and emoji). */
function scrubPlan(plan: StoryPlan): StoryPlan {
  const scrub = (t: string) => t.replace(/[^\P{L}\p{Script=Hebrew}\p{Script=Latin}]/gu, '');
  return { ...plan, title: scrub(plan.title), pages: plan.pages.map((p) => ({ ...p, text: scrub(p.text) })) };
}

/** "קיקי" or, in a shared book, "קיקי ובובו". */
export function heroNames(story: Story, hero: Hero): string {
  return story.friend ? `${hero.name} ו${story.friend.name}` : hero.name;
}

/** What "הקרא לי" reads on the last page. */
export const endSpeech = (names: string): string => `הסוף. כל הכבוד, ${names}!`;

/** Everything "הקרא לי" reads in a book, in reading order: the cover (title), every page, the end page. */
export function bookSpeechTexts(title: string, pages: readonly string[], names: string): string[] {
  return [title, ...pages, endSpeech(names)];
}

/** Mock / fallback text: the friend joins on the first page and the two end as a team. */
export function withFriend(plan: StoryPlan, hero: Hero, friend: Hero): StoryPlan {
  const last = plan.pages.length - 1;
  return {
    ...plan,
    title: plan.title.includes(hero.name) ? plan.title.replace(hero.name, `${hero.name} ו${friend.name}`) : `${hero.name} ו${friend.name}: ${plan.title}`,
    pages: plan.pages.map((page, i) => {
      const text =
        i === 0
          ? `${page.text} ואיתו הגיע גם החבר הכי טוב שלו, ${friend.name} – חצי ${friend.animals[0].nameHe}, חצי ${friend.animals[1].nameHe}! 🤝`
          : i === last
            ? `${page.text} ${hero.name} ו${friend.name} נתנו כיף ענק – צוות הגיבורים הכי טוב בעולם! 🙌`
            : page.text;
      return { ...page, text };
    }),
  };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function generateStory(hero: Hero, rawSettings: StorySettings, options: StoryOptions = {}): Promise<Story> {
  const settings: StorySettings = {
    ...rawSettings,
    customArena: rawSettings.customArena ? softenText(rawSettings.customArena) : undefined,
    villain: rawSettings.villain ? softenText(rawSettings.villain) : undefined,
    plot: rawSettings.plot?.trim() ? softenText(rawSettings.plot.trim().slice(0, 300)) : undefined,
  };
  const provider = options.provider === undefined ? getLiveProvider() : options.provider;
  const seed = hashString(`${hero.id}|${JSON.stringify(settings)}|${Date.now()}`);
  const friend = options.friend && options.friend.id !== hero.id ? options.friend : null;
  const basePlan = mockStoryPlan(hero, settings);
  const mockPlan = friend ? withFriend(basePlan, hero, friend) : basePlan;

  let plan = mockPlan;
  let usedMock = !provider;
  if (provider) {
    try {
      const input = JSON.stringify({
        hero: { name: hero.name, animals: hero.animals.map((a) => a.nameHe), powers: hero.powers, personality: hero.personality ?? '' },
        ...(friend
          ? { friend: { name: friend.name, animals: friend.animals.map((a) => a.nameHe), powers: friend.powers, personality: friend.personality ?? '' } }
          : {}),
        setting: mockPlan.pages[0].scene.setting,
        arena: settings.arena === 'custom' ? settings.customArena : settings.arena,
        villain: settings.villain ?? '',
        plot: settings.plot ?? '',
        tone: settings.tone,
        pageCount: settings.pageCount,
      });
      const write = async () => parseStoryPlan(await provider.generateJson(STORY_INSTRUCTIONS, input), mockPlan);
      plan = await write();
      if (plan !== mockPlan && storyPlanGarbled(plan)) {
        // Foreign letters slipped into the Hebrew – ask once more (text is free); otherwise clean them out.
        try {
          const again = await write();
          if (again !== mockPlan && !storyPlanGarbled(again)) plan = again;
        } catch {
          // keep the first version
        }
        if (storyPlanGarbled(plan)) plan = scrubPlan(plan);
      }
      if (plan === mockPlan) usedMock = true;
    } catch {
      usedMock = true;
    }
  } else {
    await wait(options.mockDelayMs ?? 2600);
  }

  options.onText?.({ title: plan.title, pages: plan.pages.map((p) => p.text) });
  const art = heroArtInput(hero, hero.variant);
  const pages: StoryPage[] = [];
  const retryDelays = options.pictureRetryDelaysMs ?? PICTURE_RETRY_DELAYS_MS;
  for (const [i, page] of plan.pages.entries()) {
    const imagePrompt = friend ? buildDuoScenePrompt(hero.characterBible, friend.characterBible, page.scene) : buildScenePrompt(hero.characterBible, page.scene);
    let imageUrl: string | null = null;
    if (provider?.canGenerateImages) {
      const heroRef = isRasterDataUrl(hero.imageUrl) ? hero.imageUrl : undefined;
      const friendRef = friend && isRasterDataUrl(friend.imageUrl) ? friend.imageUrl : undefined;
      for (let attempt = 0; imageUrl === null; attempt++) {
        try {
          const raw = await provider.generateImage({
            prompt: imagePrompt,
            negativePrompt: hero.characterBible.negativePrompt,
            aspectRatio: '1:1', // square = fills a whole book page
            // Two heroes: both pictures, in the order the prompt names them (only when both are real pictures).
            referenceImage: heroRef,
            extraReferenceImages: heroRef && friendRef ? [friendRef] : undefined,
          });
          imageUrl = await compressImage(raw, 900);
        } catch (err) {
          if (isOutOfCredits(err)) throw err;
          if (attempt >= retryDelays.length || !pictureRetryable(err)) throw new PictureFailedError(pictureFailReason(err), err);
          await wait(retryDelays[attempt]);
        }
      }
    }
    pages.push({
      pageNumber: i + 1,
      text: page.text,
      imagePrompt,
      imageUrl:
        imageUrl ??
        renderSceneImage({
          arena: settings.arena,
          tone: settings.tone,
          beat: page.beat,
          hero: art,
          villainEmoji: plan.villainEmoji,
          powerEmoji: plan.powerEmoji,
          seed: seed + i,
        }),
    });
    options.onProgress?.(i + 1, plan.pages.length);
  }

  return {
    id: newId(),
    heroId: hero.id,
    ...(friend ? { friend: { heroId: friend.id, name: friend.name } } : {}),
    title: plan.title,
    settings,
    pages,
    isMock: usedMock,
    createdAt: new Date().toISOString(),
  };
}
