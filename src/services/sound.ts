import { loadSettings } from './storage';

/**
 * Tiny lab sound effects, synthesized with Web Audio (no files to download).
 * Respects the parents' "sounds" setting; silently does nothing where audio is unavailable.
 */

export type SoundName = 'pop' | 'unpop' | 'whoosh' | 'fanfare' | 'page' | 'splash' | 'hoot' | 'sparkle';

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null;
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  return ctx;
}

function tone(ac: AudioContext, freq: number, start: number, duration: number, type: OscillatorType = 'sine', volume = 0.18, slideTo?: number) {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(ac.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function noise(ac: AudioContext, start: number, duration: number, volume = 0.12, from = 400, to = 3000) {
  const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * duration), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + duration);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + duration * 0.3);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start(start);
}

export function playSound(name: SoundName): void {
  if (!loadSettings().sounds) return;
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.01;
  switch (name) {
    case 'pop':
      tone(ac, 520, t, 0.12, 'triangle', 0.2, 980);
      break;
    case 'unpop':
      tone(ac, 700, t, 0.1, 'triangle', 0.14, 360);
      break;
    case 'whoosh':
      noise(ac, t, 0.28, 0.1, 300, 2400);
      break;
    case 'page':
      noise(ac, t, 0.22, 0.07, 1800, 600);
      break;
    case 'splash':
      noise(ac, t, 0.18, 0.08, 900, 300);
      tone(ac, 300, t, 0.15, 'sine', 0.12, 160);
      break;
    case 'hoot':
      tone(ac, 420, t, 0.18, 'sine', 0.2, 380);
      tone(ac, 380, t + 0.22, 0.26, 'sine', 0.2, 330);
      break;
    case 'sparkle':
      [1320, 1760, 2093].forEach((f, i) => tone(ac, f, t + i * 0.06, 0.18, 'sine', 0.08));
      break;
    case 'fanfare':
      [523, 659, 784, 1047].forEach((f, i) => tone(ac, f, t + i * 0.12, i === 3 ? 0.5 : 0.16, 'square', 0.07));
      [262, 392].forEach((f) => tone(ac, f, t + 0.36, 0.5, 'triangle', 0.08));
      break;
  }
}
