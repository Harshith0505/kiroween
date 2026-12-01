import { lateNightPurchases } from '../mutation';
import type { AnalysisContext } from '../mutation';
import { STAGES } from '../pet';
import type { Stage } from '../pet';
import { clamp, formatMoney, rng } from '../util';

export type EventKind = 'forgotten-subscription' | 'midnight-visitor' | 'receipt-poltergeist' | 'escape-attempt' | 'fake-system-error' | 'intervention';

export interface GameEvent {
  id: string;
  kind: EventKind;
  title: string;
  text: string;
  /** True for events that are theater and make no claim about the real world. */
  fictional: boolean;
  /** Reduced-motion and skip handling is the UI's job; events are always skippable. */
  skippable: true;
}

/** 0 disables events, 3 is maximum horror. */
export type HorrorIntensity = 0 | 1 | 2 | 3;

export const EVENT_COOLDOWN_MS: Record<EventKind, number> = {
  'forgotten-subscription': 24 * 3_600_000,
  'midnight-visitor': 12 * 3_600_000,
  'receipt-poltergeist': 6 * 3_600_000,
  'escape-attempt': 48 * 3_600_000,
  'fake-system-error': 24 * 3_600_000,
  intervention: 72 * 3_600_000,
};

const BASE_CHANCE: Record<EventKind, number> = {
  'forgotten-subscription': 0.5,
  'midnight-visitor': 0.5,
  'receipt-poltergeist': 0.4,
  'escape-attempt': 0.3,
  'fake-system-error': 0.4,
  intervention: 0.3,
};

const MIN_STAGE: Record<EventKind, Stage> = {
  'forgotten-subscription': 'ghost',
  'midnight-visitor': 'ghost',
  'receipt-poltergeist': 'ghost',
  'escape-attempt': 'mutated',
  'fake-system-error': 'possession',
  intervention: 'possession',
};

/** Probability of an event firing, scaled by intensity. */
export function eventChance(kind: EventKind, intensity: HorrorIntensity): number {
  return clamp(BASE_CHANCE[kind] * (intensity / 3), 0, 1);
}

/** Build the event text from calculated data, or null when the data does not support it. */
function build(kind: EventKind, ctx: AnalysisContext, asOf: string): GameEvent | null {
  const id = `${kind}:${asOf}`;
  const base = { id, kind, fictional: false, skippable: true as const };
  switch (kind) {
    case 'forgotten-subscription': {
      const r = ctx.recurring[0];
      if (!r) return null;
      return { ...base, title: 'Forgotten Subscription', text: `${r.merchant} has charged ${formatMoney(r.amountCents)} ${r.count} times on a ${r.cadence} cadence. I found it in the dark.` };
    }
    case 'midnight-visitor': {
      if (!ctx.timestampsReliable) return null;
      const late = lateNightPurchases(ctx);
      if (late.length === 0) return null;
      return { ...base, title: 'Midnight Visitor', text: `Something knocked after 23:00. ${late.length} late-night purchase${late.length === 1 ? '' : 's'} this period.` };
    }
    case 'receipt-poltergeist': {
      const spend = ctx.txs.filter((t) => t.amountCents < 0 && t.category !== 'transfer');
      if (spend.length === 0) return null;
      return { ...base, title: 'Receipt Poltergeist', text: `Receipts are floating. ${spend.length} spending records are circling the room.` };
    }
    case 'escape-attempt':
      return { ...base, title: 'Escape Attempt', text: `I tried to leave the console. The budget is ${Math.round(ctx.utilization * 100)}% used, and the walls are thin.` };
    case 'fake-system-error':
      return { ...base, fictional: true, title: 'Fake System Error', text: 'ERROR 666: WALLET INTEGRITY COMPROMISED. (This error is fictional. Your real accounts are untouched.)' };
    case 'intervention': {
      const c = ctx.health.overBudgetCategories.length;
      return { ...base, title: 'Intervention', text: `I gathered the mutations. Pace is ${Math.round(ctx.health.pace * 100)}% of budget${c > 0 ? ` and ${c} categor${c === 1 ? 'y is' : 'ies are'} over limit` : ''}. An exorcism is available whenever you are ready.` };
    }
  }
}

export interface EventInput {
  ctx: AnalysisContext;
  stage: Stage;
  intensity: HorrorIntensity;
  /** Epoch ms. */
  now: number;
  /** Epoch ms each kind last fired. */
  lastFired: Partial<Record<EventKind, number>>;
  seed: string | number;
}

/** Deterministic for the same input. Respects cooldowns, stage gating and intensity. */
export function rollEvents(input: EventInput): GameEvent[] {
  if (input.intensity === 0) return [];
  const out: GameEvent[] = [];
  const kinds = Object.keys(BASE_CHANCE) as EventKind[];
  for (const kind of kinds) {
    if (STAGES.indexOf(input.stage) < STAGES.indexOf(MIN_STAGE[kind])) continue;
    const last = input.lastFired[kind];
    if (last !== undefined && input.now - last < EVENT_COOLDOWN_MS[kind]) continue;
    if (rng(`${input.seed}|${kind}`)() >= eventChance(kind, input.intensity)) continue;
    const ev = build(kind, input.ctx, input.ctx.asOf);
    if (ev) out.push(ev);
  }
  return out;
}
