import { AnimatePresence, motion, type PanInfo } from 'framer-motion';
import { ArrowLeft, ArrowRight, Square, Volume2 } from 'lucide-react';
import { useState } from 'react';
import { useSpeech } from '../../hooks/useSpeech';
import type { Story } from '../../types/hero';
import { Button3D } from '../ui/Button3D';

interface StoryBookProps {
  story: Story;
  heroName: string;
  onNewStory: () => void;
  onBack: () => void;
}

/** Digital picture book: one page at a time, RTL page turns (next = left), swipe, and "הקרא לי". */
export function StoryBook({ story, heroName, onNewStory, onBack }: StoryBookProps) {
  const [[index, direction], setPage] = useState<[number, number]>([0, 0]);
  const { supported, speaking, hasHebrewVoice, speak, stop } = useSpeech();
  const page = story.pages[index];
  const isLast = index === story.pages.length - 1;

  const go = (delta: number) => {
    const next = index + delta;
    if (next < 0 || next >= story.pages.length) return;
    stop();
    setPage([next, delta]);
  };

  // Hebrew books turn right-to-left: swiping right brings the next page.
  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x > 80) go(1);
    else if (info.offset.x < -80) go(-1);
  };

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      <h2 className="font-display text-center text-3xl font-black sm:text-4xl">📖 {story.title}</h2>

      <div className="card-comic relative overflow-hidden p-3 sm:p-5">
        <AnimatePresence mode="wait" custom={direction} initial={false}>
          <motion.div
            key={index}
            custom={direction}
            initial={{ x: direction > 0 ? -280 : 280, opacity: 0, rotateY: direction > 0 ? -25 : 25 }}
            animate={{ x: 0, opacity: 1, rotateY: 0 }}
            exit={{ x: direction > 0 ? 280 : -280, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.4}
            onDragEnd={onDragEnd}
            className="flex cursor-grab flex-col gap-4 active:cursor-grabbing"
          >
            <img
              src={page.imageUrl}
              alt={`איור לעמוד ${page.pageNumber}`}
              draggable={false}
              className="aspect-video w-full rounded-2xl border-[3px] border-lab-ink object-cover"
            />
            <p className="min-h-[7.5rem] rounded-2xl bg-lab-cream p-4 text-xl leading-loose sm:text-2xl">{page.text}</p>
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button3D variant="white" onClick={() => go(-1)} disabled={index === 0} aria-label="לעמוד הקודם">
          {/* Previous = right in RTL */}
          <ArrowRight className="size-6" aria-hidden />
          <span className="hidden sm:inline">הקודם</span>
        </Button3D>

        <div className="flex items-center gap-2" aria-label={`עמוד ${index + 1} מתוך ${story.pages.length}`}>
          {story.pages.map((p, i) => (
            <button
              key={p.pageNumber}
              type="button"
              onClick={() => {
                stop();
                setPage([i, i > index ? 1 : -1]);
              }}
              aria-label={`עמוד ${i + 1}`}
              aria-current={i === index ? 'page' : undefined}
              className="flex size-12 items-center justify-center"
            >
              <span className={`block rounded-full transition-all ${i === index ? 'size-5 bg-lab-pink' : 'size-3.5 bg-lab-ink/25'}`} />
            </button>
          ))}
        </div>

        <Button3D variant="yellow" onClick={() => go(1)} disabled={isLast} aria-label="לעמוד הבא">
          <span className="hidden sm:inline">הבא</span>
          {/* Next = left in RTL */}
          <ArrowLeft className="size-6" aria-hidden />
        </Button3D>
      </div>

      <div className="flex flex-col items-center gap-2">
        <Button3D
          variant={speaking ? 'orange' : 'sky'}
          size="lg"
          onClick={() => (speaking ? stop() : speak(page.text))}
          disabled={!supported}
          title={supported ? undefined : 'הדפדפן הזה לא תומך בהקראה'}
        >
          {speaking ? <Square className="size-7" aria-hidden /> : <Volume2 className="size-7" aria-hidden />}
          {speaking ? 'עצור ⏹️' : 'הקרא לי 🔊'}
        </Button3D>
        {supported && !hasHebrewVoice && (
          <p className="text-center text-sm text-lab-ink/60">💡 לא נמצא קול בעברית במכשיר, וההקראה עלולה להישמע מוזר.</p>
        )}
      </div>

      {isLast && (
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="card-comic flex flex-col items-center gap-3 p-5 text-center"
        >
          <p className="font-display text-2xl font-black">🎉 כל הכבוד, {heroName}!</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button3D variant="pink" onClick={onNewStory}>
              📚 עוד סיפור
            </Button3D>
            <Button3D variant="white" onClick={onBack}>
              🗺️ חזרה להרפתקאות
            </Button3D>
          </div>
        </motion.div>
      )}
      {story.isMock && <p className="text-center text-sm text-lab-ink/50">🎭 סיפור הדגמה</p>}
    </div>
  );
}
