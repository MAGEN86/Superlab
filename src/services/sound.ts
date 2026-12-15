import { loadSettings } from './storage';

/**
 * Tiny lab sound effects, synthesized with Web Audio (no files to download).
 * Respects the parents' "sounds" setting; silently does nothing where audio is unavailable.
 */

export type SoundName = 'pop' | 'unpop' | 'whoosh' | 'fanfare' | 'page' | 'splash' | 'hoot' | 'sparkle' | 'shatter';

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

/**
 * A soft owl voice: one "hoo" syllable. A low sine with a hint of the 2nd harmonic (woody, hollow), a gentle
 * swell in and out, a tiny pitch lift then droop, a slow wobble (vibrato) and a breath of air on top.
 */
function owlSyllable(ac: AudioContext, out: AudioNode, start: number, duration: number, freq: number, volume: number) {
  const end = start + duration;
  const voice = ac.createGain();
  voice.gain.setValueAtTime(0.0001, start);
  voice.gain.exponentialRampToValueAtTime(volume, start + Math.min(0.07, duration * 0.35));
  voice.gain.setValueAtTime(volume, end - duration * 0.4);
  voice.gain.exponentialRampToValueAtTime(0.0001, end);
  voice.connect(out);

  const vibrato = ac.createOscillator();
  const vibratoDepth = ac.createGain();
  vibrato.frequency.value = 5.5;
  vibratoDepth.gain.value = freq * 0.012;
  vibrato.connect(vibratoDepth);

  [
    { mult: 1, level: 1 },
    { mult: 2, level: 0.14 },
  ].forEach(({ mult, level }) => {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 0.9 * mult, start);
    osc.frequency.exponentialRampToValueAtTime(freq * mult, start + duration * 0.3);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.84 * mult, end);
    vibratoDepth.connect(osc.frequency);
    g.gain.value = level;
    osc.connect(g).connect(voice);
    osc.start(start);
    osc.stop(end + 0.02);
  });
  vibrato.start(start);
  vibrato.stop(end + 0.02);

  // Breath: soft filtered air that follows the syllable.
  const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * duration), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const air = ac.createBufferSource();
  air.buffer = buffer;
  const airFilter = ac.createBiquadFilter();
  airFilter.type = 'bandpass';
  airFilter.frequency.value = freq * 2.2;
  airFilter.Q.value = 1.2;
  const airGain = ac.createGain();
  airGain.gain.setValueAtTime(0.0001, start);
  airGain.gain.exponentialRampToValueAtTime(volume * 0.18, start + 0.05);
  airGain.gain.exponentialRampToValueAtTime(0.0001, end);
  air.connect(airFilter).connect(airGain).connect(voice);
  air.start(start);
}

/** "Hoo-hoo" – two soft calls (the second a little lower and longer), with a soft night-forest echo. */
function owlCall(ac: AudioContext, t: number) {
  const bus = ac.createGain();
  const warm = ac.createBiquadFilter();
  warm.type = 'lowpass';
  warm.frequency.value = 1100;
  bus.connect(warm).connect(ac.destination);

  const echo = ac.createDelay(1);
  echo.delayTime.value = 0.17;
  const feedback = ac.createGain();
  feedback.gain.value = 0.28;
  const wet = ac.createGain();
  wet.gain.value = 0.3;
  warm.connect(echo);
  echo.connect(feedback).connect(echo);
  echo.connect(wet).connect(ac.destination);

  owlSyllable(ac, bus, t, 0.18, 440, 0.22);
  owlSyllable(ac, bus, t + 0.26, 0.26, 425, 0.22);

  // Let the echo die out, then free the nodes.
  setTimeout(() => {
    bus.disconnect();
    warm.disconnect();
    echo.disconnect();
    feedback.disconnect();
    wet.disconnect();
  }, 3000);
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
      owlCall(ac, t);
      break;
    case 'sparkle':
      [1320, 1760, 2093].forEach((f, i) => tone(ac, f, t + i * 0.06, 0.18, 'sine', 0.08));
      break;
    case 'shatter':
      // Glass breaking: a sharp crack of bright noise, then little tinkling pieces falling.
      noise(ac, t, 0.16, 0.12, 5000, 2200);
      [2637, 3136, 2349, 3520, 2794].forEach((f, i) => tone(ac, f, t + 0.08 + i * 0.07 + (i % 2) * 0.02, 0.12, 'triangle', 0.05));
      break;
    case 'fanfare':
      [523, 659, 784, 1047].forEach((f, i) => tone(ac, f, t + i * 0.12, i === 3 ? 0.5 : 0.16, 'square', 0.07));
      [262, 392].forEach((f) => tone(ac, f, t + 0.36, 0.5, 'triangle', 0.08));
      break;
  }
}
