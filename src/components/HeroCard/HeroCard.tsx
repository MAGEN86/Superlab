import { motion } from 'framer-motion';
import { BookOpen, Pencil, RefreshCw } from 'lucide-react';
import { OUTFIT, POWERS } from '../../data/options';
import { downloadHeroImage } from '../../services/download';
import type { Hero } from '../../types/hero';
import { Button3D } from '../ui/Button3D';
import { DownloadButton } from '../ui/DownloadButton';
import { StarRating } from '../ui/StarRating';

interface HeroCardProps {
  hero: Hero;
  onCreateStory: () => void;
  onRegenerate: () => void;
  onEdit: () => void;
}

const emojiOf = (label: string, list: readonly { labelHe: string; emoji: string }[], fallback: string) =>
  list.find((o) => o.labelHe === label)?.emoji ?? fallback;

/** Collectible hero card. Heroes are saved automatically; one big "next" action + small extras. */
export function HeroCard({ hero, onCreateStory, onRegenerate, onEdit }: HeroCardProps) {
  const [a, b] = hero.animals;
  const tags = [
    ...hero.powers.map((p) => ({ key: `p-${p}`, text: `${emojiOf(p, POWERS, '🌟')} ${p}`, cls: 'bg-lab-purple text-white' })),
    ...hero.outfit.map((o) => ({ key: `o-${o}`, text: `${emojiOf(o, OUTFIT, '🎁')} ${o}`, cls: 'bg-lab-sky' })),
  ];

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
        <span className="absolute top-3 start-3 rounded-full bg-white/90 px-3 py-1 text-sm font-bold">✅ נשמר בגלריה</span>
      </div>

      <div className="flex flex-col gap-4 pt-4 lg:pt-0">
        <p className="text-center text-xl font-bold lg:text-start">
          {a.emoji} {a.nameHe} <span aria-hidden>➕</span> {b.emoji} {b.nameHe}
        </p>

        <p className="text-lg leading-relaxed sm:text-xl">{hero.description}</p>

        <div className="flex flex-col gap-2 rounded-2xl border-[3px] border-lab-ink/15 bg-white p-4">
          <StarRating emoji="💪" label="חוזק" value={hero.stats.strength} />
          <StarRating emoji="⚡" label="מהירות" value={hero.stats.speed} />
          <StarRating emoji="🧠" label="חוכמה" value={hero.stats.wisdom} />
          <StarRating emoji="😂" label="הומור" value={hero.stats.humor} />
        </div>

        {tags.length > 0 && (
          <ul className="flex flex-wrap gap-2" aria-label="כוחות ואביזרים">
            {tags.map((t) => (
              <li key={t.key} className={`rounded-full px-3 py-1 text-base font-bold ${t.cls}`}>
                {t.text}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-auto flex flex-col gap-3">
          <Button3D variant="pink" size="lg" onClick={onCreateStory} className="w-full">
            <BookOpen className="size-7" aria-hidden />
            בואו ניצור סיפור! 📖
          </Button3D>
          <div className="grid grid-cols-3 gap-2">
            <DownloadButton label="הורדה" onDownload={() => downloadHeroImage(hero)} className="px-2 text-base" />
            <Button3D variant="white" onClick={onRegenerate} className="px-2 text-base">
              <RefreshCw className="size-6" aria-hidden />
              ציור חדש
            </Button3D>
            <Button3D variant="white" onClick={onEdit} className="px-2 text-base">
              <Pencil className="size-6" aria-hidden />
              לשנות
            </Button3D>
          </div>
        </div>
      </div>
    </motion.article>
  );
}
