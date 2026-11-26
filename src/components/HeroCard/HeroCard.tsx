import { motion } from 'framer-motion';
import { ArrowLeft, Check, Pencil, RefreshCw, Save } from 'lucide-react';
import { OUTFIT, POWERS } from '../../data/options';
import type { Hero } from '../../types/hero';
import { Button3D } from '../ui/Button3D';
import { StarRating } from '../ui/StarRating';

interface HeroCardProps {
  hero: Hero;
  saved: boolean;
  onSave: () => void;
  onRegenerate: () => void;
  onEdit: () => void;
  onContinue: () => void;
}

const emojiOf = (label: string, list: readonly { labelHe: string; emoji: string }[], fallback: string) =>
  list.find((o) => o.labelHe === label)?.emoji ?? fallback;

/** Collectible hero card: image + Hebrew name banner, fusion, funny bio, 1–5 star stats and actions. */
export function HeroCard({ hero, saved, onSave, onRegenerate, onEdit, onContinue }: HeroCardProps) {
  const [a, b] = hero.animals;

  return (
    <motion.article
      initial={{ scale: 0.8, rotateY: 90, opacity: 0 }}
      animate={{ scale: 1, rotateY: 0, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
      className="card-comic mx-auto grid max-w-5xl gap-6 overflow-hidden bg-gradient-to-br from-white via-lab-cream to-lab-yellow/30 p-4 sm:p-6 lg:grid-cols-2"
    >
      {/* Image + name banner (Hebrew name is rendered by the UI, never baked into the image) */}
      <div className="relative self-start">
        <img
          src={hero.imageUrl}
          alt={`ציור של ${hero.name}`}
          className="aspect-square w-full rounded-3xl border-[3px] border-lab-ink object-cover shadow-soft"
        />
        <motion.h2
          initial={{ y: 30, opacity: 0, rotate: -6 }}
          animate={{ y: 0, opacity: 1, rotate: -3 }}
          transition={{ type: 'spring', stiffness: 300, damping: 20, delay: 0.3 }}
          className="font-display absolute inset-x-0 -bottom-4 mx-auto w-fit max-w-[90%] rounded-2xl border-[3px] border-lab-ink bg-lab-yellow px-5 py-2 text-center text-3xl font-black shadow-pop sm:text-4xl"
        >
          {hero.name}
        </motion.h2>
        {hero.isMock && (
          <span className="absolute top-3 end-3 rounded-full bg-white/90 px-3 py-1 text-sm font-bold">🎭 הדגמה</span>
        )}
      </div>

      <div className="flex flex-col gap-4 pt-4 lg:pt-0">
        <div className="flex flex-wrap items-center gap-2 text-xl font-bold">
          <span className="rounded-2xl bg-white px-3 py-1 shadow-pop-sm">
            {a.emoji} {a.nameHe}
          </span>
          <span className="text-2xl" aria-hidden>
            ➕
          </span>
          <span className="rounded-2xl bg-white px-3 py-1 shadow-pop-sm">
            {b.emoji} {b.nameHe}
          </span>
        </div>

        <p className="text-lg leading-relaxed sm:text-xl">{hero.description}</p>

        <div className="flex flex-col gap-2 rounded-2xl border-[3px] border-lab-ink/20 bg-white p-4">
          <StarRating emoji="💪" label="חוזק" value={hero.stats.strength} />
          <StarRating emoji="⚡" label="מהירות" value={hero.stats.speed} />
          <StarRating emoji="🧠" label="חוכמה" value={hero.stats.wisdom} />
          <StarRating emoji="😂" label="הומור" value={hero.stats.humor} />
        </div>

        {(hero.powers.length > 0 || hero.outfit.length > 0) && (
          <ul className="flex flex-wrap gap-2" aria-label="כוחות ואביזרים">
            {hero.powers.map((p) => (
              <li key={`p-${p}`} className="rounded-full bg-lab-purple px-3 py-1 text-base font-bold text-white">
                {emojiOf(p, POWERS, '🌟')} {p}
              </li>
            ))}
            {hero.outfit.map((o) => (
              <li key={`o-${o}`} className="rounded-full bg-lab-sky px-3 py-1 text-base font-bold">
                {emojiOf(o, OUTFIT, '🎁')} {o}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-auto grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Button3D variant={saved ? 'white' : 'green'} onClick={onSave} disabled={saved}>
            {saved ? <Check className="size-6" aria-hidden /> : <Save className="size-6" aria-hidden />}
            {saved ? 'נשמר בגלריה ✅' : 'שמור בגלריה 💾'}
          </Button3D>
          <Button3D variant="sky" onClick={onRegenerate}>
            <RefreshCw className="size-6" aria-hidden />
            צור מחדש 🔄
          </Button3D>
          <Button3D variant="white" onClick={onEdit}>
            <Pencil className="size-6" aria-hidden />
            לשנות בחירות ✏️
          </Button3D>
          <Button3D variant="pink" onClick={onContinue}>
            🗺️ להרפתקה!
            {/* "Next" points left in RTL */}
            <ArrowLeft className="size-6" aria-hidden />
          </Button3D>
        </div>
      </div>
    </motion.article>
  );
}
