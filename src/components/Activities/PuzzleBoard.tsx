import { motion, useReducedMotion } from 'framer-motion';
import { Eye, Shuffle } from 'lucide-react';
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import {
  PUZZLE_LEVELS,
  correctCount,
  isInPlace,
  isSolved,
  piecePosition,
  shuffleTiles,
  sizeOf,
  swapTiles,
  type PuzzleLevel,
} from '../../services/puzzle';
import { playSound } from '../../services/sound';
import type { Hero } from '../../types/hero';
import { Button3D } from '../ui/Button3D';
import { Chip } from '../ui/Chip';
import { Confetti } from '../ui/Confetti';
import { useT } from '../../hooks/useLang';

interface Game {
  level: PuzzleLevel;
  tiles: number[];
  moves: number;
}

const newGame = (level: PuzzleLevel): Game => {
  const size = sizeOf(level);
  return { level, tiles: shuffleTiles(size * size), moves: 0 };
};

/**
 * Hero puzzle: the hero picture cut into pieces and shuffled. Tap two pieces to swap them, or drag one onto another.
 * A piece in its right place locks (and sparkles). Free – no AI, no credits.
 * `compact` = the small version played on the dark loading screen while a book is made (no level / shuffle buttons).
 */
export function PuzzleBoard({ hero, compact = false }: { hero: Hero; compact?: boolean }) {
  const t = useT();
  const reduceMotion = useReducedMotion();
  const [game, setGame] = useState<Game>(() => newGame('easy'));
  const [selected, setSelected] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [peek, setPeek] = useState(false);
  const dragFrom = useRef<number | null>(null);

  const size = sizeOf(game.level);
  const total = game.tiles.length;
  const solved = isSolved(game.tiles);
  const placed = correctCount(game.tiles);
  const levelIndex = PUZZLE_LEVELS.findIndex((l) => l.id === game.level);
  const nextLevel = PUZZLE_LEVELS[levelIndex + 1];

  const start = (level: PuzzleLevel) => {
    playSound('whoosh');
    setGame(newGame(level));
    setSelected(null);
    setPeek(false);
  };

  const swap = (a: number, b: number) => {
    const tiles = swapTiles(game.tiles, a, b);
    setGame({ ...game, tiles, moves: game.moves + 1 });
    setSelected(null);
    if (isSolved(tiles)) playSound('fanfare');
    else if (isInPlace(tiles, a) || isInPlace(tiles, b)) playSound('sparkle');
    else playSound('whoosh');
  };

  const locked = (pos: number) => solved || isInPlace(game.tiles, pos);

  /** A tap: pick a piece, or swap it with the piece already picked. */
  const tap = (pos: number) => {
    if (locked(pos)) return;
    if (selected === null) {
      playSound('pop');
      setSelected(pos);
    } else if (selected === pos) {
      playSound('unpop');
      setSelected(null);
    } else {
      swap(selected, pos);
    }
  };

  const startPeek = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button > 0) return;
    // Keep the press on the button even if the finger slides a little – it ends only when the finger lifts.
    setPeek(true);
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // No capture (an unknown pointer) – the peek still works, it just ends if the finger leaves the button.
    }
  };
  const stopPeek = () => setPeek(false);
  const peekKey = (down: boolean) => (e: KeyboardEvent) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    setPeek(down);
  };

  const posAt = (x: number, y: number): number | null => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-pos]');
    return el ? Number(el.dataset.pos) : null;
  };

  const onDown = (pos: number) => (e: PointerEvent) => {
    if (locked(pos) || e.button > 0) return;
    dragFrom.current = pos;
  };

  const onMove = (e: PointerEvent) => {
    if (dragFrom.current === null) return;
    const pos = posAt(e.clientX, e.clientY);
    setOver(pos !== null && pos !== dragFrom.current && !locked(pos) ? pos : null);
  };

  const onUp = (e: PointerEvent) => {
    const from = dragFrom.current;
    dragFrom.current = null;
    setOver(null);
    if (from === null) return;
    const to = posAt(e.clientX, e.clientY);
    if (to !== null && to !== from && !locked(to)) swap(from, to);
    else if (to === from) tap(from);
  };

  return (
    <div className="flex flex-col items-center gap-4">
      {/* Level */}
      {!compact && (
        <div className="grid w-full max-w-xl grid-cols-3 gap-2" role="group" aria-label={t('puzzle.levelGroup')}>
          {PUZZLE_LEVELS.map((l) => (
            <Chip
              key={l.id}
              emoji={l.emoji}
              label={`${t(l.label)} ${l.size}×${l.size}`}
              selected={game.level === l.id}
              onToggle={() => game.level !== l.id && start(l.id)}
            />
          ))}
        </div>
      )}

      {!(compact && solved) && (
        <p className={`text-center text-base font-bold sm:text-lg ${compact ? 'text-white' : 'text-lab-ink/70'}`}>
          <span aria-hidden>👆</span> {t('puzzle.howTo')}
        </p>
      )}

      {/* Board – always left-to-right, like the picture itself */}
      <div className="relative" style={{ width: 'min(100%, calc(100svh - 320px), 620px)', minWidth: 'min(100%, 280px)' }}>
        <div
          dir="ltr"
          // Dragging pieces needs touch-none; once solved nothing moves, so a finger scrolls the page again.
          className={`grid aspect-square w-full select-none gap-[3px] overflow-hidden rounded-3xl border-[3px] border-lab-ink bg-lab-ink shadow-pop ${solved ? '' : 'touch-none'}`}
          style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={() => {
            dragFrom.current = null;
            setOver(null);
          }}
          role="group"
          aria-label={t('puzzle.boardLabel', { name: hero.name })}
        >
          {game.tiles.map((piece, pos) => {
            const inPlace = isInPlace(game.tiles, pos);
            const isSelected = selected === pos;
            return (
              <motion.button
                key={piece}
                layout={!reduceMotion}
                transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                type="button"
                data-pos={pos}
                onPointerDown={onDown(pos)}
                // Keyboard only (detail 0) – pointer taps are handled by onUp.
                onClick={(e) => e.detail === 0 && tap(pos)}
                aria-label={t(inPlace ? 'puzzle.pieceInPlace' : 'puzzle.piece', { n: piece + 1 })}
                aria-pressed={isSelected}
                aria-disabled={locked(pos)}
                className={`relative aspect-square w-full outline-none focus-visible:z-10 focus-visible:ring-4 focus-visible:ring-lab-neon ${
                  isSelected ? 'z-10 scale-[0.9] ring-[5px] ring-lab-yellow' : ''
                } ${over === pos ? 'z-10 ring-[5px] ring-lab-pink' : ''} ${locked(pos) ? 'cursor-default' : 'cursor-pointer'}`}
                style={{
                  backgroundImage: `url("${hero.imageUrl}")`,
                  backgroundSize: `${size * 100}% ${size * 100}%`,
                  backgroundPosition: piecePosition(piece, size),
                  transition: 'scale 120ms',
                }}
              >
                {inPlace && !solved && (
                  <span className="absolute end-1 top-1 text-xs leading-none drop-shadow sm:text-sm" aria-hidden>
                    ⭐
                  </span>
                )}
              </motion.button>
            );
          })}
        </div>

        {peek && !solved && (
          <img
            src={hero.imageUrl}
            alt=""
            aria-hidden
            className="pointer-events-none absolute inset-0 size-full rounded-3xl border-[3px] border-lab-ink object-cover opacity-90"
            draggable={false}
          />
        )}
        {solved && <Confetti count={30} />}
      </div>

      {solved ? (
        <motion.div
          initial={{ scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 16 }}
          className={`card-comic flex flex-col items-center gap-3 px-6 py-4 text-center ${compact ? 'bg-lab-yellow' : 'bg-lab-yellow/40'}`}
          role="status"
        >
          <p className="font-display text-2xl font-black sm:text-3xl">{t('puzzle.solved', { name: hero.name })}</p>
          <p className="text-lg font-bold">{t('puzzle.inMoves', { moves: game.moves })}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button3D variant="green" onClick={() => start(game.level)}>
              <span aria-hidden>🧩</span> {t('puzzle.again')}
            </Button3D>
            {nextLevel && (
              <Button3D variant="purple" onClick={() => start(nextLevel.id)}>
                <span aria-hidden>{nextLevel.emoji}</span> {t('puzzle.tryNext', { level: t(nextLevel.label), size: nextLevel.size })}
              </Button3D>
            )}
          </div>
        </motion.div>
      ) : (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {/* First in the row, so it is always in the top row of buttons (right under the board).
              Hold to peek: the full picture shows only while the button is held down. The label never changes and
              the button doesn't scale, so nothing on the screen moves. */}
          <Button3D
            variant="sky"
            whileHover={undefined}
            whileTap={undefined}
            className="touch-none"
            onPointerDown={startPeek}
            onPointerUp={stopPeek}
            onPointerCancel={stopPeek}
            onLostPointerCapture={stopPeek}
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={peekKey(true)}
            onKeyUp={peekKey(false)}
            onBlur={stopPeek}
            aria-pressed={peek}
          >
            <Eye className="size-6" aria-hidden />
            {t('puzzle.peek')}
          </Button3D>
          <span className="rounded-2xl border-[3px] border-lab-ink bg-white px-3 py-2 text-base font-bold sm:text-lg">
            <span aria-hidden>⭐</span> {t('puzzle.placed', { placed, total })}
          </span>
          {!compact && (
            <>
              <span className="rounded-2xl border-[3px] border-lab-ink bg-white px-3 py-2 text-base font-bold sm:text-lg">
                <span aria-hidden>🔄</span> {t('puzzle.moves', { moves: game.moves })}
              </span>
              <Button3D variant="white" onClick={() => start(game.level)}>
                <Shuffle className="size-6" aria-hidden />
                {t('puzzle.shuffle')}
              </Button3D>
            </>
          )}
        </div>
      )}
    </div>
  );
}
