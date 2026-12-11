import { getLang, t } from '../i18n';
import { animalName } from '../i18n/options';
import type { Hero } from '../types/hero';

/**
 * 🎬 The hero's intro: a free 8-second square "movie" (no AI, no credits) that plays right after a hero is made,
 * before the card is shown. Drawn frame by frame on a canvas with synthesized music; nothing is recorded or saved.
 *
 * Timeline (seconds):
 *   0.0–1.0  the two animals fly in from the sides and meet in the middle
 *   1.0–1.3  a white flash (no words)
 *   1.25–5.0 the hero picture grows in over turning light rays, slow push-in, sparkles
 *   1.9–5.0  the name banner + "animal ➕ animal" slide up under the picture
 *   3.9–5.0  the lab's name at the bottom
 */

export const MOVIE_SECONDS = 5;
export const MOVIE_SIZE = 720;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** 0→1 between `from` and `to` (seconds). */
export const progress = (time: number, from: number, to: number) => clamp01((time - from) / (to - from));
const easeOut = (x: number) => 1 - (1 - x) ** 3;
/** Overshoots a little then settles (a "pop"). */
const easeBack = (x: number) => {
  if (x <= 0) return 0;
  const c = 1.7;
  return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2;
};

/** Where things are at `time` – pure, so the timeline is unit tested. */
export function movieState(time: number) {
  const fly = easeOut(progress(time, 0, 1.0));
  const flash = time < 1.0 ? 0 : 1 - progress(time, 1.0, 1.3);
  const heroIn = easeBack(progress(time, 1.25, 1.75));
  return {
    /** Animal emojis: 0 = off screen at the sides, 1 = touching in the middle; gone after the flash. */
    animals: time < 1.15 ? fly : -1,
    flash: clamp01(flash),
    heroScale: progress(time, 1.25, 1.75) === 0 ? 0 : heroIn * (1 + 0.08 * progress(time, 1.75, MOVIE_SECONDS)),
    rays: progress(time, 1.25, 1.9),
    banner: easeBack(progress(time, 1.9, 2.4)),
    animalsLine: easeOut(progress(time, 2.3, 2.8)),
    labTag: easeOut(progress(time, 3.9, 4.4)),
  };
}

/* ---------- drawing ---------- */

interface MovieAssets {
  hero: Hero;
  picture: HTMLImageElement;
  emojis: [string, string];
  name: string;
  animalsLine: string;
  labName: string;
  rtl: boolean;
}

const SPARKS = Array.from({ length: 26 }, (_, i) => ({
  x: ((i * 0.6180339) % 1) * MOVIE_SIZE,
  speed: 40 + ((i * 37) % 60),
  size: 14 + ((i * 13) % 20),
  phase: (i * 0.37) % 1,
  glyph: i % 3 === 0 ? '⭐' : i % 3 === 1 ? '✨' : '⚡',
}));

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  // Older browsers (Safari < 16, Chrome < 99) have no roundRect – without this fallback the intro froze at the picture.
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawMovieFrame(ctx: CanvasRenderingContext2D, time: number, a: MovieAssets) {
  const S = MOVIE_SIZE;
  const s = movieState(time);
  ctx.save();
  ctx.clearRect(0, 0, S, S);

  // Night-lab background + faint neon grid.
  const bg = ctx.createRadialGradient(S / 2, S * 0.42, 40, S / 2, S / 2, S * 0.75);
  bg.addColorStop(0, '#4c1d95');
  bg.addColorStop(1, '#0b1026');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = 'rgba(34,211,238,0.12)';
  ctx.lineWidth = 1;
  const shift = (time * 18) % 40;
  for (let g = -40; g < S + 40; g += 40) {
    ctx.beginPath();
    ctx.moveTo(g + shift, 0);
    ctx.lineTo(g + shift, S);
    ctx.moveTo(0, g + shift);
    ctx.lineTo(S, g + shift);
    ctx.stroke();
  }

  const cx = S / 2;
  const cy = S * 0.4;

  // Turning light rays behind the hero.
  if (s.rays > 0) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(time * 0.5);
    ctx.globalAlpha = 0.35 * s.rays;
    for (let r = 0; r < 12; r++) {
      ctx.fillStyle = r % 2 ? '#facc15' : '#ec4899';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, S, (r * Math.PI) / 6, (r * Math.PI) / 6 + Math.PI / 14);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Sparkles rising.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const p of SPARKS) {
    const y = S + 30 - (((time * p.speed) / S + p.phase) % 1) * (S + 60);
    ctx.globalAlpha = 0.75;
    ctx.font = `${p.size}px sans-serif`;
    ctx.fillText(p.glyph, p.x, y);
  }
  ctx.globalAlpha = 1;

  // The two animals fly in and meet.
  if (s.animals >= 0) {
    const off = (1 - s.animals) * (S * 0.55);
    ctx.font = '150px sans-serif';
    const wobble = Math.sin(time * 14) * 0.15;
    for (const [i, emoji] of a.emojis.entries()) {
      const side = i === 0 ? -1 : 1;
      ctx.save();
      ctx.translate(cx + side * (70 + off), cy + 20);
      ctx.rotate(side * wobble);
      ctx.fillText(emoji, 0, 0);
      ctx.restore();
    }
  }

  // The hero picture: a framed card that pops in and slowly pushes in.
  if (s.heroScale > 0) {
    const size = S * 0.56 * s.heroScale;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.sin(time * 1.3) * 0.025);
    ctx.shadowColor = 'rgba(34,211,238,0.9)';
    ctx.shadowBlur = 40;
    roundRect(ctx, -size / 2 - 8, -size / 2 - 8, size + 16, size + 16, 34);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.shadowBlur = 0;
    roundRect(ctx, -size / 2, -size / 2, size, size, 28);
    ctx.clip();
    const img = a.picture;
    const crop = Math.min(img.naturalWidth, img.naturalHeight);
    ctx.drawImage(img, (img.naturalWidth - crop) / 2, (img.naturalHeight - crop) / 2, crop, crop, -size / 2, -size / 2, size, size);
    ctx.restore();
  }

  // Name banner.
  ctx.direction = a.rtl ? 'rtl' : 'ltr';
  if (s.banner > 0) {
    const y = S * 0.79 + (1 - s.banner) * 120;
    ctx.save();
    ctx.translate(cx, y);
    ctx.rotate(-0.03);
    ctx.scale(s.banner, s.banner);
    ctx.font = `900 64px "Varela Round", "Rubik", sans-serif`;
    const w = Math.min(S - 40, ctx.measureText(a.name).width + 70);
    roundRect(ctx, -w / 2, -48, w, 96, 30);
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#1e1b4b';
    ctx.stroke();
    ctx.fillStyle = '#1e1b4b';
    ctx.fillText(a.name, 0, 4, S - 80);
    ctx.restore();
  }
  if (s.animalsLine > 0) {
    ctx.globalAlpha = s.animalsLine;
    ctx.font = `700 34px "Rubik", sans-serif`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(a.animalsLine, cx, S * 0.79 + 82 + (1 - s.animalsLine) * 20, S - 40);
    ctx.globalAlpha = 1;
  }
  if (s.labTag > 0) {
    ctx.globalAlpha = s.labTag;
    ctx.font = `700 24px "Rubik", sans-serif`;
    ctx.fillStyle = '#67e8f9';
    ctx.fillText(`🧪 ${a.labName}`, cx, S - 22);
    ctx.globalAlpha = 1;
  }

  // A white flash where the animals meet (no words).
  if (s.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${s.flash})`;
    ctx.fillRect(0, 0, S, S);
  }
  ctx.restore();
}

/* ---------- music (Web Audio → the recording and the speakers) ---------- */

function playMusic(ac: AudioContext, out: AudioNode) {
  const now = ac.currentTime + 0.05;
  const note = (freq: number, start: number, length: number, type: OscillatorType = 'triangle', volume = 0.16) => {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, now + start);
    gain.gain.exponentialRampToValueAtTime(volume, now + start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + start + length);
    osc.connect(gain).connect(out);
    osc.start(now + start);
    osc.stop(now + start + length + 0.05);
  };
  // Rising "whoosh" while the animals fly in.
  const sweep = ac.createOscillator();
  const sweepGain = ac.createGain();
  sweep.type = 'sawtooth';
  sweep.frequency.setValueAtTime(120, now);
  sweep.frequency.exponentialRampToValueAtTime(900, now + 1.0);
  sweepGain.gain.setValueAtTime(0.0001, now);
  sweepGain.gain.exponentialRampToValueAtTime(0.06, now + 0.75);
  sweepGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);
  sweep.connect(sweepGain).connect(out);
  sweep.start(now);
  sweep.stop(now + 1.1);
  // A soft thump at the flash.
  note(70, 1.0, 0.5, 'sine', 0.5);
  note(140, 1.0, 0.25, 'square', 0.08);
  // Fanfare: C E G C' … then a happy little loop.
  const C = 523.25, E = 659.25, G = 783.99, C2 = 1046.5, A = 880;
  [
    [C, 1.3, 0.16], [E, 1.48, 0.16], [G, 1.66, 0.16], [C2, 1.84, 0.5],
    [A, 2.5, 0.18], [G, 2.72, 0.18], [E, 2.94, 0.18], [G, 3.16, 0.4],
    [E, 3.75, 0.18], [G, 3.95, 0.18], [C2, 4.15, 0.8],
  ].forEach(([f, at, len]) => note(f, at, len));
  // Bass.
  [[130.81, 1.3], [196, 2.3], [174.61, 3.1], [130.81, 4.15]].forEach(([f, at]) => note(f, at, 0.8, 'sine', 0.2));
}

/* ---------- playing ---------- */

/**
 * The hero picture, loaded straight from its data URL (JPEG or a demo SVG). Not via loadImage (share.ts): that turns
 * it into a PNG file first, which took ~2 s of dark screen – the intro is only drawn, never exported.
 */
async function loadPicture(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

/** Loads what the intro needs (the picture, the fonts). Rejects when the picture can't be loaded. */
async function introAssets(hero: Hero): Promise<MovieAssets> {
  const lang = getLang();
  // The fonts are a nicety: never wait for them more than a moment.
  await Promise.race([
    Promise.all([document.fonts?.load('900 64px "Varela Round"'), document.fonts?.load('700 34px "Rubik"')]).catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, 1500)),
  ]);
  return {
    hero,
    picture: await loadPicture(hero.imageUrl),
    emojis: [hero.animals[0].emoji, hero.animals[1].emoji],
    name: hero.name,
    animalsLine: `${hero.animals[0].emoji} ${animalName(hero.animals[0], lang)}  ➕  ${hero.animals[1].emoji} ${animalName(hero.animals[1], lang)}`,
    labName: t('app.title'),
    rtl: lang === 'he',
  };
}

/**
 * Plays the intro on `canvas` once (with music when `sound`), resolves when it ends or when `signal` aborts
 * (the child tapped "skip") – at ANY stage, also while the picture is still loading. Nothing is recorded or saved.
 *
 * The music never holds the movie up: a phone that allows sound only right after a tap (iPhone / iPad, some Android)
 * keeps `AudioContext.resume()` waiting until the next tap – awaiting it left a dark screen and a dead "skip" button.
 * The movie starts at once; the music joins only if the device lets it start right away.
 */
export async function playHeroIntro(hero: Hero, canvas: HTMLCanvasElement, { sound, signal }: { sound: boolean; signal?: AbortSignal }): Promise<void> {
  if (signal?.aborted) return;
  const skipped = new Promise<void>((resolve) => signal?.addEventListener('abort', () => resolve(), { once: true }));
  const assets = await Promise.race([introAssets(hero), skipped.then(() => null)]);
  if (!assets || signal?.aborted) return;
  canvas.width = MOVIE_SIZE;
  canvas.height = MOVIE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let ac: AudioContext | null = null;
  const start = performance.now();
  if (sound && typeof AudioContext !== 'undefined') {
    try {
      const audio = new AudioContext();
      ac = audio;
      if (audio.state === 'running') playMusic(audio, audio.destination);
      else
        void audio
          .resume()
          .then(() => {
            // Only in time with the picture; a late start (after a tap mid-movie) would be out of step – stay quiet.
            if (audio.state === 'running' && performance.now() - start < 300) playMusic(audio, audio.destination);
          })
          .catch(() => {});
    } catch {
      ac = null; // no sound on this device – the movie plays silently
    }
  }
  await new Promise<void>((resolve) => {
    let frameId = 0;
    const finish = () => {
      cancelAnimationFrame(frameId);
      resolve();
    };
    void skipped.then(finish);
    const frame = () => {
      const time = (performance.now() - start) / 1000;
      try {
        drawMovieFrame(ctx, Math.min(time, MOVIE_SECONDS), assets);
      } catch {
        finish(); // a drawing the device can't do → straight to the card, never a frozen screen
        return;
      }
      if (time < MOVIE_SECONDS + 0.3) frameId = requestAnimationFrame(frame);
      else finish();
    };
    frameId = requestAnimationFrame(frame);
  });
  void ac?.close().catch(() => {});
}
