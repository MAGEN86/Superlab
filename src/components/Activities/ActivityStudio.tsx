import { ArrowRight } from 'lucide-react';
import type { Hero } from '../../types/hero';
import { Button3D } from '../ui/Button3D';
import { ColoringBoard } from './ColoringBoard';

interface ActivityStudioProps {
  hero: Hero;
  onBack: () => void;
}

/** Coloring page made from the hero: color on screen, print or download. */
export function ActivityStudio({ hero, onBack }: ActivityStudioProps) {
  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button3D variant="white" onClick={onBack}>
          <ArrowRight className="size-6" aria-hidden />
          חזרה לגיבור
        </Button3D>
        <h2 className="font-display text-3xl font-black">🖍️ דף צביעה של {hero.name}</h2>
      </div>
      <ColoringBoard key={hero.id} hero={hero} />
    </div>
  );
}
