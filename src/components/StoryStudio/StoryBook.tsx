import { animate, useMotionValue, useReducedMotion, type AnimationPlaybackControls } from 'framer-motion';
import { ArrowLeft, ArrowRight, LoaderCircle, Maximize2, Minimize2, Moon, Square, Sun, Volume2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { useAppConfig } from '../../hooks/useAppConfig';
import { useFullscreen } from '../../hooks/useFullscreen';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { speakableText, useSpeech } from '../../hooks/useSpeech';
import { downloadImage, downloadStoryPdf } from '../../services/download';
import { onNiqqudAdded, prefetchAllSpeech, prefetchSpeech, primeNiqqud } from '../../services/speechService';
import { addStorySpeech } from '../../services/storage';
import { loadStoryNiqqud, pointedStory } from '../../services/storyNiqqud';
import type { Hero, Story } from '../../types/hero';
import { Button3D } from '../ui/Button3D';
import { DownloadButton } from '../ui/DownloadButton';
import { ReportButton } from '../ui/ReportButton';
import { ShareButton } from '../ui/ShareButton';
import { storySharePack } from '../../services/share';
import { bookSpeechTexts, endSpeech, heroNames } from '../../services/storyService';
import { BackPage, CoverPage, EndPage, ImagePage, SinglePage, TextPage, TitlePage } from './BookPages';
import { BookCover, PageStack, TurnShade, TurningLeaf, type Side } from './BookFrame';
import { playSound } from '../../services/sound';
import { keepScreenOn } from '../../services/wakeLock';
import { BEDTIME_AFTER_READ_MS, BEDTIME_BEFORE_READ_MS, bedtimeQuietMs } from './bedtime';
import { useT } from '../../hooks/useLang';
import { LANG_DIR, translate } from '../../i18n';

interface StoryBookProps {
  story: Story;
  hero: Hero;
  /** The friend's saved hero in a shared book (for the cover picture). */
  friend?: Hero | null;
  /** Omitted = read-only viewing (admin page): no "another story" button. */
  onNewStory?: () => void;
  onBack: () => void;
}

/** One opening of the book: `first` = the page read first (right in a Hebrew book, left in an English one). */
interface Spread {
  first: ReactNode;
  second: ReactNode;
  speak: string;
  label: string;
  imageUrl?: string;
  pageNumber?: number;
}

interface Flip {
  from: number;
  to: number;
  /** 1 = forward (the second page turns over onto the first side), -1 = back. */
  dir: 1 | -1;
  /** Only a "you can turn me" nudge: the next page lifts a little and settles back. */
  hint?: boolean;
}

const FLIP_SECONDS = 0.9;

/**
 * Picture book with real page turns.
 * Wide screens: two-page spread, the leaf rotates in 3D around the spine.
 * Phones: one page at a time, the page turns away over the spine (right edge in Hebrew, left in English).
 * Left/right are intentionally physical here – they are the pages of a book; the book's own language
 * (story.lang) decides the reading direction, not the app language.
 */
const LEAF: Record<Side, { style: CSSProperties; angle: number }> = {
  left: { style: { left: 0, width: '50%', transformOrigin: 'right center' }, angle: 180 },
  right: { style: { left: '50%', width: '50%', transformOrigin: 'left center' }, angle: -180 },
};

export function StoryBook({ story, hero, friend, onNewStory, onBack }: StoryBookProps) {
  const t = useT();
  const wide = useMediaQuery('(min-width: 768px)');
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [flip, setFlip] = useState<Flip | null>(null);
  const bookLang = story.lang ?? 'he';
  const rtl = LANG_DIR[bookLang] === 'rtl';
  /** Physical sides of the reading page and the other page. */
  const firstSide: Side = rtl ? 'right' : 'left';
  const secondSide: Side = rtl ? 'left' : 'right';
  /*
   * 🌙 BEDTIME: the book reads itself – each page is read aloud, then the page turns by itself, up to "the end";
   * the room goes dark around the book (warm, dimmed pages) and the screen stays on. After the end page: "good night".
   * Without a voice the pages still turn, after a quiet pause by the page's length.
   */
  const [bedtime, setBedtime] = useState(false);
  const [goodnight, setGoodnight] = useState(false);
  /** The page whose reading has finished (bedtime goes on from it); -1 = none. */
  const [pageDone, setPageDone] = useState(-1);
  const bedtimeRef = useRef(false);
  const indexRef = useRef(0);
  /** The page bedtime already started reading (so a re-render never reads it twice). */
  const readIndex = useRef(-1);
  const { supported, speaking, loading, failed, speak, stop } = useSpeech({
    tone: story.settings.tone,
    lang: bookLang,
    onEnd: () => {
      if (bedtimeRef.current) setPageDone(indexRef.current);
    },
  });
  const readAloud = useAppConfig().features.readAloud;
  const voiceOn = readAloud && supported;
  const bookRef = useRef<HTMLDivElement>(null);
  const fullscreen = useFullscreen(bookRef);
  /** Height kept free for the toolbar (+ app header when not fullscreen) so the whole book fits. */
  const reserved = fullscreen.active ? 120 : 200;
  const total = story.pages.length;

  // Every Hebrew book is shown with niqqud: what the book lacks (an old book, a page whose niqqud failed) is asked for
  // when it opens (below) and laid over the pages. The voice keeps reading the saved text – its recordings go by it.
  const [found, setFound] = useState<Record<string, string>>({});
  const shown = useMemo(() => pointedStory(story, found), [story, found]);

  const spreads: Spread[] = useMemo(() => {
    const names = heroNames(story, hero);
    const L = bookLang;
    const pageLabel = (n: number) => translate(L, 'book.pageOf', { page: n, total });
    if (wide) {
      return [
        { first: <CoverPage story={shown} hero={hero} friend={friend} />, second: <TitlePage hero={hero} lang={L} side={secondSide} />, speak: story.title, label: translate(L, 'book.cover') },
        ...shown.pages.map((p, i) => ({
          first: <TextPage page={p} total={total} side={firstSide} />,
          second: <ImagePage page={p} side={secondSide} lang={L} />,
          speak: story.pages[i].text,
          label: pageLabel(p.pageNumber),
          imageUrl: p.imageUrl,
          pageNumber: p.pageNumber,
        })),
        { first: <EndPage story={shown} hero={hero} side={firstSide} />, second: <BackPage hero={hero} side={secondSide} />, speak: endSpeech(names, L), label: translate(L, 'book.end') },
      ];
    }
    // Phone: each "spread" is a single page (stored in `first`).
    return [
      { first: <CoverPage story={shown} hero={hero} friend={friend} />, second: null, speak: story.title, label: translate(L, 'book.cover') },
      ...shown.pages.map((p, i) => ({
        first: <SinglePage page={p} total={total} lang={L} />,
        second: null,
        speak: story.pages[i].text,
        label: pageLabel(p.pageNumber),
        imageUrl: p.imageUrl,
        pageNumber: p.pageNumber,
      })),
      { first: <EndPage story={shown} hero={hero} />, second: null, speak: endSpeech(names, L), label: translate(L, 'book.end') },
    ];
  }, [wide, story, shown, hero, friend, total, bookLang, firstSide, secondSide]);

  const last = spreads.length - 1;

  // Prepare the voice of the whole book as soon as it opens, so "הקרא לי" starts right away on every page.
  const speakTexts = useMemo(
    () => bookSpeechTexts(story.title, story.pages.map((p) => p.text), heroNames(story, hero), bookLang).map(speakableText),
    [story, hero, bookLang],
  );
  // Niqqud the book lacks is asked for once, shown as it arrives and kept on the book – only on a reader's own book
  // (not the admin page) – so the next opening, on any device, asks no text again.
  const ownBook = Boolean(onNewStory);
  useEffect(() => {
    const wanted = new Set(speakTexts);
    let unsaved: Record<string, string> = {};
    const stopListening = onNiqqudAdded((plain, pointed) => {
      if (!wanted.has(plain)) return;
      unsaved[plain] = pointed;
      setFound((all) => ({ ...all, [plain]: pointed }));
    });
    const keep = () => {
      if (ownBook && Object.keys(unsaved).length) addStorySpeech(story.id, unsaved);
      unsaved = {};
    };
    void loadStoryNiqqud(story, hero).then((all) => {
      if (Object.keys(all).length) setFound((before) => ({ ...before, ...all }));
      Object.assign(unsaved, all);
      keep();
    });
    return () => {
      stopListening();
      keep();
    };
  }, [speakTexts, story, hero, ownBook]);
  useEffect(() => {
    if (!readAloud) return;
    primeNiqqud(story.speech);
    let cancelled = false;
    void prefetchAllSpeech(speakTexts, { tone: story.settings.tone }, () => cancelled);
    return () => {
      cancelled = true;
    };
  }, [readAloud, speakTexts, story.settings.tone, story.speech]);
  const current = spreads[Math.min(index, last)];
  useEffect(() => {
    indexRef.current = index;
  }, [index]);

  // While a page is being read, quietly prepare the next page's voice so it starts instantly.
  const nextSpeak = spreads[Math.min(index + 1, last)].speak;
  useEffect(() => {
    if (speaking && index < last) prefetchSpeech(speakableText(nextSpeak), { tone: story.settings.tone });
  }, [speaking, index, last, nextSpeak, story.settings.tone]);

  /** How far the current turn has gone: 0 = not lifted, 1 = landed. Moved by the animation or by a finger. */
  const turnProgress = useMotionValue(0);
  const turnAnim = useRef<AnimationPlaybackControls | null>(null);
  useEffect(() => () => turnAnim.current?.stop(), []);

  /** Let the leaf go: on to the next page (1) or back where it was (0), at a speed matching what is left. */
  const settle = useCallback(
    (f: Flip, target: 0 | 1) => {
      const left = target === 1 ? 1 - turnProgress.get() : turnProgress.get();
      const whole = target === 1 && left > 0.99;
      turnAnim.current = animate(turnProgress, target, {
        duration: whole ? FLIP_SECONDS : Math.max(0.2, FLIP_SECONDS * 0.7 * left),
        ease: whole ? [0.645, 0.045, 0.355, 1] : [0.25, 0.6, 0.35, 1],
        onComplete: () => {
          if (target === 1) setIndex(f.to);
          setFlip(null);
        },
      });
    },
    [turnProgress],
  );

  /** Start a turn: the leaf is drawn flat (progress 0) first. */
  const begin = useCallback(
    (dir: 1 | -1): Flip | null => {
      const to = index + dir;
      if ((flip && !flip.hint) || to < 0 || to > last) return null;
      // A nudge in progress becomes the real turn – going on from where the page already is.
      const fromHint = flip?.hint && flip.dir === dir;
      turnAnim.current?.stop();
      stop();
      playSound('page');
      const f: Flip = { from: index, to, dir };
      if (!fromHint) turnProgress.set(0);
      setFlip(f);
      return f;
    },
    [flip, index, last, stop, turnProgress],
  );

  const turn = useCallback(
    (dir: 1 | -1) => {
      if (reduceMotion) {
        const to = index + dir;
        if (flip || to < 0 || to > last) return;
        stop();
        playSound('page');
        setIndex(to);
        return;
      }
      const f = begin(dir);
      if (f) settle(f, 1);
    },
    [reduceMotion, index, flip, last, stop, begin, settle],
  );

  // Open the book with its toolbar in view.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);

  // Keyboard: in a Hebrew book "next" is to the left, in an English book to the right.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') turn(rtl ? 1 : -1);
      if (e.key === 'ArrowRight') turn(rtl ? -1 : 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [turn, rtl]);

  /*
   * "You can turn me": a little while after a page opens, the next page itself lifts at its loose edge and settles
   * back – the very start of a real turn (same leaf, same shadows), so it is part of the book and a tap or drag
   * just carries on from it. Once per page; never after the child has turned by dragging, while reading aloud,
   * or with reduced motion.
   */
  const hinted = useRef(new Set<number>());
  const learnedDrag = useRef(false);
  useEffect(() => {
    if (bedtime || reduceMotion || flip || speaking || index >= last || learnedDrag.current || hinted.current.has(index)) return;
    const timer = window.setTimeout(() => {
      hinted.current.add(index);
      turnProgress.set(0);
      setFlip({ from: index, to: index + 1, dir: 1, hint: true });
      turnAnim.current = animate(turnProgress, [0, 0.11, 0.035, 0.07, 0], {
        duration: 1.8,
        ease: 'easeInOut',
        onComplete: () => setFlip((cur) => (cur?.hint ? null : cur)),
      });
    }, index === 0 ? 2500 : 10000);
    return () => window.clearTimeout(timer);
  }, [bedtime, index, flip, speaking, last, reduceMotion, turnProgress]);

  /** Read page `i` in bedtime – aloud, or (no voice) just a quiet pause. */
  const readInBed = useCallback(
    (i: number) => {
      readIndex.current = i;
      setPageDone(-1);
      if (voiceOn) void speak(spreads[i].speak);
    },
    [voiceOn, speak, spreads],
  );

  const startBedtime = () => {
    bedtimeRef.current = true;
    setBedtime(true);
    setGoodnight(false);
    readInBed(index); // inside the tap: iPad / Safari only let the voice play from a tap
  };

  const endBedtime = useCallback(() => {
    bedtimeRef.current = false;
    readIndex.current = -1;
    setBedtime(false);
    setGoodnight(false);
    setPageDone(-1);
    stop();
  }, [stop]);

  // Each new page in bedtime: a breath after it lands, then read it.
  useEffect(() => {
    if (!bedtime || goodnight || flip || readIndex.current === index) return;
    const timer = window.setTimeout(() => readInBed(index), BEDTIME_BEFORE_READ_MS);
    return () => window.clearTimeout(timer);
  }, [bedtime, goodnight, flip, index, readInBed]);

  // No voice (or it failed on this page): the page is "read" after a quiet pause.
  useEffect(() => {
    if (!bedtime || goodnight || flip || readIndex.current !== index || pageDone === index) return;
    if (voiceOn && !failed) return;
    const timer = window.setTimeout(() => setPageDone(index), bedtimeQuietMs(speakableText(spreads[index].speak)));
    return () => window.clearTimeout(timer);
  }, [bedtime, goodnight, flip, index, pageDone, voiceOn, failed, spreads]);

  // A page was read: turn to the next one – or, after the end page, good night.
  useEffect(() => {
    if (!bedtime || goodnight || flip || pageDone !== index) return;
    const timer = window.setTimeout(() => {
      if (index < last) turn(1);
      else setGoodnight(true);
    }, BEDTIME_AFTER_READ_MS);
    return () => window.clearTimeout(timer);
  }, [bedtime, goodnight, flip, pageDone, index, last, turn]);

  // The screen must not go dark while the book reads itself.
  useEffect(() => (bedtime ? keepScreenOn() : undefined), [bedtime]);

  /*
   * Drag a page with a finger (or the mouse): it lifts and turns under the finger, and on release it finishes the turn
   * (past ~40% or a quick flick) or falls back. Moving toward the spine side = next page (Hebrew: right, English: left).
   * A short move is still a tap (the page buttons turn on click). Reduced motion: a plain swipe.
   */
  const drag = useRef<{ id: number; x0: number; s: number; v: number; t: number; width: number; flip: Flip | null } | null>(null);
  /** A drag ends with a click on the page under the finger – that click must not turn again. */
  const dragged = useRef(false);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    dragged.current = false;
    if ((flip && !flip.hint) || (e.pointerType === 'mouse' && e.button !== 0)) return;
    drag.current = { id: e.pointerId, x0: e.clientX, s: 0, v: 0, t: e.timeStamp, width: e.currentTarget.getBoundingClientRect().width, flip: null };
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const s = rtl ? e.clientX - d.x0 : d.x0 - e.clientX;
    const dt = e.timeStamp - d.t;
    if (dt > 0) d.v = 0.6 * d.v + 0.4 * ((s - d.s) / dt);
    d.s = s;
    d.t = e.timeStamp;
    if (reduceMotion) return;
    if (!d.flip) {
      if (Math.abs(s) < 12) return;
      d.flip = begin(s > 0 ? 1 : -1);
      if (!d.flip) {
        drag.current = null;
        return;
      }
      dragged.current = true;
      learnedDrag.current = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId); // keep following the finger outside the book
      } catch {
        /* pointer already gone */
      }
    }
    const span = d.width * (wide ? 0.7 : 0.8);
    turnProgress.set(Math.min(0.98, Math.max(0, (s * d.flip.dir) / span)));
  };

  const onPointerEnd = (e: ReactPointerEvent<HTMLDivElement>, cancelled = false) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.flip) {
      if (reduceMotion && !cancelled && Math.abs(d.s) > 60) {
        dragged.current = true;
        turn(d.s > 0 ? 1 : -1);
      }
      return;
    }
    const along = d.v * d.flip.dir; // px per ms toward finishing the turn
    const done = !cancelled && (turnProgress.get() > 0.4 ? along > -0.3 : along > 0.35);
    settle(d.flip, done ? 1 : 0);
  };

  /** Page tap → turn, unless it was the end of a drag. */
  const tap = (dir: 1 | -1) => {
    if (dragged.current) {
      dragged.current = false;
      return;
    }
    turn(dir);
  };

  /** How far through the book (0 = cover, 1 = end): the read pages pile up on the first side. */
  const progress = last > 0 ? index / last : 0;
  const readPx = Math.round(2 + 6 * progress);
  const leftPx = Math.round(2 + 6 * (1 - progress));
  const halfStyle = (side: Side): CSSProperties => ({ [side]: 0, width: '50%' });

  /* ---------- Wide: two-page spread ---------- */
  const renderSpread = () => {
    let first = spreads[index].first;
    let second = spreads[index].second;
    let leafNode: ReactNode = null;
    let shades: ReactNode = null;
    if (flip?.dir === 1) {
      // The second page lifts at its outer edge and turns over the spine onto the first side.
      first = spreads[flip.from].first;
      second = spreads[flip.to].second;
      leafNode = <TurningLeaf front={spreads[flip.from].second} back={spreads[flip.to].first} style={LEAF[secondSide].style} from={0} to={LEAF[secondSide].angle} freeEdge={secondSide} progress={turnProgress} />;
      shades = (
        <>
          {/* the page being uncovered comes out of the leaf's shadow, the page being covered goes into it */}
          <TurnShade key="u" spineAt={firstSide} opacity={[0.9, 0.5, 0]} progress={turnProgress} style={halfStyle(secondSide)} />
          <TurnShade key="c" spineAt={secondSide} opacity={[0, 0.15, 0.8]} progress={turnProgress} style={halfStyle(firstSide)} />
        </>
      );
    } else if (flip?.dir === -1) {
      second = spreads[flip.from].second;
      first = spreads[flip.to].first;
      leafNode = <TurningLeaf front={spreads[flip.from].first} back={spreads[flip.to].second} style={LEAF[firstSide].style} from={0} to={LEAF[firstSide].angle} freeEdge={firstSide} progress={turnProgress} />;
      shades = (
        <>
          <TurnShade key="u" spineAt={secondSide} opacity={[0.9, 0.5, 0]} progress={turnProgress} style={halfStyle(firstSide)} />
          <TurnShade key="c" spineAt={firstSide} opacity={[0, 0.15, 0.8]} progress={turnProgress} style={halfStyle(secondSide)} />
        </>
      );
    }
    const right = rtl ? first : second;
    const left = rtl ? second : first;
    return (
      // Width is capped by the window height so the whole open book + buttons fit on screen.
      <BookCover
        spine="center"
        pad="clamp(14px, 2.8%, 28px)"
        className="mx-auto mb-6 aspect-[2/1]"
        style={{ width: `min(100%, calc((100svh - ${reserved}px) * 2))` }}
      >
        <div className="relative h-full w-full" style={{ perspective: 2800 }}>
          <PageStack outward={firstSide} px={readPx} className="inset-y-0" style={halfStyle(firstSide)} />
          <PageStack outward={secondSide} px={leftPx} className="inset-y-0" style={halfStyle(secondSide)} />
          <button type="button" onClick={() => tap(rtl ? -1 : 1)} disabled={rtl ? index === 0 : index === last} aria-label={rtl ? t('book.prev') : t('book.next')} className="absolute inset-y-0 right-0 w-1/2 overflow-hidden rounded-l-sm rounded-r-md">
            {right}
          </button>
          <button type="button" onClick={() => tap(rtl ? 1 : -1)} disabled={rtl ? index === last : index === 0} aria-label={rtl ? t('book.next') : t('book.prev')} className="absolute inset-y-0 left-0 w-1/2 overflow-hidden rounded-l-md rounded-r-sm">
            {left}
          </button>
          {shades}
          {leafNode}
          {/* The crease in the middle of the open book */}
          <div
            className="pointer-events-none absolute inset-y-0 left-1/2 z-10 w-[6%] -translate-x-1/2"
            style={{ background: 'linear-gradient(to right, transparent, rgb(60 35 15 / 0.14) 38%, rgb(60 35 15 / 0.4) 50%, rgb(60 35 15 / 0.14) 62%, transparent)' }}
            aria-hidden
          />
        </div>
      </BookCover>
    );
  };

  /* ---------- Phone: single page ---------- */
  const renderSingle = () => {
    const blank = <div className="h-full w-full bg-[#f5ecd7]" />;
    let base = spreads[index].first;
    let leafNode: ReactNode = null;
    let shade: ReactNode = null;
    // The page turns over its spine edge: right in a Hebrew book, left in an English one.
    const pageStyle: CSSProperties = { left: 0, width: '100%', transformOrigin: rtl ? 'right center' : 'left center' };
    const over = rtl ? 180 : -180;
    const full: CSSProperties = { left: 0, width: '100%' };
    if (flip?.dir === 1) {
      base = spreads[flip.to].first;
      leafNode = <TurningLeaf front={spreads[flip.from].first} back={blank} style={pageStyle} from={0} to={over} freeEdge={secondSide} progress={turnProgress} />;
      shade = <TurnShade spineAt={firstSide} opacity={[0.9, 0.45, 0]} progress={turnProgress} style={full} />;
    } else if (flip?.dir === -1) {
      base = spreads[flip.from].first;
      leafNode = <TurningLeaf front={spreads[flip.to].first} back={blank} style={pageStyle} from={over} to={0} freeEdge={secondSide} progress={turnProgress} />;
      shade = <TurnShade spineAt={firstSide} opacity={[0, 0.45, 0.9]} progress={turnProgress} style={full} />;
    }
    return (
      <BookCover
        spine={firstSide}
        pad="clamp(9px, 3.2%, 16px)"
        className="mx-auto mb-6 aspect-[3/4.3]"
        style={{ width: `min(100%, 34rem, calc((100svh - ${reserved + 40}px) * 0.7))` }}
      >
        <PageStack outward={secondSide} px={Math.round(2 + 4 * (1 - progress))} className="inset-0" />
        <div className="absolute inset-0 overflow-hidden rounded-sm" style={{ perspective: 1600 }}>
          <div className="absolute inset-0">{base}</div>
          {shade}
          {leafNode}
          {/* Shade along the spine edge */}
          <div
            className="pointer-events-none absolute inset-y-0 z-30 w-[7%]"
            style={{ [firstSide]: 0, background: `linear-gradient(to ${secondSide}, rgb(60 35 15 / 0.35), transparent)` }}
            aria-hidden
          />
        </div>
      </BookCover>
    );
  };

  const arrow = (dir: 1 | -1) => (
    <Button3D
      variant={dir === 1 ? 'yellow' : 'white'}
      onClick={() => turn(dir)}
      disabled={(dir === 1 ? index === last : index === 0) || Boolean(flip && !flip.hint)}
      aria-label={dir === 1 ? t('book.next') : t('book.prev')}
      className="size-14 shrink-0 rounded-full !p-0 sm:size-16"
    >
      {(dir === 1) === rtl ? <ArrowLeft className="size-8" aria-hidden /> : <ArrowRight className="size-8" aria-hidden />}
    </Button3D>
  );

  // The book's language decides its direction (page turns, arrows), whatever the app language is.
  return (
    <div lang={bookLang} dir={LANG_DIR[bookLang]} className="mx-auto flex w-full flex-col gap-3">
      {bedtime && <BedtimeSky />}
      <div
        ref={bookRef}
        className={`flex flex-col gap-3 ${fullscreen.active ? `justify-center p-4 ${bedtime ? 'bg-[#2b2a5e]' : 'bg-lab-cream'}` : ''} ${bedtime ? 'relative z-50' : ''}`}
        data-bedtime={bedtime || undefined}
      >
        {/* Toolbar: back · read aloud · page label · fullscreen */}
        {/* One row on phones too: compact buttons, the page label shrinks. */}
        <div className="flex items-center justify-between gap-2">
          <Button3D variant="white" onClick={onBack} aria-label={t('common.back')} className="px-3 sm:px-5">
            {rtl ? <ArrowRight className="size-6" aria-hidden /> : <ArrowLeft className="size-6" aria-hidden />}
            <span className="hidden sm:inline">{t('common.back')}</span>
          </Button3D>
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Button3D
              className="whitespace-nowrap px-3 sm:px-5"
              variant={bedtime ? 'orange' : 'purple'}
              onClick={bedtime ? endBedtime : startBedtime}
              aria-pressed={bedtime}
              aria-label={bedtime ? t('book.bedtimeStop') : t('book.bedtime')}
            >
              {bedtime ? <Sun className="size-6" aria-hidden /> : <Moon className="size-6" aria-hidden />}
              <span className="hidden sm:inline">{bedtime ? t('book.bedtimeStopShort') : t('book.bedtimeShort')}</span>
            </Button3D>
            {readAloud && !bedtime && (
            <Button3D
              className="whitespace-nowrap px-3 sm:px-5"
              variant={speaking || loading ? 'orange' : 'sky'}
              onClick={() => (speaking || loading ? stop() : speak(current.speak))}
              disabled={!supported}
              aria-busy={loading}
              title={supported ? undefined : t('book.noVoice')}
            >
              {loading ? (
                <LoaderCircle className="size-6 animate-spin" aria-hidden />
              ) : speaking ? (
                <Square className="size-6" aria-hidden />
              ) : (
                <Volume2 className="size-6" aria-hidden />
              )}
              {loading ? t('book.voiceLoading') : speaking ? t('book.stop') : t('book.readToMe')}
            </Button3D>
            )}
            {/* Phones show the page number on the page itself (1 / 3). */}
            <span className="hidden truncate rounded-full bg-white px-3 py-1 text-base font-black text-lab-ink/70 shadow-sm sm:inline" aria-live="polite">
              {current.label}
            </span>
          </div>
          {fullscreen.supported ? (
            <Button3D variant="white" onClick={fullscreen.toggle} aria-label={fullscreen.active ? t('book.exitFullscreen') : t('book.fullscreen')} className="px-3 sm:px-5">
              {fullscreen.active ? <Minimize2 className="size-6" aria-hidden /> : <Maximize2 className="size-6" aria-hidden />}
              <span className="hidden sm:inline">{fullscreen.active ? t('book.exit') : t('book.fullscreen')}</span>
            </Button3D>
          ) : (
            <span />
          )}
        </div>
        {failed && (
          <p role="status" className="rounded-2xl bg-lab-orange/30 p-2 text-center font-bold">
            {t('book.voiceFailed')}
          </p>
        )}

        {/* Book with big turn arrows on its sides (Hebrew: right = back, left = next; mirrored by dir in English) */}
        <div className="flex items-center justify-center gap-2 sm:gap-3">
          {wide && arrow(-1)}
          <div
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={(e) => onPointerEnd(e)}
            onPointerCancel={(e) => onPointerEnd(e, true)}
            className={`min-w-0 flex-1 touch-pan-y select-none ${flip ? 'cursor-grabbing' : 'cursor-grab'}`}
            style={bedtime ? { filter: goodnight ? 'brightness(0.4) sepia(0.45)' : 'brightness(0.8) sepia(0.3)', transition: 'filter 2.5s ease' } : undefined}
          >
            {wide ? renderSpread() : renderSingle()}
          </div>
          {wide && arrow(1)}
        </div>
        {goodnight && (
          <button
            type="button"
            onClick={endBedtime}
            className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-3 bg-[#26245a]/90 text-center text-white motion-safe:animate-[bedtime-fade-in_2s_ease]"
          >
            <span className="text-7xl" aria-hidden>
              🌙
            </span>
            <span className="font-display text-4xl font-black">{t('book.goodnight')}</span>
            <span className="text-base font-bold text-white/60">{t('book.goodnightTap')}</span>
          </button>
        )}
        {!wide && (
          <div className="flex items-center justify-between gap-2">
            {arrow(-1)}
            <span className={`text-sm font-bold ${bedtime ? 'text-white/60' : 'text-lab-ink/60'}`}>{t('book.swipe')}</span>
            {arrow(1)}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <ShareButton label={t('book.share')} getPack={() => storySharePack(story, hero, friend)} variant="pink" />
        <DownloadButton label={t('hub.downloadPdf')} variant="green" onDownload={() => downloadStoryPdf(story, hero, friend)} />
        {current.imageUrl && (
          <DownloadButton label={t('book.downloadPicture')} onDownload={() => downloadImage(current.imageUrl!, translate(bookLang, 'book.pageFile', { title: story.title, page: current.pageNumber ?? 0 }))} />
        )}
        {/* Cover / end: the hero's picture (what is drawn there). */}
        <ReportButton getReport={() => ({ what: 'story', name: story.title, image: current.imageUrl ?? hero.imageUrl, page: current.pageNumber })} />
        {index === last && (
          <>
            {onNewStory && (
              <Button3D variant="pink" onClick={onNewStory}>
                {t('book.anotherStory')}
              </Button3D>
            )}
            <Button3D variant="white" onClick={onBack}>
              {t('nav.backToHero')}
            </Button3D>
          </>
        )}
      </div>
      {story.isMock && <p className="text-center text-sm text-lab-ink/50">{t('book.demo')}</p>}
    </div>
  );
}

/** The dark room around the bedtime book: deep night with a few slowly twinkling stars (covers the app header too). */
const STARS = [
  [8, 12, 0], [22, 70, 1.2], [35, 25, 2.1], [52, 8, 0.6], [64, 82, 1.7], [78, 30, 0.3], [90, 60, 2.6], [14, 45, 1.9], [46, 90, 0.9], [84, 14, 1.4],
] as const;

function BedtimeSky() {
  return (
    <div className="pointer-events-none fixed inset-0 z-[45] bg-gradient-to-b from-[#2b2a5e]/95 to-[#3a3470]/95" aria-hidden data-testid="bedtime-sky">
      {STARS.map(([top, left, delay]) => (
        <span
          key={`${top}-${left}`}
          className="absolute size-1 rounded-full bg-amber-100 motion-safe:animate-pulse"
          style={{ top: `${top}%`, left: `${left}%`, animationDelay: `${delay}s`, animationDuration: '3s' }}
        />
      ))}
    </div>
  );
}
