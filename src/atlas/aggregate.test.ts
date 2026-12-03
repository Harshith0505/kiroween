import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { assignIds, defaultCategoryConfig, demoTransactions, monthPeriod, summarize } from '../finance';
import type { Transaction } from '../finance';
import { aggregateAtlas, atlasPeriods, memoResolver, proportional, yearPeriod } from './aggregate';
import { buildGazetteer, loadAtlasData, lookupPlace } from './gazetteer';
import type { Place } from './gazetteer';

const config = defaultCategoryConfig();
const P = (name: string, adm0name: string, iso_a2: string, lat: number, lon: number): Place => ({ name, nameascii: name, adm0name, iso_a2, lat, lon, pop: 1 });
const g = buildGazetteer(
  [P('Lisbon', 'Portugal', 'PT', 38.7, -9.1), P('Paris', 'France', 'FR', 48.9, 2.3), P('Valencia', 'Spain', 'ES', 39.5, -0.4), P('Valencia', 'Venezuela', 'VE', 10.2, -68), P('Madrid', 'Spain', 'ES', 40.4, -3.7)],
  [
    { name: 'Portugal', centroid: [-8, 39.6] },
    { name: 'France', centroid: [2, 46] },
    { name: 'Spain', centroid: [-3.6, 40.3] },
    { name: 'Venezuela', centroid: [-66, 7] },
  ],
);
const resolve = memoResolver((t) => lookupPlace(g, t));

const LOCS = [undefined, 'Lisbon', 'Lisbon, Portugal', 'Paris', 'Madrid, Spain', 'Spain', 'Porto, Portugal', 'Valencia', 'Valencia, Spain', 'Gotham', '  '];
const CATS = ['coffee', 'groceries', 'delivery', 'shopping', 'rent', 'refund', 'transfer', 'income', 'other', 'fun'];
const MERCHANTS = ['Cafe Moth', 'Hex Boutique', 'Greenleaf Grocers', 'Raven Rent', 'Payroll', 'Transfer to savings'];

const txArb = fc.record({
  y: fc.constantFrom(2024, 2025),
  m: fc.integer({ min: 1, max: 12 }),
  d: fc.integer({ min: 1, max: 28 }),
  time: fc.option(fc.constantFrom('08:00', '12:30', '23:59'), { nil: undefined }),
  desc: fc.constantFrom(...MERCHANTS),
  refundWord: fc.boolean(),
  cents: fc.integer({ min: -90000, max: 90000 }),
  category: fc.constantFrom(...CATS),
  location: fc.constantFrom(...LOCS),
});


type Row = { y: number; m: number; d: number; time?: string; desc: string; refundWord: boolean; cents: number; category: string; location?: string };
const toTxs = (rows: Row[]): Transaction[] =>
  assignIds(
    rows.map((r) => ({
      date: `${r.y}-${String(r.m).padStart(2, '0')}-${String(r.d).padStart(2, '0')}`,
      time: r.time,
      description: r.refundWord ? `${r.desc} refund` : r.desc,
      amountCents: r.cents,
      category: r.category,
      ...(r.location !== undefined ? { location: r.location } : {}),
    })),
  );

describe('proportional split', () => {
  it('splits exactly, in whole cents, never more than a weight', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 1, max: 10_000_000 }), { minLength: 1, maxLength: 8 }), fc.nat(), (ws, t) => {
        const weights = ws.map((w, i) => ({ key: `k${i}`, w }));
        const sum = ws.reduce((a, b) => a + b, 0);
        const total = t % (sum + 1);
        const out = proportional(total, weights);
        const vals = weights.map((x) => out.get(x.key)!);
        return vals.reduce((a, b) => a + b, 0) === total && vals.every((v, i) => Number.isInteger(v) && v >= 0 && v <= ws[i]);
      }),
    );
  });
});

describe('Atlas aggregation invariant', () => {
  it('mapped + unmapped equals summarize net spend for every period, each transaction counted once, no negatives', () => {
    fc.assert(
      fc.property(fc.array(txArb, { maxLength: 40 }), (rows) => {
        const all = toTxs(rows);
        const asOf = all.reduce((m, t) => (t.date > m ? t.date : m), '2025-06-15');
        const periods = [...atlasPeriods(all, asOf, monthPeriod(asOf)).map((p) => p.period), monthPeriod('2024-02-10'), yearPeriod(2023)];
        for (const period of periods) {
          const a = aggregateAtlas(all, period, resolve);
          const s = summarize(all, config, period);
          expect(a.mappedCents + a.unmappedCents).toBe(s.essentialCents + s.discretionaryCents);
          expect(a.totalCents).toBe(s.netSpendCents);
          expect(a.places.reduce((x, p) => x + p.netCents, 0)).toBe(a.mappedCents);
          expect(a.countries.reduce((x, c) => x + c.netCents, 0)).toBe(a.mappedCents);
          // Category breakdowns add up to each bucket, and across buckets to summarize's byCategory.
          const cats: Record<string, number> = {};
          for (const b of [...a.places, a.unmapped]) {
            expect(b.netCents).toBeGreaterThanOrEqual(0);
            expect(Object.values(b.byCategory).reduce((x, v) => x + v, 0)).toBe(b.netCents);
            for (const [k, v] of Object.entries(b.byCategory)) cats[k] = (cats[k] ?? 0) + v;
          }
          for (const [k, v] of Object.entries(s.byCategory)) expect(cats[k] ?? 0).toBe(v);
          // Each spending row (purchase or refund) is in exactly one bucket; income and transfers in none.
          const ids = [...a.places.flatMap((p) => p.txIds), ...a.unmapped.txIds];
          expect(new Set(ids).size).toBe(ids.length);
          const inPeriod = period ? all.filter((t) => t.date >= period.start && t.date <= period.end) : all;
          const spending = inPeriod.filter((t) => t.category !== 'transfer' && (t.amountCents < 0 || (t.category === 'refund' && t.amountCents > 0)));
          expect(ids.sort()).toEqual(spending.map((t) => t.id).sort());
          expect(a.spendingCount).toBe(spending.length);
          expect(a.spendingCount + a.excludedCount).toBe(inPeriod.length);
        }
        // All time is the whole ledger.
        const at = aggregateAtlas(all, undefined, resolve);
        expect(at.totalCents).toBe(summarize(all, config).netSpendCents);
      }),
      { numRuns: 400 },
    );
  });

  it('a refund nets against its own location; a spilled refund reduces the rest of its category in proportion', () => {
    const txs = assignIds([
      { date: '2025-03-01', description: 'Hex Boutique', amountCents: -3000, category: 'shopping', location: 'Lisbon' },
      { date: '2025-03-02', description: 'Hex Boutique refund', amountCents: 1000, category: 'refund', location: 'Lisbon' },
      { date: '2025-03-03', description: 'Moth Shop', amountCents: -6000, category: 'shopping', location: 'Paris' },
      { date: '2025-03-04', description: 'Moth Shop', amountCents: -2000, category: 'shopping' },
    ]);
    const a = aggregateAtlas(txs, monthPeriod('2025-03-01'), resolve);
    expect(a.places.map((p) => [p.name, p.netCents])).toEqual([
      ['Paris', 6000],
      ['Lisbon', 2000],
    ]);
    expect(a.unmappedCents).toBe(2000);
    // A refund in March for a February purchase made in Lisbon, with no Lisbon spending in March: it spills.
    const later = assignIds([
      { date: '2025-02-01', description: 'Hex Boutique', amountCents: -5000, category: 'shopping', location: 'Lisbon' },
      { date: '2025-03-02', description: 'Hex Boutique refund', amountCents: 3000, category: 'refund', location: 'Lisbon' },
      { date: '2025-03-03', description: 'Moth Shop', amountCents: -6000, category: 'shopping', location: 'Paris' },
      { date: '2025-03-04', description: 'Moth Shop', amountCents: -2000, category: 'shopping' },
    ]);
    const b = aggregateAtlas(later, monthPeriod('2025-03-01'), resolve);
    const s = summarize(later, config, monthPeriod('2025-03-01'));
    expect(b.totalCents).toBe(s.netSpendCents);
    expect(b.totalCents).toBe(5000);
    const paris = b.places.find((p) => p.name === 'Paris')!;
    expect(paris.netCents).toBe(3750);
    expect(paris.ownNetCents).toBe(6000);
    expect(b.unmappedCents).toBe(1250);
    const lisbon = b.places.find((p) => p.name === 'Lisbon')!;
    expect(lisbon.netCents).toBe(0);
    expect(lisbon.refundCount).toBe(1);
  });

  it('counts unrecognized and missing locations as unmapped, and rolls cities and country-level rows up to countries', () => {
    const txs = assignIds([
      { date: '2025-03-01', description: 'A', amountCents: -100, category: 'coffee', location: 'Madrid, Spain' },
      { date: '2025-03-01', description: 'B', amountCents: -200, category: 'coffee', location: 'Spain' },
      { date: '2025-03-01', description: 'C', amountCents: -400, category: 'coffee', location: 'Valencia' },
      { date: '2025-03-01', description: 'D', amountCents: -800, category: 'coffee', location: 'Gotham' },
      { date: '2025-03-01', description: 'E', amountCents: -1600, category: 'coffee' },
      { date: '2025-03-01', description: 'Pay', amountCents: 9000, category: 'income', location: 'Paris' },
      { date: '2025-03-01', description: 'Transfer to savings', amountCents: -9000, category: 'transfer', location: 'Paris' },
    ]);
    const a = aggregateAtlas(txs, undefined, resolve);
    expect(a.countries.map((c) => [c.name, c.netCents, c.count])).toEqual([['Spain', 300, 2]]);
    expect(a.unmappedCents).toBe(2800);
    expect(a.unmapped.unrecognized).toEqual([
      { text: 'Gotham', count: 1 },
      { text: 'Valencia', count: 1 },
    ]);
    expect(a.unmapped.noLocation).toBe(1);
    expect(a.places.some((p) => p.name === 'Paris')).toBe(false);
    expect(a.excludedCount).toBe(2);
    expect(a.topPlace?.label).toBe('Spain (country level)');
  });

  it('lists this month, this year, each previous year with data and all time', () => {
    const txs = assignIds([
      { date: '2023-05-01', description: 'A', amountCents: -100, category: 'coffee' },
      { date: '2024-05-01', description: 'A', amountCents: -100, category: 'coffee' },
      { date: '2025-03-01', description: 'A', amountCents: -100, category: 'coffee' },
    ]);
    expect(atlasPeriods(txs, '2025-03-01', monthPeriod('2025-03-01')).map((p) => [p.id, p.label])).toEqual([
      ['month', 'This month (March 2025)'],
      ['year', 'This year (2025)'],
      ['y2024', '2024'],
      ['y2023', '2023'],
      ['all', 'All time'],
    ]);
  });

  it('on the demo ledger, the totals match summarize and Lisbon has the most recorded spending', async () => {
    const { gazetteer } = await loadAtlasData();
    const demo = demoTransactions();
    const r = memoResolver((t) => lookupPlace(gazetteer, t));
    for (const p of atlasPeriods(demo, '2025-03-30', monthPeriod('2025-03-30'))) {
      const a = aggregateAtlas(demo, p.period, r);
      expect(a.totalCents).toBe(summarize(demo, config, p.period).netSpendCents);
      expect(a.mappedCents).toBeGreaterThan(0);
      expect(a.unmappedCents).toBeGreaterThan(0);
      expect(a.topPlace?.label).toBe('Lisbon, Portugal');
    }
  });
});
