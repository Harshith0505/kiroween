import type { Stage } from '../pet';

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

export interface GrimoireState {
  artifacts: { id: string; date: string }[];
  diary: DiaryEntry[];
  evolutions: Evolution[];
}

export const emptyGrimoire = (): GrimoireState => ({ artifacts: [], diary: [], evolutions: [] });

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
