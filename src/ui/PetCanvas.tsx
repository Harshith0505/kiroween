import { useEffect, useRef } from 'react';
import type { Stage } from '../pet';
import { GRID_H, GRID_W, PART_RECTS, dayPhase, defaultSprite, drawEgg, drawPet, hitTest, onBody } from '../render';
import type { SpriteState, VesselId } from '../render';
import { BOX, FEET, cheer, createMotion, nextRandom, poke, restPose, stepMotion } from './creatureMotion';
import type { MotionInput, Pose } from './creatureMotion';
import { ROOM_PROPS, createLightCache, paintFloat, paintRoomBase, paintRoomLights, paintRoomShade, paintShadow, roomKey } from './room';
import type { FloatKind, LightCache, RoomLook } from './room';

const W = 160;
const H = 120;
const S = 4;
const SPR_W = GRID_W * S;
const SPR_H = GRID_H * S;
/** The sprite box's top edge in the room, with the feet on the floor. */
const HEIGHT_OFFSET = BOX.top;
/** Headroom in the sprite buffer so the sleep Zs above the head are not clipped. */
const PAD = 12;
const BUF_H = SPR_H + PAD;
/**
 * Lean is a shear in whole sprite cells: the buffer is cut into bands on cell boundaries and the upper bands
 * shift by 0 or 1 cell, so the pixel art never shows slivers narrower than a cell. Rows below the feet stay put.
 */
const BANDS = [0, PAD + 24, PAD + 48, PAD + 72, BUF_H];
const STAGE_ORDER: Record<Stage, number> = { ghost: 0, glitching: 1, mutated: 2, possession: 3 };
const FADE_MS = 700;

export interface PetCanvasProps {
  stage: Stage;
  vessel: VesselId;
  layers: string[];
  sleeping: boolean;
  mood: number;
  corruption: number;
  reducedMotion: boolean;
  horror: number;
  label: string;
  /** Layer ids to outline, for example the body part of the selected mutation. */
  highlight?: string[];
  /** Small fixed pose for side by side views. */
  still?: boolean;
  onPart?: (layerId: string) => void;
  onBody?: () => void;
  /** Presentational: mouth flaps while the creature talks. */
  speaking?: boolean;
  /** Presentational: idle and walking freeze in place, for example while the Possession Lunge plays. */
  paused?: boolean;
  /** Presentational: changes on every poke or care action so the creature reacts (recoil or a happy hop). */
  reactKey?: number;
  /** Read only pet energy (0 to 100). Tired creatures rest more. Defaults to 60. */
  energy?: number;
  /** The Calm visual-effects setting: no locomotion, only a very slow breath. */
  calm?: boolean;
}

/** Where the creature was last drawn, kept on the canvas element so clicks hit the body that is on screen. */
export interface DrawnPose {
  x: number;
  y: number;
  sx: number;
  sy: number;
  lean: number;
  facingLeft: boolean;
}
type PetCanvasEl = HTMLCanvasElement & { __pos?: number; __pose?: DrawnPose };

function offscreen(w: number, h: number): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext?.('2d') ?? null;
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;
  return { c, ctx };
}

function drawCracks(ctx: CanvasRenderingContext2D) {
  ctx.strokeStyle = 'rgba(232,232,224,0.7)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(100, 0);
  ctx.lineTo(96, 18);
  ctx.lineTo(104, 30);
  ctx.lineTo(92, 52);
  ctx.moveTo(96, 18);
  ctx.lineTo(80, 26);
  ctx.moveTo(104, 30);
  ctx.lineTo(120, 38);
  ctx.moveTo(30, 120);
  ctx.lineTo(38, 100);
  ctx.lineTo(28, 88);
  ctx.stroke();
}

/** Outline the affected body part. Dashed and bracketed so it does not rely on color. Pulses only when motion is allowed. */
function drawHighlight(ctx: CanvasRenderingContext2D, layers: string[], ox: number, oy: number, ms: number) {
  const on = ms === 0 || Math.floor(ms / 500) % 2 === 0;
  ctx.save();
  ctx.lineWidth = 2;
  ctx.strokeStyle = on ? '#ffd23a' : '#ff9a3a';
  ctx.setLineDash([4, 3]);
  for (const id of layers) {
    const r = PART_RECTS[id];
    if (!r) continue;
    ctx.strokeRect(ox + r.x * S - 1, oy + r.y * S - 1, r.w * S + 2, r.h * S + 2);
  }
  ctx.restore();
}

/** Horizontal shift (canvas px, a whole number of cells) of the sprite row at buffer y `by` for a given lean. */
export function leanShift(lean: number, by: number): number {
  const feetBuf = PAD + FEET.y;
  const band = BANDS.findIndex((b, i) => by >= b && by < (BANDS[i + 1] ?? Infinity));
  const mid = (BANDS[band] + (BANDS[band + 1] ?? BUF_H)) / 2;
  const up = Math.max(0, Math.min(1, (feetBuf - mid) / feetBuf));
  return Math.round((lean * up) / S) * S;
}

/**
 * Blit the sprite buffer with squash and stretch around the feet and a banded lean, snapped to whole pixels.
 * Nearest-neighbour scaling keeps the pixel art crisp; each band shares its edge rows with the next, so no gaps.
 */
function blitCreature(ctx: CanvasRenderingContext2D, buf: HTMLCanvasElement, fx: number, fy: number, sx: number, sy: number, lean: number) {
  const feetBuf = PAD + FEET.y;
  const dw = Math.round(SPR_W * sx);
  const left = fx - Math.round(FEET.x * sx);
  const rowAt = (by: number) => fy - Math.round((feetBuf - by) * sy);
  for (let k = 0; k < BANDS.length - 1; k++) {
    const y0 = BANDS[k];
    const y1 = BANDS[k + 1];
    const d0 = rowAt(y0);
    const d1 = rowAt(y1);
    if (d1 <= d0) continue;
    ctx.drawImage(buf, 0, y0, SPR_W, y1 - y0, left + leanShift(lean, y0), d0, dw, d1 - d0);
  }
}

export function PetCanvas(props: PetCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const motion = useRef(createMotion(0x9e3779b9 ^ (props.vessel.length * 31 + props.stage.length), 50));
  const pointer = useRef({ x: NaN, y: NaN });
  const kick = useRef<() => void>(() => {});

  // The pointer in canvas pixels, for looking and leaning. Wherever it is on the page.
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const c = ref.current;
      if (!c) return;
      const r = c.getBoundingClientRect();
      if (r.width === 0) return;
      const k = W / r.width;
      pointer.current.x = (e.clientX - r.left) * k;
      pointer.current.y = (e.clientY - r.top) * k;
    };
    const leave = (e: PointerEvent) => {
      if (!e.relatedTarget) pointer.current.x = pointer.current.y = NaN;
    };
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerout', leave, { passive: true });
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerout', leave);
    };
  }, []);

  // One rAF loop for the life of the canvas. It runs at about 30 fps while animated (10 fps when Calm or asleep),
  // draws a single frame and stops for still views, reduced motion and the lunge, and stops while the tab is hidden.
  useEffect(() => {
    const canvas = ref.current as PetCanvasEl | null;
    const ctx = canvas?.getContext?.('2d') ?? null;
    if (!canvas) return;
    if (ctx) ctx.imageSmoothingEnabled = false;
    const sprite = offscreen(SPR_W, BUF_H);
    const prevSprite = offscreen(SPR_W, BUF_H);
    const room = offscreen(W, H);
    const prevRoom = offscreen(W, H);
    const lights: LightCache | null = ctx ? createLightCache(ctx) : null;
    const m = motion.current;
    const st: SpriteState = { ...defaultSprite(), externalMotion: true };
    const look: RoomLook = { stage: latest.current.stage, phase: 'night', clutter: 0, tidy: false, eerie: false };
    const input: MotionInput = { mood: 60, energy: 60, stage: 'ghost', sleeping: false, calm: false, speaking: false, pointerX: NaN, pointerY: NaN, props: ROOM_PROPS, floatX: NaN, floatY: NaN };
    const drawn: DrawnPose = { x: 50, y: HEIGHT_OFFSET, sx: 1, sy: 1, lean: 0, facingLeft: false };
    canvas.__pose = drawn;
    canvas.__pos = 50;
    const fl = { kind: 'coin' as FloatKind, at: -1, dur: 8000, fromX: 0, toX: 0, y: 40, next: 9000 + nextRandom(m) * 12000 };
    let raf = 0;
    let last = -1;
    let lastDraw = -1e9;
    let clock = 0;
    let key = -1;
    let stageSeen = latest.current.stage;
    let fadeAt = -1e9;
    let reactSeen = latest.current.reactKey ?? 0;
    let hourAt = -1e9;
    let phase = dayPhase(new Date().getHours());

    const frame = (now: number) => {
      raf = 0;
      const p = latest.current;
      const animated = !p.still && !p.reducedMotion && !p.paused;
      const calm = !!p.calm;
      if (animated && now - lastDraw < (calm || p.sleeping ? 100 : 33) - 2) {
        raf = requestAnimationFrame(frame);
        return;
      }
      const dt = last < 0 ? 0 : Math.min(100, Math.max(0, now - last));
      last = now;
      lastDraw = now;
      if (animated) clock += dt;
      if (now - hourAt > 60000) {
        hourAt = now;
        phase = dayPhase(new Date().getHours());
      }

      input.mood = p.mood;
      input.energy = p.energy ?? 60;
      input.stage = p.stage;
      input.sleeping = p.sleeping;
      input.calm = calm;
      input.speaking = !!p.speaking;
      input.pointerX = pointer.current.x;
      input.pointerY = pointer.current.y;

      // A receipt or coin drifts across the room now and then. Not when still, Calm or asleep.
      const floating = animated && !calm && !p.sleeping;
      if (floating && fl.at < 0 && clock > fl.next) {
        const r1 = nextRandom(m);
        fl.kind = r1 < 0.5 ? 'receipt' : 'coin';
        const fromLeft = nextRandom(m) < 0.5;
        fl.fromX = fromLeft ? -8 : W + 8;
        fl.toX = fromLeft ? W + 8 : -8;
        fl.y = 30 + nextRandom(m) * 24;
        fl.dur = 7000 + nextRandom(m) * 3000;
        fl.at = clock;
      }
      if (fl.at >= 0) {
        const q = (clock - fl.at) / fl.dur;
        if (q >= 1 || !floating) {
          fl.at = -1;
          fl.next = clock + 16000 + nextRandom(m) * 18000;
          input.floatX = input.floatY = NaN;
        } else {
          input.floatX = fl.fromX + (fl.toX - fl.fromX) * q;
          input.floatY = fl.y + Math.sin(q * Math.PI * 3) * 5 + q * 6;
        }
      }

      // Stage change: crossfade the old look into the new one, with a little reaction.
      if (p.stage !== stageSeen) {
        if (animated && sprite && prevSprite && room && prevRoom) {
          prevSprite.ctx.clearRect(0, 0, SPR_W, BUF_H);
          prevSprite.ctx.drawImage(sprite.c, 0, 0);
          prevRoom.ctx.drawImage(room.c, 0, 0);
          fadeAt = clock;
          m.reactAt = m.t;
          m.reactDir = STAGE_ORDER[p.stage] < STAGE_ORDER[stageSeen] ? 1 : -1;
        }
        stageSeen = p.stage;
      }
      // Care actions get a happy hop; a poke on the body already recoiled in the click handler.
      const rk = p.reactKey ?? 0;
      if (rk !== reactSeen) {
        reactSeen = rk;
        if (animated && m.t - m.pokeAt > 400) cheer(m, input);
      }

      let pose: Pose;
      if (p.still) pose = restPose(m, (W - SPR_W) / 2);
      else if (p.paused) pose = m.pose;
      else if (!animated) {
        pose = restPose(m);
        pose.lookX = pose.lookY = 0;
      } else pose = stepMotion(m, input, dt);

      const fx = Math.round(pose.x) + FEET.x;
      const lift = Math.round(pose.lift);
      const fy = HEIGHT_OFFSET + FEET.y - lift;
      const sx = animated ? pose.sx : 1;
      const sy = animated ? pose.sy : 1;
      const lean = animated ? Math.round(pose.lean) : 0;
      drawn.x = Math.round(pose.x);
      drawn.y = HEIGHT_OFFSET - lift;
      drawn.sx = sx;
      drawn.sy = sy;
      drawn.lean = lean;
      drawn.facingLeft = pose.facingLeft;
      canvas.__pos = drawn.x;

      if (!ctx) {
        if (animated && !document.hidden) raf = requestAnimationFrame(frame);
        return;
      }

      // Room: the static set dressing is cached until its look changes.
      look.stage = p.stage;
      look.phase = phase;
      look.clutter = Math.min(5, p.layers.length);
      look.tidy = p.stage === 'ghost' && p.corruption < 25 && p.mood >= 50;
      look.eerie = p.horror > 0;
      const k = roomKey(look);
      if (room && k !== key) {
        paintRoomBase(room.ctx, look);
        key = k;
      }
      if (room) ctx.drawImage(room.c, 0, 0);
      else paintRoomBase(ctx, look);
      const fq = (clock - fadeAt) / FADE_MS;
      const fading = animated && fq >= 0 && fq < 1;
      if (fading && prevRoom) {
        ctx.globalAlpha = 1 - fq;
        ctx.drawImage(prevRoom.c, 0, 0);
        ctx.globalAlpha = 1;
      }
      if (lights) {
        paintRoomShade(ctx, phase, p.corruption, lights);
        paintRoomLights(ctx, look, p.corruption, clock, animated && !calm, fx, lights);
      }
      if (fl.at >= 0) paintFloat(ctx, fl.kind, input.floatX, input.floatY, clock);
      paintShadow(ctx, fx, lift);

      // Creature: painted standing into its buffer, then squashed, leaned and snapped onto the room.
      st.stage = p.stage;
      st.vessel = p.vessel;
      st.layers = p.layers;
      st.sleeping = p.sleeping;
      st.mood = p.mood;
      st.ms = animated ? clock : 0;
      st.lookX = p.sleeping ? 0 : pose.lookX;
      st.lookY = p.sleeping ? 0 : pose.lookY;
      st.facingLeft = pose.facingLeft;
      st.reducedMotion = p.reducedMotion;
      st.glitch = p.paused ? 0 : p.stage === 'glitching' ? 1 : p.stage === 'possession' ? Math.min(2, p.horror) : p.stage === 'mutated' ? Math.min(1, p.horror) : 0;
      st.talking = !!p.speaking;
      st.mouthOpen = animated && p.speaking ? pose.mouth : undefined;
      if (sprite) {
        sprite.ctx.clearRect(0, 0, SPR_W, BUF_H);
        drawPet(sprite.ctx, st, S, 0, PAD);
        if (fading && prevSprite) {
          ctx.globalAlpha = 1 - fq;
          blitCreature(ctx, prevSprite.c, fx, fy, sx, sy, lean);
          ctx.globalAlpha = fq;
        }
        blitCreature(ctx, sprite.c, fx, fy, sx, sy, lean);
        ctx.globalAlpha = 1;
      } else drawPet(ctx, st, S, drawn.x, drawn.y);

      if (p.stage === 'possession' && p.horror > 0) drawCracks(ctx);
      if (p.highlight && p.highlight.length > 0) drawHighlight(ctx, p.highlight, drawn.x, drawn.y, p.reducedMotion ? 0 : clock);
      if (animated && !document.hidden) raf = requestAnimationFrame(frame);
    };

    const start = () => {
      if (!raf && !document.hidden) {
        last = -1;
        raf = requestAnimationFrame(frame);
      }
    };
    kick.current = () => {
      // Draw now on the next frame even if the 30 fps budget says wait (a prop changed).
      lastDraw = -1e9;
      start();
    };
    const vis = () => {
      if (document.hidden) {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
      } else start();
    };
    document.addEventListener('visibilitychange', vis);
    start();
    return () => {
      document.removeEventListener('visibilitychange', vis);
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      kick.current = () => {};
    };
  }, []);

  // Any prop change wakes the loop (or draws one frame for still views and reduced motion).
  useEffect(() => kick.current());

  const toLocal = (e: React.PointerEvent | React.MouseEvent) => {
    const c = ref.current as PetCanvasEl;
    const r = c.getBoundingClientRect();
    const k = W / Math.max(r.width, 1);
    return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k };
  };

  const click = (e: React.MouseEvent) => {
    const c = ref.current as PetCanvasEl;
    const { x, y } = toLocal(e);
    const d = c.__pose ?? { x: c.__pos ?? 50, y: HEIGHT_OFFSET, sx: 1, sy: 1, lean: 0, facingLeft: false };
    // Undo the squash, stretch and lean of the drawn body so the click maps onto the sprite grid.
    const fx = d.x + FEET.x;
    const fy = d.y + FEET.y;
    const uy = fy + (y - fy) / d.sy;
    const ux = fx + (x - fx - leanShift(d.lean, uy - d.y + PAD)) / d.sx;
    const st = { ...defaultSprite(), layers: props.layers, facingLeft: d.facingLeft };
    const part = hitTest(st, S, d.x, d.y, ux, uy);
    const body = !part && onBody(S, d.x, d.y, ux, uy);
    if ((part || body) && !props.still && !props.reducedMotion && !props.paused && !props.sleeping) poke(motion.current, x);
    if (part && props.onPart) props.onPart(part);
    else if (body && props.onBody) props.onBody();
  };

  return (
    <canvas
      ref={ref}
      width={W}
      height={H}
      className="pet-canvas"
      role="img"
      aria-label={props.label}
      onClick={props.onPart || props.onBody ? click : undefined}
    />
  );
}

export function EggCanvas({ vessel, cracks, wobble, size = 6 }: { vessel: VesselId; cracks: number; wobble: boolean; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext?.('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 14 * size, 12 * size);
    drawEgg(ctx, vessel, size, size, 0, wobble ? 1 : 0, cracks);
  }, [vessel, cracks, wobble, size]);
  return <canvas ref={ref} width={14 * size} height={12 * size} className="egg-canvas" aria-label={`${vessel} egg`} role="img" />;
}
