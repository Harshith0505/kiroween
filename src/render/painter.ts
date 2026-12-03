import type { Stage } from '../pet';
import { BODIES, BODY_X, BODY_Y, EXTRA_COLORS, EYE_BOXES, GRID_H, GRID_W, LAYERS, MOUTH_POS, PART_RECTS, ZEE, egg, eggPalette, paletteFor } from './sprites';
import type { VesselId } from './sprites';

export interface SpriteState {
  stage: Stage;
  vessel: VesselId;
  /** Mutation layer ids such as head.horns, eyes.caffeine. */
  layers: string[];
  sleeping: boolean;
  /** 0..1 over the animation clock. */
  time: number;
  /** Milliseconds for blink/breath phases. */
  ms: number;
  /** -1, 0 or 1 horizontal and vertical look offsets. */
  lookX: number;
  lookY: number;
  mood: number;
  walking: boolean;
  /** Mirror horizontally. */
  facingLeft: boolean;
  reducedMotion: boolean;
  /** 0..3, how much to glitch the body. */
  glitch: number;
  /** Presentational: the creature is talking, so the mouth flaps open and shut. */
  talking?: boolean;
  /** Presentational: eyes charge up and glow, used by the Possession Lunge. */
  charge?: boolean;
  /**
   * Presentational: the caller animates the body itself (src/ui/creatureMotion.ts), so the painter skips its own
   * breath bob, walk step and idle offsets and draws the creature standing at (ox, oy).
   */
  externalMotion?: boolean;
  /** Presentational: how open the mouth is while talking, 0 to 1. Overrides the 140 ms flap when set. */
  mouthOpen?: number;
}

export function defaultSprite(): SpriteState {
  return { stage: 'ghost', vessel: 'ember', layers: [], sleeping: false, time: 0, ms: 0, lookX: 0, lookY: 0, mood: 60, walking: false, facingLeft: false, reducedMotion: false, glitch: 0 };
}

export function isBlinking(ms: number): boolean {
  return ms % 4200 > 4050;
}

export function breathOffset(ms: number): number {
  return Math.sin(ms / 600) > 0.4 ? 1 : 0;
}

export type DayPhase = 'day' | 'dusk' | 'night';

/** Room lighting from the local hour (0 to 23). Out of range hours wrap. */
export function dayPhase(hour: number): DayPhase {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 7 && h < 17) return 'day';
  if ((h >= 17 && h < 21) || (h >= 5 && h < 7)) return 'dusk';
  return 'night';
}

export type IdleVariant = 'none' | 'hop' | 'sway' | 'shiver';

const IDLE_CYCLE: IdleVariant[] = ['none', 'sway', 'none', 'hop', 'none', 'shiver'];
const IDLE_SLOT_MS = 3000;

/** Which small idle animation plays at `ms`. A short burst at the start of each slot, then still. */
export function idleVariant(ms: number): IdleVariant {
  const slot = Math.floor(ms / IDLE_SLOT_MS) % IDLE_CYCLE.length;
  return ms % IDLE_SLOT_MS < 900 ? IDLE_CYCLE[slot] : 'none';
}

/** Pixel offset (in grid cells) for an idle variant at `ms`. Always within one cell. */
export function idleOffset(ms: number): { dx: number; dy: number } {
  const v = idleVariant(ms);
  const phase = Math.floor((ms % IDLE_SLOT_MS) / 150) % 2;
  if (v === 'hop') return { dx: 0, dy: phase ? 0 : -1 };
  if (v === 'sway') return { dx: phase ? 1 : -1, dy: 0 };
  if (v === 'shiver') return { dx: phase ? 1 : 0, dy: 0 };
  return { dx: 0, dy: 0 };
}

type Ctx = CanvasRenderingContext2D;

const NO_OFFSET = { dx: 0, dy: 0 };
const COLOR_CACHE: Partial<Record<VesselId, Partial<Record<Stage, Record<string, string>>>>> = {};

/** The full colour map for a vessel and stage, built once and reused so drawing a frame does not allocate it. */
function colorsFor(vessel: VesselId, stage: Stage): Record<string, string> {
  const byStage = (COLOR_CACHE[vessel] ??= {});
  let c = byStage[stage];
  if (!c) {
    const pal = paletteFor(vessel, stage);
    c = byStage[stage] = { ...EXTRA_COLORS, o: pal.o, b: pal.b, l: pal.l, d: pal.d };
  }
  return c;
}

function px(ctx: Ctx, color: string, x: number, y: number, s: number, ox: number, oy: number) {
  ctx.fillStyle = color;
  ctx.fillRect(ox + x * s, oy + y * s, s, s);
}

function drawRows(ctx: Ctx, rows: string[], colors: Record<string, string>, x0: number, y0: number, s: number, ox: number, oy: number, flip: boolean, w: number) {
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = colors[row[x]];
      if (!c) continue;
      const gx = flip ? w - 1 - (x0 + x) : x0 + x;
      px(ctx, c, gx, y0 + y, s, ox, oy);
    }
  });
}

/** Paint a creature with its top-left at (ox, oy) in canvas pixels. Every pixel is a filled square. */
export function drawPet(ctx: Ctx, st: SpriteState, s: number, ox: number, oy: number): void {
  const flip = st.facingLeft;
  const own = !st.externalMotion;
  const bob = !own || st.reducedMotion || st.sleeping ? 0 : breathOffset(st.ms);
  const step = own && st.walking && !st.reducedMotion ? Math.floor(st.ms / 220) % 2 : 0;
  const idle = !own || st.reducedMotion || st.sleeping || st.walking ? NO_OFFSET : idleOffset(st.ms);
  const y0 = oy + (bob + step + idle.dy) * s;
  ox += idle.dx * s;
  const colors = colorsFor(st.vessel, st.stage);
  const gl = st.reducedMotion ? 0 : st.glitch;
  const body = BODIES[st.stage];
  const w = GRID_W;
  const bodyW = body[0].length;

  // Wings and tail pieces go behind the body.
  if (st.layers.includes('back.wings')) drawRows(ctx, LAYERS['back.wings'].rows, colors, LAYERS['back.wings'].x, LAYERS['back.wings'].y, s, ox, y0, flip, w);

  body.forEach((row, y) => {
    let shift = 0;
    if (gl > 0 && Math.floor(st.ms / 350) % 7 === y % 7 && y % 3 === 0) shift = gl > 1 ? 2 : 1;
    for (let x = 0; x < row.length; x++) {
      const c = colors[row[x]];
      if (!c) continue;
      const gx = BODY_X + x + shift + (bodyW < 16 ? 0 : 0);
      const fx = flip ? w - 1 - gx : gx;
      px(ctx, c, fx, BODY_Y + y, s, ox, y0);
    }
  });
  if (st.stage === 'glitching' && !st.reducedMotion) {
    // Chromatic fringe on one slice. Slow and low contrast, never a strobe.
    ctx.fillStyle = 'rgba(64,224,208,0.35)';
    ctx.fillRect(ox + 3 * s, y0 + (BODY_Y + 6) * s, 14 * s, s);
  }
  if (st.stage === 'possession') {
    ctx.fillStyle = 'rgba(200,32,58,0.25)';
    ctx.fillRect(ox + 4 * s, y0 + (BODY_Y + 8) * s, 2 * s, 5 * s);
  }

  drawEyes(ctx, st, s, ox, y0, flip, w);
  drawMouth(ctx, st, s, ox, y0, flip, w);

  for (const id of ['body.wisp', 'body.tentacles', 'body.treasure', 'arms.claws', 'mouth.jaws', 'hand.controller', 'side.imp', 'head.toque', 'head.horns', 'head.halo']) {
    if (id === 'mouth.jaws' && st.sleeping) continue;
    if (st.layers.includes(id)) drawRows(ctx, LAYERS[id].rows, colors, LAYERS[id].x, LAYERS[id].y, s, ox, y0, flip, w);
  }
  if (st.sleeping) {
    const t = Math.floor(st.ms / 900) % 3;
    for (let i = 0; i <= t; i++) drawRows(ctx, ZEE, { x: '#c8d8ff' }, 16 + i, 2 - i * 2, s, ox, oy, flip, w);
  }
}

function drawEyes(ctx: Ctx, st: SpriteState, s: number, ox: number, oy: number, flip: boolean, w: number) {
  const boxes = [EYE_BOXES.left, EYE_BOXES.right];
  const sleepy = st.sleeping || (!st.charge && isBlinking(st.ms));
  const eyeColor = st.charge ? '#d6ff3a' : st.stage === 'possession' ? '#ff3050' : '#e8e8e0';
  if (st.charge && !st.sleeping) {
    // Glow halo one cell around each eye, drawn first so the eye sits on top.
    ctx.save();
    ctx.globalAlpha = 0.6;
    for (const b of boxes) for (let dy = -1; dy < 4; dy++) for (let dx = -1; dx < 4; dx++) px(ctx, '#e8ffb0', flip ? w - 1 - (b.x + dx) : b.x + dx, b.y + dy, s, ox, oy);
    ctx.restore();
  }
  const pupil = st.stage === 'possession' ? '#1a0004' : '#10080c';
  const p = (x: number, y: number, c: string) => px(ctx, c, flip ? w - 1 - x : x, y, s, ox, oy);
  const caffeine = st.layers.includes('eyes.caffeine');
  const hypno = st.layers.includes('eyes.hypnotic');
  for (const b of boxes) {
    if (sleepy) {
      for (let i = 0; i < 3; i++) p(b.x + i, b.y + 1, pupil);
      continue;
    }
    for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) p(b.x + dx, b.y + dy, caffeine && !st.charge ? '#f0e8c8' : eyeColor);
    if (caffeine) {
      // Bloodshot veins.
      p(b.x, b.y, '#c8203a');
      p(b.x + 2, b.y + 2, '#c8203a');
    }
    if (hypno) {
      const phase = Math.floor(st.ms / 500) % 2;
      p(b.x + 1, b.y + 1, phase ? '#8a58c8' : '#40e0d0');
      p(b.x, b.y + 1, phase ? '#40e0d0' : '#8a58c8');
      p(b.x + 2, b.y + 1, phase ? '#40e0d0' : '#8a58c8');
      p(b.x + 1, b.y, phase ? '#40e0d0' : '#8a58c8');
      p(b.x + 1, b.y + 2, phase ? '#40e0d0' : '#8a58c8');
    } else {
      const lx = flip ? -st.lookX : st.lookX;
      p(b.x + 1 + clampi(lx), b.y + 1 + clampi(st.lookY), pupil);
    }
    if (st.mood < 30 || st.stage === 'possession') {
      // Angry brow.
      p(b.x, b.y - 1, pupil);
      p(b.x + 1, b.y - 1, pupil);
    }
  }
}

const clampi = (n: number) => Math.max(-1, Math.min(1, Math.round(n)));

function drawMouth(ctx: Ctx, st: SpriteState, s: number, ox: number, oy: number, flip: boolean, w: number) {
  if (st.layers.includes('mouth.jaws') && !st.sleeping) return;
  const p = (x: number, y: number, c: string) => px(ctx, c, flip ? w - 1 - x : x, y, s, ox, oy);
  const c = '#10080c';
  const { x, y } = MOUTH_POS;
  const open = st.mouthOpen;
  const flapOpen = st.talking && !st.sleeping && (open !== undefined ? open >= 0.62 : st.ms === 0 || Math.floor(st.ms / 140) % 2 === 0);
  const ajar = st.talking && !st.sleeping && open !== undefined && open >= 0.28 && open < 0.62;
  if (st.sleeping) {
    p(x + 1, y, c);
    p(x + 2, y, c);
  } else if (ajar) {
    // Half open while talking: a slot, so speech reads as a smooth open and close rather than a blink.
    p(x + 1, y, c);
    p(x + 2, y, c);
    p(x + 1, y + 1, c);
    p(x + 2, y + 1, c);
  } else if (flapOpen && open !== undefined) {
    // Wide open: a broader top with the tongue showing.
    for (let i = 0; i < 4; i++) p(x + i, y, c);
    p(x + 1, y + 1, c);
    p(x + 2, y + 1, '#c8405a');
  } else if (flapOpen) {
    // Open mouth while talking: a dark 2x2 hole with a tongue pixel.
    p(x + 1, y, c);
    p(x + 2, y, c);
    p(x + 1, y + 1, c);
    p(x + 2, y + 1, '#c8405a');
  } else if (st.mood >= 65) {
    p(x, y, c);
    p(x + 3, y, c);
    p(x + 1, y + 1, c);
    p(x + 2, y + 1, c);
  } else if (st.mood >= 30) {
    for (let i = 0; i < 4; i++) p(x + i, y + 1, c);
  } else {
    p(x, y + 1, c);
    p(x + 3, y + 1, c);
    p(x + 1, y, c);
    p(x + 2, y, c);
  }
  if (st.stage === 'possession') {
    p(x + 1, y + 2, '#e8e8e0');
    p(x + 2, y + 2, '#e8e8e0');
  }
}

export function drawEgg(ctx: Ctx, vessel: VesselId, s: number, ox: number, oy: number, wobble = 0, cracks = 0): void {
  const rows = egg(vessel);
  const colors = eggPalette(vessel);
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = colors[row[x]];
      if (!c) continue;
      px(ctx, c, x + wobble, y, s, ox, oy);
    }
  });
  const crack = [[6, 3], [5, 4], [6, 5], [7, 6], [6, 7], [5, 8], [6, 9]];
  crack.slice(0, Math.min(crack.length, cracks)).forEach(([x, y]) => px(ctx, '#10080c', x + wobble, y, s, ox, oy));
}

/** Which mutation layer is under a point, in canvas pixels. Returns null for the plain body. Pure, so testable. */
export function hitTest(st: SpriteState, s: number, ox: number, oy: number, cx: number, cy: number): string | null {
  const gx0 = Math.floor((cx - ox) / s);
  const gy = Math.floor((cy - oy) / s);
  const gx = st.facingLeft ? GRID_W - 1 - gx0 : gx0;
  const order = ['head.halo', 'head.horns', 'head.toque', 'side.imp', 'hand.controller', 'body.wisp', 'eyes.hypnotic', 'eyes.caffeine', 'mouth.jaws', 'arms.claws', 'body.tentacles', 'body.treasure', 'back.wings'];
  for (const id of order) {
    if (!st.layers.includes(id)) continue;
    const r = PART_RECTS[id];
    if (gx >= r.x && gx < r.x + r.w && gy >= r.y && gy < r.y + r.h) return id;
  }
  return null;
}

/** Whether a point is on the creature at all (bounding box of the body grid). */
export function onBody(s: number, ox: number, oy: number, cx: number, cy: number): boolean {
  const gx = (cx - ox) / s;
  const gy = (cy - oy) / s;
  return gx >= BODY_X && gx <= BODY_X + 16 && gy >= BODY_Y && gy <= BODY_Y + 16;
}

export const SPRITE_PX = { w: GRID_W, h: GRID_H };
