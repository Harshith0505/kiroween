import type { Transaction } from '../finance';
import { lateNightPurchases, merchantsOf, purchases, totalOf } from '../mutation';
import type { AnalysisContext, Mutation } from '../mutation';
import type { PersonalityId, Stage } from '../pet';
import { formatMoney, pickAvoiding } from '../util';
import { TEMPLATES } from './templates';
import type { Template } from './templates';

export * from './personalities';
export * from './templates';

export interface DialogueContext {
  analysis: AnalysisContext;
  stage: Stage;
  mutations: Mutation[];
}

export interface Line {
  id: string;
  topic: string;
  text: string;
  roast: boolean;
  /** The calculated values this line is built from. */
  facts: Record<string, string>;
}

/** Words that attack a person rather than spending. Lines must never contain them. */
export const IDENTITY_WORDS = ['stupid', 'idiot', 'lazy', 'pathetic', 'loser', 'worthless', 'fat', 'dumb', 'moron', 'disgusting'];

function titleCase(s: string): string {
  return s.replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

function latest(txs: Transaction[]): Transaction | undefined {
  return [...txs].sort((a, b) => `${b.date} ${b.time ?? ''} ${b.id}`.localeCompare(`${a.date} ${a.time ?? ''} ${a.id}`))[0];
}

/** Every fact comes from calculated data. Keys are omitted when the data is absent. */
export function collectFacts(dc: DialogueContext): Record<string, string> {
  const a = dc.analysis;
  const f: Record<string, string> = {};
  const coffee = purchases(a, 'coffee');
  if (coffee.length > 0) {
    f.coffeeAmount = formatMoney(-(latest(coffee) as Transaction).amountCents);
    f.coffeeCount = String(coffee.length);
    f.coffeeTotal = formatMoney(totalOf(coffee));
    f.coffeeMerchant = titleCase(merchantsOf(coffee)[0]);
  }
  const delivery = purchases(a, 'delivery');
  if (delivery.length > 0) {
    f.deliveryCount = String(delivery.length);
    f.deliveryTotal = formatMoney(totalOf(delivery));
    f.deliveryMerchant = titleCase(merchantsOf(delivery)[0]);
  }
  if (a.recurring.length > 0) {
    f.subCount = String(a.recurring.length);
    const monthly = a.recurring.reduce((s, r) => s + (r.cadence === 'weekly' ? Math.round((r.amountCents * 52) / 12) : r.amountCents), 0);
    f.subMonthly = formatMoney(monthly);
  }
  const shop = purchases(a, 'shopping');
  if (shop.length > 0) {
    f.shopCount = String(shop.length);
    f.shopTotal = formatMoney(totalOf(shop));
    f.shopMerchant = titleCase(merchantsOf(shop)[0]);
  }
  if (a.timestampsReliable) {
    const late = lateNightPurchases(a);
    if (late.length > 0) f.lateCount = String(late.length);
  }
  if (a.summary.essentialCents > 0) f.essTotal = formatMoney(a.summary.essentialCents);
  if (a.health.health >= 85) f.healthy = 'yes';
  f.pacePct = `${Math.round(a.health.pace * 100)}%`;
  f.utilPct = `${Math.round(a.utilization * 100)}%`;
  f.txCount = String(a.txs.length);
  return f;
}

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
}

function render(t: Template, facts: Record<string, string>): Line | null {
  const keys = placeholders(t.text);
  if (keys.some((k) => facts[k] === undefined) || (t.needs ?? []).some((k) => facts[k] === undefined)) return null;
  const used: Record<string, string> = {};
  const text = t.text.replace(/\{(\w+)\}/g, (_, k: string) => {
    used[k] = facts[k];
    return facts[k];
  });
  return { id: t.id, topic: t.topic, text, roast: t.roast, facts: used };
}

/** All lines the creature could say right now. Only lines grounded in available data appear. */
export function candidateLines(dc: DialogueContext, personality: PersonalityId): Line[] {
  const facts = collectFacts(dc);
  const out: Line[] = [];
  for (const t of TEMPLATES) {
    if (t.personality !== '*' && t.personality !== personality) continue;
    if (t.stages && !t.stages.includes(dc.stage)) continue;
    const line = render(t, facts);
    if (line) out.push(line);
  }
  return out;
}

/**
 * Pick a line with seeded variation, avoiding ids in `recent`. Generic lines are only used
 * when nothing more specific exists.
 */
export function generateLine(dc: DialogueContext, personality: PersonalityId, seed: string | number, recent: string[] = []): Line {
  const all = candidateLines(dc, personality);
  const specific = all.filter((l) => l.topic !== 'generic');
  const pool = specific.length > 0 ? specific : all;
  // In possession the stage lines take priority over ordinary roasts.
  const staged = dc.stage === 'possession' ? pool.filter((l) => l.topic === 'possession') : pool;
  return pickAvoiding(staged.length > 0 ? staged : pool, (l) => l.id, recent, seed) as Line;
}

/** A factual report of what the creature sees. Built only from calculated values. */
export function buildIncidentReport(dc: DialogueContext): string[] {
  const a = dc.analysis;
  const lines = [
    'INCIDENT REPORT',
    `Period: ${a.period.start} to ${a.period.end}`,
    `Discretionary spend: ${formatMoney(a.summary.discretionaryCents)} of ${formatMoney(a.budget.monthlyCents)} budget (${Math.round(a.utilization * 100)}%)`,
    `Spend pace: ${Math.round(a.health.pace * 100)}% of budget for this point in the period`,
    `Essential spend: ${formatMoney(a.summary.essentialCents)} (never counted against you)`,
  ];
  for (const m of dc.mutations.filter((x) => !x.benign)) lines.push(`${m.name}: ${m.evidence.summary}. Recovery: ${m.recovery.label}.`);
  if (a.health.overBudgetCategories.length > 0) {
    const names = a.health.overBudgetCategories.map((id) => a.config.categories.find((c) => c.id === id)?.name ?? id);
    lines.push(`Over category budget: ${names.join(', ')}`);
  }
  lines.push('This is not financial advice. No transactions were changed.');
  return lines;
}
