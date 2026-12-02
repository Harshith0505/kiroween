import {
  detectRecurring,
  financialHealth,
  isEssential,
  isLateNight,
  isTransfer,
  lateNightCount,
  monthPeriod,
  normalizeMerchant,
  summarize,
} from '../finance';
import type { Budget, BudgetPeriod, CategoryConfig, Transaction } from '../finance';
import type { AnalysisContext } from './types';

export function buildContext(
  all: Transaction[],
  config: CategoryConfig,
  budget: Budget,
  asOf: string,
  period: BudgetPeriod = monthPeriod(asOf),
): AnalysisContext {
  const txs = all.filter((t) => t.date >= period.start && t.date <= period.end);
  const summary = summarize(all, config, period);
  const health = financialHealth(all, config, budget, period, asOf);
  const spend = txs.filter((t) => t.amountCents < 0 && !isTransfer(t));
  const withTime = spend.filter((t) => t.time).length;
  return {
    asOf,
    period,
    budget,
    config,
    ledger: all,
    txs,
    summary,
    health,
    recurring: detectRecurring(all).filter((r) => !isEssential(categoryOfMerchant(all, r.merchant), config)),
    lateNight: lateNightCount(all, config, period),
    timestampsReliable: spend.length >= 3 && withTime / spend.length >= 0.5,
    utilization: summary.discretionaryCents / Math.max(budget.monthlyCents, 1),
  };
}

function categoryOfMerchant(all: Transaction[], merchant: string): string {
  return all.find((t) => normalizeMerchant(t.description) === merchant)?.category ?? 'other';
}

/** Purchases (money out) in a category within the period. Essential categories always return []: they are never roasted. */
export function purchases(ctx: AnalysisContext, categoryId: string): Transaction[] {
  if (isEssential(categoryId, ctx.config)) return [];
  return ctx.txs.filter((t) => t.category === categoryId && t.amountCents < 0);
}

export function totalOf(txs: Transaction[]): number {
  return txs.reduce((s, t) => s - t.amountCents, 0);
}

export function merchantsOf(txs: Transaction[]): string[] {
  const counts = new Map<string, number>();
  for (const t of txs) {
    const m = normalizeMerchant(t.description);
    counts.set(m, (counts.get(m) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([m]) => m);
}

export function lateNightPurchases(ctx: AnalysisContext): Transaction[] {
  return ctx.txs.filter((t) => t.amountCents < 0 && !isTransfer(t) && !isEssential(t.category, ctx.config) && isLateNight(t));
}

/** True for Saturday and Sunday in an ISO date. Uses UTC so the result never depends on the machine time zone. */
export function isWeekend(isoDate: string): boolean {
  const [y, m, d] = isoDate.split('-').map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return day === 0 || day === 6;
}

/** Discretionary spending (money out, not transfers, not essential) inside the period. */
export function discretionarySpend(ctx: AnalysisContext): Transaction[] {
  return ctx.txs.filter((t) => t.amountCents < 0 && !isTransfer(t) && !isEssential(t.category, ctx.config));
}
