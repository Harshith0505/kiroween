import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { financialHealth, monthPeriod, summarize, detectRecurring, lateNightCount, filterByPeriod } from './analysis';
import { categorize, defaultCategoryConfig, setMerchantCategory } from './categorize';
import { assignIds, mergeImport } from './dedupe';
import { demoTransactions } from './demoData';
import { parseAmountToCents, parseDate } from './parse';
import type { Budget, Transaction } from './types';

const config = defaultCategoryConfig();
const period = { start: '2025-01-01', end: '2025-01-31' };
const budget: Budget = { monthlyCents: 100000 };
const cats = ['coffee', 'delivery', 'shopping', 'groceries', 'rent', 'transfer', 'income', 'refund', 'other'];

const draft = fc.record({
  date: fc.integer({ min: 1, max: 31 }).map((d) => `2025-01-${String(d).padStart(2, '0')}`),
  time: fc.option(fc.constantFrom('08:00', '23:30', '02:10'), { nil: undefined }),
  description: fc.constantFrom('Cafe A', 'Shop B', 'Snackdash', 'Rent X'),
  amountCents: fc.integer({ min: -200000, max: 200000 }).filter((n) => n !== 0),
  category: fc.constantFrom(...cats),
});
const txList = fc.array(draft, { maxLength: 40 }).map(assignIds);

describe('properties', () => {
  it('health is bounded 0-100 and corruption complements it', () => {
    fc.assert(
      fc.property(txList, fc.integer({ min: 1, max: 1000000 }), (txs, b) => {
        const r = financialHealth(txs, config, { monthlyCents: b }, period);
        expect(r.health).toBeGreaterThanOrEqual(0);
        expect(r.health).toBeLessThanOrEqual(100);
        expect(r.corruption).toBe(100 - r.health);
      }),
    );
  });

  it('same transactions in any order give the same totals', () => {
    fc.assert(
      fc.property(txList, (txs) => {
        const a = summarize(txs, config, period);
        const b = summarize([...txs].reverse(), config, period);
        expect(b).toEqual(a);
      }),
    );
  });

  it('more discretionary spend never improves health', () => {
    fc.assert(
      fc.property(txList, fc.integer({ min: 1, max: 100000 }), fc.constantFrom('coffee', 'delivery', 'shopping'), (txs, extra, cat) => {
        const before = financialHealth(txs, config, budget, period);
        const more = assignIds([
          ...txs,
          { date: '2025-01-15', description: 'Extra spend', amountCents: -extra, category: cat },
        ]);
        const after = financialHealth(more, config, budget, period);
        expect(after.health).toBeLessThanOrEqual(before.health);
      }),
    );
  });

  it('refunds never increase net spend', () => {
    fc.assert(
      fc.property(txList, fc.integer({ min: 1, max: 100000 }), (txs, amt) => {
        const before = summarize(txs, config, period).netSpendCents;
        const withRefund = assignIds([...txs, { date: '2025-01-30', description: 'Cafe A refund', amountCents: amt, category: 'refund' }]);
        expect(summarize(withRefund, config, period).netSpendCents).toBeLessThanOrEqual(before);
      }),
    );
  });

  it('importing the same data twice is idempotent', () => {
    fc.assert(
      fc.property(txList, (txs) => {
        const once = mergeImport([], txs);
        const twice = mergeImport(once.merged, txs);
        expect(twice.merged).toEqual(once.merged);
        expect(twice.added).toBe(0);
        expect(once.merged.length).toBe(txs.length);
      }),
    );
  });
});

describe('parsing', () => {
  it('parses amounts without floats', () => {
    expect(parseAmountToCents('$1,234.56')).toBe(123456);
    expect(parseAmountToCents('-12.50')).toBe(-1250);
    expect(parseAmountToCents('(12.50)')).toBe(-1250);
    expect(parseAmountToCents('12,50')).toBe(1250);
    expect(parseAmountToCents('1.234,56')).toBe(123456);
    expect(parseAmountToCents('1,234')).toBe(123400);
    expect(parseAmountToCents('0.1')).toBe(10);
    expect(parseAmountToCents('19.99')).toBe(1999);
    expect(parseAmountToCents('abc')).toBeNull();
    expect(parseAmountToCents('')).toBeNull();
  });
  it('parses common date formats', () => {
    expect(parseDate('2025-03-04')?.date).toBe('2025-03-04');
    expect(parseDate('2025-03-04T23:15:00')).toEqual({ date: '2025-03-04', time: '23:15' });
    expect(parseDate('03/04/2025')?.date).toBe('2025-03-04');
    expect(parseDate('03/04/2025', true)?.date).toBe('2025-04-03');
    expect(parseDate('25/12/2025')?.date).toBe('2025-12-25');
    expect(parseDate('Mar 4, 2025')?.date).toBe('2025-03-04');
    expect(parseDate('4 March 2025')?.date).toBe('2025-03-04');
    expect(parseDate('2025-02-30')).toBeNull();
  });
});

describe('engine', () => {
  const demo = demoTransactions();
  it('keeps identical same-day rows within one import', () => {
    const rows = demo.filter((t) => t.date === '2025-03-30' && t.description === 'Cafe Cobweb latte');
    expect(rows).toHaveLength(2);
    expect(new Set(rows.map((r) => r.id)).size).toBe(2);
  });
  it('excludes transfers and card repayments', () => {
    const s = summarize(demo, config, monthPeriod('2025-01-15'));
    expect(s.excludedCount).toBe(2);
    expect(s.byCategory['transfer']).toBeUndefined();
  });
  it('nets refunds against the original category', () => {
    const feb = monthPeriod('2025-02-10');
    const withRefund = summarize(demo, config, feb).byCategory['shopping'];
    const without = summarize(demo.filter((t) => t.category !== 'refund'), config, feb).byCategory['shopping'];
    expect(withRefund).toBe(without - 10499);
  });
  it('filters by budget period', () => {
    expect(filterByPeriod(demo, monthPeriod('2025-02-01')).every((t) => t.date.startsWith('2025-02'))).toBe(true);
  });
  it('categorizes with editable overrides', () => {
    expect(categorize('Cafe Moth latte', config)).toBe('coffee');
    expect(categorize('Cafe Moth refund', config)).toBe('refund');
    const edited = setMerchantCategory(config, 'Cafe Moth latte', 'dining');
    expect(categorize('Cafe Moth latte', edited)).toBe('dining');
  });
  it('detects subscriptions and late night spending', () => {
    const rec = detectRecurring(demo).map((r) => r.merchant);
    expect(rec).toEqual(expect.arrayContaining(['streamly subscription', 'gymzone subscription']));
    expect(lateNightCount(demo, config)).toBeGreaterThan(0);
  });
  it('does not corrupt at month end when pace is fine', () => {
    const jan = monthPeriod('2025-01-31');
    const r = financialHealth(demo, config, { monthlyCents: 1000000 }, jan, '2025-01-31');
    expect(r.health).toBe(100);
    expect(financialHealth(demo, config, { monthlyCents: 20000 }, jan, '2025-01-31').corruption).toBeGreaterThan(0);
  });
});

export type { Transaction };

describe('refund target tie-break', () => {
  it('picks the same category regardless of input order', () => {
    const base = { date: '2025-01-18', description: 'Shop B', amountCents: -1 };
    const a = { ...base, category: 'coffee', id: 'a' };
    const b = { ...base, category: 'shopping', id: 'b' };
    const r = { ...base, amountCents: 1, category: 'refund', id: 'r' };
    expect(summarize([a, b, r], config, period)).toEqual(summarize([r, b, a], config, period));
  });
});

describe('amount grouping and currency markers', () => {
  it('rejects malformed grouping', () => {
    for (const s of ['1.2.3', '1,2,3', '1,23,4', '1234,567', '1.234,56.7', '1,2345,678']) expect(parseAmountToCents(s), s).toBeNull();
  });
  it('still accepts valid grouping', () => {
    expect(parseAmountToCents('1,234,567.89')).toBe(123456789);
    expect(parseAmountToCents('1.234.567,89')).toBe(123456789);
    expect(parseAmountToCents('1,00,000.00')).toBe(10000000);
    expect(parseAmountToCents('1,234')).toBe(123400);
  });
  it('rejects a currency marker at both ends', () => {
    expect(parseAmountToCents('$ 5 USD')).toBeNull();
    expect(parseAmountToCents('$5')).toBe(500);
    expect(parseAmountToCents('5 USD')).toBe(500);
  });
});
