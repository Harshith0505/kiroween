import { dayNumber, isEssential } from '../finance';
import type { CategoryConfig, Transaction } from '../finance';
import type { Stage } from '../pet';

export * from './haunting';

export interface ArtifactDef {
  id: string;
  name: string;
  description: string;
  earned(p: ArtifactProgress): boolean;
}

/** Real progress measured from calculated data and completed rituals. Hypotheticals are never input. */
export interface ArtifactProgress {
  health: number;
  pace: number;
  transactionCount: number;
  hasCategoryBudgets: boolean;
  overBudgetCategories: number;
  ritualsCompleted: number;
  pactsKept: number;
  underBudgetPeriods: number;
}

export const ARTIFACTS: ArtifactDef[] = [
  { id: 'golden-skull', name: 'Golden Skull', description: 'Financial health of 90 or more with at least 10 transactions on record.', earned: (p) => p.health >= 90 && p.transactionCount >= 10 },
  { id: 'sacred-shield', name: 'Sacred Shield', description: 'Category budgets set and none exceeded.', earned: (p) => p.hasCategoryBudgets && p.overBudgetCategories === 0 && p.transactionCount > 0 },
  { id: 'silver-coffin', name: 'Silver Coffin', description: 'One recovery pact kept.', earned: (p) => p.pactsKept >= 1 },
  { id: 'potion-of-restraint', name: 'Potion of Restraint', description: 'Spend pace at 80% of budget or lower.', earned: (p) => p.pace <= 0.8 && p.transactionCount >= 10 },
  { id: 'treasure-chest', name: 'Treasure Chest', description: 'Two periods finished under budget.', earned: (p) => p.underBudgetPeriods >= 2 },
  { id: 'book-of-exorcisms', name: 'Book of Exorcisms', description: 'Three rituals completed.', earned: (p) => p.ritualsCompleted >= 3 },
];

export interface DiaryEntry {
  /** ISO date */
  date: string;
  text: string;
}

export interface Evolution {
  date: string;
  from: Stage;
  to: Stage;
  mutationIds: string[];
}

/** Daily check-in streak. Missing days reset the streak but never remove badges. */
export interface VisitStreak {
  /** ISO date of the last visit, or null before the first one. */
  last: string | null;
  streak: number;
  best: number;
}

export interface GrimoireState {
  artifacts: { id: string; date: string }[];
  diary: DiaryEntry[];
  evolutions: Evolution[];
  /** Badges of the Grimoire. Permanent once earned. */
  badges: { id: string; date: string }[];
  visits: VisitStreak;
}

export const emptyGrimoire = (): GrimoireState => ({ artifacts: [], diary: [], evolutions: [], badges: [], visits: { last: null, streak: 0, best: 0 } });

/** Fill fields that older saves do not have. Existing data is kept as is. */
export function normalizeGrimoire(raw: Partial<GrimoireState> | undefined): GrimoireState {
  const base = emptyGrimoire();
  const g = raw ?? {};
  return {
    artifacts: Array.isArray(g.artifacts) ? g.artifacts : base.artifacts,
    diary: Array.isArray(g.diary) ? g.diary : base.diary,
    evolutions: Array.isArray(g.evolutions) ? g.evolutions : base.evolutions,
    badges: Array.isArray(g.badges) ? g.badges : base.badges,
    visits: g.visits && typeof g.visits === 'object' ? { ...base.visits, ...g.visits } : base.visits,
  };
}

/**
 * Consecutive days without a delivery purchase, counted from the last delivery in the ledger
 * (or from the first transaction when there has never been one) to `asOf`. 0 without any data.
 */
export function noDeliveryStreak(txs: Transaction[], config: CategoryConfig, asOf: string): number {
  const upto = txs.filter((t) => t.date <= asOf);
  if (upto.length === 0) return 0;
  const deliveries = upto.filter((t) => t.category === 'delivery' && t.amountCents < 0 && !isEssential(t.category, config));
  const from = deliveries.length > 0 ? deliveries.reduce((m, t) => (t.date > m ? t.date : m), '') : upto.reduce((m, t) => (t.date < m ? t.date : m), asOf);
  return Math.max(0, dayNumber(asOf) - dayNumber(from));
}

/** Record that the user opened the app on `date`. Idempotent per day, ignores dates that go backwards. */
export function recordVisit(g: GrimoireState, date: string): GrimoireState {
  const { last, streak, best } = g.visits;
  if (last === date) return g;
  if (last !== null && date < last) return g;
  const next = last !== null && dayNumber(date) - dayNumber(last) === 1 ? streak + 1 : 1;
  return { ...g, visits: { last: date, streak: next, best: Math.max(best, next) } };
}

export interface BadgeProgress {
  ritualsCompleted: number;
  pactsKept: number;
  transactionCount: number;
  noDeliveryDays: number;
  visitStreak: number;
  goblinFeedings: number;
}

export interface BadgeDef {
  id: string;
  name: string;
  description: string;
  earned(p: BadgeProgress): boolean;
}

export const BADGES: BadgeDef[] = [
  { id: 'first-exorcism', name: 'First Exorcism', description: 'Complete one ritual.', earned: (p) => p.ritualsCompleted >= 1 },
  { id: 'pact-keeper', name: 'Pact Keeper', description: 'Keep one recovery pact for three days.', earned: (p) => p.pactsKept >= 1 },
  { id: 'delivery-detox-3', name: 'Cold Stove Cleansed', description: 'Three days with no delivery orders, with at least 10 transactions on record.', earned: (p) => p.transactionCount >= 10 && p.noDeliveryDays >= 3 },
  { id: 'delivery-detox-7', name: 'Kitchen Resurrection', description: 'Seven days with no delivery orders, with at least 10 transactions on record.', earned: (p) => p.transactionCount >= 10 && p.noDeliveryDays >= 7 },
  { id: 'night-watch-3', name: 'Three Nights Watch', description: 'Visit the Grimoire three days in a row.', earned: (p) => p.visitStreak >= 3 },
  { id: 'night-watch-7', name: 'Week of Wakes', description: 'Visit seven days in a row.', earned: (p) => p.visitStreak >= 7 },
  { id: 'goblin-fed', name: 'Shredder Apprentice', description: 'Feed the Goblin once.', earned: (p) => p.goblinFeedings >= 1 },
  { id: 'goblin-glutton', name: 'Paper Glutton', description: 'Feed the Goblin on seven different days.', earned: (p) => p.goblinFeedings >= 7 },
];

/** Award newly earned badges. Badges are permanent. */
export function awardBadges(g: GrimoireState, p: BadgeProgress, date: string): { grimoire: GrimoireState; awarded: BadgeDef[] } {
  const have = new Set(g.badges.map((b) => b.id));
  const awarded = BADGES.filter((b) => !have.has(b.id) && b.earned(p));
  if (awarded.length === 0) return { grimoire: g, awarded };
  return {
    grimoire: {
      ...g,
      badges: [...g.badges, ...awarded.map((b) => ({ id: b.id, date }))],
      diary: [...g.diary, ...awarded.map((b) => ({ date, text: `Earned the badge ${b.name}. ${b.description}` }))],
    },
    awarded,
  };
}

/** Award newly earned artifacts. Awards are permanent: they are never taken back. */
export function awardArtifacts(g: GrimoireState, p: ArtifactProgress, date: string): { grimoire: GrimoireState; awarded: ArtifactDef[] } {
  const have = new Set(g.artifacts.map((a) => a.id));
  const awarded = ARTIFACTS.filter((a) => !have.has(a.id) && a.earned(p));
  if (awarded.length === 0) return { grimoire: g, awarded };
  return {
    grimoire: {
      ...g,
      artifacts: [...g.artifacts, ...awarded.map((a) => ({ id: a.id, date }))],
      diary: [...g.diary, ...awarded.map((a) => ({ date, text: `Found the ${a.name}. ${a.description}` }))],
    },
    awarded,
  };
}

export function addDiary(g: GrimoireState, date: string, text: string): GrimoireState {
  return { ...g, diary: [...g.diary, { date, text }] };
}

/** Record a stage change in the evolution history. No entry when the stage is unchanged. */
export function recordEvolution(g: GrimoireState, date: string, from: Stage, to: Stage, mutationIds: string[]): GrimoireState {
  if (from === to) return g;
  return { ...g, evolutions: [...g.evolutions, { date, from, to, mutationIds: [...mutationIds] }], diary: [...g.diary, { date, text: `Evolved from ${from} to ${to}.` }] };
}
