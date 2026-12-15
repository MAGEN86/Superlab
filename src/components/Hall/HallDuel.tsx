import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Zap } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { hallQuestion, type HallQuestionId } from '../../data/hallQuestions';
import { onQuestionSpeaking, playQuestion, prefetchQuestions, stopQuestion, unlockHallVoice } from '../../services/hallVoice';
import { useT } from '../../hooks/useLang';
import type { MessageKey } from '../../i18n';
import { drawDuel, inventorOf, voteDuel } from '../../services/hall';
import { playSound } from '../../services/sound';
import type { DuelResult, HallDuel as Duel, HallEntry } from '../../types/hall';
import { Button3D } from '../ui/Button3D';
import { GLASS } from './glass';

interface HallDuelProps {
  onBack: () => void;
}

type Phase = { name: 'loading' } | { name: 'failed' } | { name: 'few' } | { name: 'done' } | { name: 'ready'; duel: Duel; left: number };

/* ---------- the winner's starburst and the loser's glass shatter ---------- */

/** The speech bubble's tail: from two points on the round corner's border (the middle of its 3px line) to a tip by the owl. */
const TAIL = 'M-18.9 3.1 C-9.5 6.5 14 12 24 34 C12 24 3 22 -2.4 21.1';

/** What a card shows: the picture, the hero's name and the scientist's nickname (the button and every glass piece). */
function CardFace({ entry }: { entry: HallEntry }) {
  const t = useT();
  return (
    <>
      <img src={entry.picture} alt="" draggable={false} className="aspect-square w-full rounded-2xl bg-lab-mist object-cover" />
      <span className="font-display text-base leading-tight font-black text-balance break-words sm:text-2xl">{entry.hero.name}</span>
      <span className="truncate text-xs font-bold text-lab-ink/70 sm:text-sm">
        {inventorOf(entry, t)}
      </span>
    </>
  );
}

const CARD = 'card-comic relative flex w-full min-w-0 flex-col gap-1.5 p-2 text-center sm:gap-2 sm:p-3';

/**
 * The losing card breaks like glass – the WHOLE card (frame, picture, name): it shakes, crooked cracks run out from the
 * hit, then the pieces fly apart and fall away (comic – no one is hurt). Each piece is the card itself, cut out
 * (glass.ts). Reduced motion: the card simply fades away.
 */
function Shatter({ entry }: { entry: HallEntry }) {
  const reduceMotion = useReducedMotion();
  if (reduceMotion) {
    return (
      <motion.div aria-hidden className={`${CARD} pointer-events-none absolute! inset-0`} initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 0.4 }}>
        <CardFace entry={entry} />
      </motion.div>
    );
  }
  return (
    <motion.div
      aria-hidden
      className="pointer-events-none absolute inset-0"
      initial={{ x: 0 }}
      animate={{ x: [0, -6, 6, -4, 0] }}
      transition={{ duration: 0.16 }}
    >
      {GLASS.shards.map((shard, i) => (
        <motion.div
          key={i}
          className={`${CARD} absolute! inset-0`}
          style={{ clipPath: shard.clip }}
          initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
          animate={{
            x: [0, shard.dx * 0.3, shard.dx * 1.4],
            y: [0, shard.dy * 0.3, 320 + Math.abs(shard.dx)],
            rotate: [0, shard.spin * 0.2, shard.spin],
            opacity: [1, 1, 0],
          }}
          transition={{ duration: 1.1, delay: shard.delay + 0.06, times: [0, 0.18, 1], ease: 'easeIn' }}
        >
          <CardFace entry={entry} />
        </motion.div>
      ))}
      {/* the cracks run over the card first, then go with the pieces */}
      <motion.svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 size-full"
        initial={{ opacity: 1 }}
        animate={{ opacity: 0 }}
        transition={{ delay: 0.24, duration: 0.15 }}
      >
        {GLASS.cracks.map((points, i) => (
          <motion.polyline
            key={i}
            points={points}
            fill="none"
            stroke="#f8fafc"
            strokeWidth={i < 9 ? 2 : 1.4}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            style={{ filter: 'drop-shadow(0 0 1px #1e1b4b)' }}
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.12, delay: i < 9 ? 0.02 : 0.08, ease: 'easeOut' }}
          />
        ))}
      </motion.svg>
    </motion.div>
  );
}

/** One fighter: the hero's card – the whole card is the button. */
function Fighter({
  entry,
  side,
  picked,
  centered,
  onPick,
  t,
}: {
  entry: HallEntry;
  side: 'a' | 'b';
  /** null = no pick yet; true = this one was picked; false = the other one was. */
  picked: boolean | null;
  /** The other card is gone – the winner glides to the middle of the arena. */
  centered: boolean;
  onPick: () => void;
  t: ReturnType<typeof useT>;
}) {
  const reduceMotion = useReducedMotion();
  const from = side === 'a' ? -80 : 80;
  // Toward the middle: card "a" is the first column (on the right in Hebrew, on the left in English).
  const rtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
  const toMiddle = (side === 'a') === rtl ? -1 : 1;
  const animate =
    picked === null
      ? { x: 0, opacity: 1, scale: 1, y: 0 }
      : picked
        ? reduceMotion
          ? { x: 0, opacity: 1, scale: 1.03, y: 0 }
          : { x: 0, opacity: 1, scale: [1, 1.12, 1.05], y: [0, -12, -6] }
        : { x: 0, opacity: 1, scale: 1, y: 0 };
  return (
    <div
      className={`relative min-w-0 ${picked && centered ? 'z-10' : ''} ${reduceMotion ? '' : 'transition-transform duration-700 ease-out'}`}
      style={
        picked && centered
          ? { transform: `translateX(calc(${toMiddle} * (50% + var(--duel-gap) / 2)))` }
          : undefined
      }
    >
      {/* the winner: soft golden light rays slowly turning behind the card (no badge on the card – the owner's decision) */}
      {picked && !reduceMotion && (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-1/2 aspect-square w-[200%] -translate-x-1/2 -translate-y-1/2"
          style={{
            background: 'repeating-conic-gradient(from 0deg, rgb(254 240 138 / 0.55) 0deg 7deg, transparent 7deg 24deg)',
            maskImage: 'radial-gradient(circle, black 22%, transparent 66%)',
            WebkitMaskImage: 'radial-gradient(circle, black 22%, transparent 66%)',
          }}
          initial={{ opacity: 0, rotate: 0 }}
          animate={{ opacity: 1, rotate: 360 }}
          transition={{ opacity: { duration: 0.5 }, rotate: { duration: 30, ease: 'linear', repeat: Infinity } }}
        />
      )}
      <motion.button
        type="button"
        onClick={onPick}
        disabled={picked !== null}
        initial={reduceMotion ? { opacity: 0 } : { x: from, opacity: 0, scale: 0.8 }}
        animate={animate}
        transition={picked !== null && !reduceMotion ? { duration: 0.5, ease: 'easeOut' } : { type: 'spring', stiffness: 260, damping: 18 }}
        whileHover={picked === null && !reduceMotion ? { scale: 1.04 } : undefined}
        whileTap={picked === null && !reduceMotion ? { scale: 0.95 } : undefined}
        className={`${CARD} disabled:cursor-default ${picked ? 'ring-4 ring-amber-300 shadow-[0_0_28px_rgb(253_224_71_/_0.85)]' : ''} ${
          // the loser's own card makes room for its glass pieces (it keeps its place, so nothing jumps)
          picked === false ? 'invisible' : ''
        }`}
        aria-label={t('duel.pick', { name: entry.hero.name })}
      >
        <CardFace entry={entry} />
      </motion.button>
      {picked === false && <Shatter entry={entry} />}
    </div>
  );
}

/**
 * ⚔️ Hall duel: two hall heroes (drawn by the server – never the child's own) and a battle question. The child taps the
 * one they pick: the other card shatters like glass and the winner glides to the middle. Then a short line – how often kids
 * picked that hero – and "the next duel". 20 picks a day (they count toward the week's winner); then "see you tomorrow"
 * – no more duels that day (the owner's decision). Free – no AI, no credits.
 */
export function HallDuel({ onBack }: HallDuelProps) {
  const t = useT();
  const reduceMotion = useReducedMotion();
  const [phase, setPhase] = useState<Phase>({ name: 'loading' });
  const [pick, setPick] = useState<string | null>(null);
  const [result, setResult] = useState<DuelResult | null>(null);
  const [voteFailed, setVoteFailed] = useState(false);
  /** The next duel is on its way (the arena stays on screen meanwhile – no jump to a loading card). */
  const [fetching, setFetching] = useState(false);
  /** The losing card is gone – the winner glides to the middle. */
  const [centered, setCentered] = useState(false);
  const centerTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(centerTimer.current), []);
  /** 🦉 פרופסור ינשופי is reading the question (he moves). Leaving the duel stops him. */
  const [speaking, setSpeaking] = useState(false);
  const tailId = `duel-tail${useId().replace(/[^a-zA-Z0-9]/g, '')}`; // safe inside url(#…)
  useEffect(() => {
    const off = onQuestionSpeaking(setSpeaking);
    return () => {
      off();
      stopQuestion();
    };
  }, []);

  /** Asks the server for a duel (state changes only when it answers). */
  const draw = useCallback(
    () =>
      drawDuel().then(
        ({ duel, left, done }) => {
          setFetching(false);
          window.clearTimeout(centerTimer.current);
          setPick(null);
          setCentered(false);
          setResult(null);
          setVoteFailed(false);
          setPhase(duel ? { name: 'ready', duel, left } : done ? { name: 'done' } : { name: 'few' });
          if (duel) {
            playSound('whoosh');
            // The professor reads the question at once (a ready recording); the others load meanwhile.
            void playQuestion(duel.question as HallQuestionId);
            prefetchQuestions();
          }
        },
        () => {
          setFetching(false);
          setPhase({ name: 'failed' });
        },
      ),
    [],
  );
  const next = () => {
    if (fetching) return;
    setFetching(true);
    unlockHallVoice(); // inside the tap – phones allow the question's sound then
    window.scrollTo({ top: 0 });
    return draw();
  };

  useEffect(() => {
    void draw();
    window.scrollTo({ top: 0 });
  }, [draw]);

  const choose = (duel: Duel, entry: HallEntry) => {
    if (pick) return;
    setPick(entry.id);
    playSound('sparkle');
    // The other hero's card breaks a moment later; when its pieces are gone, the winner moves to the middle.
    window.setTimeout(() => playSound('shatter'), 180);
    centerTimer.current = window.setTimeout(() => setCentered(true), reduceMotion ? 400 : 1250);
    voteDuel(duel, entry.id).then(setResult, () => setVoteFailed(true));
  };

  const back = (
    <Button3D variant="white" onClick={onBack} className="self-start">
      <ArrowRight className="size-6 ltr:-scale-x-100" aria-hidden />
      {t('duel.back')}
    </Button3D>
  );

  if (phase.name !== 'ready') {
    return (
      <div className="mx-auto flex max-w-4xl flex-col gap-5">
        {back}
        <div className="card-comic mx-auto flex w-full max-w-lg flex-col items-center gap-4 p-8 text-center">
          <span className={`text-7xl ${phase.name === 'loading' && !reduceMotion ? 'animate-bounce' : ''}`} aria-hidden>
            {phase.name === 'few' ? '🏛️' : phase.name === 'done' ? '🌙' : '⚔️'}
          </span>
          <p className="text-lg font-bold text-balance" role={phase.name === 'failed' ? 'alert' : 'status'}>
            {phase.name === 'loading'
              ? t('duel.loading')
              : phase.name === 'few'
                ? t('duel.few')
                : phase.name === 'done'
                  ? t('duel.doneToday')
                  : t('duel.failed')}
          </p>
          {phase.name === 'done' && (
            <Button3D variant="green" size="lg" onClick={onBack}>
              {t('duel.backToHall')}
            </Button3D>
          )}
          {phase.name === 'failed' && (
            <Button3D
              variant="sky"
              onClick={() => {
                setPhase({ name: 'loading' });
                void draw();
              }}
            >
              {t('duel.retry')}
            </Button3D>
          )}
        </div>
      </div>
    );
  }

  const { duel, left } = phase;
  const question = hallQuestion(duel.question);
  const status = (picked: HallEntry) => (pick === null ? null : pick === picked.id);
  const after = result ? result.left : left;

  return (
    // Room at the bottom for the result bar once a hero is picked (it is fixed to the bottom of the screen).
    <div className={`mx-auto flex max-w-6xl flex-col gap-3 sm:gap-4 ${pick ? 'pb-36 sm:pb-24' : ''}`}>
      {back}

      {/* The arena: royal red and gold, like the hall's gate. */}
      <section
        className="relative overflow-hidden rounded-[2rem] border-4 border-amber-300 bg-gradient-to-br from-rose-600 via-red-700 to-rose-900 p-2 shadow-[0_6px_0_var(--color-lab-ink),0_0_30px_rgb(251_191_36_/_0.45)] sm:p-5"
        aria-labelledby="duel-question"
      >
        {/* 🦉 פרופסור ינשופי asks the question: the lab's owl in a graduation cap, a comic speech bubble with the
            question, sound waves while he reads it aloud. A tap on him = read it again. */}
        <motion.div
          key={`q-${duel.id}`}
          className="mx-auto mt-1 mb-3 flex w-full max-w-3xl items-center gap-4 sm:mt-0 sm:mb-4 sm:gap-6"
          initial={reduceMotion ? { opacity: 0 } : { y: -14, opacity: 0, scale: 0.9 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
        >
          <motion.button
            type="button"
            onClick={() => {
              unlockHallVoice();
              void playQuestion(question.id);
            }}
            aria-label={t('duel.readAgain')}
            title={t('duel.readAgain')}
            className="relative shrink-0 pt-4 text-5xl leading-none drop-shadow-[0_3px_0_#1e1b4b] sm:pt-7 sm:text-7xl"
            animate={
              reduceMotion
                ? undefined
                : speaking
                  ? { rotate: [0, -8, 6, -4, 0], y: [0, -5, 0, -3, 0] }
                  : { rotate: [0, -3, 3, 0], y: [0, -2, 0] }
            }
            transition={speaking ? { duration: 0.8, repeat: Infinity } : { duration: 3, repeat: Infinity, ease: 'easeInOut' }}
            whileTap={{ scale: 0.85, rotate: 10 }}
          >
            {/* a soft gold light behind him */}
            <span aria-hidden className="absolute inset-x-[-30%] top-[10%] bottom-[-20%] -z-10 rounded-full bg-[radial-gradient(circle,rgb(253_224_71_/_0.55),transparent_65%)]" />
            <span aria-hidden>🦉</span>
            {/* his professor's cap, on top of his head (not over the eyes) */}
            <span aria-hidden className="absolute -top-1.5 left-1/2 -translate-x-1/2 -rotate-12 text-2xl sm:-top-2 sm:text-4xl">
              🎓
            </span>
          </motion.button>
          {/* The bubble keeps ONE size for every question (two lines high, the width beside the owl) – short and long
              questions never make the arena jump. The tail points at the owl. */}
          <h2
            id="duel-question"
            className="relative flex h-[4.75rem] min-w-0 flex-1 items-center justify-center rounded-[1.75rem] border-[3px] border-lab-ink bg-white px-3 text-center font-display text-lg leading-tight font-black text-balance text-lab-ink shadow-[0_4px_0_#1e1b4b,inset_0_-6px_0_rgb(251_191_36_/_0.18)] sm:h-[6rem] sm:px-6 sm:text-[1.7rem]"
          >
            {/* A comic tail out of the bubble's top corner by the owl, curving down to his beak. Drawn for RTL in pixels
                with (0,0) = the bubble's outer top-right corner (its 28px round corner around (-28, 28)); mirrored in
                English. White like the bubble, it covers the corner's border between where its two lines meet the border
                – one shape – and has the bubble's hard ink shadow outside it. */}
            <svg aria-hidden viewBox="-30 -6 60 46" className="absolute -top-[9px] -start-[33px] h-[46px] w-[60px] overflow-visible ltr:-scale-x-100">
              <defs>
                <clipPath id={`${tailId}-out`}>
                  <rect x="0" y="-20" width="60" height="80" />
                </clipPath>
              </defs>
              <path d={TAIL} transform="translate(0 4)" fill="#1e1b4b" clipPath={`url(#${tailId}-out)`} />
              <path d={`${TAIL} L-16 16 Z`} fill="#fff" />
              <path d={TAIL} fill="none" stroke="#1e1b4b" strokeWidth="3" strokeLinecap="butt" strokeLinejoin="round" />
            </svg>
            <span className="line-clamp-2">
              {t(`duel.q.${question.id}` as MessageKey)} <span aria-hidden>{question.emoji}</span>
            </span>
          </h2>
        </motion.div>

        {/* The cards as big as the screen allows: phones by the width (the VS coin sits over the gap between them – no
            column of its own); bigger screens also by the height, so both cards + the result bar fit without scrolling. */}
        <div
          key={`f-${duel.id}`}
          className="relative mx-auto grid w-full max-w-[max(36rem,calc((100svh-29rem)*2+5rem))] grid-cols-2 items-center gap-(--duel-gap) [--duel-gap:0.5rem] sm:[--duel-gap:2rem]"
        >
          <Fighter entry={duel.a} side="a" picked={status(duel.a)} centered={centered} onPick={() => choose(duel, duel.a)} t={t} />
          <Fighter entry={duel.b} side="b" picked={status(duel.b)} centered={centered} onPick={() => choose(duel, duel.b)} t={t} />
          {/* VS badge: a fiery gold-to-orange coin with a lightning bolt INSIDE it (behind the letters) – nothing sticks out. */}
          <span
            className={`pointer-events-none absolute inset-x-0 top-[38%] z-20 flex justify-center transition-opacity duration-300 ${pick ? 'opacity-0' : ''}`}
            aria-hidden
          >
            <motion.span
              dir="ltr"
              className="relative grid size-12 place-items-center overflow-hidden rounded-full border-[3px] border-lab-ink bg-gradient-to-br from-yellow-200 via-amber-400 to-orange-500 shadow-[0_3px_0_#1e1b4b,0_0_18px_rgb(253_224_71_/_0.8)] sm:size-24 sm:border-4"
              initial={reduceMotion ? { opacity: 0 } : { scale: 0, rotate: -90 }}
              animate={reduceMotion ? { opacity: 1 } : { scale: [0, 1.3, 1], rotate: 0 }}
              transition={{ delay: 0.25, duration: 0.5 }}
            >
              <Zap className="absolute size-9 -rotate-12 fill-white/45 stroke-none sm:size-20" />
              <span className="relative font-display text-lg leading-none font-black text-white italic [-webkit-text-stroke:1.5px_#1e1b4b] [text-shadow:0_2px_0_#1e1b4b] sm:text-4xl sm:[-webkit-text-stroke:2px_#1e1b4b] sm:[text-shadow:0_3px_0_#1e1b4b]">
                VS
              </span>
            </motion.span>
          </span>
        </div>
      </section>

      {pick === null ? (
        <div className="flex flex-col items-center gap-1 text-center">
          <p className="text-lg font-black sm:text-xl">{t('duel.tapHint')}</p>
          <p className="text-sm font-bold text-lab-ink/70 sm:text-base">{t('duel.left', { left })}</p>
        </div>
      ) : (
        // After the pick: the result + "next duel" in a bar fixed to the bottom of the screen – always in view, no
        // scrolling to it every duel. Phones: stacked; bigger screens: one compact row (the cards keep the room).
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: reduceMotion ? 0 : 0.45, type: 'spring', stiffness: 320, damping: 26 }}
          className="card-comic fixed inset-x-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-3xl flex-col items-center gap-1.5 p-3 text-center shadow-[0_-4px_24px_rgb(30_27_75_/_0.3)] sm:bottom-4 sm:flex-row sm:gap-4 sm:px-5 sm:text-start"
          role="status"
        >
          {result ? (
            <div className="flex min-w-0 flex-col gap-1 sm:flex-1">
              <p className="text-base font-black text-balance sm:text-lg">{result.share === null ? t('duel.first') : t('duel.share', { share: result.share })}</p>
              <p className="text-sm font-bold text-balance text-lab-ink/70 sm:text-base">{after > 0 ? t('duel.left', { left: after }) : t('duel.doneToday')}</p>
            </div>
          ) : voteFailed ? (
            <p className="text-base font-bold sm:flex-1">{t('duel.failed')}</p>
          ) : (
            <p className="text-base font-bold sm:flex-1" aria-hidden>
              …
            </p>
          )}
          {/* Today's 20th pick: the way back to the hall instead of another duel (no more until tomorrow). */}
          {result && after === 0 ? (
            <Button3D variant="green" size="lg" onClick={onBack} className="shrink-0 max-sm:w-full">
              {t('duel.backToHall')}
            </Button3D>
          ) : (
            <Button3D variant="green" size="lg" onClick={() => void next()} disabled={fetching || (!result && !voteFailed)} className="shrink-0 max-sm:w-full">
              {t('duel.next')}
            </Button3D>
          )}
        </motion.div>
      )}
    </div>
  );
}
