import type { Stage } from '../pet';

/**
 * The creature's body language inside the device. Presentational only: it reads pet state (mood, energy, stage,
 * sleeping) and never writes any. Pure and seeded, so a given seed and input sequence always produces the same
 * motion, which keeps tests deterministic.
 *
 * Positions are floats in canvas pixels (the room is 160x120). The painter snaps them to whole pixels at draw
 * time, so the art stays crisp while the motion itself eases smoothly.
 */

export type Behaviour = 'rest' | 'bob' | 'shift' | 'shuffle' | 'scoot' | 'hop' | 'peek' | 'look';
export const BEHAVIOURS: readonly Behaviour[] = ['rest', 'bob', 'shift', 'shuffle', 'scoot', 'hop', 'peek', 'look'];

/** Where the left edge of the 80 px sprite box may go in the 160 px room. */
export const ROAM = { minX: 10, maxX: 70 } as const;
/** Sprite box size in canvas pixels and the box's top edge on the floor. */
export const BOX = { w: 80, h: 88, top: 28 } as const;
/** Where the feet are, relative to the box: squash and stretch scale around this point. */
export const FEET = { x: 40, y: 76 } as const;

export interface MotionInput {
  mood: number;
  energy: number;
  stage: Stage;
  sleeping: boolean;
  /** No locomotion: the Calm effects setting. The creature only breathes, very slowly. */
  calm: boolean;
  speaking: boolean;
  /** Pointer in canvas pixels. NaN when it has never been seen or has left the window. */
  pointerX: number;
  pointerY: number;
  /** Centre x of the floor props the creature can creep toward. */
  props: readonly number[];
  /** A floating receipt or coin crossing the room, in canvas pixels. NaN when there is none. */
  floatX: number;
  floatY: number;
}

export interface Pose {
  /** Left edge of the sprite box. */
  x: number;
  /** Pixels above the floor. */
  lift: number;
  /** Squash and stretch around the feet. */
  sx: number;
  sy: number;
  /** How far the top of the body leans sideways, in pixels (positive leans right). */
  lean: number;
  facingLeft: boolean;
  lookX: number;
  lookY: number;
  /** 0 closed to 1 wide open, while speaking. */
  mouth: number;
}

export interface MotionState {
  seed: number;
  t: number;
  x: number;
  facing: 1 | -1;
  b: Behaviour;
  bStart: number;
  bDur: number;
  fromX: number;
  toX: number;
  /** Prop or float the current behaviour is interested in (canvas x), NaN for none. */
  focusX: number;
  pokeAt: number;
  pokeDir: number;
  reactAt: number;
  reactDir: number;
  lastMood: number;
  lean: number;
  pose: Pose;
}

const NEVER = -1e9;
/** Pointer distance (canvas px) at which the creature notices it and leans in. */
const NEAR = 90;

/** mulberry32: tiny, fast and good enough for picking idle behaviours. Advances the seed stored in the state. */
export function nextRandom(m: { seed: number }): number {
  let s = (m.seed = (m.seed + 0x6d2b79f5) | 0);
  s = Math.imul(s ^ (s >>> 15), s | 1);
  s ^= s + Math.imul(s ^ (s >>> 7), s | 61);
  return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
}

export function createMotion(seed = 1, x = 50): MotionState {
  return {
    seed,
    t: 0,
    x,
    facing: 1,
    b: 'rest',
    bStart: 0,
    bDur: 1400,
    fromX: x,
    toX: x,
    focusX: NaN,
    pokeAt: NEVER,
    pokeDir: 1,
    reactAt: NEVER,
    reactDir: 0,
    lastMood: NaN,
    lean: 0,
    pose: { x, lift: 0, sx: 1, sy: 1, lean: 0, facingLeft: false, lookX: 0, lookY: 0, mouth: 0 },
  };
}

/**
 * How likely each idle behaviour is right now. Sleeping and Calm never move the creature, so they give only 'rest'.
 * Happy and rested creatures bounce and wander; tired or sulking ones mostly rest, shift their weight and creep
 * toward things. Possession scoots and lurks rather than hops.
 */
export function behaviourWeights(i: Pick<MotionInput, 'mood' | 'energy' | 'stage' | 'sleeping' | 'calm' | 'props' | 'floatX'>): Record<Behaviour, number> {
  const w: Record<Behaviour, number> = { rest: 3, bob: 2, shift: 2, shuffle: 1, scoot: 1.5, hop: 0.8, peek: 0, look: 0 };
  if (i.sleeping || i.calm) return { rest: 1, bob: 0, shift: 0, shuffle: 0, scoot: 0, hop: 0, peek: 0, look: 0 };
  if (i.mood >= 65) {
    w.hop += 1.2;
    w.bob += 1;
    w.shuffle += 0.8;
  } else if (i.mood < 30) {
    w.rest += 1.5;
    w.shift += 1;
    w.hop = 0.2;
  }
  if (i.energy < 30) {
    w.rest += 2.5;
    w.hop *= 0.3;
    w.scoot *= 0.5;
    w.shuffle *= 0.5;
  } else if (i.energy > 70) {
    w.scoot += 0.8;
    w.hop += 0.4;
  }
  switch (i.stage) {
    case 'ghost':
      w.bob += 1;
      break;
    case 'glitching':
      w.shuffle += 1;
      break;
    case 'mutated':
      w.scoot += 0.6;
      w.hop *= 0.7;
      break;
    case 'possession':
      w.scoot += 1.2;
      w.shift += 0.8;
      w.hop *= 0.3;
      w.bob *= 0.5;
      break;
  }
  if (i.props.length > 0) w.peek = i.stage === 'ghost' ? 0.8 : 1.4;
  if (Number.isFinite(i.floatX)) w.look = 4;
  return w;
}

export function pickBehaviour(m: { seed: number }, i: Parameters<typeof behaviourWeights>[0]): Behaviour {
  const w = behaviourWeights(i);
  let total = 0;
  for (const b of BEHAVIOURS) total += w[b];
  let r = nextRandom(m) * total;
  for (const b of BEHAVIOURS) {
    r -= w[b];
    if (r < 0) return b;
  }
  return 'rest';
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const easeInOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const easeOut = (p: number) => 1 - (1 - p) * (1 - p) * (1 - p);
const TAU = Math.PI * 2;

function begin(m: MotionState, i: MotionInput, b: Behaviour) {
  m.b = b;
  m.bStart = m.t;
  m.fromX = m.x;
  m.toX = m.x;
  m.focusX = NaN;
  const r = nextRandom(m);
  switch (b) {
    case 'rest':
      m.bDur = 1800 + r * 2600;
      break;
    case 'bob':
      m.bDur = 2400 + r * 1200;
      break;
    case 'shift':
      m.bDur = 2000 + r * 1000;
      break;
    case 'shuffle':
      m.bDur = 1700 + r * 600;
      break;
    case 'hop':
      m.bDur = 1150;
      // A small hop forward, or straight up when near a wall.
      m.toX = clamp(m.x + m.facing * (4 + r * 6), ROAM.minX, ROAM.maxX);
      break;
    case 'scoot': {
      // Somewhere at least 14 px away, so the slide reads as a slide.
      let to = ROAM.minX + r * (ROAM.maxX - ROAM.minX);
      if (Math.abs(to - m.x) < 14) to = m.x < (ROAM.minX + ROAM.maxX) / 2 ? m.x + 14 + r * 20 : m.x - 14 - r * 20;
      m.toX = clamp(to, ROAM.minX, ROAM.maxX);
      m.bDur = 900 + Math.abs(m.toX - m.x) * 30;
      m.facing = m.toX >= m.x ? 1 : -1;
      break;
    }
    case 'peek': {
      // Creep toward the nearest prop and stop beside it, leaning in.
      const here = m.x + FEET.x;
      let best = i.props[0];
      for (const p of i.props) if (Math.abs(p - here) < Math.abs(best - here)) best = p;
      m.focusX = best;
      const side = best > m.x + FEET.x ? 1 : -1;
      m.toX = clamp(best - FEET.x - side * 30, ROAM.minX, ROAM.maxX);
      m.facing = side as 1 | -1;
      m.bDur = 3600 + r * 1400;
      break;
    }
    case 'look':
      m.focusX = i.floatX;
      m.bDur = 2000 + r * 1000;
      break;
  }
}

/** Called when the creature itself is clicked: it recoils away from the click and settles. */
export function poke(m: MotionState, clickX: number) {
  m.pokeAt = m.t;
  m.pokeDir = clickX < m.x + FEET.x ? 1 : -1;
  // Interrupt whatever it was doing and let it settle.
  m.x = m.pose.x;
  m.b = 'rest';
  m.bStart = m.t;
  m.bDur = 1600;
  m.fromX = m.toX = m.x;
}

/** A care action (feed, comfort, tease): a happy hop straight away, unless it is asleep or Calm. */
export function cheer(m: MotionState, i: MotionInput) {
  if (i.sleeping || i.calm) return;
  m.x = m.pose.x;
  begin(m, i, 'hop');
}

/** Moves the clock forward by dt ms and returns the pose to draw. The returned object is reused between calls. */
export function stepMotion(m: MotionState, i: MotionInput, dt: number): Pose {
  m.t += dt;
  const t = m.t;
  const pose = m.pose;
  const still = i.sleeping || i.calm;

  // Mood reactions: a noticeable change since the last frame gets a short bounce (better) or droop (worse).
  if (Number.isFinite(m.lastMood) && Math.abs(i.mood - m.lastMood) >= 5) {
    m.reactAt = t;
    m.reactDir = i.mood > m.lastMood ? 1 : -1;
  }
  m.lastMood = i.mood;

  if (still && m.b !== 'rest') {
    m.x = pose.x;
    m.b = 'rest';
    m.bStart = t;
    m.bDur = 4000;
  }
  if (t - m.bStart >= m.bDur) {
    // Land exactly where the last behaviour ended.
    if (m.b === 'scoot' || m.b === 'peek' || m.b === 'hop') m.x = m.toX;
    begin(m, i, pickBehaviour(m, i));
  }

  const p = clamp((t - m.bStart) / m.bDur, 0, 1);
  let x = m.x;
  let lift = 0;
  let sx = 1;
  let sy = 1;
  let leanT = 0;
  let lookX = NaN;
  let lookY = 0;

  switch (m.b) {
    case 'rest':
      break;
    case 'bob':
      lift = 1.6 * (0.5 - 0.5 * Math.cos(TAU * p * 2));
      sy = 1 + 0.02 * Math.sin(TAU * p * 2);
      break;
    case 'shift': {
      const s = Math.sin(TAU * p);
      leanT = 2.2 * s;
      x += 1.2 * s;
      sx = 1 + 0.025 * Math.abs(s);
      sy = 1 - 0.02 * Math.abs(s);
      break;
    }
    case 'shuffle': {
      const env = Math.sin(Math.PI * p);
      const s = Math.sin(TAU * p * 2);
      x += 4 * s * env;
      m.facing = Math.cos(TAU * p * 2) >= 0 ? 1 : -1;
      lift = 1.2 * Math.abs(Math.sin(TAU * p * 4)) * env;
      leanT = 1.5 * Math.cos(TAU * p * 2) * env;
      break;
    }
    case 'scoot': {
      const dir = m.toX >= m.fromX ? 1 : -1;
      if (p < 0.18) {
        // Anticipation: crouch and lean back before pushing off.
        const a = Math.sin((p / 0.18) * (Math.PI / 2));
        sy = 1 - 0.07 * a;
        sx = 1 + 0.05 * a;
        leanT = -dir * 2 * a;
      } else if (p < 0.88) {
        const q = (p - 0.18) / 0.7;
        x = m.fromX + (m.toX - m.fromX) * easeInOut(q);
        // Lean into the slide, strongest in the middle where it is fastest.
        const speed = Math.sin(Math.PI * q);
        leanT = dir * 3 * speed;
        sx = 1 + 0.04 * speed;
        sy = 1 - 0.03 * speed;
      } else {
        // Settle: a small overshoot of the lean and a soft bounce.
        const q = (p - 0.88) / 0.12;
        x = m.toX;
        leanT = -dir * 1.2 * Math.sin(Math.PI * q);
        sy = 1 + 0.03 * Math.sin(Math.PI * q);
      }
      break;
    }
    case 'hop': {
      const travel = m.toX - m.fromX;
      if (p < 0.25) {
        const a = Math.sin((p / 0.25) * (Math.PI / 2));
        sy = 1 - 0.11 * a;
        sx = 1 + 0.07 * a;
      } else if (p < 0.62) {
        const q = (p - 0.25) / 0.37;
        lift = 7 * Math.sin(Math.PI * q);
        x = m.fromX + travel * q;
        sy = 1 + 0.07 * (1 - q * 1.6);
        sx = 1 - 0.04 * (1 - q * 1.6);
      } else if (p < 0.75) {
        const a = Math.sin(((p - 0.62) / 0.13) * Math.PI);
        x = m.toX;
        sy = 1 - 0.1 * a;
        sx = 1 + 0.07 * a;
      } else {
        const q = (p - 0.75) / 0.25;
        x = m.toX;
        sy = 1 + 0.025 * Math.sin(q * Math.PI) * (1 - q);
      }
      break;
    }
    case 'peek': {
      const side = m.facing;
      if (p < 0.45) {
        // Creeping: low, slow and a little sneaky.
        const q = p / 0.45;
        x = m.fromX + (m.toX - m.fromX) * easeInOut(q);
        sy = 1 - 0.05 * Math.sin(Math.PI * Math.min(1, q * 1.4));
        sx = 1 + 0.03 * Math.sin(Math.PI * Math.min(1, q * 1.4));
        lift = 0.6 * Math.abs(Math.sin(TAU * q * 3));
      } else {
        x = m.toX;
        const hold = p < 0.85 ? Math.min(1, (p - 0.45) / 0.1) : 1 - (p - 0.85) / 0.15;
        leanT = side * 3.2 * hold;
        sy = 1 - 0.03 * hold;
      }
      lookX = side;
      lookY = p > 0.4 ? 1 : 0;
      break;
    }
    case 'look':
      if (Number.isFinite(i.floatX)) {
        const dx = i.floatX - (x + FEET.x);
        leanT = clamp(dx / 30, -1, 1) * 1.6;
      }
      break;
  }

  // Breathing is always on (slower and smaller when tired, Calm or asleep).
  const breathPeriod = still ? 5200 : i.energy < 30 ? 3600 : 2800;
  const breath = Math.sin((TAU * t) / breathPeriod);
  const amp = still ? 0.018 : i.energy < 30 ? 0.022 : 0.028;
  sy *= 1 + amp * breath;
  sx *= 1 - amp * 0.5 * breath;

  // Speaking: a smooth, irregular mouth and a matching little bounce.
  let mouth = 0;
  if (i.speaking && !i.sleeping) {
    const w = Math.sin(t / 85 + Math.sin(t / 410) * 2.2) * 0.5 + 0.5;
    mouth = w * (0.6 + 0.4 * Math.abs(Math.sin(t / 700)));
    if (!i.calm) {
      sy *= 1 + 0.025 * mouth;
      lift += 0.5 * mouth;
    }
  }

  // Pointer: when it comes close the creature leans toward it and turns to face it.
  const cx = x + FEET.x;
  const cy = BOX.top + 44;
  const px = i.pointerX;
  const py = i.pointerY;
  const hasPointer = Number.isFinite(px) && Number.isFinite(py);
  if (hasPointer && !still) {
    const dx = px - cx;
    const dy = py - cy;
    const d = Math.hypot(dx, dy);
    if (d < NEAR) {
      const near = Math.min(1, (1 - d / NEAR) * 1.6);
      leanT += clamp(dx / 25, -1, 1) * 3.5 * near;
      if ((m.b === 'rest' || m.b === 'bob' || m.b === 'shift') && Math.abs(dx) > 12) m.facing = dx > 0 ? 1 : -1;
    }
  }

  // Poke: recoil away from the click, squash, then settle with a damped wobble.
  const sincePoke = t - m.pokeAt;
  if (sincePoke >= 0 && sincePoke < 800 && !i.sleeping) {
    const q = sincePoke / 800;
    const push = q < 0.15 ? easeOut(q / 0.15) : Math.exp(-(q - 0.15) * 5);
    x += m.pokeDir * 5 * push;
    leanT += m.pokeDir * 3.5 * push;
    sy *= 1 - 0.13 * Math.exp(-q * 5) * Math.cos(q * 16);
    sx *= 1 + 0.08 * Math.exp(-q * 5) * Math.cos(q * 16);
    lookX = -m.pokeDir;
  }

  // Mood reaction: better is a double bounce with a stretch, worse a droop with a shiver.
  const sinceReact = t - m.reactAt;
  if (sinceReact >= 0 && sinceReact < 900 && !still) {
    const q = sinceReact / 900;
    if (m.reactDir > 0) {
      lift += 3 * Math.abs(Math.sin(TAU * q)) * (1 - q);
      sy *= 1 + 0.05 * Math.sin(TAU * q) * (1 - q);
    } else {
      const env = Math.sin(Math.PI * q);
      sy *= 1 - 0.07 * env;
      sx *= 1 + 0.04 * env;
      x += Math.sin(q * 70) * 0.9 * (1 - q);
    }
  }

  // Lean eases toward its target instead of snapping.
  const k = 1 - Math.exp(-dt / 140);
  m.lean += (leanT - m.lean) * k;
  if (still) m.lean = 0;

  // Eyes: the poke or peek target wins, then a close pointer, then a floating prop, then the pointer anywhere.
  if (!Number.isFinite(lookX)) {
    const hasFloat = Number.isFinite(i.floatX);
    const pointerNear = hasPointer && Math.hypot(px - cx, py - cy) < NEAR;
    if (hasPointer && (pointerNear || !hasFloat)) {
      lookX = Math.abs(px - cx) < 8 ? 0 : Math.sign(px - cx);
      lookY = Math.abs(py - cy) < 8 ? 0 : Math.sign(py - cy);
    } else if (hasFloat) {
      lookX = Math.abs(i.floatX - cx) < 8 ? 0 : Math.sign(i.floatX - cx);
      lookY = i.floatY < cy - 12 ? -1 : 0;
    } else lookX = 0;
  }
  if (i.sleeping) {
    lookX = 0;
    lookY = 0;
  }

  pose.x = clamp(x, ROAM.minX - 6, ROAM.maxX + 6);
  pose.lift = clamp(lift, 0, 10);
  pose.sx = clamp(sx, 0.86, 1.14);
  pose.sy = clamp(sy, 0.84, 1.14);
  pose.lean = clamp(m.lean, -4, 4);
  pose.facingLeft = m.facing < 0;
  pose.lookX = lookX;
  pose.lookY = lookY;
  pose.mouth = mouth;
  return pose;
}

/** The still pose for reduced motion and side by side views: standing, facing right, no lean. */
export function restPose(m: MotionState, x = m.x): Pose {
  const p = m.pose;
  p.x = x;
  p.lift = 0;
  p.sx = 1;
  p.sy = 1;
  p.lean = 0;
  p.facingLeft = false;
  p.mouth = 0;
  return p;
}
