import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { assignIds, defaultCategoryConfig, demoTransactions, upsertCategory } from '../finance';
import type { Transaction } from '../finance';
import { buildContext, detectMutations } from './index';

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
});
