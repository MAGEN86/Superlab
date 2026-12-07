import { ArrowRight } from 'lucide-react';
import type { Hero } from '../../types/hero';
import { Button3D } from '../ui/Button3D';
import { ColoringBoard } from './ColoringBoard';
import { MazeBoard } from './MazeBoard';
import { PuzzleBoard } from './PuzzleBoard';
import { useT } from '../../hooks/useLang';

export type ActivityKind = 'color' | 'puzzle' | 'maze';

interface ActivityStudioProps {
  hero: Hero;
  kind: ActivityKind;
  onBack: () => void;
}

/** Activities made from the hero picture: coloring page (color on screen, print, download) a puzzle or a maze. */
export function ActivityStudio({ hero, kind, onBack }: ActivityStudioProps) {
  const t = useT();
  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button3D variant="white" onClick={onBack}>
          <ArrowRight className="size-6 ltr:-scale-x-100" aria-hidden />
          {t('nav.backToHero')}
        </Button3D>
        <h2 className="font-display text-3xl font-black">
          {/* The name never breaks at its hyphen ("אריה-" / "נשר"): it is kept on one line. */}
          {t(`activity.${kind}`, { name: '\u0000' })
            .split('\u0000')
            .map((part, i) => (i === 0 ? part : [<span key={i} className="whitespace-nowrap">{hero.name}</span>, part]))}
        </h2>
      </div>
      {kind === 'puzzle' && <PuzzleBoard key={hero.id} hero={hero} />}
      {kind === 'maze' && <MazeBoard key={hero.id} hero={hero} />}
      {kind === 'color' && <ColoringBoard key={hero.id} hero={hero} />}
    </div>
  );
}
