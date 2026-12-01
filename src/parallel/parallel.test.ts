import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { assignIds, defaultCategoryConfig, demoTransactions, detectRecurring, monthPeriod, summarize } from '../finance';
import { defaultScenarios, HYPOTHETICAL_LABEL, whatIf } from './index';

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
