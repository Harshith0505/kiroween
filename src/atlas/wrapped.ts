/**
 * Goblin Wrapped (a year in review) and the goblin's per-place commentary. Pure and deterministic.
 * All wording is about recorded spending: a receipt names a place, it does not prove anyone was there. Lines are
 * neutral and never call a place, a category or the user good or bad.
 */
import { monthPeriod, summarize } from '../finance';
import type { CategoryConfig, Cents, Transaction } from '../finance';
import type { PersonalityId } from '../pet';
import { formatMoney } from '../util';
import { aggregateAtlas, topCategories, yearPeriod } from './aggregate';
import type { AtlasAggregate, Bucket, PlaceAgg, Resolver } from './aggregate';

export const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export interface WrappedYear {
  year: number;
  totalCents: Cents;
  /** Purchases and refunds counted in the year. */
  count: number;
  agg: AtlasAggregate;
  cities: string[];
  countries: string[];
  top: PlaceAgg[];
  categories: [string, Cents][];
  /** Net spending per calendar month (summarize per month), January first. */
  months: { month: number; cents: Cents }[];
  busiestMonth: number | null;
}

/** Years that have any transaction, newest first. */
export const wrappedYears = (all: readonly Transaction[]): number[] => [...new Set(all.map((t) => Number(t.date.slice(0, 4))))].sort((a, b) => b - a);

export function buildWrapped(all: readonly Transaction[], config: CategoryConfig, year: number, resolve: Resolver): WrappedYear {
  const period = yearPeriod(year);
  const summary = summarize(all as Transaction[], config, period);
  const agg = aggregateAtlas(all, period, resolve);
  const months = MONTH_SHORT.map((_, i) => ({ month: i, cents: summarize(all as Transaction[], config, monthPeriod(`${year}-${String(i + 1).padStart(2, '0')}-01`)).netSpendCents }));
  const best = months.reduce<{ month: number; cents: number } | null>((b, m) => (m.cents > 0 && (!b || m.cents > b.cents) ? m : b), null);
  const cities = [...new Set(agg.places.filter((p) => p.level === 'city').map((p) => p.label))];
  return {
    year,
    totalCents: summary.netSpendCents,
    count: agg.spendingCount,
    agg,
    cities,
    countries: agg.countries.map((c) => c.name),
    top: agg.places.filter((p) => p.netCents > 0).slice(0, 3),
    categories: topCategories({ byCategory: summary.byCategory }, 5),
    months,
    busiestMonth: best ? best.month : null,
  };
}

/** Display-only facts for the story cards, derived from buildWrapped's outputs. Nothing is recomputed from transactions. */
export interface WrappedStory {
  /** Places named in the year's receipts that the bundled map knows. */
  placesCounted: number;
  topPlace: { label: string; cents: Cents } | null;
  topCategory: { id: string; cents: Cents } | null;
  peakMonth: { month: number; label: string; cents: Cents } | null;
  /** Largest month bar, at least 1, for scaling the chart. */
  monthMax: Cents;
}

export function wrappedStory(w: WrappedYear): WrappedStory {
  const peak = w.busiestMonth !== null ? w.months[w.busiestMonth] : null;
  return {
    placesCounted: w.agg.places.length,
    topPlace: w.top[0] ? { label: w.top[0].label, cents: w.top[0].netCents } : null,
    topCategory: w.categories[0] ? { id: w.categories[0][0], cents: w.categories[0][1] } : null,
    peakMonth: peak ? { month: peak.month, label: MONTH_SHORT[peak.month], cents: peak.cents } : null,
    monthMax: Math.max(1, ...w.months.map((m) => m.cents)),
  };
}

const pick = <T,>(list: readonly T[], seed: string): T => {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return list[(h >>> 0) % list.length];
};

/** One line per personality about the year. Names the data, judges nothing. */
export function wrappedLine(p: PersonalityId, w: WrappedYear, catName: (id: string) => string, petName: string): string {
  const cat = w.categories[0] ? catName(w.categories[0][0]) : 'nothing in particular';
  const month = w.busiestMonth !== null ? MONTH_SHORT[w.busiestMonth] : 'no month';
  const places = w.agg.places.length;
  const top = w.top[0]?.label ?? 'no mapped place';
  const lines: Record<PersonalityId, string[]> = {
    'sarcastic-accountant': [
      `${w.year}, audited. ${w.count} receipts, ${places} mapped places, and ${cat} at the top of the column. ${month} kept me the busiest. I have the spreadsheet if you want it.`,
      `My ledger says ${top} shows up most in your ${w.year} receipts. I only report the numbers. The numbers say ${cat}.`,
    ],
    'chaotic-goblin': [
      `${w.year}! ${w.count} receipts! ${places} pins on my map! ${cat} was the shiniest pile and ${month} was the loudest month! Again! Again!`,
      `I counted the receipts with my teeth. ${top} has the biggest pile. I love piles.`,
    ],
    'passive-aggressive-ghost': [
      `Oh, ${w.year} is over already? ${w.count} receipts drifted past me. ${cat} came up a lot. I noticed. I notice things.`,
      `${top} keeps appearing in the receipts, and ${month} was busy. No reason. I just keep very good records.`,
    ],
    'dramatic-victorian-demon': [
      `Behold, the chronicle of ${w.year}! ${w.count} receipts inscribed across ${places} places, and ${cat} reigning over them all. ${month}, the stormiest of months!`,
      `Lo, ${top} is writ largest upon the ledger of ${w.year}. The ink remembers, mortal.`,
    ],
    'corporate-lich': [
      `FY${w.year} summary: ${w.count} line items, ${places} mapped locations, top cost centre ${cat}, peak period ${month}. No action items. Meeting adjourned forever.`,
      `Location rollup complete. Highest recorded spend: ${top}. Category lead: ${cat}. Filed under "eternal records".`,
    ],
  };
  return pick(lines[p] ?? lines['sarcastic-accountant'], `${petName}|${w.year}|${w.totalCents}`);
}

/** The goblin's remark about one place in the selected period. Neutral, about receipts, never a visit. */
export function placeLine(p: PersonalityId, place: Bucket & { label: string }, catName: (id: string) => string, rank: number): string {
  const [first] = topCategories(place, 1);
  const cat = first ? catName(first[0]) : 'refunds';
  const n = place.count;
  const amt = formatMoney(place.netCents);
  const receipts = `${n} receipt${n === 1 ? '' : 's'}`;
  const lines: Record<PersonalityId, string[]> = {
    'sarcastic-accountant': [`${place.label}: ${receipts}, ${amt}, mostly ${cat}. Filed, stapled, alphabetised.`, `${receipts} name ${place.label}. ${cat} leads. I have reconciled it twice for fun.`],
    'chaotic-goblin': [`${place.label}! ${receipts}! Mostly ${cat}! I put a sticker on it!`, `${amt} in ${place.label}?! I counted every coin. Twice. With my tongue.`],
    'passive-aggressive-ghost': [`${place.label} shows up on ${receipts}. Mostly ${cat}. I'm just mentioning it.`, `I floated over the ${place.label} receipts. ${amt}. Interesting. That's all.`],
    'dramatic-victorian-demon': [`${place.label}! Where ${receipts} were inscribed, chiefly in ${cat}!`, `Hark: ${amt} recorded under the sign of ${place.label}. The ledger trembles poetically.`],
    'corporate-lich': [`Location memo: ${place.label}. ${receipts}. Primary category ${cat}. Status: recorded.`, `${place.label} rank ${rank + 1} by recorded spend. ${amt}. No escalation required.`],
  };
  return pick(lines[p] ?? lines['sarcastic-accountant'], `${place.key}|${n}|${place.netCents}`);
}
