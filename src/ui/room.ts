import type { Stage } from '../pet';
import type { DayPhase } from '../render';

/**
 * The creature's nest inside the device: a tiny cursed room drawn in pixels on the 160x120 canvas.
 * Presentational only. The set dressing reacts lightly to state that the canvas already receives:
 * more receipts and coins pile up as mutations grow, the candle flickers harder with corruption, the mirror
 * shows eyes at possession (horror 1+), and a healthy ghost gets a soft halo glow on the rug.
 *
 * The static part is painted once into an offscreen canvas and reused (see roomKey); each frame only adds the
 * lights, the shadow and anything that moves. Props stay small and low in contrast so the creature is the focus.
 */

export const ROOM_W = 160;
export const ROOM_H = 120;
/** Where the floor starts and where the creature's feet stand. */
export const FLOOR_Y = 90;
export const FEET_Y = 104;

/** Centre x of props the creature may creep toward: the candle and the receipt pile. */
export const ROOM_PROPS: readonly number[] = [16, 142];

export interface RoomLook {
  stage: Stage;
  phase: DayPhase;
  /** 0 to 5: how many slips and coins are piled up (from the active mutation layers). */
  clutter: number;
  /** A healthy creature: tidy room and a soft halo glow. */
  tidy: boolean;
  /** Horror above 0 allows the eerie bits (the skull on the shelf, eyes in the mirror). */
  eerie: boolean;
}

interface StagePalette {
  wall: string;
  wallLo: string;
  paper: string;
  trim: string;
  wains: string;
  floor: string;
  floorHi: string;
  floorLo: string;
  rug: string;
  rugHi: string;
  rugLo: string;
  liquid: string;
}

const PAL: Record<Stage, StagePalette> = {
  ghost: { wall: '#15271f', wallLo: '#0e1b16', paper: 'rgba(170,230,200,0.045)', trim: '#2a4236', wains: '#10201a', floor: '#0e1913', floorHi: '#1a2b22', floorLo: '#08100c', rug: '#1d3a34', rugHi: '#2e5a4c', rugLo: '#13261f', liquid: '#7be0a8' },
  glitching: { wall: '#16202c', wallLo: '#0e151e', paper: 'rgba(150,220,240,0.045)', trim: '#2a3a4a', wains: '#111a24', floor: '#0e141c', floorHi: '#1a2430', floorLo: '#080c11', rug: '#1d3040', rugHi: '#2c4a5e', rugLo: '#121e29', liquid: '#48e0c8' },
  mutated: { wall: '#221a2e', wallLo: '#171220', paper: 'rgba(210,180,240,0.05)', trim: '#3d2f4e', wains: '#1a1424', floor: '#15101c', floorHi: '#241b2e', floorLo: '#0c0911', rug: '#3a2448', rugHi: '#563470', rugLo: '#241630', liquid: '#c79af0' },
  possession: { wall: '#2a0d14', wallLo: '#1c080d', paper: 'rgba(255,150,160,0.045)', trim: '#4a1a24', wains: '#200a10', floor: '#1a080c', floorHi: '#2c0f16', floorLo: '#0f0407', rug: '#4a1420', rugHi: '#6e2030', rugLo: '#2c0a12', liquid: '#ff5a6a' },
};

const SKY: Record<DayPhase, string> = { day: '#5f8fa0', dusk: '#6a4a5a', night: '#0a1510' };

type Ctx = CanvasRenderingContext2D;

function r(ctx: Ctx, c: string, x: number, y: number, w = 1, h = 1) {
  ctx.fillStyle = c;
  ctx.fillRect(x, y, w, h);
}

/** A number that changes whenever the static room must be repainted. */
export function roomKey(l: RoomLook): number {
  const st = { ghost: 0, glitching: 1, mutated: 2, possession: 3 }[l.stage];
  const ph = { day: 0, dusk: 1, night: 2 }[l.phase];
  return st + ph * 4 + Math.max(0, Math.min(5, l.clutter)) * 12 + (l.tidy ? 72 : 0) + (l.eerie ? 144 : 0);
}

/** The static set dressing: wall, shelf, window, mirror, cobweb, floor, rug, candle stand, receipts and coins. */
export function paintRoomBase(ctx: Ctx, l: RoomLook): void {
  const p = PAL[l.stage];
  // Back wall: darker at the top, a faint damask wallpaper and vertical seams.
  r(ctx, p.wallLo, 0, 0, ROOM_W, 24);
  r(ctx, p.wall, 0, 24, ROOM_W, FLOOR_Y - 24);
  for (let y = 10; y < 24; y += 2) r(ctx, p.wall, 0, y, ROOM_W, 1);
  for (let y = 6; y < 72; y += 10) for (let x = (y / 10) % 2 ? 9 : 3; x < ROOM_W; x += 12) {
    r(ctx, p.paper, x, y, 1, 1);
    r(ctx, p.paper, x - 1, y + 1, 3, 1);
    r(ctx, p.paper, x, y + 2, 1, 1);
  }
  for (let x = 40; x < ROOM_W; x += 40) r(ctx, 'rgba(0,0,0,0.12)', x, 0, 1, 74);
  // Wainscot with a trim rail.
  r(ctx, p.wains, 0, 74, ROOM_W, FLOOR_Y - 74);
  r(ctx, p.trim, 0, 74, ROOM_W, 1);
  r(ctx, 'rgba(0,0,0,0.25)', 0, 75, ROOM_W, 1);
  for (let x = 12; x < ROOM_W; x += 24) {
    r(ctx, 'rgba(0,0,0,0.18)', x, 78, 18, 1);
    r(ctx, 'rgba(0,0,0,0.18)', x, 78, 1, 9);
    r(ctx, 'rgba(255,255,255,0.03)', x + 1, 86, 17, 1);
  }
  // Floorboards that get wider toward the viewer, with staggered seams.
  r(ctx, p.floor, 0, FLOOR_Y, ROOM_W, ROOM_H - FLOOR_Y);
  r(ctx, p.floorLo, 0, FLOOR_Y, ROOM_W, 2);
  const rows = [92, 96, 101, 107, 114];
  rows.forEach((y, i) => {
    r(ctx, p.floorLo, 0, y, ROOM_W, 1);
    r(ctx, p.floorHi, 0, y + 1, ROOM_W, 1);
    const step = 26 + i * 8;
    for (let x = (i * 13) % step; x < ROOM_W; x += step) r(ctx, p.floorLo, x, y + 1, 1, (rows[i + 1] ?? ROOM_H) - y - 1);
  });

  paintWindow(ctx, l);
  paintShelf(ctx, l, p);
  paintMirror(ctx, l);
  paintCobweb(ctx);
  paintRug(ctx, l, p);
  paintCandleStand(ctx);
  paintReceipts(ctx, l.clutter);
  paintCoins(ctx, l.clutter);
}

function paintWindow(ctx: Ctx, l: RoomLook) {
  const { phase, stage } = l;
  r(ctx, '#0a0f0c', 120, 12, 28, 32);
  r(ctx, SKY[phase], 122, 14, 24, 28);
  if (phase === 'night') {
    // A few stars and the moon.
    r(ctx, 'rgba(220,240,220,0.5)', 125, 17);
    r(ctx, 'rgba(220,240,220,0.35)', 142, 34);
    r(ctx, 'rgba(220,240,220,0.35)', 126, 38);
    r(ctx, stage === 'possession' ? '#a82a3a' : '#d8e8c0', 130, 20, 6, 6);
    r(ctx, '#0a1510', 132, 20, 3, 5);
  } else {
    r(ctx, stage === 'possession' ? '#a82a3a' : phase === 'day' ? '#f0d860' : '#e08a3a', 129, phase === 'day' ? 18 : 31, 7, 7);
  }
  // Distant crooked rooftops in the window.
  r(ctx, 'rgba(0,0,0,0.35)', 122, 38, 24, 4);
  r(ctx, 'rgba(0,0,0,0.35)', 124, 35, 5, 3);
  r(ctx, 'rgba(0,0,0,0.35)', 139, 36, 4, 2);
  r(ctx, '#2a3a30', 133, 14, 2, 28);
  r(ctx, '#2a3a30', 122, 27, 24, 2);
  // Sill.
  r(ctx, '#2c2a24', 118, 44, 32, 2);
  r(ctx, 'rgba(0,0,0,0.35)', 119, 46, 30, 1);
}

function paintShelf(ctx: Ctx, l: RoomLook, p: StagePalette) {
  // Plank and brackets.
  r(ctx, '#3a2a1c', 6, 42, 46, 2);
  r(ctx, '#24190f', 6, 44, 46, 1);
  r(ctx, '#2a1e14', 10, 45, 2, 4);
  r(ctx, '#2a1e14', 44, 45, 2, 4);
  // A tall jar with glowing liquid.
  r(ctx, 'rgba(200,220,210,0.22)', 9, 32, 6, 10);
  r(ctx, '#4a3a2a', 9, 31, 6, 1);
  ctx.globalAlpha = 0.55;
  r(ctx, p.liquid, 10, 36, 4, 6);
  ctx.globalAlpha = 1;
  r(ctx, 'rgba(255,255,255,0.25)', 10, 33, 1, 3);
  // A squat jar with an eyeball (or a pickled bean when the horror is off).
  r(ctx, 'rgba(200,220,210,0.2)', 17, 36, 5, 6);
  r(ctx, '#4a3a2a', 17, 35, 5, 1);
  r(ctx, l.eerie ? '#d8d0c0' : '#7a8a50', 18, 38, 3, 3);
  if (l.eerie) r(ctx, '#2a1a20', 19, 39);
  // Leaning books.
  r(ctx, '#4a2030', 25, 34, 3, 8);
  r(ctx, '#203048', 28, 35, 3, 7);
  r(ctx, '#3a3a20', 31, 36, 2, 6);
  r(ctx, '#2c1a24', 33, 37, 4, 5);
  r(ctx, 'rgba(255,220,150,0.25)', 26, 36, 1, 1);
  // A tiny skull, or a dead little plant at horror 0.
  if (l.eerie) {
    r(ctx, '#bfb8a4', 40, 37, 5, 4);
    r(ctx, '#bfb8a4', 41, 41, 3, 1);
    r(ctx, '#1a1418', 41, 38, 1, 1);
    r(ctx, '#1a1418', 43, 38, 1, 1);
  } else {
    r(ctx, '#5a3a2a', 40, 39, 5, 3);
    r(ctx, '#4a5a3a', 42, 34, 1, 5);
    r(ctx, '#4a5a3a', 40, 35, 2, 1);
    r(ctx, '#4a5a3a', 43, 36, 2, 1);
  }
}

function paintMirror(ctx: Ctx, l: RoomLook) {
  // A small oval-ish cracked mirror in a tarnished frame, between the shelf and the window.
  const x = 92;
  const y = 12;
  r(ctx, '#4a3c24', x + 2, y, 12, 1);
  r(ctx, '#4a3c24', x, y + 2, 1, 16);
  r(ctx, '#4a3c24', x + 15, y + 2, 1, 16);
  r(ctx, '#4a3c24', x + 2, y + 19, 12, 1);
  r(ctx, '#4a3c24', x + 1, y + 1, 14, 1);
  r(ctx, '#4a3c24', x + 1, y + 18, 14, 1);
  r(ctx, '#1a2228', x + 1, y + 2, 14, 16);
  r(ctx, 'rgba(180,210,220,0.12)', x + 3, y + 4, 2, 6);
  r(ctx, 'rgba(180,210,220,0.08)', x + 5, y + 3, 1, 3);
  // The crack.
  r(ctx, 'rgba(220,230,235,0.35)', x + 10, y + 3, 1, 3);
  r(ctx, 'rgba(220,230,235,0.35)', x + 9, y + 6, 1, 3);
  r(ctx, 'rgba(220,230,235,0.35)', x + 10, y + 9, 2, 1);
  r(ctx, 'rgba(220,230,235,0.3)', x + 8, y + 9, 1, 4);
  if (l.eerie && l.stage === 'possession') {
    r(ctx, '#c8203a', x + 5, y + 9, 2, 1);
    r(ctx, '#c8203a', x + 9, y + 9, 2, 1);
  }
  // Hanging nail and string.
  r(ctx, 'rgba(200,200,190,0.3)', x + 8, y - 3, 1, 2);
}

function paintCobweb(ctx: Ctx) {
  const c = 'rgba(220,225,235,0.13)';
  for (let i = 0; i < 14; i++) {
    r(ctx, c, i, 0);
    r(ctx, c, 0, i);
    if (i < 11) r(ctx, c, i, i);
  }
  for (let i = 0; i < 9; i++) r(ctx, c, i + 2, Math.round(9 - i * 0.8));
  for (let i = 0; i < 5; i++) r(ctx, c, i + 1, Math.round(5 - i * 0.8));
}

/** An oval rag rug: the creature's nest. Straw tufts poke out once it has mutated. */
function paintRug(ctx: Ctx, l: RoomLook, p: StagePalette) {
  const cx = 80;
  const rowsW = [70, 84, 92, 96, 96, 92, 84, 70];
  rowsW.forEach((w, i) => {
    const y = 97 + i * 2;
    const x0 = Math.round(cx - w / 2);
    r(ctx, p.rugLo, x0, y, w, 2);
    r(ctx, i % 2 ? p.rug : p.rugHi, x0 + 3, y, w - 6, 1);
    r(ctx, p.rug, x0 + 3, y + 1, w - 6, 1);
  });
  // Woven rings.
  for (let i = 1; i < 7; i++) {
    const w = rowsW[i] - 18;
    r(ctx, 'rgba(0,0,0,0.18)', Math.round(cx - w / 2), 97 + i * 2, w, 1);
  }
  if (l.stage === 'mutated' || l.stage === 'possession') {
    const straw = '#6a5a30';
    for (const [x, y] of [[44, 100], [47, 98], [112, 99], [116, 101], [40, 106], [119, 107], [46, 111], [110, 112]]) {
      r(ctx, straw, x, y, 3, 1);
      r(ctx, straw, x + 1, y - 1, 1, 1);
    }
  }
  if (l.tidy) r(ctx, 'rgba(200,255,220,0.06)', cx - 30, 99, 60, 1);
}

/** A stool of old ledgers under the candle. The flame and its glow are drawn per frame. */
function paintCandleStand(ctx: Ctx) {
  r(ctx, '#3a2030', 8, 100, 16, 3);
  r(ctx, '#20283a', 9, 97, 14, 3);
  r(ctx, '#3a3420', 10, 94, 12, 3);
  r(ctx, 'rgba(255,240,200,0.12)', 9, 101, 14, 1);
  r(ctx, 'rgba(255,240,200,0.1)', 10, 98, 12, 1);
  // Wax with drips.
  r(ctx, '#b8ae8a', 14, 84, 4, 10);
  r(ctx, '#d8cfa8', 14, 84, 2, 10);
  r(ctx, '#b8ae8a', 13, 90, 1, 3);
  r(ctx, '#b8ae8a', 18, 87, 1, 2);
  r(ctx, '#1a1410', 15, 82, 1, 2);
}

/** Receipts piled on the floor at the right. More slips while mutations are active. */
function paintReceipts(ctx: Ctx, clutter: number) {
  const n = 2 + Math.max(0, Math.min(5, clutter));
  for (let i = 0; i < n; i++) {
    const x = 134 + ((i * 5) % 9) - 4;
    const y = 106 - i * 2;
    const tone = i % 2 ? '#a8a18a' : '#958f78';
    r(ctx, tone, x, y, 13, 2);
    r(ctx, 'rgba(40,34,24,0.5)', x + 2, y, 6, 1);
    r(ctx, 'rgba(0,0,0,0.35)', x, y + 2, 13, 1);
  }
  // One slip has slid off the pile.
  r(ctx, '#8f8873', 128, 112, 4, 6);
  r(ctx, 'rgba(40,34,24,0.45)', 129, 113, 2, 1);
  r(ctx, 'rgba(40,34,24,0.45)', 129, 115, 2, 1);
}

/** Cursed coins stacked beside the receipts. */
function paintCoins(ctx: Ctx, clutter: number) {
  const h = 1 + Math.max(0, Math.min(5, clutter));
  for (let i = 0; i < h; i++) {
    r(ctx, '#7a6224', 121, 110 - i * 2, 6, 2);
    r(ctx, '#a88a34', 121, 110 - i * 2, 6, 1);
  }
  r(ctx, '#a88a34', 114, 114, 3, 1);
  r(ctx, '#7a6224', 114, 115, 3, 1);
  if (clutter >= 3) {
    r(ctx, '#a88a34', 150, 114, 3, 1);
    r(ctx, '#7a6224', 150, 115, 3, 1);
  }
}

export interface LightCache {
  candle: CanvasGradient | null;
  pool: CanvasGradient | null;
  vignette: CanvasGradient | null;
  halo: CanvasGradient | null;
}

export function createLightCache(ctx: Ctx): LightCache {
  const g = (x: number, y: number, r0: number, r1: number, stops: [number, string][]) => {
    if (typeof ctx.createRadialGradient !== 'function') return null;
    const gr = ctx.createRadialGradient(x, y, r0, x, y, r1);
    for (const [o, c] of stops) gr.addColorStop(o, c);
    return gr;
  };
  return {
    candle: g(16, 80, 1, 46, [[0, 'rgba(255,200,110,0.30)'], [0.35, 'rgba(255,170,80,0.10)'], [1, 'rgba(255,150,60,0)']]),
    pool: g(16, 104, 1, 30, [[0, 'rgba(255,190,100,0.16)'], [1, 'rgba(255,190,100,0)']]),
    vignette: g(80, 64, 40, 108, [[0, 'rgba(0,0,0,0)'], [0.6, 'rgba(0,0,0,0.12)'], [1, 'rgba(0,0,0,0.55)']]),
    halo: g(0, 0, 4, 40, [[0, 'rgba(200,255,220,0.14)'], [1, 'rgba(200,255,220,0)']]),
  };
}

const SHAFT: Record<DayPhase, string> = { day: 'rgba(255,236,170,0.07)', dusk: 'rgba(240,150,90,0.06)', night: 'rgba(190,230,215,0.06)' };
const WASH: Record<DayPhase, string | null> = { day: 'rgba(240,220,150,0.10)', dusk: 'rgba(200,110,60,0.10)', night: null };

/** Day wash, corruption darkening and the vignette, over the room and under the lights and the creature. */
export function paintRoomShade(ctx: Ctx, phase: DayPhase, corruption: number, cache: LightCache): void {
  const wash = WASH[phase];
  if (wash) r(ctx, wash, 0, 0, ROOM_W, ROOM_H);
  r(ctx, `rgba(0,0,0,${Math.min(0.55, corruption / 180)})`, 0, 0, ROOM_W, ROOM_H);
  if (cache.vignette) {
    ctx.fillStyle = cache.vignette;
    ctx.fillRect(0, 0, ROOM_W, ROOM_H);
  }
}

/**
 * Layered light: the window shaft, the candle and its floor pool, and a halo behind a healthy creature.
 * `ms` drives the slow breathing of the shaft and the candle flicker; pass animated=false for a still frame.
 */
export function paintRoomLights(ctx: Ctx, l: RoomLook, corruption: number, ms: number, animated: boolean, creatureX: number, cache: LightCache): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // Moonlight or daylight falling from the window onto the floor.
  const breathe = animated ? 0.85 + 0.15 * Math.sin(ms / 1500) : 1;
  ctx.globalAlpha = breathe;
  ctx.fillStyle = l.stage === 'possession' ? 'rgba(255,120,130,0.06)' : SHAFT[l.phase];
  ctx.beginPath();
  ctx.moveTo(122, 44);
  ctx.lineTo(146, 44);
  ctx.lineTo(124, 118);
  ctx.lineTo(88, 118);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(92, 112, 32, 4);
  // Candle: steadier when calm and clean, more nervous with corruption.
  const jitter = 0.04 + Math.min(1, corruption / 100) * 0.22;
  const f = animated ? 1 - jitter + jitter * (0.5 + 0.5 * Math.sin(ms / 90) * Math.sin(ms / 230 + 1.3)) : 1;
  if (cache.candle) {
    ctx.globalAlpha = f;
    ctx.fillStyle = cache.candle;
    ctx.fillRect(0, 34, 64, 86);
  }
  if (cache.pool) {
    ctx.globalAlpha = f;
    ctx.fillStyle = cache.pool;
    ctx.fillRect(0, 92, 48, 28);
  }
  if (l.tidy && cache.halo) {
    ctx.globalAlpha = animated ? 0.8 + 0.2 * Math.sin(ms / 1200) : 1;
    ctx.translate(Math.round(creatureX), 70);
    ctx.fillStyle = cache.halo;
    ctx.fillRect(-40, -40, 80, 80);
  }
  ctx.restore();
  // The flame itself, a few pixels that sway.
  const sway = animated ? (Math.sin(ms / 170) > 0.3 ? 1 : Math.sin(ms / 170) < -0.6 ? -1 : 0) : 0;
  const tall = animated && f > 1 - jitter * 0.4 ? 1 : 0;
  r(ctx, '#f0a030', 15 + sway, 78 - tall, 2, 4 + tall);
  r(ctx, '#ffe08a', 15, 80, 2, 2);
  r(ctx, '#fff4c8', 15, 81);
}

/** A shadow on the floor under the feet that shrinks while the creature is in the air. */
export function paintShadow(ctx: Ctx, cx: number, lift: number): void {
  const k = Math.max(0.4, 1 - lift / 14);
  const w = Math.round(46 * k);
  const x = Math.round(cx - w / 2);
  r(ctx, 'rgba(0,0,0,0.32)', x + 4, FEET_Y - 1, w - 8, 1);
  r(ctx, 'rgba(0,0,0,0.38)', x, FEET_Y, w, 2);
  r(ctx, 'rgba(0,0,0,0.25)', x + 5, FEET_Y + 2, w - 10, 1);
}

export type FloatKind = 'receipt' | 'coin';

/** A receipt fluttering or a coin spinning across the room. Snapped to whole pixels. */
export function paintFloat(ctx: Ctx, kind: FloatKind, fx: number, fy: number, ms: number): void {
  const x = Math.round(fx);
  const y = Math.round(fy);
  if (kind === 'coin') {
    const phase = Math.floor(ms / 160) % 4;
    const w = phase === 0 ? 5 : phase === 2 ? 1 : 3;
    const x0 = x - Math.floor(w / 2);
    r(ctx, '#c8a040', x0, y - 2, w, 5);
    r(ctx, '#f0d070', x0, y - 2, Math.max(1, w - 2), 1);
    if (w === 5) r(ctx, '#8a6a20', x0 + 2, y - 1, 1, 3);
    return;
  }
  const flip = Math.floor(ms / 260) % 2;
  const h = flip ? 7 : 6;
  const w = flip ? 5 : 6;
  r(ctx, '#bdb59a', x - 2, y - 3, w, h);
  r(ctx, 'rgba(50,42,30,0.6)', x - 1, y - 2, w - 2, 1);
  r(ctx, 'rgba(50,42,30,0.6)', x - 1, y, w - 3, 1);
  r(ctx, 'rgba(50,42,30,0.45)', x - 1, y + 2, w - 2, 1);
}
