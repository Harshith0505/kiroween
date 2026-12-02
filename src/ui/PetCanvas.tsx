import { useEffect, useRef } from 'react';
import type { Stage } from '../pet';
import { GRID_H, GRID_W, PART_RECTS, dayPhase, defaultSprite, drawEgg, drawPet, hitTest, onBody } from '../render';
import type { DayPhase } from '../render';
import type { SpriteState, VesselId } from '../render';

const W = 160;
const H = 120;
const S = 4;
const SPR_W = GRID_W * S;
const SPR_H = GRID_H * S;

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
  /** Presentational: changes on every poke or care action so the creature does a short hop. */
  reactKey?: number;
}

const DAY_TINT: Record<DayPhase, string | null> = { day: 'rgba(240,220,150,0.10)', dusk: 'rgba(200,110,60,0.10)', night: null };
const SKY: Record<DayPhase, string> = { day: '#5f8fa0', dusk: '#6a4a5a', night: '#0a1510' };

function drawRoom(ctx: CanvasRenderingContext2D, stage: Stage, corruption: number, ms: number, reduced: boolean, phase: DayPhase) {
  const tint: Record<Stage, string> = { ghost: '#13251f', glitching: '#161f2a', mutated: '#221a2e', possession: '#2a0d14' };
  ctx.fillStyle = tint[stage];
  ctx.fillRect(0, 0, W, H);
  // Tiled LCD cells.
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  for (let y = 0; y < H; y += 4) for (let x = (y / 4) % 2 ? 2 : 0; x < W; x += 4) ctx.fillRect(x, y, 2, 2);
  // Window with moon.
  ctx.fillStyle = SKY[phase];
  ctx.fillRect(122, 14, 24, 28);
  if (phase === 'night') {
    ctx.fillStyle = stage === 'possession' ? '#a82a3a' : '#d8e8c0';
    ctx.fillRect(130, 20, 6, 6);
    ctx.fillStyle = '#0a1510';
    ctx.fillRect(132, 20, 3, 5);
  } else {
    // Sun by day, low red sun at dusk. Possession keeps the sun a dull red.
    ctx.fillStyle = stage === 'possession' ? '#a82a3a' : phase === 'day' ? '#f0d860' : '#e08a3a';
    ctx.fillRect(129, phase === 'day' ? 18 : 31, 7, 7);
  }
  ctx.fillStyle = '#2a3a30';
  ctx.fillRect(133, 14, 2, 28);
  ctx.fillRect(122, 27, 24, 2);
  // Candle with a slow flame.
  ctx.fillStyle = '#d8cfa8';
  ctx.fillRect(14, 92, 5, 14);
  ctx.fillStyle = !reduced && Math.floor(ms / 700) % 2 ? '#f0a030' : '#f0c850';
  ctx.fillRect(15, 87, 3, 5);
  // Floor.
  ctx.fillStyle = '#0c1612';
  ctx.fillRect(0, 106, W, 14);
  ctx.fillStyle = '#1c2c24';
  ctx.fillRect(0, 106, W, 1);
  if (stage === 'possession' || stage === 'mutated') {
    ctx.fillStyle = 'rgba(138,88,200,0.35)';
    ctx.fillRect(40, 108, 80, 1);
    ctx.fillRect(52, 111, 56, 1);
  }
  const wash = DAY_TINT[phase];
  if (wash) {
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.fillStyle = `rgba(0,0,0,${Math.min(0.55, corruption / 180)})`;
  ctx.fillRect(0, 0, W, H);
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
function drawHighlight(ctx: CanvasRenderingContext2D, layers: string[], ox: number, ms: number) {
  const on = ms === 0 || Math.floor(ms / 500) % 2 === 0;
  ctx.save();
  ctx.lineWidth = 2;
  ctx.strokeStyle = on ? '#ffd23a' : '#ff9a3a';
  ctx.setLineDash([4, 3]);
  for (const id of layers) {
    const r = PART_RECTS[id];
    if (!r) continue;
    ctx.strokeRect(ox + r.x * S - 1, HEIGHT_OFFSET + r.y * S - 1, r.w * S + 2, r.h * S + 2);
  }
  ctx.restore();
}

export function PetCanvas(props: PetCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const sim = useRef({ x: 50, dir: 1, target: 50, nextWalk: 3000, look: { x: 0, y: 0 }, start: 0, walking: false });
  const reacted = useRef({ key: props.reactKey ?? 0, at: -1e9 });
  if ((props.reactKey ?? 0) !== reacted.current.key) reacted.current = { key: props.reactKey ?? 0, at: performance.now() };

  // Cursor following. Looks toward the pointer wherever it is on the page.
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const c = ref.current;
      if (!c) return;
      const r = c.getBoundingClientRect();
      if (r.width === 0) return;
      const k = r.width / W;
      const cx = r.left + (sim.current.x + SPR_W / 2) * k;
      const cy = r.top + (HEIGHT_OFFSET + SPR_H / 2) * k;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      sim.current.look = { x: Math.abs(dx) < 30 ? 0 : Math.sign(dx), y: Math.abs(dy) < 30 ? 0 : Math.sign(dy) };
    };
    window.addEventListener('pointermove', move);
    return () => window.removeEventListener('pointermove', move);
  }, []);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext?.('2d') ?? null;
    if (!canvas || !ctx) return;
    ctx.imageSmoothingEnabled = false;
    let raf = 0;
    let last = performance.now();
    const t0 = last;
    const frame = (now: number) => {
      const p = latest.current;
      const dt = Math.min(100, now - last);
      last = now;
      const ms = now - t0;
      const sm = sim.current;
      const still = p.still || p.reducedMotion || p.paused;
      sm.walking = false;
      if (!still && !p.sleeping) {
        if (ms > sm.nextWalk && Math.abs(sm.target - sm.x) < 1) {
          sm.target = 6 + Math.random() * (W - SPR_W - 12);
          sm.nextWalk = ms + 5000 + Math.random() * 7000;
        }
        if (Math.abs(sm.target - sm.x) >= 1) {
          sm.dir = Math.sign(sm.target - sm.x);
          sm.x += sm.dir * dt * 0.018;
          sm.walking = true;
        }
      }
      const st: SpriteState = {
        ...defaultSprite(),
        stage: p.stage,
        vessel: p.vessel,
        layers: p.layers,
        sleeping: p.sleeping,
        mood: p.mood,
        ms: still ? 0 : ms,
        lookX: p.sleeping ? 0 : sm.look.x,
        lookY: p.sleeping ? 0 : sm.look.y,
        walking: sm.walking,
        facingLeft: sm.dir < 0,
        reducedMotion: p.reducedMotion,
        glitch: p.paused ? 0 : p.stage === 'glitching' ? 1 : p.stage === 'possession' ? Math.min(2, p.horror) : p.stage === 'mutated' ? Math.min(1, p.horror) : 0,
        talking: !!p.speaking,
      };
      // A short hop after a poke or care action. Motion only, so never under reduced motion.
      const since = now - reacted.current.at;
      const hop = !p.reducedMotion && !p.still && !p.sleeping && since >= 0 && since < 320 ? Math.round(Math.sin((since / 320) * Math.PI) * 2) * S : 0;
      drawRoom(ctx, p.stage, p.corruption, ms, p.reducedMotion, dayPhase(new Date().getHours()));
      const px = p.still ? (W - SPR_W) / 2 : Math.round(sm.x);
      drawPet(ctx, st, S, px, HEIGHT_OFFSET - hop);
      (canvas as HTMLCanvasElement & { __pos?: number }).__pos = px;
      if (p.stage === 'possession' && p.horror > 0) drawCracks(ctx);
      if (p.highlight && p.highlight.length > 0) drawHighlight(ctx, p.highlight, px, p.reducedMotion ? 0 : ms);
      if (p.reducedMotion || p.still || p.paused) return; // static views draw one frame per prop change
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [props.reducedMotion, props.stage, props.vessel, props.layers.join(','), props.sleeping, props.mood > 65, props.mood < 30, props.still, props.corruption, (props.highlight ?? []).join(','), props.speaking, props.paused]);

  const toLocal = (e: React.PointerEvent | React.MouseEvent) => {
    const c = ref.current as HTMLCanvasElement & { __pos?: number };
    const r = c.getBoundingClientRect();
    const k = W / Math.max(r.width, 1);
    return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k, ox: c.__pos ?? sim.current.x };
  };

  const click = (e: React.MouseEvent) => {
    const { x, y, ox } = toLocal(e);
    const st = { ...defaultSprite(), layers: props.layers, facingLeft: sim.current.dir < 0 };
    const part = hitTest(st, S, ox, HEIGHT_OFFSET, x, y);
    if (part && props.onPart) props.onPart(part);
    else if (onBody(S, ox, HEIGHT_OFFSET, x, y) && props.onBody) props.onBody();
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

const HEIGHT_OFFSET = 106 - SPR_H + 10;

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
