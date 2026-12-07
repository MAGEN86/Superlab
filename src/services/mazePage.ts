import type { Hero } from '../types/hero';
import { WALL, type Maze } from './maze';
import { createPdf } from './pdf';
import { loadImage } from './share';
import { getLang, isRtl, t, type MessageKey } from '../i18n';

export interface MazeGoal {
  emoji: string;
  name: MessageKey;
}

/** "עזרו לאריה-נשר להגיע אל היהלום 💎" */
export const mazeTask = (hero: Hero, goal: MazeGoal): string => t('maze.task', { name: hero.name, goal: t(goal.name), emoji: goal.emoji });

/**
 * Draws the maze walls on a canvas inside the square (x, y, size). The entrance (top of the start cell) and the exit
 * (bottom of the end cell) stay open. Shared by the printed page.
 */
function drawWalls(ctx: CanvasRenderingContext2D, maze: Maze, x: number, y: number, size: number) {
  const cell = size / maze.cols;
  ctx.beginPath();
  maze.walls.forEach((walls, i) => {
    const cx = x + (i % maze.cols) * cell;
    const cy = y + Math.floor(i / maze.cols) * cell;
    if (walls & WALL.N && i !== maze.start) {
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + cell, cy);
    }
    if (walls & WALL.W) {
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx, cy + cell);
    }
    if (i % maze.cols === maze.cols - 1 && walls & WALL.E) {
      ctx.moveTo(cx + cell, cy);
      ctx.lineTo(cx + cell, cy + cell);
    }
    if (Math.floor(i / maze.cols) === maze.rows - 1 && walls & WALL.S && i !== maze.end) {
      ctx.moveTo(cx, cy + cell);
      ctx.lineTo(cx + cell, cy + cell);
    }
  });
  ctx.stroke();
}

/** The A4 page on a canvas: title, task line, the maze, the hero at the start and the goal at the end. */
async function drawMazePage(maze: Maze, hero: Hero, goal: MazeGoal): Promise<HTMLCanvasElement> {
  const W = 1240;
  const H = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas not supported');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  ctx.direction = isRtl() ? 'rtl' : 'ltr';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#1e1b4b';
  ctx.font = 'bold 76px "Varela Round", "Rubik", sans-serif';
  ctx.fillText(t('maze.pageTitle', { name: hero.name }), W / 2, 110);
  ctx.font = 'bold 44px "Rubik", sans-serif';
  ctx.fillText(mazeTask(hero, goal), W / 2, 185);

  const size = 1080;
  const x = (W - size) / 2;
  const y = 460;
  const cell = size / maze.cols;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#1e1b4b';
  ctx.lineWidth = Math.max(5, cell * 0.09);
  drawWalls(ctx, maze, x, y, size);

  // The hero at the entrance (a round photo just above the start cell), the goal under the exit.
  const r = Math.min(80, cell * 0.9);
  const sx = x + ((maze.start % maze.cols) + 0.5) * cell;
  try {
    const img = await loadImage(hero.imageUrl);
    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, y - r - 12, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(img, sx - r, y - 2 * r - 12, 2 * r, 2 * r);
    ctx.restore();
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(sx, y - r - 12, r, 0, Math.PI * 2);
    ctx.stroke();
  } catch {
    // No picture – the arrow below is enough.
  }
  ctx.font = `${Math.round(r * 1.4)}px sans-serif`;
  ctx.textBaseline = 'middle';
  const ex = x + ((maze.end % maze.cols) + 0.5) * cell;
  ctx.fillText(goal.emoji, ex, y + size + r + 16);
  ctx.textBaseline = 'alphabetic';
  ctx.font = 'bold 36px "Rubik", sans-serif';
  ctx.fillStyle = '#7c3aed';
  ctx.fillText(t('maze.start'), Math.min(sx, W - 170), y - 2 * r - 30);
  ctx.fillText(t('maze.end'), Math.max(ex + 2 * r + 40, 150), y + size + r + 28);
  return canvas;
}

/** The page as a PNG data URL (for printing). */
export async function mazePageImage(maze: Maze, hero: Hero, goal: MazeGoal): Promise<string> {
  return (await drawMazePage(maze, hero, goal)).toDataURL('image/png');
}

/** The page as a one-page A4 PDF (for saving – opens and prints the same everywhere). */
export async function mazePagePdf(maze: Maze, hero: Hero, goal: MazeGoal): Promise<Blob> {
  const canvas = await drawMazePage(maze, hero, goal);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/jpeg', 0.92),
  );
  const jpeg = new Uint8Array(await blob.arrayBuffer());
  return createPdf([{ jpeg, width: canvas.width, height: canvas.height }], { title: t('maze.pdfTitle', { name: hero.name }), lang: getLang() });
}
