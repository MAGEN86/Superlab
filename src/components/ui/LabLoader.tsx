import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState, type ReactNode } from 'react';
import { LOADING_MESSAGES } from '../../data/options';
import { useLang, useT } from '../../hooks/useLang';
import { subscribeBlockedBack } from '../../services/screenHold';
import { loadingMessages } from '../../i18n/options';
import { Button3D } from './Button3D';
import { stepsPercent } from './tubeProgress';

/** A game to play while a long wait goes on (a book: the hero's puzzle). */
export interface WaitingGame {
  /** The button that opens the game, e.g. "🧩 לשחק בפאזל בינתיים". */
  playLabel: string;
  playing: boolean;
  onPlay: () => void;
  board: ReactNode;
  /** The result is in while the child still plays: a big button opens it – the game is never cut off. */
  ready: boolean;
  readyLabel: string;
  onOpen: () => void;
}

interface LabLoaderProps {
  emojis: [string, string];
  /** Rotating fun messages (defaults to the hero-lab ones). */
  messages?: readonly string[];
  /** Extra progress line, e.g. "עמוד 2 מתוך 4". */
  note?: string;
  /** Center emoji. */
  centerEmoji?: string;
  /**
   * About how long the wait takes (ms): shows a tube that fills by time. The real work gives no progress, so it eases
   * toward TUBE_MAX and is never full before the result is in – the loader just closes then.
   */
  expectedMs?: number;
  /** Real steps (a book: write, every page, voice): the tube fills by them, `expectedMs` = about one step. */
  steps?: { done: number; total: number };
  game?: WaitingGame;
}

/** Neon tube with flowing liquid and bubbles (decorative: the rotating messages are the status). */
function FillingTube({ expectedMs, done, total }: { expectedMs: number; done: number; total: number }) {
  const [percent, setPercent] = useState(() => stepsPercent(done, total, 0, expectedMs));
  useEffect(() => {
    // A new step starts its own slow fill from where the finished ones left the tube.
    const start = Date.now();
    const tick = () => setPercent(stepsPercent(done, total, Date.now() - start, expectedMs));
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [expectedMs, done, total]);

  return (
    <div
      data-testid="lab-tube"
      aria-hidden
      className="relative h-8 w-72 max-w-full shrink-0 overflow-hidden rounded-full border-[3px] border-cyan-300 bg-white/10 shadow-[0_0_14px_rgba(34,211,238,0.6)]"
    >
      <div className="lab-tube-fill h-full rounded-full" style={{ width: `${percent}%` }} />
      {[6, 26, 48, 70, 90].map((at, i) => (
        <span
          key={at}
          className="lab-tube-bubble absolute bottom-0.5 size-1.5 rounded-full bg-white/85"
          style={{ insetInlineStart: `${at}%`, animationDelay: `${i * 0.25}s` }}
        />
      ))}
    </div>
  );
}

/** How long each loading sentence stays – long enough for a young child to read it. */
const MESSAGE_MS = 3200;

/** Full-screen fun loading state: two animals swirl into a test tube while messages rotate. */
export function LabLoader({ emojis, messages: given, note, centerEmoji = '🧪', expectedMs, steps, game }: LabLoaderProps) {
  const lang = useLang();
  const messages = given ?? loadingMessages(LOADING_MESSAGES, 'hero', lang);
  const [index, setIndex] = useState(0);
  const t = useT();
  const playing = game?.playing ?? false;
  const ready = playing && Boolean(game?.ready);
  /** The phone's back button was pressed: a short "one moment" (the hero / book is still being made). */
  const [blockedBack, setBlockedBack] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = subscribeBlockedBack(() => {
      setBlockedBack(true);
      clearTimeout(timer);
      timer = setTimeout(() => setBlockedBack(false), 3000);
    });
    return () => {
      off();
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setIndex((i) => (i + 1) % messages.length), MESSAGE_MS);
    return () => clearInterval(timer);
  }, [messages.length]);

  return (
    <motion.div
      // While playing, only the "ready" line is announced – not every puzzle piece.
      role={playing ? undefined : 'status'}
      aria-live={playing ? undefined : 'polite'}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className={`fixed inset-0 z-50 flex flex-col items-center overflow-x-hidden overflow-y-auto overscroll-contain backdrop-blur-sm [justify-content:safe_center] ${
        playing ? 'gap-3 bg-lab-ink/90 p-4' : 'gap-8 bg-lab-ink/80 p-6'
      }`}
    >
      {!playing && (
        <>
          <div className="relative flex h-48 w-48 items-center justify-center">
            {emojis.map((emoji, i) => (
              <motion.span
                key={i}
                className="absolute text-7xl"
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, duration: 1.6, ease: 'linear', delay: i * 0.8 }}
                style={{ originX: 0.5, originY: 0.5 }}
              >
                <motion.span className="inline-block" style={{ translateY: -60 }}>
                  {emoji}
                </motion.span>
              </motion.span>
            ))}
            <motion.span
              className="text-8xl"
              animate={{ scale: [1, 1.15, 1], rotate: [0, -8, 8, 0] }}
              transition={{ repeat: Infinity, duration: 1.2 }}
              aria-hidden
            >
              {centerEmoji}
            </motion.span>
          </div>
          <div className="h-16 text-center">
            <AnimatePresence mode="wait">
              <motion.p
                key={index}
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: -20, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                className="font-display text-2xl font-black text-white sm:text-3xl"
              >
                {messages[index % messages.length]}
              </motion.p>
            </AnimatePresence>
          </div>
        </>
      )}
      {/* While playing: a fixed height, so the puzzle never moves under the child's finger. */}
      {(expectedMs !== undefined || note) && (
        <div className={`flex max-w-full shrink-0 flex-col items-center ${playing ? 'h-20 justify-center gap-2' : 'gap-8'} ${ready ? 'sticky top-0 z-20' : ''}`}>
          {ready && game ? (
            <div role="status">
              <Button3D variant="green" size="lg" onClick={game.onOpen}>
                {game.readyLabel}
              </Button3D>
            </div>
          ) : (
            <>
              {expectedMs !== undefined && <FillingTube expectedMs={expectedMs} done={steps?.done ?? 0} total={steps?.total ?? 1} />}
              {note && <p className="rounded-full bg-white/90 px-4 py-1 text-lg font-bold text-lab-ink">{note}</p>}
            </>
          )}
        </div>
      )}
      {game && !playing && (
        <Button3D variant="yellow" size="lg" onClick={game.onPlay}>
          {game.playLabel}
        </Button3D>
      )}
      {game && playing && <div className="w-full max-w-xl shrink-0">{game.board}</div>}
      <AnimatePresence>
        {blockedBack && !ready && (
          <motion.p
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed bottom-6 rounded-2xl border-[3px] border-lab-ink bg-lab-yellow px-4 py-2 text-center text-lg font-black text-lab-ink"
          >
            {t('busy.wait')}
          </motion.p>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
