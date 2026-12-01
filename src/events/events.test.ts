import { describe, expect, it } from 'vitest';
import { defaultCategoryConfig, demoTransactions } from '../finance';
import { buildContext } from '../mutation';
import { eventChance, rollEvents } from './index';
import type { EventKind } from './index';

const ctx = buildContext(demoTransactions(), defaultCategoryConfig(), { monthlyCents: 60000 }, '2025-03-31');
const count = (intensity: 0 | 1 | 2 | 3, stage: 'ghost' | 'possession', lastFired = {}) => {
  let n = 0;
  for (let i = 0; i < 200; i++) n += rollEvents({ ctx, stage, intensity, now: 1e12, lastFired, seed: i }).length;
  return n;
};

describe('events', () => {
  it('frequency scales with intensity and zero disables', () => {
    expect(count(0, 'possession')).toBe(0);
    expect(count(1, 'possession')).toBeLessThan(count(3, 'possession'));
    expect(eventChance('intervention', 3)).toBeGreaterThan(eventChance('intervention', 1));
  });

  it('is deterministic', () => {
    const run = () => rollEvents({ ctx, stage: 'possession', intensity: 3, now: 1, lastFired: {}, seed: 7 });
    expect(run()).toEqual(run());
  });

  it('gates dramatic events by stage and respects cooldowns', () => {
    const kinds = new Set<EventKind>();
    for (let i = 0; i < 100; i++) rollEvents({ ctx, stage: 'ghost', intensity: 3, now: 1e12, lastFired: {}, seed: i }).forEach((e) => kinds.add(e.kind));
    expect(kinds.has('fake-system-error')).toBe(false);
    expect(kinds.has('escape-attempt')).toBe(false);
    const all: Partial<Record<EventKind, number>> = {
      'forgotten-subscription': 1e12, 'midnight-visitor': 1e12, 'receipt-poltergeist': 1e12, 'escape-attempt': 1e12, 'fake-system-error': 1e12, intervention: 1e12,
    };
    expect(count(3, 'possession', all)).toBe(0);
  });

  it('fake system error is clearly fictional and uses the spec text', () => {
    for (let i = 0; i < 100; i++) {
      const e = rollEvents({ ctx, stage: 'possession', intensity: 3, now: 1, lastFired: {}, seed: i }).find((x) => x.kind === 'fake-system-error');
      if (e) {
        expect(e.fictional).toBe(true);
        expect(e.text).toContain('ERROR 666: WALLET INTEGRITY COMPROMISED.');
        expect(e.text).toContain('fictional');
        return;
      }
    }
    throw new Error('no fake error rolled');
  });
});
