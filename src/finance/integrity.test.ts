import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { monthPeriod, refundCategory, summarize } from './analysis';
import { defaultCategoryConfig } from './categorize';
import { importCsv } from './csv';
import { parseAmountToCents } from './parse';
import type { Transaction } from './types';

const config = defaultCategoryConfig();

describe('amount parsing is strict', () => {
  it.each(['1O0.00', '12.5O', 'abc', '1 2 x', '$$5', '12..5', '1.234', '5.00 USD EUR', '--5', '12,50,1x'])('rejects %s', (v) => {
    expect(parseAmountToCents(v)).toBeNull();
  });
  it.each([
    ['$1,234.56', 123456],
    ['-$4.75', -475],
    ['(12.50)', -1250],
    ['12.50-', -1250],
    ['1.234,56', 123456],
    ['1 234,56', 123456],
    ["1'234.50", 123450],
    ['€12,50', 1250],
    ['USD 5.00', 500],
    ['50.00 CR', 5000],
    ['12.50 DR', -1250],
    ['+7', 700],
  ])('keeps supported format %s', (v, c) => {
    expect(parseAmountToCents(v)).toBe(c);
  });
  it('property: well-formed dollars and cents round trip', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 99999999 }), (c) => parseAmountToCents(`${Math.floor(c / 100)}.${String(c % 100).padStart(2, '0')}`) === c));
  });
  it('property: inserting a letter into a number never yields an amount', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 99999 }), fc.constantFrom('O', 'l', 'x', 'S'), (n, ch) => {
        const s = `${n}.00`;
        const i = Math.floor(s.length / 2);
        return parseAmountToCents(s.slice(0, i) + ch + s.slice(i)) === null;
      }),
    );
  });
});

describe('malformed spacing, apostrophes and fractional grouping', () => {
  it.each(['1 2.34', "1'2.34", '1.2 3', '1 23.45', '12 34.56', "1'23'456.00", "1 234'567", '1 234.5 6', '1,234 567', '1 2 3', '1  234', '1 234.567'])('rejects %s', (v) => {
    expect(parseAmountToCents(v)).toBeNull();
  });
  it.each([
    ['1 234.56', 123456],
    ["1'234.56", 123456],
    ['1 234 567,89', 123456789],
    ["1'234'567.00", 123456700],
    ['$ 1 234.50', 123450],
    ['(1 234.50)', -123450],
    ['1 234,5', 123450],
  ])('keeps valid grouping %s', (v, c) => {
    expect(parseAmountToCents(v)).toBe(c);
  });
  it('property: grouping a number into 3-digit groups with a space or apostrophe round trips', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1000, max: 999999999 }), fc.integer({ min: 0, max: 99 }), fc.constantFrom(' ', "'"), (n, c, sep) => {
        const grouped = String(n).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
        return parseAmountToCents(`${grouped}.${String(c).padStart(2, '0')}`) === n * 100 + c;
      }),
    );
  });
  it('property: moving a space or apostrophe to a non-3-digit boundary never yields an amount', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1000, max: 99999999 }), fc.integer({ min: 0, max: 99 }), fc.constantFrom(' ', "'"), fc.integer({ min: 1, max: 7 }), (n, c, sep, at) => {
        const whole = String(n);
        const i = at % whole.length;
        if (i === 0 || whole.length - i === 3) return true;
        return parseAmountToCents(`${whole.slice(0, i)}${sep}${whole.slice(i)}.${String(c).padStart(2, '0')}`) === null;
      }),
    );
  });
  it('property: a space inside the decimals never yields an amount', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 9999 }), fc.integer({ min: 0, max: 9 }), fc.integer({ min: 0, max: 9 }), (n, a, b) => parseAmountToCents(`${n}.${a} ${b}`) === null));
  });
});

describe('csv integrity', () => {
  it('shows a row-level error for malformed spacing and keeps valid rows', () => {
    const r = importCsv("Date,Description,Amount\n2025-01-02,Fictional A,1 2.34\n2025-01-03,Fictional B,1'2.34\n2025-01-04,Fictional C,1.2 3\n2025-01-05,Fictional D,-1 234.50\n", config);
    expect(r.transactions.map((t) => t.amountCents)).toEqual([-123450]);
    expect(r.skippedRows).toBe(3);
    expect(r.skipped.map((x) => x.row)).toEqual([1, 2, 3]);
    expect(r.skipped[0].reason).toContain('1 2.34');
    expect(r.skipped[1].reason).toContain("1'2.34");
    expect(r.skipped[2].reason).toContain('1.2 3');
  });
  it('rejects 1O0.00 with a visible reason and keeps the other rows', () => {
    const r = importCsv('Date,Description,Amount\n2025-01-02,Cafe Cobweb,1O0.00\n2025-01-03,Cafe Cobweb,-4.00\n', config);
    expect(r.transactions.map((t) => t.amountCents)).toEqual([-400]);
    expect(r.skippedRows).toBe(1);
    expect(r.skipped[0].row).toBe(1);
    expect(r.skipped[0].reason).toContain('1O0.00');
  });
  it('explains bad dates and empty descriptions', () => {
    const r = importCsv('Date,Description,Amount\nnope,Cafe,-1.00\n2025-01-02,,-1.00\n', config);
    expect(r.transactions).toHaveLength(0);
    expect(r.skipped.map((s) => s.row)).toEqual([1, 2]);
    expect(r.skipped[0].reason).toMatch(/date/);
    expect(r.skipped[1].reason).toMatch(/empty/);
  });
  it('debit and credit columns keep explicit direction', () => {
    const r = importCsv('Date,Description,Debit,Credit\n2025-01-02,Acme Mart,12.50,\n2025-01-03,Acme Mart,,50.00\n2025-01-04,Acme Mart,-3.00,\n', config);
    expect(r.transactions.map((t) => t.amountCents)).toEqual([-1250, 5000, -300]);
  });
  it('positive-spend flag only flips a single signed amount column', () => {
    const dc = importCsv('Date,Description,Debit,Credit\n2025-01-02,Acme Mart,12.50,\n2025-01-03,Acme Mart,,50.00\n', config, { invertSign: true });
    expect(dc.transactions.map((t) => t.amountCents)).toEqual([-1250, 5000]);
    expect(dc.warnings).toHaveLength(1);
    const single = importCsv('Date,Description,Amount\n2025-01-02,Acme Mart,12.50\n', config, { invertSign: true });
    expect(single.transactions[0].amountCents).toBe(-1250);
  });
  it('rejects ambiguous or malformed debit/credit rows', () => {
    const r = importCsv('Date,Description,Debit,Credit\n2025-01-02,A,1.00,2.00\n2025-01-03,B,1O.00,5.00\n2025-01-04,C,,\n', config);
    expect(r.transactions).toHaveLength(0);
    expect(r.skipped).toHaveLength(3);
  });
  it('property: invalid amount rows never produce transactions', () => {
    fc.assert(
      fc.property(fc.constantFrom('1O0.00', 'abc', '12.3.4x', '$$', '--1'), (bad) => {
        const r = importCsv(`Date,Description,Amount\n2025-01-02,Shop,${bad}\n`, config);
        return r.transactions.length === 0 && r.skippedRows === 1;
      }),
    );
  });
});

const tx = (id: string, date: string, time: string | undefined, amountCents: number, category: string, description = 'Shop B'): Transaction => ({ id, date, time, description, amountCents, category });

describe('refund matching', () => {
  const refund = tx('r', '2025-01-10', '10:00', 500, 'refund');
  it('a timestamped refund never matches a later same-day purchase', () => {
    const later = tx('p', '2025-01-10', '14:00', -500, 'coffee');
    const earlier = tx('q', '2025-01-05', undefined, -500, 'shopping');
    expect(refundCategory(refund, [later, earlier])).toBe('shopping');
    expect(refundCategory(refund, [later])).toBe('other');
  });
  it('equal timestamps match deterministically regardless of order', () => {
    const a = tx('a', '2025-01-10', '10:00', -500, 'coffee');
    const b = tx('b', '2025-01-10', '10:00', -500, 'shopping');
    expect(refundCategory(refund, [a, b])).toBe('shopping');
    expect(refundCategory(refund, [b, a])).toBe('shopping');
  });
  it('missing time on either side allows same-day matching', () => {
    expect(refundCategory(tx('r', '2025-01-10', undefined, 500, 'refund'), [tx('p', '2025-01-10', '23:00', -500, 'coffee')])).toBe('coffee');
    expect(refundCategory(refund, [tx('p', '2025-01-10', undefined, -500, 'coffee')])).toBe('coffee');
  });
  it('unmatched refunds reduce other', () => {
    expect(refundCategory(refund, [tx('p', '2025-01-10', '09:00', -500, 'coffee', 'Different Place')])).toBe('other');
  });
  it('property: result does not depend on input order', () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ day: fc.integer({ min: 8, max: 12 }), time: fc.constantFrom(undefined, '09:00', '10:00', '11:00'), cat: fc.constantFrom('coffee', 'shopping', 'other') }), { maxLength: 8 }),
        (rows) => {
          const txs = rows.map((r, i) => tx(`p${i}`, `2025-01-${String(r.day).padStart(2, '0')}`, r.time, -100, r.cat));
          return refundCategory(refund, txs) === refundCategory(refund, [...txs].reverse());
        },
      ),
    );
  });
  it('cross-period refund nets only in its own period', () => {
    const p = tx('p', '2025-01-30', '10:00', -3000, 'shopping');
    const r = tx('r', '2025-02-02', '10:00', 3000, 'refund');
    expect(summarize([p, r], config, monthPeriod('2025-01-15')).byCategory['shopping']).toBe(3000);
    expect(summarize([p, r], config, monthPeriod('2025-02-15')).byCategory['shopping'] ?? 0).toBe(0);
  });
});
