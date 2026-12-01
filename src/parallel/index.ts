import { dayNumber, isEssential, isTransfer, normalizeMerchant, summarize } from '../finance';
import type { Budget, BudgetPeriod, CategoryConfig, Cents, Transaction } from '../finance';
import { buildContext, detectMutations } from '../mutation';
import type { Mutation } from '../mutation';
import { clamp } from '../util';

export interface Scenario {
  id: string;
  label: string;
  /** Category whose spending is reduced, or null when targeting merchants. */
  category: string | null;
  /** Normalized merchants cancelled outright (subscriptions). */
  merchants?: string[];
  /** Fraction of matching spend removed, 0..1. */
  fraction: number;
}

export interface WhatIfResult {
  scenario: Scenario;
  /** Every scenario applied, in order. Overlapping scenarios combine multiplicatively. */
  scenarios: Scenario[];
  hypothetical: true;
  label: string;
  removedCents: Cents;
  weeklyCents: Cents;
  monthlyCents: Cents;
  annualCents: Cents;
  hypotheticalMutations: Mutation[];
  /** Hypothetical copy of the transactions. The input array is never touched. */
  transactions: Transaction[];
}

export const HYPOTHETICAL_LABEL = 'HYPOTHETICAL: this is a what-if. Your real totals are unchanged.';

export function defaultScenarios(txs: Transaction[], config: CategoryConfig, recurring: { merchant: string }[]): Scenario[] {
  const out: Scenario[] = [
    { id: 'skip-coffee', label: 'Skip the coffee shop', category: 'coffee', fraction: 1 },
    { id: 'half-delivery', label: 'Halve food delivery', category: 'delivery', fraction: 0.5 },
    { id: 'cancel-subscriptions', label: 'Cancel all subscriptions', category: null, merchants: recurring.map((r) => r.merchant), fraction: 1 },
    { id: 'half-shopping', label: 'Halve shopping', category: 'shopping', fraction: 0.5 },
  ];
  // Derive extras from the biggest remaining discretionary categories.
  const named = new Set(['coffee', 'delivery', 'shopping', 'subscriptions', 'income', 'refund', 'transfer']);
  const totals = new Map<string, number>();
  for (const t of txs) {
    if (t.amountCents < 0 && !named.has(t.category) && !isEssential(t.category, config)) totals.set(t.category, (totals.get(t.category) ?? 0) - t.amountCents);
  }
  [...totals.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 2)
    .forEach(([c]) => out.push({ id: `half-${c}`, label: `Halve ${config.categories.find((x) => x.id === c)?.name ?? c}`, category: c, fraction: 0.5 }));
  return out;
}

function matches(t: Transaction, s: Scenario, config: CategoryConfig): boolean {
  if (t.amountCents >= 0 || isTransfer(t) || isEssential(t.category, config)) return false;
  if (s.merchants) return s.merchants.includes(normalizeMerchant(t.description));
  return s.category !== null && t.category === s.category;
}

/**
 * Deterministic what-if for one scenario. See whatIfMany.
 */
export function whatIf(
  all: readonly Transaction[],
  config: CategoryConfig,
  budget: Budget,
  asOf: string,
  period: BudgetPeriod,
  scenario: Scenario,
): WhatIfResult {
  return whatIfMany(all, config, budget, asOf, period, [scenario]);
}

/**
 * Deterministic what-if for several scenarios at once. Returns a new transaction list and the
 * savings per week, month and year. The input is never modified.
 *
 * Savings are the drop in NET discretionary spend inside the period (spend minus refunds, see
 * summarize) between the real ledger and the hypothetical one, so removing a purchase that was
 * fully refunded saves $0, and a partly refunded purchase saves only the unrefunded part.
 * Overlapping scenarios on one transaction keep (1 - f1) * (1 - f2) of it and round once.
 * Cents are aggregated first; the per-day rate is projected and rounded once at the end.
 */
export function whatIfMany(
  all: readonly Transaction[],
  config: CategoryConfig,
  budget: Budget,
  asOf: string,
  period: BudgetPeriod,
  scenarios: readonly Scenario[],
): WhatIfResult {
  const applied = scenarios.map((sc) => ({ ...sc, fraction: clamp(sc.fraction, 0, 1) }));
  const hypo = all.map((t) => {
    let keep = 1;
    for (const sc of applied) if (matches(t, sc, config)) keep *= 1 - sc.fraction;
    if (keep === 1) return { ...t };
    const cut = Math.round(-t.amountCents * (1 - keep));
    return { ...t, amountCents: t.amountCents + cut, originalAmountCents: t.originalAmountCents ?? t.amountCents };
  });
  const before = summarize(all as Transaction[], config, period).discretionaryCents;
  const after = summarize(hypo, config, period).discretionaryCents;
  const removed = Math.max(0, before - after);
  // Rate from the period itself, so the numbers match what the user sees.
  const days = Math.max(1, dayNumber(asOf < period.end ? asOf : period.end) - dayNumber(period.start) + 1);
  const perDay = removed / days;
  const ctx = buildContext(hypo, config, budget, asOf, period);
  return {
    scenario: applied[0] ?? { id: 'none', label: 'No change', category: null, fraction: 0 },
    scenarios: applied,
    hypothetical: true,
    label: HYPOTHETICAL_LABEL,
    removedCents: removed,
    weeklyCents: Math.round(perDay * 7),
    monthlyCents: Math.round(perDay * 30),
    annualCents: Math.round(perDay * 365),
    hypotheticalMutations: detectMutations(ctx),
    transactions: hypo,
  };
}
