// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { beatsFor, corruptionSegment, healthTone, pulseSegment, stabilityOf, VitalsMonitor } from './Monitor';

afterEach(cleanup);

describe('creature monitor (display only, from existing values)', () => {
  it('beats faster with a faster spend pace, within 2 to 8 per sweep', () => {
    expect(beatsFor(0)).toBe(2);
    expect(beatsFor(1)).toBe(4);
    expect(beatsFor(1.6)).toBe(5);
    expect(beatsFor(9)).toBe(8);
    expect(beatsFor(Number.NaN)).toBe(2);
    for (let p = 0; p < 4; p += 0.1) expect(beatsFor(p + 0.1)).toBeGreaterThanOrEqual(beatsFor(p));
  });

  it('draws seamless segments (start and end on the baseline) and the same trace every time', () => {
    const a = pulseSegment(1.6, 45, 240, 60);
    expect(a).toBe(pulseSegment(1.6, 45, 240, 60));
    expect(a.startsWith('M0 30')).toBe(true);
    expect(a.endsWith('L240 30')).toBe(true);
    const c = corruptionSegment(80, 240, 30);
    expect(c.startsWith('M0 15')).toBe(true);
    expect(c.endsWith('L240 15')).toBe(true);
    // A clean creature has a flat corruption line; a corrupted one does not.
    const ys = (d: string) => [...d.matchAll(/L[\d.]+ ([\d.-]+)/g)].map((m) => Number(m[1]));
    expect(new Set(ys(corruptionSegment(0))).size).toBe(1);
    expect(new Set(ys(corruptionSegment(80))).size).toBeGreaterThan(5);
  });

  it('colours by state and calls the worse of health and corruption the stability', () => {
    expect(healthTone(80)).toBe('ok');
    expect(healthTone(50)).toBe('warn');
    expect(healthTone(20)).toBe('bad');
    expect(stabilityOf(80, 10)).toBe('ok');
    expect(stabilityOf(80, 70)).toBe('bad');
    expect(stabilityOf(55, 45)).toBe('warn');
  });

  it('keeps the numbers and labels readable, with the traces hidden from assistive tech', () => {
    const { container } = render(<VitalsMonitor health={55} corruption={45} pace={1.64} utilization={1.59} stage="possession" mood="Restless" />);
    const read = container.querySelector('dl.mon-read')!.textContent!;
    for (const t of ['Health', '55/100', 'Corruption', '45/100', 'Pace', '164%', 'Budget', '159%']) expect(read).toContain(t);
    expect(container.querySelector('.mon-screen')?.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelector('.monitor')?.className).toContain('st-warn');
    expect(container.textContent).toContain('Possessed');
    expect(container.textContent).toContain('Mood: restless');
    expect(container.querySelector('.sr-only')?.textContent).toContain('Stability: Unsteady');
  });
});
