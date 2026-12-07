import { motion } from 'framer-motion';
import { ArrowLeftRight, Check } from 'lucide-react';
import { useId, useState } from 'react';
import { visibleAnimals } from '../../data/catalog';
import { CUSTOM_ANIMAL_EMOJI } from '../../data/options';
import type { AnimalChoice, FusionLayout } from '../../types/hero';
import { playSound } from '../../services/sound';
import { Flask } from './Flask';

export type AnimalSlots = [AnimalChoice | null, AnimalChoice | null];

interface AnimalGridProps {
  value: AnimalSlots;
  onChange: (next: AnimalSlots) => void;
  /** Who gives the head and who the body (chosen right on the flasks). */
  layout: FusionLayout;
  onLayoutChange: (next: FusionLayout) => void;
  /** The dice between the flasks: pick two random animals. */
  onSurprise: () => void;
}

/**
 * A grid of animals + a floating tray with two flasks. Tapping an animal fills the active flask (the first empty
 * one; when both are full, the older pick is replaced – the flasks take turns); tapping a filled flask empties it.
 * The active flask glows, so the child sees where the next animal goes.
 */
export function AnimalGrid({ value, onChange, layout, onLayoutChange, onSurprise }: AnimalGridProps) {
  const [first, second] = value;
  const [customOpen, setCustomOpen] = useState(false);
  const [customText, setCustomText] = useState('');
  /** The flask filled most recently (the dice fills both: flask 2 counts as the last). */
  const [lastFilled, setLastFilled] = useState<0 | 1>(1);
  /**
   * The flask the next tapped animal goes into: the first empty one; when both are full, the OTHER one than the
   * last filled – so from the 3rd tap on, the flasks are replaced in turn (1, 2, 1, 2 …), always the older pick.
   */
  const activeSlot: 0 | 1 = first === null ? 0 : second === null ? 1 : lastFilled === 0 ? 1 : 0;

  const place = (animal: AnimalChoice) => {
    // Tapping an already-chosen animal removes it.
    if (first?.id === animal.id && first.nameHe === animal.nameHe) return onChange([null, second]);
    if (second?.id === animal.id && second.nameHe === animal.nameHe) return onChange([first, null]);
    setLastFilled(activeSlot);
    onChange(activeSlot === 0 ? [animal, second] : [first, animal]);
  };

  const addCustom = () => {
    const text = customText.trim();
    if (!text) return;
    place({ id: 'custom', nameHe: text, emoji: CUSTOM_ANIMAL_EMOJI });
    setCustomText('');
    setCustomOpen(false);
  };

  /** Which part this flask's animal gives: the head, the body, or null when the AI decides. */
  const partOf = (index: 0 | 1): BodyPart | null => {
    if (layout === 'free') return null;
    return (layout === 'top-bottom') === (index === 0) ? 'head' : 'body';
  };

  /**
   * A lab flask: the chosen animal floats in the colored liquid; empty = a faint paw print waiting.
   * A picture badge on its corner ALWAYS shows its part (a creature with the head or the body lit), even before an
   * animal is chosen – readable without reading.
   */
  const slot = (animal: AnimalChoice | null, index: 0 | 1) => {
    const part = partOf(index);
    const tone = index === 0 ? 'cyan' : 'pink';
    return (
      <button
        type="button"
        onClick={() => animal && onChange(index === 0 ? [null, second] : [first, null])}
        aria-label={
          (animal ? `הסר את ${animal.nameHe}` : `חיה ${index + 1} – עוד לא נבחרה`) + (part ? ` (${PART_LABEL[part]})` : '')
        }
        className="relative flex w-28 shrink-0 flex-col items-center gap-0.5 sm:w-32"
      >
        <Flask emoji={animal?.emoji ?? null} tone={tone} active={activeSlot === index} small />
        {/*
          The head / body badge sits in the empty corner beside the flask's narrow neck, on the tray's OUTER side
          (right flask → right corner, left flask → left corner): it never covers the liquid or the animal.
        */}
        {part && (
          <motion.span
            key={`${layout}-${index}`}
            initial={{ scale: 0.4, rotate: -20, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 18 }}
            className={`absolute top-0 block size-10 overflow-hidden rounded-full bg-white shadow-md ring-2 sm:size-11 ${index === 0 ? 'start-0' : 'end-0'} ${
              tone === 'cyan' ? 'ring-cyan-400/70' : 'ring-pink-400/70'
            }`}
            aria-hidden
          >
            <PartIcon part={part} tone={tone} />
          </motion.span>
        )}
        {/* Fixed width and two-line height: a long name wraps (at most 2 lines) instead of resizing the tray. */}
        <span
          className={`line-clamp-2 flex h-6 w-full items-center justify-center text-center text-[11px] leading-3 font-black break-words sm:h-8 sm:text-[13px] sm:leading-4 ${animal ? '' : 'text-lab-ink/50'}`}
          dir="auto"
        >
          {animal?.nameHe ?? `חיה ${index + 1}`}
        </span>
      </button>
    );
  };

  const swap = () => {
    playSound('whoosh');
    onLayoutChange(layout === 'top-bottom' ? 'bottom-top' : 'top-bottom');
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 sm:gap-3 lg:grid-cols-8">
        {visibleAnimals().map((animal) => {
          const picked = first?.id === animal.id || second?.id === animal.id;
          return (
            <motion.button
              key={animal.id}
              type="button"
              aria-pressed={picked}
              onClick={() => {
                playSound('pop');
                place(animal);
              }}
              whileTap={{ scale: 0.9 }}
              transition={{ type: 'spring', stiffness: 300, damping: 20 }}
              className={`relative flex min-h-[84px] flex-col items-center justify-center gap-1 rounded-2xl border-[3px] text-sm font-bold ${
                picked ? 'border-lab-ink bg-lab-yellow' : 'border-transparent bg-white shadow-sm hover:border-lab-ink/30'
              }`}
            >
              <span className="text-4xl leading-none" aria-hidden>
                {animal.emoji}
              </span>
              {animal.nameHe}
              {picked && (
                <span className="absolute -top-2 -end-2 rounded-full bg-lab-purple p-0.5 text-white">
                  <Check className="size-4" strokeWidth={3} aria-hidden />
                </span>
              )}
            </motion.button>
          );
        })}
        <button
          type="button"
          onClick={() => setCustomOpen((o) => !o)}
          aria-expanded={customOpen}
          className="flex min-h-[84px] flex-col items-center justify-center gap-1 rounded-2xl border-[3px] border-dashed border-lab-ink/40 bg-white text-sm font-bold hover:bg-lab-cream"
        >
          <span className="text-3xl leading-none" aria-hidden>
            ✏️
          </span>
          חיה אחרת
        </button>
      </div>

      {customOpen && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            addCustom();
          }}
        >
          <input
            className="input-kid"
            placeholder="איזו חיה? (למשל: חילזון)"
            value={customText}
            maxLength={20}
            onChange={(e) => setCustomText(e.target.value)}
            aria-label="חיה אחרת"
            autoFocus
          />
          <button type="submit" disabled={!customText.trim()} className="btn-3d shrink-0 bg-lab-green text-white">
            הוסף
          </button>
        </form>
      )}

      {/*
        The flask tray: LAST in the page but sticky, so it floats at the bottom of the screen (just above the
        "הבא" bar) while the child scrolls the animals – the chosen pair and head / body stay in view.
      */}
      <div className="sticky bottom-[calc(max(0.5rem,env(safe-area-inset-bottom))+4.75rem)] z-20 flex justify-center sm:bottom-[calc(max(0.5rem,env(safe-area-inset-bottom))+5.25rem)]">
        {/* A FIXED size: slots and the middle column have fixed widths, so no animal or name ever resizes or moves it. */}
        <div className="flex items-center gap-3 rounded-3xl border-[3px] border-lab-ink/15 bg-white/90 px-3 pt-1.5 pb-0.5 shadow-soft backdrop-blur sm:gap-5 sm:px-5">
          {slot(first, 0)}
          {/*
            Between the flasks: swap (head ⇄ body – works even before the animals are chosen, like the badges) and the
            dice (two random animals). Fixed sizes – nothing moves.
          */}
          <div className="flex w-12 shrink-0 flex-col items-center gap-1">
            <motion.button
              type="button"
              onClick={swap}
              whileTap={{ rotate: 180, scale: 0.9 }}
              aria-label="להחליף בין הראש לגוף"
              title="להחליף בין הראש לגוף"
              className="flex size-11 items-center justify-center rounded-full border-[3px] border-lab-ink bg-lab-purple text-white shadow-pop-sm"
            >
              <ArrowLeftRight className="size-6" strokeWidth={3} aria-hidden />
            </motion.button>
            {/* A small plain dice (no colored disc); it spins on tap (transform only – the layout never changes). */}
            <motion.button
              type="button"
              onClick={() => {
                setLastFilled(1); // both new: the next tap replaces flask 1, then 2 …
                onSurprise();
              }}
              whileTap={{ rotate: 360, scale: 0.85 }}
              transition={{ type: 'spring', stiffness: 260, damping: 14 }}
              aria-label="תפתיע אותי – שתי חיות בהגרלה"
              title="תפתיע אותי!"
              className="flex size-10 items-center justify-center rounded-full text-2xl opacity-80 hover:opacity-100"
            >
              <span aria-hidden>🎲</span>
            </motion.button>
          </div>
          {slot(second, 1)}
        </div>
      </div>
    </div>
  );
}

type BodyPart = 'head' | 'body';
const PART_LABEL: Record<BodyPart, string> = { head: 'ראש', body: 'גוף' };
/** Per flask color: the lit part's gradient (light → deep) and the badge's pale background wash. */
const PART_TONES = {
  cyan: { light: '#67e8f9', deep: '#0891b2', wash: '#ecfeff' },
  pink: { light: '#f9a8d4', deep: '#db2777', wash: '#fdf2f8' },
} as const;
/** The part this animal does NOT give: a quiet grey silhouette. */
const PART_OFF = '#d3dae5';

/**
 * A clean icon-style badge: a side-view four-legged creature as one flat silhouette (no outlines – the shapes merge).
 * The part this animal gives (head + chest, or body + legs + tail) is filled with the flask's color gradient and a
 * soft glow; the other part stays a light grey silhouette – a child sees "this animal is the head" without reading.
 */
function PartIcon({ part, tone }: { part: BodyPart; tone: keyof typeof PART_TONES }) {
  const id = useId().replace(/:/g, '');
  const t = PART_TONES[tone];
  const lit = `url(#lit-${id})`;
  const headFill = part === 'head' ? lit : PART_OFF;
  const bodyFill = part === 'body' ? lit : PART_OFF;
  const glow = { filter: `url(#glow-${id})` };

  return (
    <svg viewBox="-1.5 -3 66 66" className="block size-full" aria-hidden>
      <defs>
        <radialGradient id={`bg-${id}`} cx="0.5" cy="0.4" r="0.7">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor={t.wash} />
        </radialGradient>
        {/* userSpaceOnUse: one continuous gradient across all the shapes of the lit part */}
        <linearGradient id={`lit-${id}`} gradientUnits="userSpaceOnUse" x1="10" y1="6" x2="54" y2="56">
          <stop offset="0" stopColor={t.light} />
          <stop offset="1" stopColor={t.deep} />
        </linearGradient>
        <filter id={`glow-${id}`} x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="1.2" stdDeviation="1.4" floodColor={t.deep} floodOpacity="0.45" />
        </filter>
      </defs>
      <rect x="-2" y="-4" width="68" height="68" fill={`url(#bg-${id})`} />
      <ellipse cx="35" cy="55.5" rx="21" ry="2.2" fill="#0b1026" fillOpacity="0.08" />

      {/* body: tail, legs, torso (drawn first – the head and chest sit on top) */}
      <g fill={bodyFill} style={part === 'body' ? glow : undefined}>
        <path d="M50 35 C57 34 59 28 57 20" fill="none" stroke={bodyFill} strokeWidth="4.2" strokeLinecap="round" />
        <rect x="23.5" y="39" width="5.4" height="15" rx="2.7" />
        <rect x="30.5" y="39" width="5.4" height="15" rx="2.7" />
        <rect x="40" y="39" width="5.4" height="15" rx="2.7" />
        <rect x="46.6" y="39" width="5.4" height="15" rx="2.7" />
        <rect x="22" y="28.5" width="32" height="16" rx="8" />
      </g>

      {/* head + neck + chest: ear, skull, snout */}
      <g fill={headFill} style={part === 'head' ? glow : undefined}>
        <path d="M14.5 15.5 C14.5 10 16.5 6 19.5 4 C22.5 7 24.8 11 25 16 Z" />
        <path d="M14 25 C17 22 22 21 25 24 L32 30 C34 33 33 39 29 41 C25 42.5 21.5 40 20 36 Z" />
        <circle cx="19.5" cy="20" r="8.5" />
        <ellipse cx="10.5" cy="23.5" rx="6.2" ry="4.6" />
      </g>
      {/* face details: eye, nose and the inner ear (same on both – only their color changes) */}
      <circle cx="16.2" cy="18.3" r="1.7" fill={part === 'head' ? '#0b1026' : '#9aa5b5'} />
      <circle cx="5.2" cy="22.4" r="1.6" fill={part === 'head' ? '#0b1026' : '#9aa5b5'} />
      {part === 'head' && <ellipse cx="17" cy="14.5" rx="3.6" ry="1.6" transform="rotate(-25 17 14.5)" fill="white" fillOpacity="0.55" />}
      {part === 'body' && <rect x="27" y="31" width="20" height="3" rx="1.5" fill="white" fillOpacity="0.45" />}
    </svg>
  );
}
