import { motion } from 'framer-motion';
import { Lightbulb, Printer, Shuffle } from 'lucide-react';
import { useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { safeFileName, saveFile } from '../../services/download';
import {
  MAZE_GOALS,
  MAZE_LEVELS,
  WALL,
  correctPrefix,
  extendPath,
  generateMaze,
  mazeSizeOf,
  solveMaze,
  type Maze,
  type MazeLevel,
} from '../../services/maze';
import { mazePageImage, mazePagePdf, mazeTask } from '../../services/mazePage';
import { printImage } from '../../services/print';
import { playSound } from '../../services/sound';
import type { Hero } from '../../types/hero';
import { Button3D } from '../ui/Button3D';
import { Chip } from '../ui/Chip';
import { Confetti } from '../ui/Confetti';
import { DownloadButton } from '../ui/DownloadButton';
import { useT } from '../../hooks/useLang';

/** One cell = 10 SVG units; a small margin keeps the outer walls fully visible. */
const CELL = 10;
const PAD = 2;

interface Game {
  level: MazeLevel;
  maze: Maze;
  goal: (typeof MAZE_GOALS)[number];
  path: number[];
}

function newGame(level: MazeLevel): Game {
  const size = mazeSizeOf(level);
  const maze = generateMaze(size, size);
  return { level, maze, goal: MAZE_GOALS[Math.floor(Math.random() * MAZE_GOALS.length)], path: [maze.start] };
}

/** SVG path of all walls (entrance above the start and exit under the end left open). */
function wallsPath(maze: Maze): string {
  const parts: string[] = [];
  maze.walls.forEach((walls, i) => {
    const x = (i % maze.cols) * CELL;
    const y = Math.floor(i / maze.cols) * CELL;
    if (walls & WALL.N && i !== maze.start) parts.push(`M${x} ${y}h${CELL}`);
    if (walls & WALL.W) parts.push(`M${x} ${y}v${CELL}`);
    if (i % maze.cols === maze.cols - 1 && walls & WALL.E) parts.push(`M${x + CELL} ${y}v${CELL}`);
    if (Math.floor(i / maze.cols) === maze.rows - 1 && walls & WALL.S && i !== maze.end) parts.push(`M${x} ${y + CELL}h${CELL}`);
  });
  return parts.join('');
}

const center = (maze: Maze, cell: number) => ({
  x: ((cell % maze.cols) + 0.5) * CELL,
  y: (Math.floor(cell / maze.cols) + 0.5) * CELL,
});

/**
 * Hero maze: draw the way with a finger (or the arrow keys) from the hero to the goal, never through a wall.
 * Print / download an A4 page to solve with a pencil. Free – no AI, no credits.
 */
export function MazeBoard({ hero }: { hero: Hero }) {
  const t = useT();
  const [game, setGame] = useState<Game>(() => newGame('easy'));
  const [hint, setHint] = useState<number[]>([]);
  const drawing = useRef(false);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const clipId = `maze-hero-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const { maze, goal, path } = game;
  const pathRef = useRef(path);
  const solved = path[path.length - 1] === maze.end;
  const solution = useMemo(() => solveMaze(maze), [maze]);
  const walls = useMemo(() => wallsPath(maze), [maze]);
  const levelIndex = MAZE_LEVELS.findIndex((l) => l.id === game.level);
  const nextLevel = MAZE_LEVELS[levelIndex + 1];
  const width = maze.cols * CELL;
  const height = maze.rows * CELL;
  const heroAt = center(maze, path[path.length - 1]);
  const goalAt = center(maze, maze.end);

  const start = (level: MazeLevel) => {
    playSound('whoosh');
    clearTimeout(hintTimer.current);
    setHint([]);
    const fresh = newGame(level);
    pathRef.current = fresh.path;
    setGame(fresh);
  };

  /** Uses the ref, not the rendered path: a fast finger sends several moves before React re-renders. */
  const moveTo = (cell: number, jumpBack = false) => {
    const current = pathRef.current;
    if (current[current.length - 1] === maze.end) return;
    const next = extendPath(maze, current, cell, jumpBack);
    if (next.length === current.length && next.every((c, i) => c === current[i])) return;
    pathRef.current = next;
    setGame((g) => ({ ...g, path: next }));
    if (next[next.length - 1] === maze.end) {
      drawing.current = false;
      setHint([]);
      playSound('fanfare');
    }
  };

  const cellAt = (e: PointerEvent<SVGSVGElement>): number | null => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * (width + 2 * PAD) - PAD;
    const y = ((e.clientY - rect.top) / rect.height) * (height + 2 * PAD) - PAD;
    const col = Math.floor(x / CELL);
    const row = Math.floor(y / CELL);
    return col >= 0 && col < maze.cols && row >= 0 && row < maze.rows ? row * maze.cols + col : null;
  };

  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    if (solved || e.button > 0) return;
    drawing.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const cell = cellAt(e);
    // A new touch on the line = "go back to here" (on purpose); while moving, only a real walk back cuts the line.
    if (cell !== null) moveTo(cell, true);
  };

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!drawing.current) return;
    const cell = cellAt(e);
    if (cell !== null) moveTo(cell);
  };

  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    const last = pathRef.current[pathRef.current.length - 1];
    const step = { ArrowUp: -maze.cols, ArrowDown: maze.cols, ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const target = last + step;
    // No wrapping to the next row with left / right.
    if (Math.abs(step) === 1 && Math.floor(target / maze.cols) !== Math.floor(last / maze.cols)) return;
    moveTo(target);
  };

  const showHint = () => {
    playSound('sparkle');
    const ok = correctPrefix(solution, pathRef.current);
    setHint(solution.slice(ok, ok + 4));
    clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setHint([]), 2500);
  };

  const pageImage = () => mazePageImage(maze, hero, goal);
  const line = path.map((c) => {
    const p = center(maze, c);
    return `${p.x},${p.y}`;
  });

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="grid w-full max-w-xl grid-cols-3 gap-2" role="group" aria-label={t('maze.sizeGroup')}>
        {MAZE_LEVELS.map((l) => (
          <Chip
            key={l.id}
            emoji={l.emoji}
            label={`${t(l.label)} ${l.size}×${l.size}`}
            selected={game.level === l.id}
            onToggle={() => game.level !== l.id && start(l.id)}
          />
        ))}
      </div>

      <p className="text-center text-lg font-black sm:text-xl">{mazeTask(hero, goal)}</p>
      <p className="-mt-3 text-center text-base font-bold text-lab-ink/70 sm:text-lg">
        <span aria-hidden>👆</span> {t('maze.howTo')}
      </p>

      <div className="relative" style={{ width: 'min(100%, calc(100svh - 300px), 620px)', minWidth: 'min(100%, 280px)' }}>
        <svg
          viewBox={`${-PAD} ${-PAD} ${width + 2 * PAD} ${height + 2 * PAD}`}
          className={`block aspect-square w-full select-none rounded-3xl border-[3px] border-lab-ink bg-white shadow-pop outline-none focus-visible:ring-4 focus-visible:ring-lab-neon ${
            solved ? '' : 'touch-none'
          }`}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={() => (drawing.current = false)}
          onPointerCancel={() => (drawing.current = false)}
          onKeyDown={onKey}
          tabIndex={0}
          role="application"
          aria-label={t('maze.boardLabel', { name: hero.name })}
        >
          <defs>
            <clipPath id={clipId}>
              <circle r={CELL * 0.42} />
            </clipPath>
          </defs>
          {/* The hero, faded behind the maze – shows up brighter once solved */}
          <image
            href={hero.imageUrl}
            x={0}
            y={0}
            width={width}
            height={height}
            preserveAspectRatio="xMidYMid slice"
            opacity={solved ? 0.45 : 0.1}
            style={{ transition: 'opacity 600ms' }}
          />
          {hint.map((c) => {
            const p = center(maze, c);
            return <circle key={c} cx={p.x} cy={p.y} r={CELL * 0.18} fill="#facc15" stroke="#1e1b4b" strokeWidth={0.6} className="animate-pulse" />;
          })}
          <polyline
            points={line.join(' ')}
            fill="none"
            stroke="#ec4899"
            strokeWidth={CELL * 0.32}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.85}
          />
          <path d={walls} fill="none" stroke="#1e1b4b" strokeWidth={Math.max(1.1, CELL * 0.12)} strokeLinecap="round" />
          <text x={goalAt.x} y={goalAt.y} fontSize={CELL * 0.7} textAnchor="middle" dominantBaseline="central" aria-hidden>
            {goal.emoji}
          </text>
          {/* The hero token walks with the line */}
          <g style={{ transform: `translate(${heroAt.x}px, ${heroAt.y}px)`, transition: 'transform 120ms' }}>
            <circle r={CELL * 0.46} fill="#facc15" stroke="#1e1b4b" strokeWidth={0.8} />
            <image
              href={hero.imageUrl}
              x={-CELL * 0.42}
              y={-CELL * 0.42}
              width={CELL * 0.84}
              height={CELL * 0.84}
              clipPath={`url(#${clipId})`}
              preserveAspectRatio="xMidYMid slice"
            />
          </g>
        </svg>
        {solved && <Confetti count={30} />}
      </div>

      {solved ? (
        <motion.div
          initial={{ scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 16 }}
          className="card-comic flex flex-col items-center gap-3 bg-lab-yellow/40 px-6 py-4 text-center"
          role="status"
        >
          <p className="font-display text-2xl font-black sm:text-3xl">
            {t('maze.solved', { name: hero.name, goal: t(goal.name), emoji: goal.emoji })}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button3D variant="green" onClick={() => start(game.level)}>
              <span aria-hidden>🌀</span> {t('maze.new')}
            </Button3D>
            {nextLevel && (
              <Button3D variant="purple" onClick={() => start(nextLevel.id)}>
                <span aria-hidden>{nextLevel.emoji}</span> {t('maze.tryNext', { level: t(nextLevel.label), size: nextLevel.size })}
              </Button3D>
            )}
          </div>
        </motion.div>
      ) : (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button3D variant="sky" onClick={showHint}>
            <Lightbulb className="size-6" aria-hidden />
            {t('maze.hint')}
          </Button3D>
          <Button3D variant="white" onClick={() => start(game.level)}>
            <Shuffle className="size-6" aria-hidden />
            {t('maze.new')}
          </Button3D>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button3D variant="yellow" onClick={async () => printImage(await pageImage(), t('maze.printTitle', { name: hero.name }))}>
          <Printer className="size-6" aria-hidden />
          {t('maze.print')}
        </Button3D>
        <DownloadButton
          label={t('maze.savePdf')}
          onDownload={async () => saveFile(await mazePagePdf(maze, hero, goal), `${safeFileName(t('maze.fileName', { name: hero.name }))}.pdf`)}
        />
      </div>
    </div>
  );
}
