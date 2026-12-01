import { describe, expect, it } from 'vitest';
import { STAGES } from '../pet';
import { MUTATION_REGISTRY } from '../mutation';
import { PART_RECTS } from './sprites';
import { dayPhase, idleOffset, idleVariant } from './painter';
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
  it('every mutation layer has a sprite or eye drawing and a click rect', () => {
    for (const def of MUTATION_REGISTRY) {
      for (const id of def.layers) {
        expect(PART_RECTS[id], id).toBeDefined();
        if (!id.startsWith('eyes.')) expect(LAYERS[id], id).toBeDefined();
      }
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

describe('day and night room', () => {
  it('maps hours to phases and wraps out of range input', () => {
    expect(dayPhase(12)).toBe('day');
    expect(dayPhase(7)).toBe('day');
    expect(dayPhase(18)).toBe('dusk');
    expect(dayPhase(6)).toBe('dusk');
    expect(dayPhase(23)).toBe('night');
    expect(dayPhase(3)).toBe('night');
    expect(dayPhase(24 + 12)).toBe('day');
    expect(dayPhase(-1)).toBe('night');
    const seen = new Set(Array.from({ length: 24 }, (_, h) => dayPhase(h)));
    expect(seen).toEqual(new Set(['day', 'dusk', 'night']));
  });
});

describe('idle animation variants', () => {
  it('is deterministic, uses every variant, and moves at most one cell', () => {
    const seen = new Set<string>();
    for (let ms = 0; ms < 60000; ms += 50) {
      expect(idleVariant(ms)).toBe(idleVariant(ms));
      seen.add(idleVariant(ms));
      const { dx, dy } = idleOffset(ms);
      expect(Math.abs(dx)).toBeLessThanOrEqual(1);
      expect(Math.abs(dy)).toBeLessThanOrEqual(1);
    }
    expect(seen).toEqual(new Set(['none', 'hop', 'sway', 'shiver']));
  });
  it('rests most of the time', () => {
    let still = 0;
    for (let ms = 0; ms < 18000; ms += 50) if (idleVariant(ms) === 'none') still++;
    expect(still / 360).toBeGreaterThan(0.6);
  });
});
