import { getLang, type Lang } from '../i18n';
import { animalName, heroItemName, personalityText, villainName } from '../i18n/options';
import type { Hero, Story, StoryPage, StorySettings } from '../types/hero';
import type { PendingBook } from '../types/pending';
import { getLiveProvider } from './aiService';
import { compressImage } from './imageUtils';
import { heroArtInput } from './mock/heroArt';
import { renderSceneImage } from './mock/sceneImage';
import { mockStoryPlan, type StoryPlan } from './mock/storyTexts';
import { buildDuoScenePrompt, buildScenePrompt } from './promptBuilder';
import { AiError, isOutOfCredits, isRasterDataUrl, PictureFailedError, pictureFailReason, type LiveProvider } from './providers/types';
import { hashString, newId } from './random';
import { speakableText } from './speakable';
import { addNiqqudToPages, primeNiqqud } from './speechService';
import type { storyReader } from './profile';
import { containsHebrew, softenText } from './safety';

/**
 * Illustrated story generation.
 * Live: one text call writes the pages (Hebrew, or English for books made in the English app) + English scene actions, then each page image is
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

/** The same writer for books made in the English app. */
export const STORY_INSTRUCTIONS_EN = STORY_INSTRUCTIONS.replace('stories in Hebrew for children', 'stories in English for children')
  .replace('"title": string (Hebrew)', '"title": string (English)')
  .replace('"text": string (Hebrew, 2-3 short sentences)', '"text": string (English, 2-3 short sentences)');

export const storyInstructions = (lang: Lang): string => (lang === 'en' ? STORY_INSTRUCTIONS_EN : STORY_INSTRUCTIONS);

/**
 * Added only when the child filled in "הפרופיל שלי" (services/profile.ts storyReader) – without it the writer's
 * instructions stay exactly as before. The child's nickname is never sent to the writer.
 */
export const STORY_READER_RULE = `
"reader" tells you about the child who will read the book. reader.age sets the reading level and overrides the
"2-3 short sentences" rule: "4-6" = 1-2 very short sentences a page, simple everyday words, lots of sounds and repetition;
"7-9" = 2-3 short sentences a page; "10+" = 3-4 sentences a page, richer words and a little more plot and humor.
Hebrew only: when a sentence speaks to the reader directly ("you"), use the forms for reader.gender ("girl" = feminine,
"boy" = masculine); with no gender use the plural forms.`;

/** The writer's instructions for this book: with the reader rule only when there is a reader. */
export const storyInstructionsFor = (lang: Lang, reader?: StoryReader): string => storyInstructions(lang) + (reader ? STORY_READER_RULE : '');

export type StoryReader = NonNullable<ReturnType<typeof storyReader>>;

/** Text in the book's language: Hebrew has Hebrew letters; English has letters and no Hebrew at all. */
const inLanguage = (text: string, lang: Lang) => (lang === 'en' ? /\p{L}/u.test(text) && !containsHebrew(text) : containsHebrew(text));

export interface StoryOptions {
  /** The child's nickname ("הפרופיל שלי") – the cover says "מאת …". Never sent to the AI. */
  author?: string;
  /** The child's age / gender ("הפרופיל שלי") – the writer fits the reading level and Hebrew forms to them. */
  reader?: StoryReader;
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
  /** The book's language. Defaults to the app language. */
  lang?: Lang;
  /**
   * Go on with a book that was cut off (services/pendingWork.ts): its words, settings and drawn pages are used as they
   * are; only the missing pages are drawn (the same picture keys – a page the server already drew comes back free).
   */
  resume?: PendingBook;
  /** The book so far – after the words are written and after every page (saved on the device, so it can go on). */
  onCheckpoint?: (book: PendingBook) => void;
}

/** A busy / rate-limited picture is drawn again after a pause (the per-minute quota frees up). */
export const PICTURE_RETRY_DELAYS_MS = [8_000, 20_000] as const;

/** Worth another try: busy / rate limit / timeout / an answer without a picture. Never: no credits, daily limit. */
function pictureRetryable(err: unknown): boolean {
  if (isOutOfCredits(err) || pictureFailReason(err) === 'daily-limit') return false;
  return !(err instanceof AiError) || err.status === undefined || [408, 429, 500, 502, 503, 504].includes(err.status) || /no image/i.test(err.message);
}

/** Merges untrusted model JSON into the mock plan page-by-page (invalid pages keep the mock version). */
export function parseStoryPlan(raw: string, fallback: StoryPlan, lang: Lang = 'he'): StoryPlan {
  let data: { title?: unknown; pages?: unknown };
  try {
    data = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, ''));
  } catch {
    return fallback;
  }
  const pages = Array.isArray(data.pages) ? data.pages : [];
  const title = typeof data.title === 'string' && inLanguage(data.title, lang) ? softenText(data.title.trim()) : fallback.title;

  return {
    ...fallback,
    title,
    pages: fallback.pages.map((mockPage, i) => {
      const page = pages[i] as { text?: unknown; action?: unknown } | undefined;
      const text = typeof page?.text === 'string' && inLanguage(page.text, lang) ? softenText(page.text.trim()) : null;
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
/** An English book: any non-Latin letter is a slip (hero names are kept as they are – see storyPlanGarbled). */
const FOREIGN_LETTER_EN = /[^\P{L}\p{Script=Latin}\p{Script=Hebrew}]/u;

export function storyPlanGarbled(plan: StoryPlan, lang: Lang = 'he'): boolean {
  const foreign = lang === 'en' ? FOREIGN_LETTER_EN : FOREIGN_LETTER;
  return foreign.test(plan.title) || plan.pages.some((p) => foreign.test(p.text));
}

/** Last resort: drops the stray letters (keeps Hebrew, Latin words, digits, punctuation and emoji). */
function scrubPlan(plan: StoryPlan): StoryPlan {
  const scrub = (t: string) => t.replace(/[^\P{L}\p{Script=Hebrew}\p{Script=Latin}]/gu, '');
  return { ...plan, title: scrub(plan.title), pages: plan.pages.map((p) => ({ ...p, text: scrub(p.text) })) };
}

/** Two heroes' names in a language: "קיקי ובובו" / "Kiki & Bobo". */
export const twoNames = (a: string, b: string, lang: Lang): string => (lang === 'en' ? `${a} & ${b}` : `${a} ו${b}`);

/** "קיקי" or, in a shared book, "קיקי ובובו" (in the book's language). */
export function heroNames(story: Story, hero: Hero): string {
  return story.friend ? twoNames(hero.name, story.friend.name, story.lang ?? 'he') : hero.name;
}

/** What "הקרא לי" reads on the last page. */
export const endSpeech = (names: string, lang: Lang = 'he'): string => (lang === 'en' ? `The end. Well done, ${names}!` : `הסוף. כל הכבוד, ${names}!`);

/** Everything "הקרא לי" reads in a book, in reading order: the cover (title), every page, the end page. */
export function bookSpeechTexts(title: string, pages: readonly string[], names: string, lang: Lang = 'he'): string[] {
  return [title, ...pages, endSpeech(names, lang)];
}

/** Mock / fallback text: the friend joins on the first page and the two end as a team. */
export function withFriend(plan: StoryPlan, hero: Hero, friend: Hero, lang: Lang = 'he'): StoryPlan {
  const last = plan.pages.length - 1;
  const both = twoNames(hero.name, friend.name, lang);
  const [fa, fb] = friend.animals.map((a) => (lang === 'en' ? animalName(a, 'en').toLowerCase() : a.nameHe));
  const joins =
    lang === 'en'
      ? ` And along came ${hero.name}’s best friend, ${friend.name} – half ${fa}, half ${fb}! 🤝`
      : ` ואיתו הגיע גם החבר הכי טוב שלו, ${friend.name} – חצי ${fa}, חצי ${fb}! 🤝`;
  const team = lang === 'en' ? ` ${both} gave a giant high five – the best hero team in the world! 🙌` : ` ${both} נתנו כיף ענק – צוות הגיבורים הכי טוב בעולם! 🙌`;
  return {
    ...plan,
    title: plan.title.includes(hero.name) ? plan.title.replace(hero.name, both) : `${both}: ${plan.title}`,
    pages: plan.pages.map((page, i) => {
      const text = i === 0 ? `${page.text}${joins}` : i === last ? `${page.text}${team}` : page.text;
      return { ...page, text };
    }),
  };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The book's words: the AI writer (with niqqud for Hebrew), or the demo texts. */
async function writeStoryPlan(
  hero: Hero,
  friend: Hero | null,
  settings: StorySettings,
  lang: Lang,
  provider: LiveProvider | null,
  mockDelayMs?: number,
  reader?: StoryReader,
): Promise<{ plan: StoryPlan; usedMock: boolean }> {
  const basePlan = mockStoryPlan(hero, settings, lang);
  const mockPlan = friend ? withFriend(basePlan, hero, friend, lang) : basePlan;
  /** A hero as the writer reads it: names in the book's language (the hero keeps Hebrew labels). */
  const describe = (h: Hero) => ({
    name: h.name,
    animals: h.animals.map((a) => animalName(a, lang)),
    powers: h.powers.map((p) => heroItemName(p, 'power', lang)),
    personality: personalityText(h.personality ?? '', lang),
  });

  let plan = mockPlan;
  let usedMock = !provider;
  if (provider) {
    try {
      const input = JSON.stringify({
        hero: describe(hero),
        ...(friend ? { friend: describe(friend) } : {}),
        setting: mockPlan.pages[0].scene.setting,
        arena: settings.arena === 'custom' ? settings.customArena : settings.arena,
        villain: settings.villain ? villainName(settings.villain, lang) : '',
        plot: settings.plot ?? '',
        tone: settings.tone,
        pageCount: settings.pageCount,
        ...(reader ? { reader } : {}),
      });
      // The stronger text model writes the book (the owner's decision after a side-by-side test: it understands the
      // fused hero, keeps the tone and writes natural Hebrew; ~10 s slower, a fraction of a cent). Busy / slow → the light one.
      const write = async () => parseStoryPlan(await provider.generateJson(storyInstructionsFor(lang, reader), input, { quality: 'best' }), mockPlan, lang);
      plan = await write();
      if (plan !== mockPlan && storyPlanGarbled(plan, lang)) {
        // Foreign letters slipped into the Hebrew – ask once more (text is free); otherwise clean them out.
        try {
          const again = await write();
          if (again !== mockPlan && !storyPlanGarbled(again, lang)) plan = again;
        } catch {
          // keep the first version
        }
        if (storyPlanGarbled(plan, lang)) plan = scrubPlan(plan);
      }
      if (plan === mockPlan) usedMock = true;
    } catch {
      usedMock = true;
    }
  } else {
    await wait(mockDelayMs ?? 2600);
  }

  if (provider && !usedMock && lang === 'he') {
    // Niqqud on every page – the child reads it and the voice says it (pages that fail keep the plain text).
    // The title stays plain: it is also the book's name in lists, file names and share messages. Its niqqud and the
    // end page's are kept for the voice only (`speech`) – reading the book never needs a text call.
    const names = friend ? twoNames(hero.name, friend.name, lang) : hero.name;
    // One queue for all of them (a few at a time, under the server's per-minute limit).
    const forVoice = [plan.title, endSpeech(names, lang)].map(speakableText);
    const pointed = await addNiqqudToPages([...plan.pages.map((p) => p.text), ...forVoice], provider);
    const spoken = pointed.slice(plan.pages.length);
    const speech = Object.fromEntries(forVoice.map((t, i) => [t, spoken[i]] as const).filter(([t, p]) => p !== t));
    plan = { ...plan, pages: plan.pages.map((p, i) => ({ ...p, text: pointed[i] })), ...(Object.keys(speech).length ? { speech } : {}) };
  }
  return { plan, usedMock };
}

export async function generateStory(hero: Hero, rawSettings: StorySettings, options: StoryOptions = {}): Promise<Story> {
  const resume = options.resume;
  const settings: StorySettings = resume
    ? resume.settings
    : {
        ...rawSettings,
        customArena: rawSettings.customArena ? softenText(rawSettings.customArena) : undefined,
        villain: rawSettings.villain ? softenText(rawSettings.villain) : undefined,
        plot: rawSettings.plot?.trim() ? softenText(rawSettings.plot.trim().slice(0, 300)) : undefined,
      };
  const provider = options.provider === undefined ? getLiveProvider() : options.provider;
  const seed = resume?.seed ?? hashString(`${hero.id}|${JSON.stringify(settings)}|${Date.now()}`);
  const friend = options.friend && options.friend.id !== hero.id ? options.friend : null;
  const lang = resume?.lang ?? options.lang ?? getLang();
  const jobId = resume?.jobId ?? newId();
  const { plan, usedMock } = resume ? { plan: resume.plan, usedMock: resume.usedMock } : await writeStoryPlan(hero, friend, settings, lang, provider, options.mockDelayMs, options.reader);

  const book: PendingBook = resume
    ? { ...resume, pages: [...resume.pages] }
    : {
        jobId,
        heroId: hero.id,
        ...(friend ? { friendId: friend.id } : {}),
        lang,
        settings,
        plan,
        usedMock,
        seed,
        pages: [],
        startedAt: new Date().toISOString(),
      };
  options.onCheckpoint?.({ ...book, pages: [...book.pages] });

  primeNiqqud(plan.speech); // a resumed book: the voice recorded meanwhile reuses it
  options.onText?.({ title: plan.title, pages: plan.pages.map((p) => p.text) });
  const art = heroArtInput(hero, hero.variant);
  const pages: StoryPage[] = book.pages;
  const retryDelays = options.pictureRetryDelaysMs ?? PICTURE_RETRY_DELAYS_MS;
  if (pages.length > 0) options.onProgress?.(pages.length, plan.pages.length);
  for (const [i, page] of plan.pages.entries()) {
    if (i < pages.length) continue; // drawn before the book was cut off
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
            key: `${jobId}-${i}`, // drawn and paid for once, even if the app closes before the picture arrives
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
    options.onCheckpoint?.({ ...book, pages: [...pages] });
    options.onProgress?.(i + 1, plan.pages.length);
  }

  return {
    id: jobId,
    heroId: hero.id,
    ...(friend ? { friend: { heroId: friend.id, name: friend.name } } : {}),
    lang,
    title: plan.title,
    ...(options.author?.trim() ? { author: options.author.trim() } : {}),
    settings,
    pages,
    isMock: usedMock,
    ...(plan.speech ? { speech: plan.speech } : {}),
    createdAt: new Date().toISOString(),
  };
}
