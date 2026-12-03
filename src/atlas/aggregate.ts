/**
 * Geographic spending aggregation for the Haunted Atlas. Pure: no clock, no randomness, no network.
 *
 * It reuses the finance module's own semantics and never re-implements them:
 * - Transfers (`isTransfer`) and income (`isIncome`) are excluded. They are never counted or mapped.
 * - A purchase is any other negative row; it counts in its own category, as in `summarize`.
 * - A refund (`isRefund`) reduces the category `refundCategory` gives it, as in `summarize`.
 *
 * Refund location rule: the finance module's matching exposes only the category of the matched purchase, not the
 * purchase itself, so a refund nets against its own `location` (or the unmapped bucket when it has none or it is not
 * recognized). The Atlas does not re-implement the matching to find the purchase.
 *
 * Allocation, per category, so that the invariant holds exactly:
 * 1. Each bucket (a mapped place, or "unmapped") gets its purchases minus its refunds in that category.
 * 2. A bucket whose refunds exceed its purchases is set to zero. The excess is the "spill".
 * 3. The spill reduces the category's positive buckets in proportion to their size, in whole cents (largest
 *    remainder, ties by bucket key). It never takes a bucket below zero. This mirrors `summarize`, where a refund
 *    reduces the whole category and the category never goes below zero.
 * Invariant (tested with fast-check): for every period, mapped + unmapped = summarize(...).netSpendCents (essential plus
 * discretionary), each counted transaction is in exactly one bucket, and every bucket is >= 0.
 *
 * Wording is neutral ("most recorded spending"). Nothing here judges a place as healthy or unhealthy.
 */
import { filterByPeriod, isIncome, isRefund, isTransfer, refundCategory } from '../finance';
import type { BudgetPeriod, Cents, Transaction } from '../finance';
import type { Country, Resolved } from './gazetteer';

export type Resolver = (text: string | undefined) => Resolved | null;

export interface AtlasPeriod {
  id: string;
  label: string;
  /** Undefined for all time. */
  period?: BudgetPeriod;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const yearPeriod = (y: number): BudgetPeriod => ({ start: `${y}-01-01`, end: `${y}-12-31` });

/** This month (the app's `monthPeriod(asOf)` passed in), this year, each previous year with data, all time. */
export function atlasPeriods(all: readonly Transaction[], asOf: string, month: BudgetPeriod): AtlasPeriod[] {
  const y = Number(asOf.slice(0, 4));
  const m = Number(month.start.slice(5, 7));
  const years = [...new Set(all.map((t) => Number(t.date.slice(0, 4))))].filter((x) => x < y).sort((a, b) => b - a);
  return [
    { id: 'month', label: `This month (${MONTHS[m - 1]} ${month.start.slice(0, 4)})`, period: month },
    { id: 'year', label: `This year (${y})`, period: yearPeriod(y) },
    ...years.map((x) => ({ id: `y${x}`, label: String(x), period: yearPeriod(x) })),
    { id: 'all', label: 'All time' },
  ];
}

export interface Bucket {
  key: string;
  netCents: Cents;
  /** Purchases and refunds in this bucket, each counted once. */
  count: number;
  purchaseCount: number;
  refundCount: number;
  byCategory: Record<string, Cents>;
  txIds: string[];
  /** Purchases minus refunds of this bucket's own rows. Differs from netCents only when a refund spilled across buckets. */
  ownNetCents: Cents;
}

export interface PlaceAgg extends Bucket {
  level: 'city' | 'country';
  /** City name, or the country name for a country-level place. */
  name: string;
  /** "Lisbon, Portugal" or "Portugal (country level)". */
  label: string;
  country: Country;
  lat: number;
  lon: number;
}

export interface CountryAgg extends Bucket {
  name: string;
  shapeName: string | null;
  lat: number;
  lon: number;
  /** Keys of the places in this country, largest first. */
  places: string[];
}

export interface AtlasAggregate {
  totalCents: Cents;
  mappedCents: Cents;
  unmappedCents: Cents;
  unmapped: Bucket & { unrecognized: { text: string; count: number }[]; noLocation: number };
  /** Largest first, then by label. */
  places: PlaceAgg[];
  countries: CountryAgg[];
  /** The place and country with the most recorded spending in the period (null when nothing is mapped or all are zero). */
  topPlace: PlaceAgg | null;
  topCountry: CountryAgg | null;
  /** Purchases and refunds counted (income and transfers excluded). */
  spendingCount: number;
  mappedCount: number;
  excludedCount: number;
}

const UNMAPPED = '~unmapped';

const emptyBucket = (key: string): Bucket => ({ key, netCents: 0, count: 0, purchaseCount: 0, refundCount: 0, byCategory: {}, txIds: [], ownNetCents: 0 });

/** Split `total` cents over `weights` in proportion, in whole cents, largest remainder first, ties by key. */
export function proportional(total: Cents, weights: { key: string; w: Cents }[]): Map<string, Cents> {
  const out = new Map<string, Cents>();
  const sum = weights.reduce((a, b) => a + b.w, 0);
  if (sum <= 0 || total <= 0) {
    for (const x of weights) out.set(x.key, 0);
    return out;
  }
  const T = BigInt(total);
  const S = BigInt(sum);
  let given = 0n;
  const rems: { key: string; rem: bigint }[] = [];
  for (const x of weights) {
    const num = T * BigInt(x.w);
    const q = num / S;
    out.set(x.key, Number(q));
    given += q;
    rems.push({ key: x.key, rem: num % S });
  }
  rems.sort((a, b) => (a.rem === b.rem ? (a.key < b.key ? -1 : a.key > b.key ? 1 : 0) : a.rem > b.rem ? -1 : 1));
  for (let i = 0; given < T; i++, given++) out.set(rems[i].key, out.get(rems[i].key)! + 1);
  return out;
}

/** Memoized resolver so each distinct text is looked up once. */
export function memoResolver(resolve: Resolver): Resolver {
  const cache = new Map<string, Resolved | null>();
  return (text) => {
    if (!text) return null;
    if (!cache.has(text)) cache.set(text, resolve(text));
    return cache.get(text)!;
  };
}

export function aggregateAtlas(all: readonly Transaction[], period: BudgetPeriod | undefined, resolve: Resolver): AtlasAggregate {
  const txs = period ? filterByPeriod(all as Transaction[], period) : all;
  const buckets = new Map<string, Bucket>();
  const places = new Map<string, Resolved>();
  const unrecognized = new Map<string, number>();
  let noLocation = 0;
  let excluded = 0;
  // Per category, per bucket: purchases (g) and refunds (r).
  const flows = new Map<string, Map<string, { g: Cents; r: Cents }>>();
  const bucket = (key: string) => {
    let b = buckets.get(key);
    if (!b) buckets.set(key, (b = emptyBucket(key)));
    return b;
  };
  for (const t of txs) {
    if (isTransfer(t) || isIncome(t)) {
      excluded++;
      continue;
    }
    const refund = isRefund(t);
    // Same split as summarize: refunds by refundCategory, everything else negative by its own category.
    if (!refund && t.amountCents >= 0) {
      excluded++;
      continue;
    }
    const category = refund ? refundCategory(t, all) : t.category;
    const hit = resolve(t.location);
    let key = UNMAPPED;
    if (hit) {
      key = hit.key;
      places.set(key, hit);
    } else if (t.location && t.location.trim()) unrecognized.set(t.location.trim(), (unrecognized.get(t.location.trim()) ?? 0) + 1);
    else noLocation++;
    const b = bucket(key);
    b.count++;
    b.txIds.push(t.id);
    if (refund) {
      b.refundCount++;
      b.ownNetCents -= t.amountCents;
    } else {
      b.purchaseCount++;
      b.ownNetCents += -t.amountCents;
    }
    let f = flows.get(category);
    if (!f) flows.set(category, (f = new Map()));
    const cell = f.get(key) ?? { g: 0, r: 0 };
    if (refund) cell.r += t.amountCents;
    else cell.g += -t.amountCents;
    f.set(key, cell);
  }
  for (const [category, f] of [...flows].sort(([a], [b]) => a.localeCompare(b))) {
    const pos: { key: string; w: Cents }[] = [];
    let spill = 0;
    for (const [key, { g, r }] of [...f].sort(([a], [b]) => a.localeCompare(b))) {
      const n = g - r;
      if (n > 0) pos.push({ key, w: n });
      else spill += -n;
    }
    const P = pos.reduce((a, b) => a + b.w, 0);
    const cut = proportional(Math.min(spill, P), pos);
    for (const { key, w } of pos) {
      const v = w - cut.get(key)!;
      if (v === 0) continue;
      const b = bucket(key);
      b.netCents += v;
      b.byCategory[category] = (b.byCategory[category] ?? 0) + v;
    }
  }
  const un = buckets.get(UNMAPPED) ?? emptyBucket(UNMAPPED);
  const placeList: PlaceAgg[] = [...places.entries()].map(([key, r]) => {
    const b = buckets.get(key)!;
    const name = r.level === 'city' ? r.city : r.country.name;
    return { ...b, level: r.level, name, label: r.level === 'city' ? `${r.city}, ${r.country.name}` : `${r.country.name} (country level)`, country: r.country, lat: r.lat, lon: r.lon };
  });
  placeList.sort((a, b) => b.netCents - a.netCents || b.count - a.count || a.label.localeCompare(b.label));
  const countryMap = new Map<string, CountryAgg>();
  for (const p of placeList) {
    const c = p.country;
    let agg = countryMap.get(c.key);
    if (!agg) countryMap.set(c.key, (agg = { ...emptyBucket(`country:${c.key}`), name: c.name, shapeName: c.shapeName, lat: c.lat, lon: c.lon, places: [] }));
    agg.netCents += p.netCents;
    agg.ownNetCents += p.ownNetCents;
    agg.count += p.count;
    agg.purchaseCount += p.purchaseCount;
    agg.refundCount += p.refundCount;
    agg.txIds.push(...p.txIds);
    agg.places.push(p.key);
    for (const [k, v] of Object.entries(p.byCategory)) agg.byCategory[k] = (agg.byCategory[k] ?? 0) + v;
  }
  const countries = [...countryMap.values()].sort((a, b) => b.netCents - a.netCents || b.count - a.count || a.name.localeCompare(b.name));
  const mapped = placeList.reduce((a, p) => a + p.netCents, 0);
  return {
    totalCents: mapped + un.netCents,
    mappedCents: mapped,
    unmappedCents: un.netCents,
    unmapped: { ...un, unrecognized: [...unrecognized].map(([text, count]) => ({ text, count })).sort((a, b) => b.count - a.count || a.text.localeCompare(b.text)), noLocation },
    places: placeList,
    countries,
    topPlace: placeList[0] && placeList[0].netCents > 0 ? placeList[0] : null,
    topCountry: countries[0] && countries[0].netCents > 0 ? countries[0] : null,
    spendingCount: [...buckets.values()].reduce((a, b) => a + b.count, 0),
    mappedCount: placeList.reduce((a, p) => a + p.count, 0),
    excludedCount: excluded,
  };
}

/** Categories of a bucket, largest first. */
export const topCategories = (b: { byCategory: Record<string, Cents> }, n = 3): [string, Cents][] =>
  Object.entries(b.byCategory)
    .filter(([, v]) => v > 0)
    .sort((a, b2) => b2[1] - a[1] || a[0].localeCompare(b2[0]))
    .slice(0, n);
