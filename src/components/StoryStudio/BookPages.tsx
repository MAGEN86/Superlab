import { useLayoutEffect, useRef, useState, type ReactNode, type SyntheticEvent } from 'react';
import { translate, type Lang } from '../../i18n';
import { animalName } from '../../i18n/options';
import { endPageTexts } from '../../services/storyNiqqud';
import { heroNames } from '../../services/storyService';
import type { Hero, Story, StoryPage } from '../../types/hero';

/** The individual paper pages of the picture book. All are full-size boxes inside a page slot. Texts are in the BOOK's language. */

function Paper({ children, className = '', side }: { children: ReactNode; className?: string; side?: 'left' | 'right' }) {
  // Soft shadow toward the spine makes the open book look real.
  // The page curves down into the spine: darker right at the fold, a soft light band, then flat paper.
  const spine = side
    ? `linear-gradient(to ${side === 'left' ? 'left' : 'right'}, rgb(80 50 20 / 0.22), rgb(80 50 20 / 0.06) 5%, rgb(255 255 255 / 0.35) 8%, transparent 16%)`
    : null;
  // Old-paper warmth toward the edges.
  const paper = 'radial-gradient(ellipse at center, transparent 55%, rgb(150 110 50 / 0.1))';
  return (
    <div
      className={`@container relative flex h-full w-full flex-col overflow-hidden bg-[#fdf6e4] ${className}`}
      style={{ backgroundImage: spine ? `${spine}, ${paper}` : paper }}
    >
      {children}
    </div>
  );
}

/** Cover: the hero's picture – two overlapping pictures when a friend joined (friend = their saved hero, if found). */
export function CoverPage({ story, hero, friend }: { story: Story; hero: Hero; friend?: Hero | null }) {
  const lang = story.lang ?? 'he';
  return (
    <div className="@container flex h-full w-full flex-col items-center justify-center gap-[4cqw] bg-gradient-to-br from-lab-purple via-[#6d28d9] to-lab-pink p-[6cqw] text-center text-white">
      <span className="rounded-full bg-white/20 px-4 py-1 text-[max(0.75rem,3.5cqw)] font-bold">{translate(lang, 'book.illustrated')}</span>
      <h2 className="font-display text-[max(1.25rem,8cqw)] leading-tight font-black drop-shadow">{story.title}</h2>
      {story.friend && friend ? (
        <div className="flex items-center">
          <img src={hero.imageUrl} alt="" draggable={false} className="z-10 aspect-square w-[34cqw] rounded-full border-4 border-white object-cover shadow-xl" />
          <img src={friend.imageUrl} alt="" draggable={false} className="-ms-[6cqw] aspect-square w-[34cqw] rounded-full border-4 border-white object-cover shadow-xl" />
        </div>
      ) : (
        <img src={hero.imageUrl} alt="" draggable={false} className="aspect-square w-[42cqw] rounded-full border-4 border-white object-cover shadow-xl" />
      )}
      <p className="text-[max(0.9rem,4.5cqw)] font-bold opacity-90">
        {story.friend ? translate(lang, 'book.heroesOf', { names: heroNames(story, hero) }) : translate(lang, 'book.heroOf', { name: hero.name })}
      </p>
      {story.author && <p className="-mt-[2cqw] text-[max(0.8rem,3.8cqw)] font-bold text-lab-yellow">✍️ {translate(lang, 'book.by', { name: story.author })}</p>}
    </div>
  );
}

export function TitlePage({ hero, lang = 'he', side = 'left' }: { hero: Hero; lang?: Lang; side?: 'left' | 'right' }) {
  return (
    <Paper side={side} className="items-center justify-center gap-3 p-6 text-center">
      <p className="text-[max(1rem,4cqw)] font-bold tracking-widest text-lab-purple/70">~ ✦ ~</p>
      <p className="font-display text-[max(1.4rem,9cqw)] font-black">{hero.name}</p>
      <p className="text-lg text-lab-ink/70">
        {lang === 'en'
          ? translate(lang, 'book.halfHalf', { a: animalName(hero.animals[0], 'en').toLowerCase(), b: animalName(hero.animals[1], 'en').toLowerCase() })
          : translate(lang, 'book.halfHalf', { a: hero.animals[0].nameHe, b: hero.animals[1].nameHe })}
      </p>
      <p className="mt-4 text-base text-lab-ink/50">{translate(lang, 'book.madeIn')}</p>
    </Paper>
  );
}

/** Smallest font for page text (px): still easy to read. */
const MIN_TEXT_PX = 13;

/**
 * Page text in the vertical middle of its box. A long page (English is longer than Hebrew, AI pages vary) shrinks
 * its font step by step until it fits, so a page never needs scrolling; short pages keep the big size.
 */
function FitText({ text, className, boxClassName = '' }: { text: string; className: string; boxClassName?: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const box = boxRef.current;
    const p = textRef.current;
    if (!box || !p) return;
    const fit = () => {
      p.style.fontSize = '';
      let size = parseFloat(getComputedStyle(p).fontSize) || 16;
      while (p.offsetHeight > box.clientHeight + 1 && size > MIN_TEXT_PX) {
        size -= 1;
        p.style.fontSize = `${size}px`;
      }
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => observer.disconnect();
  }, [text]);
  return (
    <div ref={boxRef} className={`flex min-h-0 flex-1 flex-col justify-center overflow-y-auto ${boxClassName}`}>
      <p ref={textRef} className={className}>
        {text}
      </p>
    </div>
  );
}

export function TextPage({ page, total, side }: { page: StoryPage; total: number; side?: 'left' | 'right' }) {
  return (
    <Paper side={side} className="p-5 sm:p-8">
      {/* Text sits in the vertical middle of the page, aligned to the right (start in RTL). */}
      <FitText text={page.text} className="font-display text-start text-[max(1.1rem,6.2cqw)] leading-[1.8]" />
      <p className="text-center text-sm font-bold text-lab-ink/40">
        {page.pageNumber} / {total}
      </p>
    </Paper>
  );
}

/**
 * Full-page illustration (as big as possible for kids).
 * Square pictures fill the page; wide (16:9) pictures are shown whole, edge to edge, over a soft blurred
 * copy of themselves so the page never looks empty.
 */
export function ImagePage({ page, side, lang = 'he' }: { page: StoryPage; side?: 'left' | 'right'; lang?: Lang }) {
  const [wide, setWide] = useState(false);
  const onLoad = (e: SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    setWide(img.naturalWidth > img.naturalHeight * 1.2);
  };
  return (
    <Paper side={side} className="relative items-center justify-center overflow-hidden p-[1.2cqw]">
      {wide && <img src={page.imageUrl} alt="" aria-hidden draggable={false} className="absolute inset-0 size-full scale-110 object-cover opacity-60 blur-xl" />}
      <img
        src={page.imageUrl}
        alt={translate(lang, 'book.pictureFor', { page: page.pageNumber })}
        draggable={false}
        onLoad={onLoad}
        className={`relative rounded-xl border-[3px] border-lab-ink/80 shadow-md ${wide ? 'w-full object-contain' : 'size-full object-cover'}`}
      />
    </Paper>
  );
}

/** Phone view: illustration on top, text below, on one page. */
export function SinglePage({ page, total, lang = 'he' }: { page: StoryPage; total: number; lang?: Lang }) {
  return (
    <Paper className="gap-3 p-3">
      <img
        src={page.imageUrl}
        alt={translate(lang, 'book.pictureFor', { page: page.pageNumber })}
        draggable={false}
        className="aspect-[4/3] w-full rounded-xl border-[3px] border-lab-ink/80 object-cover"
      />
      <FitText text={page.text} boxClassName="px-1" className="font-display text-start text-[max(1.05rem,5.5cqw)] leading-[1.8]" />
      <p className="text-center text-sm font-bold text-lab-ink/40">
        {page.pageNumber} / {total}
      </p>
    </Paper>
  );
}

export function EndPage({ story, hero, side }: { story: Story; hero: Hero; side?: 'left' | 'right' }) {
  const { end, wellDone } = endPageTexts(story, hero);
  return (
    <Paper side={side} className="items-center justify-center gap-4 p-6 text-center">
      <p className="font-display text-[14cqw] font-black text-lab-purple">{end}</p>
      <p className="text-5xl" aria-hidden>
        🎉
      </p>
      <p className="text-xl font-bold">{wellDone}</p>
    </Paper>
  );
}

export function BackPage({ hero, side }: { hero: Hero; side?: 'left' | 'right' }) {
  return (
    <Paper side={side} className="items-center justify-center p-6">
      <img src={hero.imageUrl} alt="" draggable={false} className="aspect-square w-2/3 max-w-[260px] rounded-3xl border-[3px] border-lab-ink object-cover shadow-soft" />
    </Paper>
  );
}
