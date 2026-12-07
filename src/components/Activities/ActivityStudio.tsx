import { ArrowRight } from 'lucide-react';
import type { Hero } from '../../types/hero';
import { Button3D } from '../ui/Button3D';
import { ColoringBoard } from './ColoringBoard';
import { MazeBoard } from './MazeBoard';
import { PuzzleBoard } from './PuzzleBoard';

export type ActivityKind = 'color' | 'puzzle' | 'maze';

const TITLES: Record<ActivityKind, string> = { color: '🖍️ דף צביעה של', puzzle: '🧩 פאזל של', maze: '🌀 מבוך של' };

interface ActivityStudioProps {
  hero: Hero;
  kind: ActivityKind;
  onBack: () => void;
}

/** Activities made from the hero picture: coloring page (color on screen, print, download) a puzzle or a maze. */
export function ActivityStudio({ hero, kind, onBack }: ActivityStudioProps) {
  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button3D variant="white" onClick={onBack}>
          <ArrowRight className="size-6 ltr:-scale-x-100" aria-hidden />
          חזרה לגיבור
        </Button3D>
        <h2 className="font-display text-3xl font-black">
          {TITLES[kind]} {hero.name}
        </h2>
      </div>
      {kind === 'puzzle' && <PuzzleBoard key={hero.id} hero={hero} />}
      {kind === 'maze' && <MazeBoard key={hero.id} hero={hero} />}
      {kind === 'color' && <ColoringBoard key={hero.id} hero={hero} />}
    </div>
  );
}
