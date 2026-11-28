import { motion, useReducedMotion, type PanInfo } from 'framer-motion';
import { ArrowLeft, ArrowRight, LoaderCircle, Square, Volume2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useSpeech } from '../../hooks/useSpeech';
import { downloadImage, downloadStoryZip } from '../../services/download';
import type { Hero, Story } from '../../types/hero';
import { Button3D } from '../ui/Button3D';
import { DownloadButton } from '../ui/DownloadButton';
import { BackPage, CoverPage, EndPage, ImagePage, SinglePage, TextPage, TitlePage } from './BookPages';

interface StoryBookProps {
  story: Story;
  hero: Hero;
  onNewStory: () => void;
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
export function StoryBook({ story, hero, onNewStory, onBack }: StoryBookProps) {
  const wide = useMediaQuery('(min-width: 768px)');
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [flip, setFlip] = useState<Flip | null>(null);
  const { supported, speaking, loading, speak, stop } = useSpeech({ tone: story.settings.tone });
  const total = story.pages.length;

  const spreads: Spread[] = useMemo(() => {
    if (wide) {
      return [
        { right: <CoverPage story={story} hero={hero} />, left: <TitlePage hero={hero} />, speak: story.title, label: 'כריכה' },
        ...story.pages.map((p) => ({
          right: <TextPage page={p} total={total} side="right" />,
          left: <ImagePage page={p} side="left" />,
          speak: p.text,
          label: `עמוד ${p.pageNumber} מתוך ${total}`,
          imageUrl: p.imageUrl,
          pageNumber: p.pageNumber,
        })),
        { right: <EndPage hero={hero} side="right" />, left: <BackPage hero={hero} side="left" />, speak: `הסוף. כל הכבוד, ${hero.name}!`, label: 'הסוף' },
      ];
    }
    // Phone: each "spread" is a single page (stored in `right`).
    return [
      { right: <CoverPage story={story} hero={hero} />, left: null, speak: story.title, label: 'כריכה' },
      ...story.pages.map((p) => ({
        right: <SinglePage page={p} total={total} />,
        left: null,
        speak: p.text,
        label: `עמוד ${p.pageNumber} מתוך ${total}`,
        imageUrl: p.imageUrl,
        pageNumber: p.pageNumber,
      })),
      { right: <EndPage hero={hero} />, left: null, speak: `הסוף. כל הכבוד, ${hero.name}!`, label: 'הסוף' },
    ];
  }, [wide, story, hero, total]);

  const last = spreads.length - 1;
  const current = spreads[Math.min(index, last)];

  const turn = useCallback(
    (dir: 1 | -1) => {
      if (flip) return;
      const to = index + dir;
      if (to < 0 || to > last) return;
      stop();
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
        className="relative mx-auto aspect-[16/10] rounded-2xl bg-lab-ink p-2 shadow-soft sm:p-3"
        style={{ perspective: 2400, width: 'min(100%, calc((100svh - 340px) * 1.6))' }}
      >
        <div className="relative h-full w-full">
          <button type="button" onClick={() => turn(-1)} disabled={index === 0} aria-label="לעמוד הקודם" className="absolute inset-y-0 right-0 w-1/2 overflow-hidden rounded-e-lg">
            {right}
          </button>
          <button type="button" onClick={() => turn(1)} disabled={index === last} aria-label="לעמוד הבא" className="absolute inset-y-0 left-0 w-1/2 overflow-hidden rounded-s-lg">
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
        style={{ perspective: 1600, width: 'min(100%, 28rem, calc((100svh - 330px) * 0.7))' }}
      >
        <div className="absolute inset-0">{base}</div>
        {leafNode}
      </div>
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
      <motion.div onPanEnd={onPanEnd} className="touch-pan-y select-none">
        {wide ? renderSpread() : renderSingle()}
      </motion.div>

      <div className="flex items-center justify-between gap-2">
        <Button3D variant="white" onClick={() => turn(-1)} disabled={index === 0 || Boolean(flip)} aria-label="לעמוד הקודם">
          <ArrowRight className="size-6" aria-hidden />
          <span className="hidden sm:inline">הקודם</span>
        </Button3D>

        <div className="flex flex-col items-center gap-1">
          <Button3D
            variant={speaking || loading ? 'orange' : 'sky'}
            onClick={() => (speaking || loading ? stop() : speak(current.speak))}
            disabled={!supported}
            aria-busy={loading}
            title={supported ? undefined : 'הדפדפן הזה לא תומך בהקראה'}
          >
            {loading ? (
              <LoaderCircle className="size-6 animate-spin" aria-hidden />
            ) : speaking ? (
              <Square className="size-6" aria-hidden />
            ) : (
              <Volume2 className="size-6" aria-hidden />
            )}
            {loading ? 'מכין קול...' : speaking ? 'עצור' : 'הקרא לי'}
          </Button3D>
          <span className="text-sm font-bold text-lab-ink/60" aria-live="polite">
            {current.label}
          </span>
        </div>

        <Button3D variant="yellow" onClick={() => turn(1)} disabled={index === last || Boolean(flip)} aria-label="לעמוד הבא">
          <span className="hidden sm:inline">הבא</span>
          <ArrowLeft className="size-6" aria-hidden />
        </Button3D>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <DownloadButton label="הורדת הספר" variant="green" onDownload={() => downloadStoryZip(story, hero)} />
        {current.imageUrl && (
          <DownloadButton label="הורדת הציור" onDownload={() => downloadImage(current.imageUrl!, `${story.title} - עמוד ${current.pageNumber}`)} />
        )}
        {index === last && (
          <>
            <Button3D variant="pink" onClick={onNewStory}>
              📚 עוד סיפור
            </Button3D>
            <Button3D variant="white" onClick={onBack}>
              חזרה לגיבור
            </Button3D>
          </>
        )}
      </div>
      {story.isMock && <p className="text-center text-sm text-lab-ink/50">🎭 סיפור הדגמה</p>}
    </div>
  );
}
