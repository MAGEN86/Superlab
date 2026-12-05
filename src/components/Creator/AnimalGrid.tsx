import { motion, useReducedMotion } from 'framer-motion';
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

  const ready = Boolean(first && second);
  /** Which part this flask's animal gives: the head, the body, or null when the AI decides. */
  const partOf = (index: 0 | 1): BodyPart | null => {
    if (layout === 'free') return null;
    return (layout === 'top-bottom') === (index === 0) ? 'head' : 'body';
  };

  /**
   * A lab flask: the chosen animal floats in the colored liquid; empty = a faint paw print waiting.
   * Once both are chosen, a picture badge on its corner shows its part (a creature with the head or the body lit) –
   * readable without reading.
   */
  const slot = (animal: AnimalChoice | null, index: 0 | 1) => {
    const part = partOf(index);
    const tone = index === 0 ? 'cyan' : 'pink';
    return (
      <button
        type="button"
        onClick={() => animal && onChange(index === 0 ? [null, second] : [first, null])}
        aria-label={animal ? `הסר את ${animal.nameHe}${ready && part ? ` (${PART_LABEL[part]})` : ''}` : `חיה ${index + 1} – עוד לא נבחרה`}
        className="relative flex w-28 shrink-0 flex-col items-center gap-0.5 sm:w-32"
      >
        <Flask emoji={animal?.emoji ?? null} tone={tone} active={activeSlot === index} small />
        {/*
          The head / body badge sits in the empty corner beside the flask's narrow neck, on the tray's OUTER side
          (right flask → right corner, left flask → left corner): it never covers the liquid or the animal.
        */}
        {ready && part && (
          <motion.span
            key={`${layout}-${index}`}
            initial={{ scale: 0.4, rotate: -20, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 18 }}
            className={`absolute top-0 block size-10 overflow-hidden rounded-full border-2 bg-white shadow-sm sm:size-11 ${index === 0 ? 'start-0' : 'end-0'} ${
              tone === 'cyan' ? 'border-cyan-300' : 'border-pink-300'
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
            Between the flasks: swap (head ⇄ body) and the dice (two random animals). The swap button's place is kept
            (invisible) until both animals are chosen, and the dice never changes size – nothing moves.
          */}
          <div className="flex w-12 shrink-0 flex-col items-center gap-1">
            <motion.button
              type="button"
              onClick={swap}
              disabled={!ready}
              tabIndex={ready ? undefined : -1}
              aria-hidden={!ready || undefined}
              whileTap={{ rotate: 180, scale: 0.9 }}
              aria-label="להחליף בין הראש לגוף"
              title="להחליף בין הראש לגוף"
              className={`flex size-11 items-center justify-center rounded-full border-[3px] border-lab-ink bg-lab-purple text-white shadow-pop-sm transition-opacity ${
                ready ? 'opacity-100' : 'pointer-events-none opacity-0'
              }`}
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
/** Per flask color: lit-part gradient (light → deep), its outline, and the badge's pale background wash. */
const PART_TONES = {
  cyan: { light: '#a5f3fc', deep: '#06b6d4', edge: '#0e7490', wash: '#cffafe' },
  pink: { light: '#fbcfe8', deep: '#ec4899', edge: '#9d174d', wash: '#fce7f3' },
} as const;

const STAR = 'M0 -4 L1 -1 L4 0 L1 1 L0 4 L-1 1 L-4 0 L-1 -1 Z';

/**
 * A soft, light badge: a cute four-legged creature on a pale wash of the flask's color. The part this animal gives
 * (head or body) is filled in the flask's color with a shine and twinkling stars; the other part is a faint dashed
 * outline – a child sees "this animal is the head" without reading.
 */
function PartIcon({ part, tone }: { part: BodyPart; tone: keyof typeof PART_TONES }) {
  const id = useId().replace(/:/g, '');
  const reduceMotion = useReducedMotion();
  const t = PART_TONES[tone];
  const lit = { fill: `url(#lit-${id})`, stroke: t.edge, strokeWidth: 2 };
  const dim = { fill: '#ffffff', stroke: '#a5b4fc', strokeWidth: 1.6, strokeDasharray: '2.5 2' };
  const head = part === 'head' ? lit : dim;
  const body = part === 'body' ? lit : dim;
  const stars: [number, number, number][] = part === 'head' ? [[50, 11, 1], [14, 24, 0.75]] : [[52, 48, 1], [11, 38, 0.75]];

  return (
    // Cropped viewBox: the creature fills the small badge.
    <svg viewBox="4 1 56 58" className="block size-full" aria-hidden>
      <defs>
        <radialGradient id={`bg-${id}`} cx="0.5" cy="0.45" r="0.65">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor={t.wash} />
        </radialGradient>
        <linearGradient id={`lit-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={t.light} />
          <stop offset="1" stopColor={t.deep} />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="64" height="64" fill={`url(#bg-${id})`} />

      {/* body: tail, legs, round belly (drawn first – the head sits on top) */}
      <g {...body} strokeLinejoin="round" strokeLinecap="round">
        <path d="M45 39 C52 38 55 32 51 28" fill="none" strokeWidth={part === 'body' ? 3 : 1.6} stroke={part === 'body' ? t.deep : '#a5b4fc'} />
        <rect x="19" y="44" width="5.5" height="10" rx="2.75" />
        <rect x="25.5" y="44" width="5.5" height="10" rx="2.75" />
        <rect x="33" y="44" width="5.5" height="10" rx="2.75" />
        <rect x="39.5" y="44" width="5.5" height="10" rx="2.75" />
        <ellipse cx="32" cy="40.5" rx="15.5" ry="8.5" />
      </g>
      {part === 'body' && <ellipse cx="25" cy="37" rx="5" ry="1.8" transform="rotate(-12 25 37)" fill="white" fillOpacity="0.6" />}

      {/* head with round ears */}
      <g {...head}>
        <circle cx="23.5" cy="13.5" r="4.3" />
        <circle cx="40.5" cy="13.5" r="4.3" />
        <circle cx="32" cy="21.5" r="10" />
      </g>
      {part === 'head' && (
        <g>
          <ellipse cx="27" cy="16.5" rx="3.2" ry="1.7" transform="rotate(-30 27 16.5)" fill="white" fillOpacity="0.6" />
          <circle cx="28" cy="21" r="2.6" fill="white" />
          <circle cx="36" cy="21" r="2.6" fill="white" />
          <circle cx="28.6" cy="21.5" r="1.3" fill="#0b1026" />
          <circle cx="36.6" cy="21.5" r="1.3" fill="#0b1026" />
          <circle cx="25.5" cy="25.5" r="1.6" fill="#f472b6" fillOpacity="0.7" />
          <circle cx="38.5" cy="25.5" r="1.6" fill="#f472b6" fillOpacity="0.7" />
          <path d="M29.5 26 Q32 28.5 34.5 26" fill="none" stroke="#0b1026" strokeWidth="1.3" strokeLinecap="round" />
        </g>
      )}

      {/* sparkles next to the lit part */}
      {stars.map(([x, y, s], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
          <motion.path
            d={STAR}
            fill="#facc15"
            animate={reduceMotion ? undefined : { opacity: [0.3, 1, 0.3], scale: [0.7, 1.1, 0.7] }}
            transition={{ duration: 1.8, repeat: Infinity, delay: i * 0.6, ease: 'easeInOut' }}
          />
        </g>
      ))}
    </svg>
  );
}
