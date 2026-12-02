import { formatMoney } from '../util';
import { discretionarySpend, isWeekend, lateNightPurchases, merchantsOf, purchases, totalOf } from './context';
import type { AnalysisContext, MutationDef, MutationEvidence, Severity, Mutation } from './types';
import { normalizeMerchant } from '../finance';
import type { Transaction } from '../finance';

function level(n: number, t1: number, t2: number, t3: number): Severity | null {
  return n >= t3 ? 3 : n >= t2 ? 2 : n >= t1 ? 1 : null;
}

function evidenceOf(label: string, txs: Transaction[]): MutationEvidence {
  const total = totalOf(txs);
  return {
    summary: `${txs.length} ${label} totaling ${formatMoney(total)}`,
    totalCents: total,
    count: txs.length,
    merchants: merchantsOf(txs).slice(0, 3),
    txIds: txs.map((t) => t.id),
  };
}

/** Merchant bought most often outside the categories that have their own mutation. */
function repeatPurchases(ctx: AnalysisContext): Transaction[] {
  const own = new Set(['coffee', 'delivery', 'subscriptions', 'income', 'refund', 'transfer']);
  const groups = new Map<string, Transaction[]>();
  for (const t of ctx.txs) {
    if (t.amountCents >= 0 || own.has(t.category) || purchases(ctx, t.category).length === 0) continue;
    const key = merchantsOf([t])[0];
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  let best: Transaction[] = [];
  for (const [k, v] of [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (v.length > best.length || (v.length === best.length && k < merchantsOf(best)[0])) best = v;
  }
  return best;
}

/** Purchases below this count as small impulse buys. */
export const SMALL_CENTS = 1000;

export const MUTATION_REGISTRY: MutationDef[] = [
  {
    id: 'caffeine-eyes',
    bodyPart: 'eyes',
    rule: '6 or more coffee purchases in the budget period. 12 and 20 raise the severity.',
    countsAs: 'coffee purchase',
    name: 'Caffeine Eyes',
    benign: false,
    layers: ['eyes.caffeine'],
    animations: ['twitch', 'vibrate'],
    personality: { mood: -4, energy: 6, traits: ['jittery'] },
    recovery: { id: 'brew-at-home', label: 'Brew at home', description: 'Skip the coffee shop for three days and keep the receipts honest.' },
    detect(ctx) {
      const list = purchases(ctx, 'coffee');
      const severity = level(list.length, 6, 12, 20);
      return severity ? { severity, evidence: evidenceOf('coffee purchases', list) } : null;
    },
  },
  {
    id: 'impulse-horns',
    bodyPart: 'head',
    rule: '3 or more shopping purchases in the budget period. 6 and 10 raise the severity.',
    countsAs: 'shopping purchase',
    name: 'Impulse Horns',
    benign: false,
    layers: ['head.horns'],
    animations: ['horn-glow'],
    personality: { mood: -3, energy: 2, traits: ['impulsive'] },
    recovery: { id: 'cooling-off', label: 'Cooling-off ritual', description: 'Wait 24 hours before the next shopping purchase.' },
    detect(ctx) {
      const list = purchases(ctx, 'shopping');
      const severity = level(list.length, 3, 6, 10);
      return severity ? { severity, evidence: evidenceOf('shopping purchases', list) } : null;
    },
  },
  {
    id: 'subscription-tentacles',
    bodyPart: 'body',
    rule: '3 or more recurring charges (same merchant and amount, weekly or monthly spacing) found in your ledger. 5 and 7 raise the severity.',
    countsAs: 'recurring charge',
    name: 'Subscription Tentacles',
    benign: false,
    layers: ['body.tentacles'],
    animations: ['writhe'],
    personality: { mood: -3, energy: -2, traits: ['clingy', 'cultish'] },
    recovery: { id: 'cancel-one', label: 'Sever a tentacle', description: 'Cancel one subscription you have not used this month.' },
    detect(ctx) {
      const severity = level(ctx.recurring.length, 3, 5, 7);
      if (!severity) return null;
      const monthly = ctx.recurring.reduce((s, r) => s + (r.cadence === 'weekly' ? Math.round((r.amountCents * 52) / 12) : r.amountCents), 0);
      return {
        severity,
        evidence: {
          summary: `${ctx.recurring.length} recurring charges, about ${formatMoney(monthly)} per month`,
          totalCents: monthly,
          count: ctx.recurring.length,
          merchants: ctx.recurring.slice(0, 3).map((r) => r.merchant),
          // Real occurrences of each detected charge, newest first.
          txIds: ctx.ledger
            .filter((t) => ctx.recurring.some((r) => normalizeMerchant(t.description) === r.merchant && -t.amountCents === r.amountCents))
            .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
            .slice(0, 12)
            .map((t) => t.id),
        },
      };
    },
  },
  {
    id: 'delivery-jaws',
    bodyPart: 'mouth and claws',
    rule: '4 or more delivery orders in the budget period. 8 and 14 raise the severity.',
    countsAs: 'delivery order',
    name: 'Delivery Jaws and Claws',
    benign: false,
    layers: ['mouth.jaws', 'arms.claws'],
    animations: ['chomp'],
    personality: { mood: -2, energy: -3, traits: ['ravenous'] },
    recovery: { id: 'cook-night', label: 'Cook one night', description: 'Replace two delivery orders with a home meal.' },
    detect(ctx) {
      const list = purchases(ctx, 'delivery');
      const severity = level(list.length, 4, 8, 14);
      return severity ? { severity, evidence: evidenceOf('delivery orders', list) } : null;
    },
  },
  {
    id: 'hypnotic-eyes',
    bodyPart: 'eyes',
    rule: '5 or more purchases at one merchant in the budget period, outside categories that have their own mutation. 10 and 16 raise the severity.',
    countsAs: 'repeat purchase at the same merchant',
    name: 'Hypnotic Eyes',
    benign: false,
    layers: ['eyes.hypnotic'],
    animations: ['spiral'],
    personality: { mood: -2, energy: 0, traits: ['fixated'] },
    recovery: { id: 'break-the-loop', label: 'Break the loop', description: 'Skip your most repeated merchant for one week.' },
    detect(ctx) {
      const list = repeatPurchases(ctx);
      const severity = level(list.length, 5, 10, 16);
      return severity ? { severity, evidence: evidenceOf('repeat purchases at one merchant', list) } : null;
    },
  },
  {
    id: 'nocturnal-wings',
    bodyPart: 'back',
    rule: '2 or more discretionary purchases between 23:00 and 04:00, only when most purchases carry a time. 4 and 8 raise the severity.',
    countsAs: 'late-night purchase',
    name: 'Nocturnal Wings',
    benign: false,
    layers: ['back.wings'],
    animations: ['flap'],
    personality: { mood: -2, energy: -4, traits: ['nocturnal'] },
    recovery: { id: 'sleep-first', label: 'Sleep on it', description: 'No discretionary purchases between 23:00 and 04:00 this week.' },
    detect(ctx) {
      // Only meaningful when timestamps are present on most transactions.
      if (!ctx.timestampsReliable) return null;
      const list = lateNightPurchases(ctx);
      const severity = level(list.length, 2, 4, 8);
      return severity ? { severity, evidence: evidenceOf('late-night purchases', list) } : null;
    },
  },
  {
    id: 'impulse-imp',
    bodyPart: 'side',
    rule: '8 or more discretionary purchases under $10.00 in the budget period. 14 and 22 raise the severity.',
    countsAs: 'small purchase',
    name: 'Impulse Imp',
    benign: false,
    layers: ['side.imp'],
    animations: ['hop'],
    personality: { mood: -2, energy: 3, traits: ['mischievous'] },
    recovery: { id: 'round-up-pause', label: 'Pause the small stuff', description: 'Skip small impulse purchases for three days. Tiny amounts add up.' },
    detect(ctx) {
      const list = discretionarySpend(ctx).filter((t) => -t.amountCents < SMALL_CENTS);
      const severity = level(list.length, 8, 14, 22);
      return severity ? { severity, evidence: evidenceOf(`small purchases under ${formatMoney(SMALL_CENTS)}`, list) } : null;
    },
  },
  {
    id: 'weekend-wraith',
    bodyPart: 'lower body',
    rule: '5 or more weekend purchases, and at least half of all discretionary purchases on a weekend. 9 and 14 raise the severity.',
    countsAs: 'weekend purchase',
    name: 'Weekend Wraith',
    benign: false,
    layers: ['body.wisp'],
    animations: ['drift'],
    personality: { mood: -2, energy: -1, traits: ['haunting'] },
    recovery: { id: 'plan-saturday', label: 'Plan the weekend', description: 'Pick one weekend activity that costs nothing and put it on the calendar.' },
    detect(ctx) {
      const all = discretionarySpend(ctx);
      const list = all.filter((t) => isWeekend(t.date));
      const share = all.length === 0 ? 0 : list.length / all.length;
      // A weekend is 2 of 7 days, so only a clear majority of purchases counts as haunting.
      if (share < 0.5) return null;
      const severity = level(list.length, 5, 9, 14);
      if (!severity) return null;
      const evidence = evidenceOf('weekend purchases', list);
      return { severity, evidence: { ...evidence, summary: `${evidence.summary}, ${Math.round(share * 100)}% of discretionary purchases` } };
    },
  },
  {
    id: 'gaming-gremlin',
    bodyPart: 'hand',
    rule: '3 or more entertainment purchases in the budget period. 6 and 10 raise the severity.',
    countsAs: 'entertainment purchase',
    name: 'Gaming Gremlin',
    benign: false,
    layers: ['hand.controller'],
    animations: ['button-mash'],
    personality: { mood: -1, energy: 2, traits: ['distracted'] },
    recovery: { id: 'backlog-first', label: 'Play the backlog', description: 'Finish something you already own before buying the next one.' },
    detect(ctx) {
      const list = purchases(ctx, 'entertainment');
      const severity = level(list.length, 3, 6, 10);
      return severity ? { severity, evidence: evidenceOf('entertainment purchases', list) } : null;
    },
  },
  {
    id: 'restaurant-revenant',
    bodyPart: 'head',
    rule: '3 or more restaurant meals in the budget period. 6 and 10 raise the severity.',
    countsAs: 'restaurant meal',
    name: 'Restaurant Revenant',
    benign: false,
    layers: ['head.toque'],
    animations: ['simmer'],
    personality: { mood: -2, energy: -1, traits: ['peckish'] },
    recovery: { id: 'pack-lunch', label: 'Pack a lunch', description: 'Replace two restaurant meals with food from home.' },
    detect(ctx) {
      const list = purchases(ctx, 'dining');
      const severity = level(list.length, 3, 6, 10);
      return severity ? { severity, evidence: evidenceOf('restaurant meals', list) } : null;
    },
  },
  {
    id: 'healthy-halo',
    bodyPart: 'head',
    rule: 'Financial health of 85 or more out of 100. 92 and 98 raise the severity.',
    countsAs: 'aggregate health score',
    name: 'Healthy Halo',
    benign: true,
    layers: ['head.halo'],
    animations: ['halo-pulse'],
    personality: { mood: 6, energy: 4, traits: ['serene'] },
    recovery: { id: 'keep-going', label: 'Keep the halo', description: 'Keep the current pace. Nothing needs exorcising.' },
    detect(ctx) {
      const severity = level(ctx.health.health, 85, 92, 98);
      if (!severity || ctx.txs.length === 0) return null;
      return {
        severity,
        evidence: { summary: `Financial health ${ctx.health.health} out of 100`, totalCents: ctx.summary.discretionaryCents, count: ctx.txs.length, merchants: [], txIds: [] },
      };
    },
  },
  {
    id: 'healthy-treasure',
    bodyPart: 'body',
    rule: 'Discretionary spend at or below 75% of the budget expected by now. 55% and 40% raise the severity.',
    countsAs: 'aggregate spend pace',
    name: 'Treasure Hoard',
    benign: true,
    layers: ['body.treasure'],
    animations: ['sparkle'],
    personality: { mood: 5, energy: 2, traits: ['smug'] },
    recovery: { id: 'stash-it', label: 'Stash the surplus', description: 'Move the unspent budget toward savings, outside this app.' },
    detect(ctx) {
      if (ctx.summary.discretionaryCents === 0 || ctx.health.pace > 0.75) return null;
      const severity: Severity = ctx.health.pace <= 0.4 ? 3 : ctx.health.pace <= 0.55 ? 2 : 1;
      const left = Math.max(0, ctx.budget.monthlyCents - ctx.summary.discretionaryCents);
      return {
        severity,
        evidence: { summary: `Pace ${Math.round(ctx.health.pace * 100)}% of budget, ${formatMoney(left)} unspent`, totalCents: left, count: ctx.txs.length, merchants: [], txIds: [] },
      };
    },
  },
];

/** Plain-language reason, built only from the evidence the detector returned. */
function explain(def: MutationDef, severity: Severity, ev: MutationEvidence): string {
  const basis = ev.txIds.length > 0 ? `Found in your ledger: ${ev.summary}.` : `Based on your totals, not on one transaction: ${ev.summary}.`;
  return `${basis} Rule: ${def.rule} Your numbers reach severity ${severity} of 3.`;
}

/** Why one specific transaction counts toward a mutation. Reads the transaction itself, never invents data. */
export function whyCounts(m: Mutation, t: Transaction): string {
  switch (m.id) {
    case 'nocturnal-wings':
      return `Bought at ${t.time ?? 'an unknown time'}, inside the 23:00 to 04:00 window`;
    case 'weekend-wraith':
      return `${t.date} is a weekend day`;
    case 'impulse-imp':
      return `${formatMoney(-t.amountCents)} is under ${formatMoney(SMALL_CENTS)}`;
    case 'hypnotic-eyes':
    case 'subscription-tentacles':
      return `Same merchant again: ${t.description}`;
    default:
      return `Counts as a ${m.countsAs}`;
  }
}

/** Deterministic and coexisting: every matching mutation applies, ordered by registry order. */
export function detectMutations(ctx: AnalysisContext, registry: MutationDef[] = MUTATION_REGISTRY): Mutation[] {
  const out: Mutation[] = [];
  for (const def of registry) {
    const hit = def.detect(ctx);
    if (!hit) continue;
    out.push({
      id: def.id,
      name: def.name,
      severity: hit.severity,
      layers: [...def.layers],
      animations: [...def.animations],
      personality: { ...def.personality, traits: [...def.personality.traits] },
      evidence: hit.evidence,
      recovery: { ...def.recovery },
      benign: def.benign,
      bodyPart: def.bodyPart,
      rule: def.rule,
      countsAs: def.countsAs,
      reason: explain(def, hit.severity, hit.evidence),
    });
  }
  return out;
}
