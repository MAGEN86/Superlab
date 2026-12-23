import type { Hero, Story } from '../types/hero';
import { translate } from '../i18n';
import { getSpeechProvider } from './aiService';
import type { LiveProvider } from './providers/types';
import { isPointed, mergeNiqqud } from './niqqud';
import { speakableText } from './speakable';
import { niqqudOnce, NIQQUD_PARALLEL, primeNiqqud } from './speechService';
import { bookSpeechTexts, endSpeech, heroNames } from './storyService';

/**
 * EVERY HEBREW BOOK IS SHOWN WITH NIQQUD. A new book is pointed while it is written (storyService); a book without it –
 * an old one, a demo-text one, a page whose niqqud failed – is pointed when it is opened, downloaded or shared, and the
 * marks are kept on the book (`Story.speech`). The saved page text itself never changes (it is the key of the page's
 * recording): the marks are laid over it only for showing.
 */

type Speech = Readonly<Record<string, string>>;

/** The end page's fixed words (the names' niqqud comes with the book). */
const END_POINTED = 'הַסּוֹף. כָּל הַכָּבוֹד';

const isHebrew = (story: Story) => (story.lang ?? 'he') === 'he';

const showText = (text: string, speech: Speech): string => (isPointed(text) ? text : mergeNiqqud(text, speech[speakableText(text)] ?? ''));

/** The book as it is shown: title and pages with every niqqud it has. English books are returned as they are. */
export function pointedStory(story: Story, extra: Speech = {}): Story {
  if (!isHebrew(story)) return story;
  const speech = { ...story.speech, ...extra };
  return { ...story, speech, title: showText(story.title, speech), pages: story.pages.map((p) => ({ ...p, text: showText(p.text, speech) })) };
}

/** The end page's two lines, in the book's language ("הסוף" / "כל הכבוד, …!") – with niqqud in a Hebrew book. */
export function endPageTexts(story: Story, hero: Hero): { end: string; wellDone: string } {
  const lang = story.lang ?? 'he';
  const names = heroNames(story, hero);
  const end = translate(lang, 'book.end');
  const wellDone = translate(lang, 'book.wellDone', { names });
  if (!isHebrew(story)) return { end, wellDone };
  const saved = story.speech?.[speakableText(endSpeech(names))] ?? '';
  const point = (text: string) => mergeNiqqud(mergeNiqqud(text, saved), END_POINTED);
  return { end: point(end), wellDone: point(wellDone) };
}

/** What still has no niqqud (as the voice reads it, in reading order). */
export function missingNiqqud(story: Story, hero: Hero): string[] {
  if (!isHebrew(story)) return [];
  const texts = bookSpeechTexts(story.title, story.pages.map((p) => p.text), heroNames(story, hero)).map(speakableText);
  return [...new Set(texts)].filter((text) => /[א-ת]/.test(text) && !isPointed(text) && !isPointed(story.speech?.[text] ?? ''));
}

/** Asks the AI for the missing niqqud (free text calls, a few at a time). Never throws; without AI → nothing. */
export async function loadStoryNiqqud(story: Story, hero: Hero, provider: LiveProvider | null = getSpeechProvider()): Promise<Record<string, string>> {
  primeNiqqud(story.speech);
  const missing = missingNiqqud(story, hero);
  const found: Record<string, string> = {};
  if (!provider || missing.length === 0) return found;
  let next = 0;
  const worker = async () => {
    while (next < missing.length) {
      const text = missing[next++];
      const pointed = await niqqudOnce(text, provider);
      if (pointed !== text) found[text] = pointed;
    }
  };
  await Promise.all(Array.from({ length: Math.min(NIQQUD_PARALLEL, missing.length) }, worker));
  return found;
}

/** A book on its way to a file is waited for this long; then it is made with the niqqud it has. */
const FILE_WAIT_MS = 15_000;

/** The book ready for the PDF: with niqqud, also when it was never opened since niqqud came to the app. */
export async function storyWithNiqqud(story: Story, hero: Hero): Promise<Story> {
  if (missingNiqqud(story, hero).length === 0) return pointedStory(story);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<Record<string, string>>((resolve) => (timer = setTimeout(() => resolve({}), FILE_WAIT_MS)));
  const found = await Promise.race([loadStoryNiqqud(story, hero), late]);
  clearTimeout(timer);
  return pointedStory(story, found);
}
