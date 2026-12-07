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

interface StoryBookProps {
  story: Story;
  hero: Hero;
  /** The friend's saved hero in a shared book (for the cover picture). */
  friend?: Hero | null;
  /** Omitted = read-only viewing (admin page): no "another story" button. */
  onNewStory?: () => void;
  onBack: () => void;
}

/** One opening of the book. In RTL books the reading page is on the right. */
interface Spread {
  right: ReactNode;
  left: ReactNode;
  speak: string;
  label: string;
  imageUrl?: string;
  pageNumber?: number;
}

interface Flip {
  from: number;
  to: number;
  /** 1 = forward (left page turns over to the right), -1 = back. */
  dir: 1 | -1;
}

const FLIP_SECONDS = 0.85;

/**
 * Picture book with real page turns.
 * Wide screens: two-page spread, the leaf rotates in 3D around the spine.
 * Phones: one page at a time, the page turns away over the spine (right edge).
 * Left/right are intentionally physical here – they are the pages of a book.
 */
export function StoryBook({ story, hero, friend, onNewStory, onBack }: StoryBookProps) {
  const t = useT();
  const wide = useMediaQuery('(min-width: 768px)');
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [flip, setFlip] = useState<Flip | null>(null);
  const { supported, speaking, loading, failed, speak, stop } = useSpeech({ tone: story.settings.tone });
  const readAloud = useAppConfig().features.readAloud;
  const bookRef = useRef<HTMLDivElement>(null);
  const fullscreen = useFullscreen(bookRef);
  /** Height kept free for the toolbar (+ app header when not fullscreen) so the whole book fits. */
  const reserved = fullscreen.active ? 100 : 175;
  const total = story.pages.length;

  const spreads: Spread[] = useMemo(() => {
    const names = heroNames(story, hero);
    if (wide) {
      return [
        { right: <CoverPage story={story} hero={hero} friend={friend} />, left: <TitlePage hero={hero} />, speak: story.title, label: 'כריכה' },
        ...story.pages.map((p) => ({
          right: <TextPage page={p} total={total} side="right" />,
          left: <ImagePage page={p} side="left" />,
          speak: p.text,
          label: `עמוד ${p.pageNumber} מתוך ${total}`,
          imageUrl: p.imageUrl,
          pageNumber: p.pageNumber,
        })),
        { right: <EndPage names={names} side="right" />, left: <BackPage hero={hero} side="left" />, speak: endSpeech(names), label: 'הסוף' },
      ];
    }
    // Phone: each "spread" is a single page (stored in `right`).
    return [
      { right: <CoverPage story={story} hero={hero} friend={friend} />, left: null, speak: story.title, label: 'כריכה' },
      ...story.pages.map((p) => ({
        right: <SinglePage page={p} total={total} />,
        left: null,
        speak: p.text,
        label: `עמוד ${p.pageNumber} מתוך ${total}`,
        imageUrl: p.imageUrl,
        pageNumber: p.pageNumber,
      })),
      { right: <EndPage names={names} />, left: null, speak: endSpeech(names), label: 'הסוף' },
    ];
  }, [wide, story, hero, friend, total]);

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

  // Keyboard: in a Hebrew book "next" is to the left.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') turn(1);
      if (e.key === 'ArrowRight') turn(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [turn]);

  // Swipe right = next page (the page travels over the spine to the right).
  const onPanEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x > 60) turn(1);
    else if (info.offset.x < -60) turn(-1);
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
    let right = spreads[index].right;
    let left = spreads[index].left;
    let leafNode: ReactNode = null;
    if (flip?.dir === 1) {
      // Left page lifts at its outer edge and turns over the spine onto the right side.
      right = spreads[flip.from].right;
      left = spreads[flip.to].left;
      leafNode = leaf(spreads[flip.from].left, spreads[flip.to].right, { left: 0, width: '50%', transformOrigin: 'right center' }, 0, 180);
    } else if (flip?.dir === -1) {
      left = spreads[flip.from].left;
      right = spreads[flip.to].right;
      leafNode = leaf(spreads[flip.from].right, spreads[flip.to].left, { left: '50%', width: '50%', transformOrigin: 'left center' }, 0, -180);
    }
    return (
      // Width is capped by the window height so the whole open book + buttons fit on screen.
      <div
        className="relative mx-auto aspect-[2/1] rounded-2xl bg-lab-ink p-2 shadow-soft sm:p-3"
        style={{ perspective: 2800, width: `min(100%, calc((100svh - ${reserved}px) * 2))` }}
      >
        <div className="relative h-full w-full">
          <button type="button" onClick={() => turn(-1)} disabled={index === 0} aria-label={t('book.prev')} className="absolute inset-y-0 right-0 w-1/2 overflow-hidden rounded-e-lg">
            {right}
          </button>
          <button type="button" onClick={() => turn(1)} disabled={index === last} aria-label={t('book.next')} className="absolute inset-y-0 left-0 w-1/2 overflow-hidden rounded-s-lg">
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
    let base = spreads[index].right;
    let leafNode: ReactNode = null;
    if (flip?.dir === 1) {
      base = spreads[flip.to].right;
      leafNode = leaf(spreads[flip.from].right, blank, { left: 0, width: '100%', transformOrigin: 'right center' }, 0, 180);
    } else if (flip?.dir === -1) {
      base = spreads[flip.from].right;
      leafNode = leaf(spreads[flip.to].right, blank, { left: 0, width: '100%', transformOrigin: 'right center' }, 180, 0);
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
      {dir === 1 ? <ArrowLeft className="size-8" aria-hidden /> : <ArrowRight className="size-8" aria-hidden />}
    </Button3D>
  );

  // Every book is written in Hebrew so far: it reads right-to-left (page turns, arrows) in every app language.
  return (
    <div lang="he" dir="rtl" className="mx-auto flex w-full flex-col gap-3">
      <div ref={bookRef} className={`flex flex-col gap-3 ${fullscreen.active ? 'justify-center bg-lab-cream p-4' : ''}`}>
        {/* Toolbar: back · read aloud · page label · fullscreen */}
        {/* One row on phones too: compact buttons, the page label shrinks. */}
        <div className="flex items-center justify-between gap-2">
          <Button3D variant="white" onClick={onBack} aria-label={t('common.back')} className="px-3 sm:px-5">
            <ArrowRight className="size-6" aria-hidden />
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

        {/* Book with big turn arrows on its sides (right = back, left = next in a Hebrew book) */}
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
          <DownloadButton label={t('coloring.download')} onDownload={() => downloadImage(current.imageUrl!, `${story.title} - עמוד ${current.pageNumber}`)} />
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
