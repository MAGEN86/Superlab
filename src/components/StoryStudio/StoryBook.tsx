import { motion, useReducedMotion, type PanInfo } from 'framer-motion';
import { ArrowLeft, ArrowRight, LoaderCircle, Maximize2, Minimize2, Square, Volume2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useAppConfig } from '../../hooks/useAppConfig';
import { useFullscreen } from '../../hooks/useFullscreen';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { speakableText, useSpeech } from '../../hooks/useSpeech';
import { downloadImage, downloadStoryPdf } from '../../services/download';
import { prefetchAllSpeech, prefetchSpeech } from '../../services/speechService';
import type { Hero, Story } from '../../types/hero';
import { Button3D } from '../ui/Button3D';
import { DownloadButton } from '../ui/DownloadButton';
import { ReportButton } from '../ui/ReportButton';
import { ShareButton } from '../ui/ShareButton';
import { storySharePack } from '../../services/share';
import { endSpeech, heroNames } from '../../services/storyService';
import { BackPage, CoverPage, EndPage, ImagePage, SinglePage, TextPage, TitlePage } from './BookPages';
import { playSound } from '../../services/sound';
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
}

const FLIP_SECONDS = 0.85;

/**
 * Picture book with real page turns.
 * Wide screens: two-page spread, the leaf rotates in 3D around the spine.
 * Phones: one page at a time, the page turns away over the spine (right edge in Hebrew, left in English).
 * Left/right are intentionally physical here – they are the pages of a book; the book's own language
 * (story.lang) decides the reading direction, not the app language.
 */
type Side = 'left' | 'right';
const LEAF: Record<Side, { style: CSSProperties; angle: number }> = {
  left: { style: { left: 0, width: '50%', transformOrigin: 'right center' }, angle: 180 },
  right: { style: { left: '50%', width: '50%', transformOrigin: 'left center' }, angle: -180 },
};

/**
 */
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
  const { supported, speaking, loading, failed, speak, stop } = useSpeech({ tone: story.settings.tone, lang: bookLang });
  const readAloud = useAppConfig().features.readAloud;
  const bookRef = useRef<HTMLDivElement>(null);
  const fullscreen = useFullscreen(bookRef);
  /** Height kept free for the toolbar (+ app header when not fullscreen) so the whole book fits. */
  const reserved = fullscreen.active ? 100 : 175;
  const total = story.pages.length;

  const spreads: Spread[] = useMemo(() => {
    const names = heroNames(story, hero);
    const L = bookLang;
    const pageLabel = (n: number) => translate(L, 'book.pageOf', { page: n, total });
    if (wide) {
      return [
        { first: <CoverPage story={story} hero={hero} friend={friend} />, second: <TitlePage hero={hero} lang={L} side={secondSide} />, speak: story.title, label: translate(L, 'book.cover') },
        ...story.pages.map((p) => ({
          first: <TextPage page={p} total={total} side={firstSide} />,
          second: <ImagePage page={p} side={secondSide} lang={L} />,
          speak: p.text,
          label: pageLabel(p.pageNumber),
          imageUrl: p.imageUrl,
          pageNumber: p.pageNumber,
        })),
        { first: <EndPage names={names} side={firstSide} lang={L} />, second: <BackPage hero={hero} side={secondSide} />, speak: endSpeech(names, L), label: translate(L, 'book.end') },
      ];
    }
    // Phone: each "spread" is a single page (stored in `first`).
    return [
      { first: <CoverPage story={story} hero={hero} friend={friend} />, second: null, speak: story.title, label: translate(L, 'book.cover') },
      ...story.pages.map((p) => ({
        first: <SinglePage page={p} total={total} lang={L} />,
        second: null,
        speak: p.text,
        label: pageLabel(p.pageNumber),
        imageUrl: p.imageUrl,
        pageNumber: p.pageNumber,
      })),
      { first: <EndPage names={names} lang={L} />, second: null, speak: endSpeech(names, L), label: translate(L, 'book.end') },
    ];
  }, [wide, story, hero, friend, total, bookLang, firstSide, secondSide]);

  const last = spreads.length - 1;

  // Prepare the voice of the whole book as soon as it opens, so "הקרא לי" starts right away on every page.
  const speakTexts = useMemo(() => spreads.map((s) => speakableText(s.speak)), [spreads]);
  useEffect(() => {
    if (!readAloud) return;
    let cancelled = false;
    void prefetchAllSpeech(speakTexts, { tone: story.settings.tone }, () => cancelled);
    return () => {
      cancelled = true;
    };
  }, [readAloud, speakTexts, story.settings.tone]);
  const current = spreads[Math.min(index, last)];

  // While a page is being read, quietly prepare the next page's voice so it starts instantly.
  const nextSpeak = spreads[Math.min(index + 1, last)].speak;
  useEffect(() => {
    if (speaking && index < last) prefetchSpeech(speakableText(nextSpeak), { tone: story.settings.tone });
  }, [speaking, index, last, nextSpeak, story.settings.tone]);

  const turn = useCallback(
    (dir: 1 | -1) => {
      if (flip) return;
      const to = index + dir;
      if (to < 0 || to > last) return;
      stop();
      playSound('page');
      if (reduceMotion) setIndex(to);
      else setFlip({ from: index, to, dir });
    },
    [flip, index, last, stop, reduceMotion],
  );

  const finishFlip = () => {
    if (!flip) return;
    setIndex(flip.to);
    setFlip(null);
  };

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

  // Swipe toward the spine side = next page (Hebrew: to the right, English: to the left).
  const onPanEnd = (_: unknown, info: PanInfo) => {
    const x = rtl ? info.offset.x : -info.offset.x;
    if (x > 60) turn(1);
    else if (x < -60) turn(-1);
  };

  const leaf = (front: ReactNode, back: ReactNode, style: CSSProperties, from: number, to: number) => (
    <motion.div
      className="absolute inset-y-0 z-20"
      style={{ ...style, transformStyle: 'preserve-3d' }}
      initial={{ rotateY: from }}
      animate={{ rotateY: to }}
      transition={{ duration: FLIP_SECONDS, ease: [0.645, 0.045, 0.355, 1] }}
      onAnimationComplete={finishFlip}
    >
      <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden' }}>
        {front}
        <motion.div
          className="pointer-events-none absolute inset-0 bg-lab-ink"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 0.25, 0] }}
          transition={{ duration: FLIP_SECONDS }}
        />
      </div>
      <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}>
        {back}
      </div>
    </motion.div>
  );

  /* ---------- Wide: two-page spread ---------- */
  const renderSpread = () => {
    let first = spreads[index].first;
    let second = spreads[index].second;
    let leafNode: ReactNode = null;
    if (flip?.dir === 1) {
      // The second page lifts at its outer edge and turns over the spine onto the first side.
      first = spreads[flip.from].first;
      second = spreads[flip.to].second;
      leafNode = leaf(spreads[flip.from].second, spreads[flip.to].first, LEAF[secondSide].style, 0, LEAF[secondSide].angle);
    } else if (flip?.dir === -1) {
      second = spreads[flip.from].second;
      first = spreads[flip.to].first;
      leafNode = leaf(spreads[flip.from].first, spreads[flip.to].second, LEAF[firstSide].style, 0, LEAF[firstSide].angle);
    }
    const right = rtl ? first : second;
    const left = rtl ? second : first;
    return (
      // Width is capped by the window height so the whole open book + buttons fit on screen.
      <div
        className="relative mx-auto aspect-[2/1] rounded-2xl bg-lab-ink p-2 shadow-soft sm:p-3"
        style={{ perspective: 2800, width: `min(100%, calc((100svh - ${reserved}px) * 2))` }}
      >
        <div className="relative h-full w-full">
          <button type="button" onClick={() => turn(rtl ? -1 : 1)} disabled={rtl ? index === 0 : index === last} aria-label={rtl ? t('book.prev') : t('book.next')} className="absolute inset-y-0 right-0 w-1/2 overflow-hidden rounded-l-lg">
            {right}
          </button>
          <button type="button" onClick={() => turn(rtl ? 1 : -1)} disabled={rtl ? index === last : index === 0} aria-label={rtl ? t('book.next') : t('book.prev')} className="absolute inset-y-0 left-0 w-1/2 overflow-hidden rounded-r-lg">
            {left}
          </button>
          {leafNode}
          <div className="pointer-events-none absolute inset-y-0 left-1/2 z-10 w-1 -translate-x-1/2 bg-lab-ink/30" aria-hidden />
        </div>
      </div>
    );
  };

  /* ---------- Phone: single page ---------- */
  const renderSingle = () => {
    const blank = <div className="h-full w-full bg-[#f5ecd7]" />;
    let base = spreads[index].first;
    let leafNode: ReactNode = null;
    // The page turns over its spine edge: right in a Hebrew book, left in an English one.
    const pageStyle: CSSProperties = { left: 0, width: '100%', transformOrigin: rtl ? 'right center' : 'left center' };
    const over = rtl ? 180 : -180;
    if (flip?.dir === 1) {
      base = spreads[flip.to].first;
      leafNode = leaf(spreads[flip.from].first, blank, pageStyle, 0, over);
    } else if (flip?.dir === -1) {
      base = spreads[flip.from].first;
      leafNode = leaf(spreads[flip.to].first, blank, pageStyle, over, 0);
    }
    return (
      <div
        className="relative mx-auto aspect-[3/4.3] overflow-hidden rounded-2xl border-[6px] border-lab-ink shadow-soft"
        style={{ perspective: 1600, width: `min(100%, 34rem, calc((100svh - ${reserved + 40}px) * 0.7))` }}
      >
        <div className="absolute inset-0">{base}</div>
        {leafNode}
      </div>
    );
  };

  const arrow = (dir: 1 | -1) => (
    <Button3D
      variant={dir === 1 ? 'yellow' : 'white'}
      onClick={() => turn(dir)}
      disabled={(dir === 1 ? index === last : index === 0) || Boolean(flip)}
      aria-label={dir === 1 ? t('book.next') : t('book.prev')}
      className="size-14 shrink-0 rounded-full !p-0 sm:size-16"
    >
      {(dir === 1) === rtl ? <ArrowLeft className="size-8" aria-hidden /> : <ArrowRight className="size-8" aria-hidden />}
    </Button3D>
  );

  // The book's language decides its direction (page turns, arrows), whatever the app language is.
  return (
    <div lang={bookLang} dir={LANG_DIR[bookLang]} className="mx-auto flex w-full flex-col gap-3">
      <div ref={bookRef} className={`flex flex-col gap-3 ${fullscreen.active ? 'justify-center bg-lab-cream p-4' : ''}`}>
        {/* Toolbar: back · read aloud · page label · fullscreen */}
        {/* One row on phones too: compact buttons, the page label shrinks. */}
        <div className="flex items-center justify-between gap-2">
          <Button3D variant="white" onClick={onBack} aria-label={t('common.back')} className="px-3 sm:px-5">
            {rtl ? <ArrowRight className="size-6" aria-hidden /> : <ArrowLeft className="size-6" aria-hidden />}
            <span className="hidden sm:inline">{t('common.back')}</span>
          </Button3D>
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            {readAloud && (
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
          <motion.div onPanEnd={onPanEnd} className="min-w-0 flex-1 touch-pan-y select-none">
            {wide ? renderSpread() : renderSingle()}
          </motion.div>
          {wide && arrow(1)}
        </div>
        {!wide && (
          <div className="flex items-center justify-between gap-2">
            {arrow(-1)}
            <span className="text-sm font-bold text-lab-ink/60">{t('book.swipe')}</span>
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
