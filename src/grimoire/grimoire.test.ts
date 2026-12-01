import { describe, expect, it } from 'vitest';
import { addDiary, awardArtifacts, emptyGrimoire, recordEvolution } from './index';
import type { ArtifactProgress } from './index';

const none: ArtifactProgress = { health: 50, pace: 1.5, transactionCount: 20, hasCategoryBudgets: false, overBudgetCategories: 0, ritualsCompleted: 0, pactsKept: 0, underBudgetPeriods: 0 };

describe('grimoire', () => {
  it('awards nothing without progress', () => {
    expect(awardArtifacts(emptyGrimoire(), none, '2025-03-01').awarded).toEqual([]);
  });

  it('awards on real progress once, and keeps awards', () => {
    const good = { ...none, health: 95, pace: 0.6, ritualsCompleted: 3, pactsKept: 1, underBudgetPeriods: 2, hasCategoryBudgets: true };
    const a = awardArtifacts(emptyGrimoire(), good, '2025-03-01');
    expect(a.awarded.map((x) => x.id).sort()).toEqual(['book-of-exorcisms', 'golden-skull', 'potion-of-restraint', 'sacred-shield', 'silver-coffin', 'treasure-chest']);
    const b = awardArtifacts(a.grimoire, none, '2025-03-02');
    expect(b.grimoire.artifacts).toHaveLength(6);
    expect(awardArtifacts(a.grimoire, good, '2025-03-02').awarded).toEqual([]);
  });

  it('records diary and evolution history', () => {
    let g = addDiary(emptyGrimoire(), '2025-03-01', 'Hello.');
    g = recordEvolution(g, '2025-03-02', 'ghost', 'glitching', ['caffeine-eyes']);
    expect(recordEvolution(g, '2025-03-03', 'glitching', 'glitching', [])).toBe(g);
    expect(g.evolutions).toHaveLength(1);
    expect(g.diary).toHaveLength(2);
  });
});
