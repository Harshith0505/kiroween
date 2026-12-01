import { describe, expect, it } from 'vitest';
import { assignIds, defaultCategoryConfig, demoTransactions } from '../finance';
import { buildContext } from '../mutation';
import { EVENT_COOLDOWN_MS, eventChance, rollEvents } from './index';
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
      'ledger-seance': 1e12, 'budget-ghost-knock': 1e12, 'mirror-self': 1e12,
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

  describe('haunting events', () => {
    const cfg = defaultCategoryConfig();
    const rows = [
      ...Array.from({ length: 4 }, (_, i) => ({ date: `2025-02-${String(i + 3).padStart(2, '0')}`, description: 'Cafe A latte', amountCents: -600, category: 'coffee' })),
      ...Array.from({ length: 8 }, (_, i) => ({ date: `2025-03-${String(i + 1).padStart(2, '0')}`, description: 'Shop B gadget', amountCents: -4000, category: 'shopping' })),
    ];
    const txs = assignIds(rows);
    const c = buildContext(txs, cfg, { monthlyCents: 40000 }, '2025-03-31');
    const NEW: EventKind[] = ['ledger-seance', 'budget-ghost-knock', 'mirror-self'];
    const fire = (over: Partial<Parameters<typeof rollEvents>[0]> = {}) => {
      const out = new Map<EventKind, string>();
      for (let i = 0; i < 300; i++) for (const e of rollEvents({ ctx: c, stage: 'ghost', intensity: 3, now: 1e12, lastFired: {}, seed: i, allTxs: txs, ...over })) out.set(e.kind, e.text);
      return out;
    };

    it('all three fire with real figures', () => {
      const got = fire();
      for (const k of NEW) expect(got.has(k), k).toBe(true);
      expect(got.get('ledger-seance')).toContain('$24.00');
      expect(got.get('ledger-seance')).toContain('Coffee');
      expect(got.get('budget-ghost-knock')).toContain('80% used');
      expect(got.get('budget-ghost-knock')).toContain('$80.00 left');
      expect(got.get('mirror-self')).toContain('HYPOTHETICAL');
    });

    it('is suppressed at intensity 0 and during cooldown', () => {
      for (let i = 0; i < 50; i++) expect(rollEvents({ ctx: c, stage: 'possession', intensity: 0, now: 1e12, lastFired: {}, seed: i, allTxs: txs })).toEqual([]);
      const recent = Object.fromEntries(NEW.map((k) => [k, 1e12 - EVENT_COOLDOWN_MS[k] + 1000]));
      const got = fire({ lastFired: recent });
      for (const k of NEW) expect(got.has(k), k).toBe(false);
      const after = Object.fromEntries(NEW.map((k) => [k, 1e12 - EVENT_COOLDOWN_MS[k]]));
      for (const k of NEW) expect(fire({ lastFired: after }).has(k), k).toBe(true);
    });

    it('chance scales with intensity and the events stay silent without supporting data', () => {
      for (const k of NEW) expect(eventChance(k, 3)).toBeGreaterThan(eventChance(k, 1));
      const noHistory = fire({ allTxs: undefined });
      expect(noHistory.has('ledger-seance')).toBe(false);
      expect(noHistory.has('mirror-self')).toBe(false);
      const calm = buildContext(assignIds([rows[0]]), cfg, { monthlyCents: 40000 }, '2025-03-31');
      expect(fire({ ctx: calm }).has('budget-ghost-knock')).toBe(false);
    });
  });
});
