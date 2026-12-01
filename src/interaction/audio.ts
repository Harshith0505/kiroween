/** WebAudio retro sfx and a quiet ambient drone. No audio files. Safe when AudioContext is missing. */

export type Sfx = 'blip' | 'poke' | 'good' | 'bad' | 'creak' | 'glitch' | 'chime' | 'hatch';

interface AudioLike {
  ctx: AudioContext;
  master: GainNode;
}

let audio: AudioLike | null = null;
let drone: { osc: OscillatorNode[]; gain: GainNode } | null = null;
let muted = false;

function ensure(): AudioLike | null {
  if (audio) return audio;
  const Ctor: typeof AudioContext | undefined = typeof window === 'undefined' ? undefined : (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
  if (!Ctor) return null;
  try {
    const ctx = new Ctor();
    const master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    audio = { ctx, master };
  } catch {
    audio = null;
  }
  return audio;
}

export function setMuted(m: boolean): void {
  muted = m;
  if (audio) audio.master.gain.value = m ? 0 : 0.5;
  if (m) stopAmbient();
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, delay = 0, slideTo?: number) {
  const a = ensure();
  if (!a || muted) return;
  const t = a.ctx.currentTime + delay;
  const osc = a.ctx.createOscillator();
  const g = a.ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g).connect(a.master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export function playSfx(kind: Sfx): void {
  if (muted) return;
  switch (kind) {
    case 'blip':
      tone(660, 0.07, 'square', 0.12);
      break;
    case 'poke':
      tone(320, 0.09, 'square', 0.15, 0, 480);
      break;
    case 'good':
      [523, 659, 784].forEach((f, i) => tone(f, 0.12, 'square', 0.12, i * 0.09));
      break;
    case 'bad':
      tone(220, 0.25, 'sawtooth', 0.14, 0, 90);
      break;
    case 'creak':
      tone(90, 0.5, 'sawtooth', 0.08, 0, 140);
      break;
    case 'glitch':
      [200, 1500, 340].forEach((f, i) => tone(f, 0.05, 'square', 0.08, i * 0.06));
      break;
    case 'chime':
      [392, 466, 587, 784].forEach((f, i) => tone(f, 0.3, 'triangle', 0.12, i * 0.14));
      break;
    case 'hatch':
      tone(110, 0.8, 'sawtooth', 0.1, 0, 440);
      tone(55, 1.2, 'sine', 0.2);
      break;
  }
}

/** Two detuned low oscillators. Starts only after a user gesture, and only when not muted. */
export function startAmbient(): void {
  const a = ensure();
  if (!a || muted || drone) return;
  const gain = a.ctx.createGain();
  gain.gain.value = 0.025;
  gain.connect(a.master);
  const osc = [55, 55.7].map((f) => {
    const o = a.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    o.connect(gain);
    o.start();
    return o;
  });
  drone = { osc, gain };
}

export function stopAmbient(): void {
  if (!drone) return;
  for (const o of drone.osc) {
    try {
      o.stop();
    } catch {
      /* already stopped */
    }
  }
  drone = null;
}
