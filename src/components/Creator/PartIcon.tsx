import { animate, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

export type BodyPart = 'head' | 'body';
export type PartTone = 'cyan' | 'pink';

/** Per flask color: the "liquid" gradient (light → deep) and the badge's pale background wash. */
const PART_TONES: Record<PartTone, { light: string; deep: string; wash: string }> = {
  cyan: { light: '#67e8f9', deep: '#0891b2', wash: '#ecfeff' },
  pink: { light: '#f9a8d4', deep: '#db2777', wash: '#fdf2f8' },
};
/** The part this animal does NOT give: a quiet grey silhouette (it gets the same shading, so it still has volume). */
const PART_OFF = '#d3dae5';

/**
 * The liquid's top edge (y) per part: FULL covers the whole part, EMPTY is below it. Liquid drains down and fills up,
 * so on ⇄ the color visibly flows: head → down into the body, or body drains and the head fills.
 */
const LEVEL: Record<BodyPart, { full: number; empty: number }> = {
  head: { full: -2, empty: 46 },
  body: { full: 14, empty: 60 },
};

/** Rising bubbles inside the lit part: [x, bottom y, top y, radius, delay]. */
const BUBBLES: Record<BodyPart, [number, number, number, number, number][]> = {
  head: [
    [12, 30, 14, 1.2, 0],
    [20, 36, 11, 0.9, 0.9],
    [25, 38, 22, 1.1, 1.7],
    [17, 28, 8, 0.8, 2.4],
  ],
  body: [
    [28, 50, 31, 1.2, 0],
    [37, 47, 30, 0.9, 0.8],
    [45, 50, 32, 1.1, 1.6],
    [33, 44, 30, 0.8, 2.3],
  ],
};

/** One wave period is 16 units; the path is wider than the badge so it can slide by a period and loop seamlessly. */
const WAVE =
  'M-32 0 q4 -1.6 8 0 t8 0 t8 0 t8 0 t8 0 t8 0 t8 0 t8 0 t8 0 t8 0 t8 0 t8 0 t8 0 t8 0 t8 0 t8 0 t8 0 t8 0 V90 H-32 Z';

/**
 * A group inside a mask moved to height `y` by its transform ATTRIBUTE, set directly while framer animates the value:
 * Chrome does not repaint a mask when a CSS transform inside it changes, and framer's attr* keys don't reach <g>.
 */
function LiquidLevel({ y, delay, instant, children }: { y: number; delay: number; instant: boolean; children: ReactNode }) {
  const ref = useRef<SVGGElement>(null);
  const current = useRef(y);
  /** The first render's position; afterwards only the effect moves it (React never rewrites this constant prop). */
  const [start] = useState(y);
  useEffect(() => {
    const set = (v: number) => {
      current.current = v;
      ref.current?.setAttribute('transform', `translate(0 ${v})`);
    };
    if (instant) return set(y);
    const controls = animate(current.current, y, { duration: 0.55, ease: [0.45, 0, 0.3, 1], delay, onUpdate: set });
    return () => controls.stop();
  }, [y, delay, instant]);
  return (
    <g ref={ref} transform={`translate(0 ${start})`}>
      {children}
    </g>
  );
}

/**
 * The head / body badge on a flask: a side-view four-legged creature with soft 3D shading (top light, darker far
 * legs, a contact shadow where the head meets the body). The part this animal gives is filled with the flask's
 * "liquid" – bubbles rise in it, and when ⇄ swaps head and body the liquid flows from one part to the other.
 * The other part stays a light grey silhouette – a child sees "this animal is the head" without reading.
 */
export function PartIcon({ part, tone }: { part: BodyPart; tone: PartTone }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const id = (name: string) => `${name}-${uid}`;
  const url = (name: string) => `url(#${id(name)})`;
  const reduceMotion = useReducedMotion();
  const t = PART_TONES[tone];
  const flow = reduceMotion ? { duration: 0 } : { duration: 0.55, ease: [0.45, 0, 0.3, 1] as const };

  /** A part: grey base, the liquid at its level (+ bubbles), then the shading on top – all cut to the part's shape. */
  const layer = (which: BodyPart) => {
    const lit = which === part;
    const level = LEVEL[which];
    return (
      <g mask={url(`m-${which}`)}>
        <rect x="-4" y="-6" width="72" height="72" fill={PART_OFF} />
        <g mask={url(`lvl-${which}`)}>
          <rect x="-4" y="-6" width="72" height="72" fill={url('liquid')} />
          {lit &&
            !reduceMotion &&
            BUBBLES[which].map(([x, from, to, r, delay], i) => (
              <motion.circle
                key={i}
                cx={x}
                r={r}
                fill="white"
                initial={{ cy: from, opacity: 0 }}
                animate={{ cy: [from, to], opacity: [0, 0.75, 0] }}
                transition={{ duration: 2.6, repeat: Infinity, delay: delay + 0.6, ease: 'easeOut' }}
              />
            ))}
        </g>
        {/* level mask: a wavy liquid surface that slides sideways and rises / falls with the part's state */}
        <mask id={id(`lvl-${which}`)} maskUnits="userSpaceOnUse" x="-4" y="-6" width="72" height="72">
          <LiquidLevel y={lit ? level.full : level.empty} delay={lit ? 0.3 : 0} instant={Boolean(reduceMotion)}>
            <path d={WAVE} fill="white">
              {!reduceMotion && (
                <animateTransform attributeName="transform" type="translate" from="0 0" to="-16 0" dur="1.4s" repeatCount="indefinite" />
              )}
            </path>
          </LiquidLevel>
        </mask>
        {/* volume: light from above, darker underside */}
        <rect x="-4" y="-6" width="72" height="72" fill={url(`shade-${which}`)} />
        {which === 'body' && (
          <>
            {/* the far legs (behind the body) are a shade darker */}
            <rect x="30.5" y="39" width="5.4" height="15" rx="2.7" fill="#0b1026" fillOpacity="0.13" />
            <rect x="46.6" y="39" width="5.4" height="15" rx="2.7" fill="#0b1026" fillOpacity="0.13" />
            {/* contact shadow under the chest, where the head part sits on the body */}
            <ellipse cx="29" cy="34" rx="7" ry="6" fill="#0b1026" fillOpacity="0.22" filter={url('soft')} />
            {/* rim light along the back */}
            <path d="M31 30.2 C38 29.2 45 29.2 50.5 30.6" fill="none" stroke="white" strokeOpacity="0.75" strokeWidth="1.6" strokeLinecap="round" filter={url('soft-s')} />
          </>
        )}
        {which === 'head' && (
          <>
            <ellipse cx="18.5" cy="14.2" rx="4.4" ry="2" transform="rotate(-22 18.5 14.2)" fill="white" fillOpacity="0.7" filter={url('soft-s')} />
            <ellipse cx="9" cy="21.2" rx="2.6" ry="1.1" fill="white" fillOpacity="0.55" filter={url('soft-s')} />
          </>
        )}
      </g>
    );
  };

  return (
    <svg viewBox="-1.5 -3 66 66" className="block size-full" aria-hidden>
      <defs>
        {/* The creature's two parts – the shapes are drawn once and reused for masks and glows. */}
        <g id={id('body')}>
          <path d="M50 35 C57 34 59 28 57 20" fill="none" strokeWidth="4.2" strokeLinecap="round" />
          <rect x="23.5" y="39" width="5.4" height="15" rx="2.7" stroke="none" />
          <rect x="30.5" y="39" width="5.4" height="15" rx="2.7" stroke="none" />
          <rect x="40" y="39" width="5.4" height="15" rx="2.7" stroke="none" />
          <rect x="46.6" y="39" width="5.4" height="15" rx="2.7" stroke="none" />
          <rect x="22" y="28.5" width="32" height="16" rx="8" stroke="none" />
        </g>
        <g id={id('head')}>
          <path d="M14.5 15.5 C14.5 10 16.5 6 19.5 4 C22.5 7 24.8 11 25 16 Z" stroke="none" />
          <path d="M14 25 C17 22 22 21 25 24 L32 30 C34 33 33 39 29 41 C25 42.5 21.5 40 20 36 Z" stroke="none" />
          <circle cx="19.5" cy="20" r="8.5" stroke="none" />
          <ellipse cx="10.5" cy="23.5" rx="6.2" ry="4.6" stroke="none" />
        </g>
        {(['body', 'head'] as const).map((which) => (
          <mask key={which} id={id(`m-${which}`)} maskUnits="userSpaceOnUse" x="-4" y="-6" width="72" height="72">
            <use href={`#${id(which)}`} fill="white" stroke="white" />
          </mask>
        ))}

        <radialGradient id={id('bg')} cx="0.5" cy="0.4" r="0.7">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor={t.wash} />
        </radialGradient>
        <linearGradient id={id('liquid')} gradientUnits="userSpaceOnUse" x1="10" y1="6" x2="54" y2="56">
          <stop offset="0" stopColor={t.light} />
          <stop offset="1" stopColor={t.deep} />
        </linearGradient>
        <linearGradient id={id('shade-head')} gradientUnits="userSpaceOnUse" x1="0" y1="4" x2="0" y2="42">
          <stop offset="0" stopColor="white" stopOpacity="0.4" />
          <stop offset="0.45" stopColor="white" stopOpacity="0" />
          <stop offset="1" stopColor="#0b1026" stopOpacity="0.2" />
        </linearGradient>
        <linearGradient id={id('shade-body')} gradientUnits="userSpaceOnUse" x1="0" y1="20" x2="0" y2="54">
          <stop offset="0" stopColor="white" stopOpacity="0.35" />
          <stop offset="0.35" stopColor="white" stopOpacity="0" />
          <stop offset="0.75" stopColor="#0b1026" stopOpacity="0.08" />
          <stop offset="1" stopColor="#0b1026" stopOpacity="0.24" />
        </linearGradient>
        <filter id={id('soft')} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2" />
        </filter>
        <filter id={id('soft-s')} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="0.6" />
        </filter>
        <filter id={id('glow')} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="1.8" />
        </filter>
      </defs>

      <rect x="-4" y="-6" width="72" height="72" fill={url('bg')} />
      <ellipse cx="36" cy="55.6" rx="20" ry="2.2" fill="#0b1026" fillOpacity="0.1" filter={url('soft-s')} />

      {/* a soft colored glow behind the lit part (fades over when ⇄ swaps) */}
      {(['body', 'head'] as const).map((which) => (
        <motion.use
          key={which}
          href={`#${id(which)}`}
          fill={t.deep}
          stroke={t.deep}
          filter={url('glow')}
          initial={false}
          animate={{ opacity: which === part ? 0.45 : 0 }}
          transition={flow}
        />
      ))}

      {layer('body')}
      {layer('head')}

      {/* face: eye and nose (dark on the lit head, grey on the grey one) */}
      <motion.g initial={false} animate={{ fill: part === 'head' ? '#0b1026' : '#9aa5b5' }} transition={flow}>
        <circle cx="16.2" cy="18.3" r="1.7" />
        <circle cx="5.2" cy="22.4" r="1.6" />
      </motion.g>
      <circle cx="16.7" cy="17.7" r="0.55" fill="white" fillOpacity={part === 'head' ? 0.9 : 0} />
    </svg>
  );
}
