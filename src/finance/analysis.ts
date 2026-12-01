import { isEssential, normalizeMerchant } from './categorize';
import { dayNumber } from './parse';
import type {
  Budget,
  BudgetPeriod,
  CategoryConfig,
  Cents,
  FinanceSummary,
  HealthReport,
  RecurringCharge,
  Transaction,
} from './types';

export const isTransfer = (t: Transaction): boolean => t.category === 'transfer';
export const isRefund = (t: Transaction): boolean => t.category === 'refund' && t.amountCents > 0;
export const isIncome = (t: Transaction): boolean => t.amountCents > 0 && !isTransfer(t) && !isRefund(t);

export function filterByPeriod(txs: Transaction[], period: BudgetPeriod): Transaction[] {
  return txs.filter((t) => t.date >= period.start && t.date <= period.end);
}

/** Calendar month period containing an ISO date. */
export function monthPeriod(isoDate: string): BudgetPeriod {
  const [y, m] = isoDate.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const mm = String(m).padStart(2, '0');
  return { start: `${y}-${mm}-01`, end: `${y}-${mm}-${String(last).padStart(2, '0')}` };
}

const later = (a: Transaction, b: Transaction): boolean =>
  a.date !== b.date ? a.date > b.date : (a.time ?? '') !== (b.time ?? '') ? (a.time ?? '') > (b.time ?? '') : a.id > b.id;

/** Which category a refund should reduce: the latest earlier spend at the same merchant. */
function refundCategory(refund: Transaction, all: Transaction[]): string {
  const merchant = normalizeMerchant(refund.description);
  let found: Transaction | undefined;
  for (const t of all) {
    if (t.amountCents < 0 && !isTransfer(t) && t.date <= refund.date && normalizeMerchant(t.description) === merchant) {
      // Ties on date resolve by time, then id, so the result does not depend on input order.
      if (!found || later(t, found)) found = t;
    }
  }
  return found?.category ?? 'other';
}

/**
 * Summarize spending. Transfers and card repayments are excluded. Refunds net against spend in the
 * category of the original purchase. Per-category net spend never goes below zero.
 * `all` is used to look up refund targets; only `period` rows are counted when given.
 */
export function summarize(all: Transaction[], config: CategoryConfig, period?: BudgetPeriod): FinanceSummary {
  const txs = period ? filterByPeriod(all, period) : all;
  const gross: Record<string, Cents> = {};
  const refunded: Record<string, Cents> = {};
  let income = 0;
  let refundCents = 0;
  let excluded = 0;
  for (const t of txs) {
    if (isTransfer(t)) {
      excluded++;
    } else if (isRefund(t)) {
      const c = refundCategory(t, all);
      refunded[c] = (refunded[c] ?? 0) + t.amountCents;
      refundCents += t.amountCents;
    } else if (t.amountCents < 0) {
      gross[t.category] = (gross[t.category] ?? 0) - t.amountCents;
    } else {
      income += t.amountCents;
    }
  }
  const byCategory: Record<string, Cents> = {};
  for (const c of new Set([...Object.keys(gross), ...Object.keys(refunded)])) {
    byCategory[c] = Math.max(0, (gross[c] ?? 0) - (refunded[c] ?? 0));
  }
  let essential = 0;
  let discretionary = 0;
  for (const [c, v] of Object.entries(byCategory)) {
    if (isEssential(c, config)) essential += v;
    else discretionary += v;
  }
  return {
    netSpendCents: essential + discretionary,
    essentialCents: essential,
    discretionaryCents: discretionary,
    incomeCents: income,
    refundCents,
    byCategory,
    excludedCount: excluded,
  };
}

/** Fraction of the period elapsed as of `asOf`, in (0, 1]. */
export function elapsedFraction(period: BudgetPeriod, asOf: string): number {
  const total = dayNumber(period.end) - dayNumber(period.start) + 1;
  const elapsed = Math.min(total, Math.max(1, dayNumber(asOf) - dayNumber(period.start) + 1));
  return elapsed / total;
}

/** Spend pace: 1.0 means exactly on budget for this point in the period. Early days are floored at 10% of the period. */
export function spendPace(discretionaryCents: Cents, budget: Budget, period: BudgetPeriod, asOf: string): number {
  const expected = Math.max(budget.monthlyCents, 1) * Math.max(0.1, elapsedFraction(period, asOf));
  return discretionaryCents / expected;
}

export function financialHealth(
  all: Transaction[],
  config: CategoryConfig,
  budget: Budget,
  period: BudgetPeriod,
  asOf: string = period.end,
): HealthReport {
  const s = summarize(all, config, period);
  const pace = spendPace(s.discretionaryCents, budget, period, asOf);
  const over = Object.entries(budget.perCategory ?? {})
    .filter(([c, limit]) => (s.byCategory[c] ?? 0) > limit)
    .map(([c]) => c)
    .sort();
  // Only pace above 1.0 hurts, so reaching month end with a fine pace causes no corruption.
  const pacePenalty = pace <= 1 ? 0 : Math.min(70, (pace - 1) * 70);
  const overPenalty = Math.min(30, over.length * 10);
  const health = Math.round(Math.min(100, Math.max(0, 100 - pacePenalty - overPenalty)));
  return { health, corruption: 100 - health, pace, overBudgetCategories: over };
}

export function isLateNight(t: Transaction): boolean {
  if (!t.time) return false;
  const h = parseInt(t.time.slice(0, 2), 10);
  return h >= 23 || h < 4;
}

export function lateNightCount(all: Transaction[], config: CategoryConfig, period?: BudgetPeriod): number {
  const txs = period ? filterByPeriod(all, period) : all;
  return txs.filter((t) => t.amountCents < 0 && !isTransfer(t) && !isEssential(t.category, config) && isLateNight(t)).length;
}

/** Detect recurring charges: same merchant and amount, at least 3 times, weekly or monthly spacing. */
export function detectRecurring(all: Transaction[]): RecurringCharge[] {
  const groups = new Map<string, Transaction[]>();
  for (const t of all) {
    if (t.amountCents >= 0 || isTransfer(t)) continue;
    const key = `${normalizeMerchant(t.description)}|${t.amountCents}`;
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  const out: RecurringCharge[] = [];
  for (const list of groups.values()) {
    if (list.length < 3) continue;
    const days = list.map((t) => dayNumber(t.date)).sort((a, b) => a - b);
    const gaps = days.slice(1).map((d, i) => d - days[i]);
    const avg = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    const steady = gaps.every((g) => Math.abs(g - avg) <= 3);
    if (!steady) continue;
    const cadence = avg >= 26 && avg <= 35 ? 'monthly' : avg >= 6 && avg <= 8 ? 'weekly' : null;
    if (cadence) {
      out.push({ merchant: normalizeMerchant(list[0].description), amountCents: -list[0].amountCents, count: list.length, cadence });
    }
  }
  return out.sort((a, b) => b.amountCents - a.amountCents || a.merchant.localeCompare(b.merchant));
}
