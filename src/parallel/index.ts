import { dayNumber, isEssential, isTransfer, normalizeMerchant } from '../finance';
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
 * Deterministic what-if. Returns a new transaction list with matching spend reduced and the
 * savings per week, month and year. The input is never modified.
 */
export function whatIf(
  all: readonly Transaction[],
  config: CategoryConfig,
  budget: Budget,
  asOf: string,
  period: BudgetPeriod,
  scenario: Scenario,
): WhatIfResult {
  const fraction = clamp(scenario.fraction, 0, 1);
  const s = { ...scenario, fraction };
  let removed = 0;
  const hypo = all.map((t) => {
    if (!matches(t, s, config)) return { ...t };
    const cut = Math.round(-t.amountCents * fraction);
    if (cut > 0 && t.date >= period.start && t.date <= period.end) removed += cut;
    return { ...t, amountCents: t.amountCents + cut };
  });
  // Rate from the period itself, so the numbers match what the user sees.
  const days = Math.max(1, dayNumber(asOf < period.end ? asOf : period.end) - dayNumber(period.start) + 1);
  const perDay = removed / days;
  const ctx = buildContext(hypo, config, budget, asOf, period);
  return {
    scenario: s,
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
