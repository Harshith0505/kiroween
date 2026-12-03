import { useEffect, useRef } from 'react';
import type { Stage } from '../pet';
import { STAGE_LABEL } from './Vitals';

/**
 * The creature monitor on Status: an ECG-style readout of values the app already computes. Display only.
 * - Pulse trace: colour from `health.health`; beat rate from `health.pace` (the spending rhythm); beat irregularity
 *   and baseline noise from `health.corruption`.
 * - Corruption trace: a noisy band whose amplitude follows `health.corruption`.
 * - Readouts keep the numbers and labels: health, corruption, pace and budget used (`utilization`), plus stage and mood.
 * - Stability is a word for the worse of the health and corruption tones. Nothing here is a medical value.
 * The traces scroll with a CSS transform; under reduced motion and Calm they are a static strip.
 */
export type Tone = 'ok' | 'warn' | 'bad';

export const healthTone = (h: number): Tone => (h >= 65 ? 'ok' : h >= 40 ? 'warn' : 'bad');
export const corruptionTone = (c: number): Tone => (c < 35 ? 'ok' : c < 65 ? 'warn' : 'bad');
export const paceTone = (p: number): Tone => (p <= 1 ? 'ok' : p <= 1.3 ? 'warn' : 'bad');
export const budgetTone = (u: number): Tone => (u < 0.8 ? 'ok' : u <= 1 ? 'warn' : 'bad');
const RANK: Record<Tone, number> = { ok: 0, warn: 1, bad: 2 };
const worst = (...t: Tone[]): Tone => t.reduce((a, b) => (RANK[b] > RANK[a] ? b : a), 'ok');
export const STABILITY: Record<Tone, string> = { ok: 'Stable', warn: 'Unsteady', bad: 'Critical' };
export const stabilityOf = (health: number, corruption: number): Tone => worst(healthTone(health), corruptionTone(corruption));

/** Beats drawn per strip segment: the faster the spending pace, the faster the pulse (2 to 8). */
export function beatsFor(pace: number): number {
  const p = Number.isFinite(pace) ? Math.max(0, pace) : 0;
  return Math.max(2, Math.min(8, Math.round(2 + p * 2)));
}

/** Deterministic jitter in [-0.5, 0.5) per beat, so the trace is the same on every render and in every screenshot. */
const jit = (i: number, salt: number) => (((i * 9301 + salt * 49297 + 233) % 233280) / 233280) - 0.5;
const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * One strip segment of the pulse trace, from x=0 to x=w, baseline at h/2. The segment starts and ends on the
 * baseline, so two copies side by side loop seamlessly.
 */
export function pulseSegment(pace: number, corruption: number, w = 240, h = 60, x0 = 0): string {
  const n = beatsFor(pace);
  const c = Math.max(0, Math.min(100, corruption)) / 100;
  const mid = h / 2;
  const step = w / n;
  const parts: string[] = [`M${r1(x0)} ${r1(mid)}`];
  for (let i = 0; i < n; i++) {
    const bx = x0 + i * step;
    const amp = h * 0.42 * (1 + jit(i, 1) * c * 0.9);
    const ectopic = c > 0.6 && i % 3 === 2;
    const r = ectopic ? -amp * 0.7 : amp;
    // Baseline with corruption noise, then P, Q, R, S, T.
    const noise = c * 4;
    const k = step / 20;
    parts.push(`L${r1(bx + k * 2)} ${r1(mid + jit(i, 2) * noise)}`);
    parts.push(`Q${r1(bx + k * 3.5)} ${r1(mid - h * 0.1)} ${r1(bx + k * 5)} ${r1(mid)}`);
    parts.push(`L${r1(bx + k * 7)} ${r1(mid + jit(i, 3) * noise)}`);
    parts.push(`L${r1(bx + k * 7.8)} ${r1(mid + h * 0.08)}`);
    parts.push(`L${r1(bx + k * 8.8)} ${r1(mid - r)}`);
    parts.push(`L${r1(bx + k * 9.8)} ${r1(mid + h * 0.16 + (ectopic ? amp * 0.3 : 0))}`);
    parts.push(`L${r1(bx + k * 10.8)} ${r1(mid)}`);
    parts.push(`Q${r1(bx + k * 13)} ${r1(mid - h * 0.16 * (1 - c * 0.6))} ${r1(bx + k * 15)} ${r1(mid)}`);
    parts.push(`L${r1(bx + k * 17.5)} ${r1(mid + jit(i, 4) * noise)}`);
    parts.push(`L${r1(bx + step)} ${r1(mid)}`);
  }
  return parts.join(' ');
}

/** One strip segment of the corruption trace: a jagged band, flat when clean, tall and spiky when corrupted. */
export function corruptionSegment(corruption: number, w = 240, h = 30, x0 = 0): string {
  const c = Math.max(0, Math.min(100, corruption)) / 100;
  const mid = h / 2;
  const pts = 48;
  const parts: string[] = [`M${r1(x0)} ${r1(mid)}`];
  for (let i = 1; i <= pts; i++) {
    const x = x0 + (w / pts) * i;
    // Ends on the baseline so the loop is seamless.
    const y = i === pts ? mid : mid + Math.sin((i / pts) * Math.PI * 6) * h * 0.12 * c + jit(i, 7) * h * 0.85 * c * c;
    parts.push(`L${r1(x)} ${r1(y)}`);
  }
  return parts.join(' ');
}

export interface MonitorProps {
  health: number;
  corruption: number;
  /** `health.pace`: 1 means spending in step with the days passed. */
  pace: number;
  utilization: number;
  stage: Stage;
  mood: string;
}

/** Pause the trace while the tab is hidden. */
function useHiddenPause(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof document === 'undefined') return;
    const sync = () => el.classList.toggle('paused', document.hidden);
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, [ref]);
}

export function VitalsMonitor({ health, corruption, pace, utilization, stage, mood }: MonitorProps) {
  const ref = useRef<HTMLElement>(null);
  useHiddenPause(ref);
  const h = Math.round(health);
  const c = Math.round(corruption);
  const pacePct = Math.round(pace * 100);
  const used = Math.round(utilization * 100);
  const ht = healthTone(h);
  const ct = corruptionTone(c);
  const pt = paceTone(pace);
  const bt = budgetTone(utilization);
  const st = stabilityOf(h, c);
  const W = 240;
  const pulse = `${pulseSegment(pace, c, W, 60, 0)} ${pulseSegment(pace, c, W, 60, W).replace(/^M[^L]+/, '')}`;
  const corr = `${corruptionSegment(c, W, 30, 0)} ${corruptionSegment(c, W, 30, W).replace(/^M[^L]+/, '')}`;
  const beats = beatsFor(pace);
  return (
    <section ref={ref} className={`monitor st-${st}`} aria-labelledby="mon-k">
      <header className="mon-head">
        <h3 id="mon-k">Creature monitor</h3>
        <p className="mon-state">
          <span className={`stage-word-${stage}`}>{STAGE_LABEL[stage]}</span>
          <span aria-hidden> · </span>
          <span>Mood: {mood.toLowerCase()}</span>
        </p>
      </header>
      <div className="mon-screen" aria-hidden="true">
        <div className={`mon-trace pulse t-${ht}`}>
          <span className="mon-tl">Pulse</span>
          <div className="mon-strip">
            <svg viewBox={`0 0 ${W * 2} 60`} preserveAspectRatio="none" focusable="false">
              <path d={pulse} />
            </svg>
          </div>
        </div>
        <div className={`mon-trace corr t-${ct}`}>
          <span className="mon-tl">Corruption</span>
          <div className="mon-strip">
            <svg viewBox={`0 0 ${W * 2} 30`} preserveAspectRatio="none" focusable="false">
              <path d={corr} />
            </svg>
          </div>
        </div>
        <span className={`mon-stab t-${st}`}>{STABILITY[st]}</span>
      </div>
      <p className="sr-only">
        Pulse trace with {beats} beats per sweep, set by the spend pace, {c >= 60 ? 'irregular' : c >= 35 ? 'a little uneven' : 'steady'} from corruption. Stability: {STABILITY[st]}.
      </p>
      <dl className="mon-read">
        <div className={`t-${ht}`}>
          <dt>Health</dt>
          <dd className="num">
            {h}
            <small>/100</small>
          </dd>
        </div>
        <div className={`t-${ct}`}>
          <dt>Corruption</dt>
          <dd className="num">
            {c}
            <small>/100</small>
          </dd>
        </div>
        <div className={`pace t-${pt}`}>
          <dt>Pace</dt>
          <dd className="num">{pacePct}%</dd>
        </div>
        <div className={`t-${bt}`}>
          <dt>Budget</dt>
          <dd className="num">{used}%</dd>
        </div>
      </dl>
    </section>
  );
}
