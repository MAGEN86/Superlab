import { motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion';
import { useCallback, type PointerEvent } from 'react';
import { useDeviceTilt } from '../../hooks/useDeviceTilt';
import type { Hero } from '../../types/hero';

/** Rarity from the hero's stats – just for fun on the card. */
function rarityOf(hero: Hero): { label: string; emoji: string; cls: string } {
  const total = hero.stats.strength + hero.stats.speed + hero.stats.wisdom + hero.stats.humor;
  if (total >= 17) return { label: 'קלף אגדי', emoji: '🌈', cls: 'from-fuchsia-500 via-amber-300 to-sky-400 text-lab-ink' };
  if (total >= 14) return { label: 'קלף נדיר', emoji: '💎', cls: 'from-sky-400 to-violet-500 text-white' };
  return { label: 'קלף מיוחד', emoji: '⭐', cls: 'from-amber-300 to-orange-400 text-lab-ink' };
}

/**
 * Collectible holographic card: tilts in 3D toward the pointer / finger – and on phones with the phone's own
 * motion (gyroscope) – with a moving rainbow foil and a glare spot. The Hebrew name is NOT drawn here (it sits above the card, never over the picture).
 */
export function HoloCard({ hero }: { hero: Hero }) {
  const reduceMotion = useReducedMotion();
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const sx = useSpring(px, { stiffness: 160, damping: 18 });
  const sy = useSpring(py, { stiffness: 160, damping: 18 });
  const rotateY = useTransform(sx, [0, 1], [14, -14]);
  const rotateX = useTransform(sy, [0, 1], [-12, 12]);
  const foilX = useTransform(sx, [0, 1], ['0%', '100%']);
  const foilY = useTransform(sy, [0, 1], ['0%', '100%']);
  const glareX = useTransform(sx, [0, 1], ['10%', '90%']);
  const glareY = useTransform(sy, [0, 1], ['10%', '90%']);
  const foil = useMotionTemplate`${foilX} ${foilY}`;
  const glare = useMotionTemplate`radial-gradient(circle at ${glareX} ${glareY}, rgb(255 255 255 / 0.55), transparent 45%)`;
  const rarity = rarityOf(hero);

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (reduceMotion) return;
    const r = e.currentTarget.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width);
    py.set((e.clientY - r.top) / r.height);
  };
  const reset = () => {
    px.set(0.5);
    py.set(0.5);
  };

  // Phones: tilting the phone tilts the card (iPhone asks for the motion sensor once, from a tap on the card).
  const onTilt = useCallback(
    (x: number, y: number) => {
      px.set(0.5 + x / 2);
      py.set(0.5 + y / 2);
    },
    [px, py],
  );
  const tilt = useDeviceTilt(onTilt, !reduceMotion);

  return (
    <div className="mx-auto w-full" style={{ perspective: 1200 }}>
      <motion.div
        onPointerMove={onMove}
        onPointerLeave={reset}
        onPointerCancel={reset}
        onClick={() => void tilt.requestPermission()}
        style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
        className="relative rounded-[2rem] bg-gradient-to-br from-amber-300 via-fuchsia-400 to-sky-400 p-2.5 shadow-soft sm:p-3"
      >
        <div className="relative overflow-hidden rounded-[1.5rem] border-4 border-lab-ink bg-white">
          <img src={hero.imageUrl} alt={`ציור של ${hero.name}`} className="aspect-square w-full object-cover" draggable={false} />
          {/* rainbow foil that slides with the tilt */}
          <motion.div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-30 mix-blend-color-dodge"
            style={{
              backgroundImage:
                'repeating-linear-gradient(115deg, #ff7eb3 0%, #ffd36e 8%, #7cffcb 16%, #74b9ff 24%, #c39bff 32%, #ff7eb3 40%)',
              backgroundSize: '220% 220%',
              backgroundPosition: foil,
            }}
          />
          <motion.div aria-hidden className="pointer-events-none absolute inset-0 mix-blend-overlay" style={{ backgroundImage: glare }} />
        </div>
        {/* card footer – under the picture, never over it */}
        <div className="mt-2 flex items-center justify-between gap-2 px-1" style={{ transform: 'translateZ(30px)' }}>
          <span className={`rounded-full bg-gradient-to-r px-3 py-1 text-sm font-black shadow-sm sm:text-base ${rarity.cls}`}>
            {rarity.emoji} {rarity.label}
          </span>
          <span className="rounded-full bg-white/90 px-3 py-1 text-sm font-bold sm:text-base">
            💪{hero.stats.strength} ⚡{hero.stats.speed} 🧠{hero.stats.wisdom} 😂{hero.stats.humor}
          </span>
        </div>
      </motion.div>
      {tilt.needsPermission && !reduceMotion && (
        <p className="mt-2 text-center text-sm font-bold text-lab-ink/60">📱 הקישו על הקלף והטו את הטלפון ✨</p>
      )}
    </div>
  );
}
