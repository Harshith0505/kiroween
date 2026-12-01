import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { assignIds, defaultCategoryConfig, demoTransactions, upsertCategory } from '../finance';
import type { Transaction } from '../finance';
import { buildContext, detectMutations } from './index';
import { isWeekend } from './context';

const config = defaultCategoryConfig();
const budget = { monthlyCents: 60000 };
const demo = demoTransactions();

const draft = fc.record({
  date: fc.integer({ min: 1, max: 28 }).map((d) => `2025-03-${String(d).padStart(2, '0')}`),
  time: fc.option(fc.constantFrom('08:00', '23:30', '02:10'), { nil: undefined }),
  description: fc.constantFrom('Cafe A latte', 'Shop B', 'Snackdash', 'Streamly subscription'),
  amountCents: fc.integer({ min: -30000, max: -100 }),
  category: fc.constantFrom('coffee', 'shopping', 'delivery', 'subscriptions', 'other'),
});

describe('mutation engine', () => {
  it('detects the demo habits with evidence and recovery actions', () => {
    const ms = detectMutations(buildContext(demo, config, budget, '2025-03-31'));
    const ids = ms.map((m) => m.id);
    expect(ids).toContain('caffeine-eyes');
    expect(ids).toContain('subscription-tentacles');
    for (const m of ms) {
      expect(m.layers.length).toBeGreaterThan(0);
      expect(m.animations.length).toBeGreaterThan(0);
      expect(m.evidence.summary.length).toBeGreaterThan(0);
      expect(m.recovery.id).toBeTruthy();
      expect([1, 2, 3]).toContain(m.severity);
    }
  });

  it('is deterministic and coexisting', () => {
    fc.assert(
      fc.property(fc.array(draft, { maxLength: 60 }), (rows) => {
        const txs = assignIds(rows);
        const a = detectMutations(buildContext(txs, config, budget, '2025-03-31'));
        const b = detectMutations(buildContext([...txs].reverse(), config, budget, '2025-03-31'));
        expect(a.map((m) => m.id + m.severity)).toEqual(b.map((m) => m.id + m.severity));
        expect(new Set(a.map((m) => m.id)).size).toBe(a.length);
      }),
    );
  });

  it('nocturnal wings need reliable timestamps', () => {
    const late: Transaction[] = assignIds(
      Array.from({ length: 6 }, (_, i) => ({ date: `2025-03-${String(i + 1).padStart(2, '0')}`, time: '23:45', description: 'Shop B', amountCents: -2000, category: 'shopping' })),
    );
    expect(detectMutations(buildContext(late, config, budget, '2025-03-31')).map((m) => m.id)).toContain('nocturnal-wings');
    const noTimes = late.map((t) => ({ ...t, time: undefined }));
    expect(detectMutations(buildContext(noTimes, config, budget, '2025-03-31')).map((m) => m.id)).not.toContain('nocturnal-wings');
  });

  it('never mutates over essential categories', () => {
    const coffee = assignIds(Array.from({ length: 12 }, (_, i) => ({ date: `2025-03-${String(i + 1).padStart(2, '0')}`, description: 'Cafe A latte', amountCents: -500, category: 'coffee' })));
    const essentialCfg = upsertCategory(config, { id: 'coffee', name: 'Coffee', essential: true, keywords: ['coffee'] });
    expect(detectMutations(buildContext(coffee, config, budget, '2025-03-31')).map((m) => m.id)).toContain('caffeine-eyes');
    expect(detectMutations(buildContext(coffee, essentialCfg, budget, '2025-03-31')).map((m) => m.id)).not.toContain('caffeine-eyes');
  });

  it('shows healthy mutations for a calm budget', () => {
    const calm = assignIds([{ date: '2025-03-02', description: 'Cafe A latte', amountCents: -500, category: 'coffee' }]);
    const ids = detectMutations(buildContext(calm, config, budget, '2025-03-31')).map((m) => m.id);
    expect(ids).toContain('healthy-halo');
    expect(ids).toContain('healthy-treasure');
  });

  describe('expansion mutations', () => {
    const day = (n: number) => `2025-03-${String(n).padStart(2, '0')}`;
    const ids = (txs: Transaction[]) => detectMutations(buildContext(txs, config, budget, '2025-03-31')).map((m) => m.id);
    const mk = (days: number[], description: string, amountCents: number, category: string) => assignIds(days.map((d) => ({ date: day(d), description, amountCents, category })));

    it('knows weekends in UTC', () => {
      expect(isWeekend('2025-03-01')).toBe(true);
      expect(isWeekend('2025-03-02')).toBe(true);
      expect(isWeekend('2025-03-03')).toBe(false);
    });

    it('Impulse Imp needs many small purchases and cites the count and total', () => {
      const small = mk([1, 2, 3, 4, 5, 6, 7, 8], 'Gadget Mart gum', -300, 'shopping');
      const m = detectMutations(buildContext(small, config, budget, '2025-03-31')).find((x) => x.id === 'impulse-imp');
      expect(m?.severity).toBe(1);
      expect(m?.evidence.summary).toContain('8 small purchases under $10.00 totaling $24.00');
      expect(ids(mk([1, 2, 3, 4, 5, 6, 7, 8], 'Gadget Mart lamp', -3000, 'shopping'))).not.toContain('impulse-imp');
    });

    it('Weekend Wraith needs a weekend majority', () => {
      const weekend = mk([1, 2, 8, 9, 15, 16], 'Shop B', -2000, 'shopping');
      const m = detectMutations(buildContext(weekend, config, budget, '2025-03-31')).find((x) => x.id === 'weekend-wraith');
      expect(m?.evidence.summary).toContain('6 weekend purchases totaling $120.00, 100% of discretionary purchases');
      const mixed = [...weekend, ...mk([3, 4, 5, 6, 7, 10, 11, 12], 'Shop B', -2000, 'shopping')].map((t, i) => ({ ...t, id: `${t.id}-${i}` }));
      expect(ids(mixed)).not.toContain('weekend-wraith');
    });

    it('Gaming Gremlin and Restaurant Revenant use their own categories', () => {
      expect(ids(mk([1, 2, 3], 'Pixel Arcade', -1500, 'entertainment'))).toContain('gaming-gremlin');
      expect(ids(mk([1, 2], 'Pixel Arcade', -1500, 'entertainment'))).not.toContain('gaming-gremlin');
      expect(ids(mk([1, 2, 3], 'Bistro Nine', -2500, 'dining'))).toContain('restaurant-revenant');
      expect(ids(mk([1, 2], 'Bistro Nine', -2500, 'dining'))).not.toContain('restaurant-revenant');
    });

    it('never roasts essential categories even with many purchases', () => {
      const cfg = upsertCategory(upsertCategory(config, { id: 'dining', name: 'Dining out', essential: true, keywords: [] }), { id: 'entertainment', name: 'Entertainment', essential: true, keywords: [] });
      const txs = [...mk([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 'Bistro Nine', -500, 'dining'), ...mk([11, 12, 13, 14], 'Pixel Arcade', -500, 'entertainment')].map((t, i) => ({ ...t, id: `${t.id}-${i}` }));
      const found = detectMutations(buildContext(txs, cfg, budget, '2025-03-31')).map((m) => m.id);
      for (const id of ['restaurant-revenant', 'gaming-gremlin', 'impulse-imp', 'weekend-wraith']) expect(found).not.toContain(id);
    });

    it('is deterministic and order independent for the new mutations', () => {
      const cat = fc.constantFrom('entertainment', 'dining', 'shopping', 'other');
      const row = fc.record({ date: fc.integer({ min: 1, max: 28 }).map(day), description: fc.constantFrom('Pixel Arcade', 'Bistro Nine', 'Shop B'), amountCents: fc.integer({ min: -3000, max: -100 }), category: cat });
      const fresh = ['impulse-imp', 'weekend-wraith', 'gaming-gremlin', 'restaurant-revenant'];
      fc.assert(
        fc.property(fc.array(row, { maxLength: 60 }), (rows) => {
          const txs = assignIds(rows);
          const a = detectMutations(buildContext(txs, config, budget, '2025-03-31')).filter((m) => fresh.includes(m.id));
          const b = detectMutations(buildContext([...txs].reverse(), config, budget, '2025-03-31')).filter((m) => fresh.includes(m.id));
          expect(a.map((m) => `${m.id}${m.severity}${m.evidence.summary}`)).toEqual(b.map((m) => `${m.id}${m.severity}${m.evidence.summary}`));
          for (const m of a) expect(m.evidence.count).toBeGreaterThan(0);
        }),
      );
    });
  });
});
