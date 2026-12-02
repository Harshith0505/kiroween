import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { assignIds, defaultCategoryConfig, demoTransactions, detectRecurring, monthPeriod, summarize } from '../finance';
import { defaultScenarios, HYPOTHETICAL_LABEL, whatIf, whatIfMany } from './index';

const config = defaultCategoryConfig();
const budget = { monthlyCents: 60000 };
const period = monthPeriod('2025-03-31');
const demo = demoTransactions();

describe('parallel universe', () => {
  it('never alters the actual transactions or totals', () => {
    const before = JSON.stringify(demo);
    const totals = JSON.stringify(summarize(demo, config, period));
    for (const s of defaultScenarios(demo, config, detectRecurring(demo))) whatIf(demo, config, budget, '2025-03-31', period, s);
    expect(JSON.stringify(demo)).toBe(before);
    expect(JSON.stringify(summarize(demo, config, period))).toBe(totals);
  });

  it('skipping coffee saves money, is labeled hypothetical, and drops the coffee mutation', () => {
    const r = whatIf(demo, config, budget, '2025-03-31', period, { id: 'skip-coffee', label: 'Skip coffee', category: 'coffee', fraction: 1 });
    expect(r.hypothetical).toBe(true);
    expect(r.label).toBe(HYPOTHETICAL_LABEL);
    expect(r.removedCents).toBeGreaterThan(0);
    expect(r.annualCents).toBeGreaterThan(r.monthlyCents);
    expect(r.monthlyCents).toBeGreaterThan(r.weeklyCents);
    expect(r.hypotheticalMutations.map((m) => m.id)).not.toContain('caffeine-eyes');
  });

  it('is deterministic and derives scenarios from the data', () => {
    const s = defaultScenarios(demo, config, detectRecurring(demo));
    expect(s.length).toBeGreaterThanOrEqual(4);
    expect(whatIf(demo, config, budget, '2025-03-31', period, s[0])).toEqual(whatIf(demo, config, budget, '2025-03-31', period, s[0]));
  });

  it('property: any scenario leaves input untouched and never raises spend', () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ date: fc.constant('2025-03-05'), description: fc.constantFrom('Cafe A', 'Shop B'), amountCents: fc.integer({ min: -9000, max: -50 }), category: fc.constantFrom('coffee', 'shopping') }), { maxLength: 30 }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (rows, fraction) => {
          const txs = assignIds(rows);
          const copy = JSON.stringify(txs);
          const r = whatIf(txs, config, budget, '2025-03-31', period, { id: 's', label: 's', category: 'coffee', fraction });
          expect(JSON.stringify(txs)).toBe(copy);
          expect(summarize(r.transactions, config, period).netSpendCents).toBeLessThanOrEqual(summarize(txs, config, period).netSpendCents);
          expect(r.removedCents).toBeGreaterThanOrEqual(0);
        },
      ),
    );
  });
});

describe('parallel universe refunds and aggregation', () => {
  const p = monthPeriod('2025-03-31');
  const mk = (id: string, date: string, amountCents: number, category: string, description = 'Shop B', time = '12:00') => ({ id, date, time, description, amountCents, category });
  const run = (txs: ReturnType<typeof mk>[], fraction = 1, category = 'shopping') => whatIf(txs, config, budget, '2025-03-31', p, { id: 's', label: 's', category, fraction });

  it('a $30 purchase with a $30 refund removed saves $0', () => {
    const r = run([mk('p', '2025-03-05', -3000, 'shopping'), mk('r', '2025-03-06', 3000, 'refund')]);
    expect(r.removedCents).toBe(0);
    expect(r.monthlyCents).toBe(0);
    expect(r.annualCents).toBe(0);
  });
  it('a partial refund leaves only the unrefunded part as savings', () => {
    expect(run([mk('p', '2025-03-05', -3000, 'shopping'), mk('r', '2025-03-06', 1000, 'refund')]).removedCents).toBe(2000);
  });
  it('an unrefunded purchase saves its full amount', () => {
    expect(run([mk('p', '2025-03-05', -3000, 'shopping')]).removedCents).toBe(3000);
  });
  it('a refund in a later period does not reduce this period savings', () => {
    expect(run([mk('p', '2025-03-30', -3000, 'shopping'), mk('r', '2025-04-02', 3000, 'refund')]).removedCents).toBe(3000);
  });
  it('a refund of an earlier-period purchase does not create savings', () => {
    expect(run([mk('p', '2025-02-27', -3000, 'shopping'), mk('r', '2025-03-02', 3000, 'refund')]).removedCents).toBe(0);
  });
  it('keeps refund attribution after the purchase is reduced', () => {
    const r = run([mk('p', '2025-03-05', -3000, 'shopping'), mk('r', '2025-03-06', 3000, 'refund')]);
    expect(summarize(r.transactions, config, p).byCategory['other'] ?? 0).toBe(0);
  });
  it('overlapping sliders multiply once and aggregate before rounding', () => {
    const txs = [mk('a', '2025-03-05', -1001, 'coffee', 'Cafe A')];
    const many = whatIfMany(txs, config, budget, '2025-03-31', p, [
      { id: '1', label: '1', category: 'coffee', fraction: 0.5 },
      { id: '2', label: '2', category: null, merchants: ['cafe a'], fraction: 0.5 },
    ]);
    expect(many.transactions[0].amountCents).toBe(-250);
    expect(many.removedCents).toBe(751);
    expect(many.removedCents).toBeLessThanOrEqual(1001);
  });
  it('never mutates the ledger, including with refunds', () => {
    const txs = [mk('p', '2025-03-05', -3000, 'shopping'), mk('r', '2025-03-06', 3000, 'refund')];
    const before = JSON.stringify(txs);
    run(txs);
    expect(JSON.stringify(txs)).toBe(before);
    expect(txs[0]).not.toHaveProperty('originalAmountCents');
  });
  it('property: savings never exceed gross spend or go negative', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 20000 }), fc.integer({ min: 0, max: 20000 }), fc.double({ min: 0, max: 1, noNaN: true }), (spend, refund, f) => {
        const r = run([mk('p', '2025-03-05', -spend, 'shopping'), mk('r', '2025-03-06', refund, 'refund')], f);
        return r.removedCents >= 0 && r.removedCents <= spend;
      }),
    );
  });
});
