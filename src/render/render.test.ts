import { describe, expect, it } from 'vitest';
import { STAGES } from '../pet';
import { BODIES, LAYERS, defaultSprite, hitTest, onBody, paletteFor } from './index';
import { holdProgress, isOpenPalm } from '../interaction/gesture';

describe('sprites', () => {
  it('has a body for every stage that fits the grid', () => {
    for (const s of STAGES) {
      expect(BODIES[s].length).toBeGreaterThan(10);
      for (const row of BODIES[s]) expect(row.length + 2).toBeLessThanOrEqual(20);
    }
  });
  it('layers fit the grid', () => {
    for (const l of Object.values(LAYERS)) {
      expect(l.y + l.rows.length).toBeLessThanOrEqual(22);
      for (const r of l.rows) expect(l.x + r.length).toBeLessThanOrEqual(20);
    }
  });
  it('possession palette is crimson', () => {
    expect(paletteFor('moon', 'possession').b).toBe('#7a1020');
  });
});

describe('hit testing', () => {
  it('finds the mutation part under the pointer and null elsewhere', () => {
    const st = { ...defaultSprite(), layers: ['head.horns', 'body.tentacles'] };
    expect(hitTest(st, 3, 0, 0, 5 * 3, 1 * 3)).toBe('head.horns');
    expect(hitTest(st, 3, 0, 0, 10 * 3, 18 * 3)).toBe('body.tentacles');
    expect(hitTest(st, 3, 0, 0, 10 * 3, 10 * 3)).toBeNull();
    expect(onBody(3, 0, 0, 10 * 3, 10 * 3)).toBe(true);
    expect(onBody(3, 0, 0, 0, 0)).toBe(false);
  });
});

describe('open palm', () => {
  const hand = (up: boolean) =>
    Array.from({ length: 21 }, (_, i) => ({ x: i === 4 ? 0.3 : 0.5, y: [8, 12, 16, 20].includes(i) ? (up ? 0.2 : 0.6) : [6, 10, 14, 18].includes(i) ? 0.4 : 0.5 })).map((p, i) => (i === 2 ? { x: 0.5, y: 0.5 } : p));
  it('detects an open hand and rejects a fist', () => {
    expect(isOpenPalm(hand(true))).toBe(true);
    expect(isOpenPalm(hand(false))).toBe(false);
    expect(isOpenPalm([])).toBe(false);
  });
  it('progress fills while open and resets when closed', () => {
    expect(holdProgress(0.5, true, 500, 2000)).toBeCloseTo(0.75);
    expect(holdProgress(0.5, false, 500, 2000)).toBe(0);
    expect(holdProgress(0.9, true, 5000, 2000)).toBe(1);
  });
});
