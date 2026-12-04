import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { defaultCategoryConfig } from '../finance';
import type { Transaction } from '../finance';
import { buildWrapped } from './wrappedCalculations';

/**
 * Regression for CURRENT Wrapped semantics (fictional ledger, nothing here changes them):
 * - each month is summarize() over that month only, so a refund nets only against spend inside its own month;
 * - a refund received in February for a January purchase leaves January at the full purchase and February at 0
 *   (per-category net spend is floored at zero within a period);
 * - the annual total is summarize() over the whole year, so it nets the refund against the purchase.
 * Therefore the monthly bars do NOT sum to the annual net when a refund lands in a later month than its purchase.
 * The Wrapped UI says so next to the chart.
 */
const config = defaultCategoryConfig();
const noPlace = () => null;
const tx = (id: string, date: string, description: string, amountCents: number, category: string): Transaction => ({ id, date, description, amountCents, category });
const ledger = (purchase: number, refund: number): Transaction[] => [
  tx('p', '2031-01-10', 'Gloomwick Lantern Co', -purchase, 'boutique'),
  tx('r', '2031-02-05', 'Gloomwick Lantern Co', refund, 'refund'),
];

describe('Wrapped: January purchase refunded in February', () => {
  it('shows the full purchase in January, zero in February, and the netted amount for the year', () => {
    const w = buildWrapped(ledger(10000, 4000), config, 2031, noPlace);
    expect(w.months[0].cents).toBe(10000);
    expect(w.months[1].cents).toBe(0);
    expect(w.months.slice(2).every((m) => m.cents === 0)).toBe(true);
    expect(w.totalCents).toBe(6000);
    const monthSum = w.months.reduce((a, m) => a + m.cents, 0);
    expect(monthSum).toBe(10000);
    expect(monthSum).not.toBe(w.totalCents);
    expect(monthSum - w.totalCents).toBe(4000);
  });

  it('a full refund leaves a zero year while January still shows the purchase', () => {
    const w = buildWrapped(ledger(2500, 2500), config, 2031, noPlace);
    expect(w.totalCents).toBe(0);
    expect(w.months[0].cents).toBe(2500);
    expect(w.months[1].cents).toBe(0);
  });

  it('property: monthly sum minus annual net equals the refund for any refund up to the purchase', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 1_000_000 }), fc.double({ min: 0, max: 1, noNaN: true }), (purchase, frac) => {
        const refund = Math.floor(purchase * frac);
        fc.pre(refund > 0);
        const w = buildWrapped(ledger(purchase, refund), config, 2031, noPlace);
        const sum = w.months.reduce((a, m) => a + m.cents, 0);
        expect(w.months[0].cents).toBe(purchase);
        expect(w.months[1].cents).toBe(0);
        expect(w.totalCents).toBe(purchase - refund);
        expect(sum - w.totalCents).toBe(refund);
      }),
      { numRuns: 100 },
    );
  });
});
