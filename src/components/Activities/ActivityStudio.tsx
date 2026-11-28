import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import type { Hero } from '../../types/hero';
import { Button3D } from '../ui/Button3D';
import { ColoringBoard } from './ColoringBoard';
import { DotsBoard } from './DotsBoard';

export type ActivityKind = 'color' | 'dots';

interface ActivityStudioProps {
  hero: Hero;
  initial: ActivityKind;
  onBack: () => void;
}

const TABS: readonly { id: ActivityKind; emoji: string; label: string }[] = [
  { id: 'color', emoji: '🖍️', label: 'דף צביעה' },
  { id: 'dots', emoji: '✏️', label: 'חיבור נקודות' },
];

/** Printable fun pages made from the hero. */
export function ActivityStudio({ hero, initial, onBack }: ActivityStudioProps) {
  const [kind, setKind] = useState<ActivityKind>(initial);

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button3D variant="white" onClick={onBack}>
          <ArrowRight className="size-6" aria-hidden />
          חזרה לגיבור
        </Button3D>
        <div className="flex gap-2 rounded-3xl border-[3px] border-lab-ink bg-white p-1.5" role="tablist" aria-label="סוג הדף">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={kind === t.id}
              onClick={() => setKind(t.id)}
              className="relative flex min-h-[52px] items-center gap-2 rounded-2xl px-4 text-lg font-black"
            >
              {kind === t.id && (
                <motion.span layoutId="activity-tab" className="absolute inset-0 rounded-2xl bg-lab-yellow" transition={{ type: 'spring', stiffness: 400, damping: 30 }} />
              )}
              <span className="relative text-2xl" aria-hidden>
                {t.emoji}
              </span>
              <span className="relative">{t.label}</span>
            </button>
          ))}
        </div>
      </div>
      {kind === 'color' ? <ColoringBoard key={`c-${hero.id}`} hero={hero} /> : <DotsBoard key={`d-${hero.id}`} hero={hero} />}
    </div>
  );
}
