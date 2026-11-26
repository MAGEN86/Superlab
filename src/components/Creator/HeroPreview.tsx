import { motion } from 'framer-motion';
import { useMemo } from 'react';
import { OUTFIT, POWERS } from '../../data/options';
import { renderHeroImage } from '../../services/mock/heroImage';
import type { AnimalChoice, ArtStyle, FusionLayout } from '../../types/hero';

interface HeroPreviewProps {
  animals: [AnimalChoice | null, AnimalChoice | null];
  fusionLayout: FusionLayout;
  artStyle: ArtStyle;
  name: string;
  powers: string[];
  outfit: string[];
  colors: string[];
}

const emojiOf = (label: string, list: readonly { labelHe: string; emoji: string }[]) =>
  list.find((o) => o.labelHe === label)?.emoji ?? '✨';

/** Live sketch of the hero while the child is choosing (same mock renderer as the final card). */
export function HeroPreview({ animals, fusionLayout, artStyle, name, powers, outfit, colors }: HeroPreviewProps) {
  const image = useMemo(
    () =>
      renderHeroImage({
        emojis: [animals[0]?.emoji ?? '❓', animals[1]?.emoji ?? '❓'],
        fusionLayout,
        artStyle,
        colors,
        initial: [...name.trim()][0] ?? '★',
        extras: [...powers.map((p) => emojiOf(p, POWERS)), ...outfit.map((o) => emojiOf(o, OUTFIT))],
        seed: 7,
      }),
    [animals, fusionLayout, artStyle, name, powers, outfit, colors],
  );

  const ready = animals[0] && animals[1];

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative w-full max-w-[240px] sm:max-w-[320px] lg:max-w-[420px]">
        <motion.img
          key={`${animals[0]?.id}-${animals[1]?.id}-${fusionLayout}-${artStyle}`}
          src={image}
          alt="תצוגה מקדימה של הגיבור"
          initial={{ scale: 0.9, rotate: -3, opacity: 0.5 }}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 300, damping: 20 }}
          className="aspect-square w-full rounded-3xl border-[3px] border-lab-ink object-cover shadow-soft"
        />
        <span className="absolute -top-3 start-3 rotate-[-4deg] rounded-xl border-2 border-lab-ink bg-lab-yellow px-3 py-1 text-sm font-black">
          ✏️ סקיצה
        </span>
      </div>
      <p className="font-display min-h-9 text-center text-2xl font-black sm:text-3xl">
        {name.trim() || (ready ? `${animals[0]!.nameHe} + ${animals[1]!.nameHe}` : '🦸 הגיבור שלי')}
      </p>
      {!ready && <p className="text-center text-base text-lab-ink/70">👆 בחרו שתי חיות כדי להתחיל</p>}
    </div>
  );
}
