import { useEffect, useRef } from 'react';
import type { CSSProperties } from 'react';
import type { Stage } from '../pet';
import { defaultSprite, drawPet, GRID_H, GRID_W } from '../render';
import type { VesselId } from '../render';
import { LUNGE_DURATION_MS } from './lunge';

const S = 8;
const CW = GRID_W * S;
const CH = GRID_H * S;

export interface PossessionLungeProps {
  name: string;
  stage: Stage;
  vessel: VesselId;
  layers: string[];
  line: string;
  /** 'still' = reduced motion or calm effects: a static card, nothing scales or moves. */
  mode: 'full' | 'still';
  /** Where the creature lives on screen, so it can jump out of the console and return to it. */
  origin?: DOMRect | null;
  onDone: () => void;
}

/**
 * The signature scare. Presentational only: the creature is drawn with the normal painter at a larger scale,
 * the room darkens, its eyes glow, the screen glitches, it grows and lunges at the viewer, says one line, and
 * shrinks back into the console. Any click, Escape or the button ends it early; it ends by itself in under 3 s.
 */
export function PossessionLunge({ name, stage, vessel, layers, line, mode, origin, onDone }: PossessionLungeProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const ctx = canvas.current?.getContext?.('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, CW, CH);
    drawPet(ctx, { ...defaultSprite(), stage, vessel, layers, mood: 10, reducedMotion: true, charge: true }, S, 0, 0);
  }, [stage, vessel, layers]);

  // Focus moves to the dismiss button and returns to where it was afterwards.
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    button.current?.focus({ preventScroll: true });
    const t = setTimeout(() => done.current(), mode === 'full' ? LUNGE_DURATION_MS : 2400);
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        done.current();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        button.current?.focus({ preventScroll: true });
      }
    };
    window.addEventListener('keydown', key, true);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', key, true);
      if (prev && prev.isConnected && typeof prev.focus === 'function') prev.focus({ preventScroll: true });
    };
  }, [mode]);

  const style: Record<string, string> = {};
  if (origin && typeof window !== 'undefined' && origin.width > 0) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const size = Math.min(0.6 * Math.min(vw, vh), 420);
    style['--ox'] = `${Math.round(origin.left + origin.width / 2 - vw / 2)}px`;
    style['--oy'] = `${Math.round(origin.top + origin.height * 0.62 - vh / 2)}px`;
    style['--s0'] = String(Math.max(0.15, Math.min(1, (origin.width * 0.5) / size)).toFixed(3));
  }

  return (
    <div className={`lunge lunge-${mode}`} role="dialog" aria-modal="true" aria-labelledby="lunge-line" aria-describedby="lunge-desc" style={style as CSSProperties} onClick={() => done.current()}>
      <div className="lunge-dark" aria-hidden="true" />
      {mode === 'full' && <div className="lunge-glitch" aria-hidden="true" />}
      <div className="lunge-body" aria-hidden="true">
        <canvas ref={canvas} width={CW} height={CH} className="lunge-goblin" />
      </div>
      <p id="lunge-line" className="lunge-line">
        {line}
      </p>
      <p id="lunge-desc" className="sr-only">
        {name} lunges out of the console. It is only a scare: nothing in your ledger changed. It closes by itself in a few seconds.
      </p>
      <button ref={button} type="button" className="btn lunge-dismiss" onClick={(e) => (e.stopPropagation(), done.current())}>
        Shoo it back
      </button>
    </div>
  );
}
