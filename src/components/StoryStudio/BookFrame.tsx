import { motion, useTransform, type MotionValue } from 'framer-motion';
import type { CSSProperties, ReactNode } from 'react';

/**
 * The storybook around the pages: a ruby leather hardcover with a tooled gold frame, gold corner caps, the spine,
 * a satin ribbon bookmark, stacked page edges (thicker on the side already read), and page-turn shadows. Purely decorative (aria-hidden, no pointer events).
 * Left / right are physical on purpose: they are sides of a real book (the book's language decides them).
 */
export type Side = 'left' | 'right';

const GOLD = '#e8c56d';

const LEATHER: CSSProperties = {
  backgroundColor: '#7a1f3d',
  backgroundImage: [
    // soft sheen from the top-left, darker lower edge
    'radial-gradient(ellipse at 25% 15%, rgb(255 255 255 / 0.16), transparent 55%)',
    'radial-gradient(ellipse at 75% 100%, rgb(0 0 0 / 0.35), transparent 65%)',
    // leather grain
    'repeating-radial-gradient(circle at 30% 40%, rgb(255 255 255 / 0.035) 0 1px, transparent 1px 3px)',
  ].join(', '),
  boxShadow: [
    'inset 0 2px 0 rgb(255 255 255 / 0.18)',
    'inset 0 -3px 0 rgb(0 0 0 / 0.3)',
    '0 6px 0 #4a1024',
    '0 22px 34px -14px rgb(40 10 30 / 0.65)',
  ].join(', '),
};

/** Gold triangle cap on each corner of the cover (inside the cover margin only, never over a page). */
function CornerCap({ corner }: { corner: 'tl' | 'tr' | 'bl' | 'br' }) {
  const top = corner[0] === 't';
  const left = corner[1] === 'l';
  const clip = {
    tl: 'polygon(0 0, 100% 0, 0 100%)',
    tr: 'polygon(0 0, 100% 0, 100% 100%)',
    bl: 'polygon(0 0, 100% 100%, 0 100%)',
    br: 'polygon(100% 0, 100% 100%, 0 100%)',
  }[corner];
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute"
      style={{
        width: 'calc(var(--book-pad) + 6px)',
        height: 'calc(var(--book-pad) + 6px)',
        [top ? 'top' : 'bottom']: 0,
        [left ? 'left' : 'right']: 0,
        clipPath: clip,
        borderRadius: 14,
        background: `linear-gradient(${top === left ? 135 : 45}deg, #fff1b8, ${GOLD} 40%, #a8782a)`,
      }}
    />
  );
}

/**
 * The hardcover. `spine`: 'center' for an open two-page book, or the physical side of the spine for one page (phone).
 * `pad` = the cover margin around the pages (a CSS length).
 */
export function BookCover({
  children,
  spine,
  pad,
  className = '',
  style,
}: {
  children: ReactNode;
  spine: 'center' | Side;
  pad: string;
  className?: string;
  style?: CSSProperties;
}) {
  const spineBand: CSSProperties =
    spine === 'center'
      ? {
          left: '50%',
          width: '5%',
          transform: 'translateX(-50%)',
          background: 'linear-gradient(to right, transparent, rgb(0 0 0 / 0.35) 30%, rgb(255 255 255 / 0.12) 50%, rgb(0 0 0 / 0.35) 70%, transparent)',
        }
      : {
          [spine]: 0,
          width: 'calc(var(--book-pad) + 4px)',
          background: `linear-gradient(to ${spine === 'left' ? 'right' : 'left'}, rgb(0 0 0 / 0.45), rgb(255 255 255 / 0.1) 45%, rgb(0 0 0 / 0.25))`,
          borderRadius: spine === 'left' ? '14px 0 0 14px' : '0 14px 14px 0',
        };
  // The ribbon comes out from between the pages near the spine and hangs below the book.
  const ribbon: CSSProperties = spine === 'center' ? { left: 'calc(50% + 1.5%)' } : { [spine]: '16%' };
  return (
    <div className={`relative rounded-[14px] ${className}`} style={{ ...LEATHER, padding: pad, ['--book-pad' as string]: pad, ...style }}>
      <div aria-hidden className="pointer-events-none absolute inset-y-0" style={spineBand} />
      {/* Tooled gold frame: a gold line with a thin inner line */}
      <div
        aria-hidden
        className="pointer-events-none absolute rounded-[9px]"
        style={{
          inset: 'calc(var(--book-pad) * 0.3)',
          border: `2px solid ${GOLD}`,
          boxShadow: `inset 0 0 0 2px #7a1f3d, inset 0 0 0 3px rgb(232 197 109 / 0.6), 0 1px 0 rgb(0 0 0 / 0.3)`,
        }}
      />
      <CornerCap corner="tl" />
      <CornerCap corner="tr" />
      <CornerCap corner="bl" />
      <CornerCap corner="br" />
      <div
        aria-hidden
        className="pointer-events-none absolute"
        style={{
          ...ribbon,
          top: '55%',
          bottom: -22,
          width: 'max(10px, 1.6%)',
          background: 'linear-gradient(to right, #b8861f, #ffd75e 45%, #d49b22)',
          clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%)',
          filter: 'drop-shadow(0 2px 1px rgb(0 0 0 / 0.3))',
        }}
      />
      <div className="relative h-full w-full">{children}</div>
    </div>
  );
}

/**
 * Stacked page edges peeking out under a page: `outward` = the side away from the spine, `px` = how thick.
 * Drawn as box-shadows so it costs nothing to animate around.
 */
export function PageStack({ outward, px, className = '', style }: { outward: Side; px: number; className?: string; style?: CSSProperties }) {
  const dx = outward === 'left' ? -1 : 1;
  const layers: string[] = [];
  for (let i = 1; i <= px; i++) layers.push(`${dx * i}px ${Math.ceil(i * 0.7)}px 0 ${i % 2 ? '#efe3c6' : '#d5c39b'}`);
  layers.push(`${dx * (px + 1)}px ${Math.ceil((px + 1) * 0.7)}px 1px rgb(60 20 30 / 0.35)`);
  return <div aria-hidden className={`pointer-events-none absolute rounded-sm bg-[#fffaf0] ${className}`} style={{ ...style, boxShadow: layers.join(', ') }} />;
}

/**
 * Shadow on a still page while a leaf turns over it. `spineAt` = the physical edge of the spine; `opacity` = its
 * value at the start, half way and end of the turn (fading out = being uncovered, growing = being covered).
 * Follows `progress` (0 → 1), so it tracks a finger dragging the page as well as the animation.
 */
export function TurnShade({ spineAt, opacity, progress, style }: { spineAt: Side; opacity: number[]; progress: MotionValue<number>; style: CSSProperties }) {
  const o = useTransform(progress, [0, 0.5, 1], opacity);
  return (
    <motion.div
      aria-hidden
      className="pointer-events-none absolute inset-y-0 z-[15]"
      style={{
        ...style,
        opacity: o,
        background: `linear-gradient(to ${spineAt === 'left' ? 'right' : 'left'}, rgb(45 20 15 / 0.75), rgb(45 20 15 / 0.3) 35%, rgb(45 20 15 / 0.08) 75%, transparent)`,
      }}
    />
  );
}

/**
 * The leaf being turned, rotating around the spine from `from` to `to` degrees as `progress` goes 0 → 1.
 * `freeEdge` = the physical side of its loose edge when unturned; the face turning away from the reader darkens
 * toward that edge, the face coming into view starts dark and lights up.
 */
export function TurningLeaf({
  front,
  back,
  style,
  from,
  to,
  freeEdge,
  progress,
}: {
  front: ReactNode;
  back: ReactNode;
  style: CSSProperties;
  from: number;
  to: number;
  freeEdge: Side;
  progress: MotionValue<number>;
}) {
  const rotateY = useTransform(progress, [0, 1], [from, to]);
  // A leaf that starts turned over (phone, going back) shows its back first.
  const away = [0, 0.9, 0.9];
  const toward = [0.9, 0.9, 0];
  const [frontOp, backOp] = from === 0 ? [away, toward] : [toward, away];
  const frontShade = useTransform(progress, [0, 0.5, 1], frontOp);
  const backShade = useTransform(progress, [0, 0.5, 1], backOp);
  const shade = (edge: Side) => `linear-gradient(to ${edge}, rgb(45 20 15 / 0.1), rgb(45 20 15 / 0.55))`;
  return (
    <motion.div className="pointer-events-none absolute inset-y-0 z-20" style={{ ...style, transformStyle: 'preserve-3d', rotateY }}>
      <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden' }}>
        {front}
        <motion.div className="absolute inset-0" style={{ background: shade(freeEdge), opacity: frontShade }} />
      </div>
      <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}>
        {back}
        {/* Seen from the back the loose edge is on the other side */}
        <motion.div className="absolute inset-0" style={{ background: shade(freeEdge === 'left' ? 'right' : 'left'), opacity: backShade }} />
      </div>
    </motion.div>
  );
}
