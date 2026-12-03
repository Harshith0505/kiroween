import type { Mutation } from '../mutation';
import type { PetState, Stage } from '../pet';

export const STAGE_LABEL: Record<Stage, string> = { ghost: 'Calm ghost', glitching: 'Glitching', mutated: 'Mutated', possession: 'Possessed' };

/** A word for the mood number. Display only, the number itself is unchanged. */
export function moodWord(p: PetState): string {
  if (p.sleeping) return 'Asleep';
  if (p.mood >= 65) return 'Content';
  if (p.mood >= 30) return 'Restless';
  return 'Furious';
}

/** The mutation that best explains the mood: the most severe non-benign one, else null (all calm). */
export function topCause(mutations: Mutation[]): Mutation | null {
  const bad = mutations.filter((m) => !m.benign);
  if (bad.length === 0) return null;
  return [...bad].sort((a, b) => b.severity - a.severity || b.evidence.count - a.evidence.count || a.id.localeCompare(b.id))[0];
}
