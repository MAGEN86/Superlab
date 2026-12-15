import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { useMemo } from 'react';
import { useLang, useT } from '../../hooks/useLang';
import { animalName } from '../../i18n/options';
import { canShowInHall } from '../../services/hall';
import type { Hero } from '../../types/hero';
import { Button3D } from '../ui/Button3D';
import { LabGuide } from '../ui/LabGuide';

interface HallHeroPickerProps {
  heroes: readonly Hero[];
  /** The child already shows a hero this week (the new one replaces it). */
  replacing: boolean;
  /** The hero shown now (marked, can't be picked again). */
  currentHeroId?: string;
  onPick: (hero: Hero) => void;
  onCreateHero: () => void;
  onBack: () => void;
}

/** "Which hero goes to the hall?" – the child's gallery heroes; demo drawings can't be shown. */
export function HallHeroPicker({ heroes, replacing, currentHeroId, onPick, onCreateHero, onBack }: HallHeroPickerProps) {
  const t = useT();
  const lang = useLang();
  const tips = useMemo(() => [t('hall.pickTip'), ...(replacing ? [t('hall.pickReplace')] : [])], [t, replacing]);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5">
      <Button3D variant="white" onClick={onBack} className="self-start">
        <ArrowRight className="size-6 ltr:-scale-x-100" aria-hidden />
        {t('hall.back')}
      </Button3D>
      <h2 className="font-display text-center text-3xl font-black">{t('hall.pickTitle')}</h2>
      <LabGuide tips={tips} />
      {heroes.length === 0 ? (
        <div className="card-comic mx-auto flex max-w-lg flex-col items-center gap-4 p-8 text-center">
          <span className="text-7xl" aria-hidden>
            🦸
          </span>
          <p className="text-lg font-bold">{t('hall.pickEmpty')}</p>
          <Button3D variant="green" size="lg" onClick={onCreateHero}>
            <span aria-hidden>🧪</span> {t('hall.createHero')}
          </Button3D>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
          {heroes.map((hero) => {
            const ok = canShowInHall(hero) && hero.id !== currentHeroId;
            const shown = hero.id === currentHeroId;
            return (
              <li key={hero.id}>
                <motion.button
                  type="button"
                  onClick={() => onPick(hero)}
                  disabled={!ok}
                  whileHover={ok ? { scale: 1.03 } : undefined}
                  whileTap={ok ? { scale: 0.95 } : undefined}
                  transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                  className={`card-comic relative flex h-full w-full min-w-0 flex-col gap-2 p-2 sm:p-3 ${ok ? '' : 'cursor-not-allowed opacity-55'}`}
                  aria-label={t('hall.pickHero', { name: hero.name })}
                >
                  <span className="font-display grid min-h-[3.25rem] place-items-center rounded-xl border-2 border-lab-ink bg-lab-yellow px-2 py-1 text-base leading-tight font-black text-balance break-words sm:min-h-[3.9rem] sm:text-xl">
                    {hero.name}
                  </span>
                  <img src={hero.imageUrl} alt="" className="aspect-square w-full rounded-2xl object-cover" />
                  <span className="text-center text-xs leading-snug font-bold text-balance min-[400px]:text-sm sm:text-base">
                    {hero.animals[0].emoji} {animalName(hero.animals[0], lang)} ➕ {hero.animals[1].emoji} {animalName(hero.animals[1], lang)}
                  </span>
                  {shown && (
                    <span className="absolute -top-2 -end-2 rounded-full border-2 border-lab-ink bg-amber-300 px-2 py-0.5 text-xs font-black shadow-[0_2px_0_#1e1b4b]">
                      🏛️ {t('hall.yours')}
                    </span>
                  )}
                  {!canShowInHall(hero) && <span className="text-center text-xs font-bold text-lab-ink/70">{t('hall.pickDemo')}</span>}
                </motion.button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
