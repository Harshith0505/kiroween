import { describe, expect, it } from 'vitest';
import { assignIds, defaultCategoryConfig } from '../finance';
import { addDiary, awardArtifacts, awardBadges, BADGES, emptyGrimoire, noDeliveryStreak, normalizeGrimoire, recordEvolution, recordVisit } from './index';
import type { BadgeProgress } from './index';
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

describe('streaks and badges', () => {
  const cfg = defaultCategoryConfig();
  const tx = (date: string, category: string) => ({ date, description: category === 'delivery' ? 'Snackdash order' : 'Shop B', amountCents: -1500, category });

  it('counts days since the last delivery', () => {
    const txs = assignIds([tx('2025-03-01', 'delivery'), tx('2025-03-02', 'shopping'), tx('2025-03-06', 'shopping')]);
    expect(noDeliveryStreak(txs, cfg, '2025-03-06')).toBe(5);
    expect(noDeliveryStreak(txs, cfg, '2025-03-01')).toBe(0);
    expect(noDeliveryStreak([], cfg, '2025-03-06')).toBe(0);
  });

  it('counts from the first transaction when there was never a delivery', () => {
    const txs = assignIds([tx('2025-03-02', 'shopping'), tx('2025-03-06', 'shopping')]);
    expect(noDeliveryStreak(txs, cfg, '2025-03-06')).toBe(4);
  });

  it('visit streak grows daily, resets after a gap, and is idempotent', () => {
    let g = recordVisit(emptyGrimoire(), '2025-03-01');
    expect(g.visits).toEqual({ last: '2025-03-01', streak: 1, best: 1 });
    expect(recordVisit(g, '2025-03-01')).toBe(g);
    g = recordVisit(recordVisit(g, '2025-03-02'), '2025-03-03');
    expect(g.visits.streak).toBe(3);
    g = recordVisit(g, '2025-03-10');
    expect(g.visits).toEqual({ last: '2025-03-10', streak: 1, best: 3 });
    expect(recordVisit(g, '2025-03-05')).toBe(g);
    expect(recordVisit(recordVisit(emptyGrimoire(), '2025-02-28'), '2025-03-01').visits.streak).toBe(2);
  });

  const none: BadgeProgress = { ritualsCompleted: 0, pactsKept: 0, transactionCount: 20, noDeliveryDays: 0, visitStreak: 1, goblinFeedings: 0 };

  it('awards badges once from real progress and keeps them', () => {
    expect(awardBadges(emptyGrimoire(), none, '2025-03-01').awarded).toEqual([]);
    const good = { ...none, ritualsCompleted: 1, pactsKept: 1, noDeliveryDays: 7, visitStreak: 7, goblinFeedings: 7 };
    const a = awardBadges(emptyGrimoire(), good, '2025-03-01');
    expect(a.awarded.map((b) => b.id).sort()).toEqual(BADGES.map((b) => b.id).sort());
    expect(a.grimoire.diary).toHaveLength(BADGES.length);
    expect(awardBadges(a.grimoire, good, '2025-03-02').awarded).toEqual([]);
    expect(awardBadges(a.grimoire, none, '2025-03-02').grimoire.badges).toHaveLength(BADGES.length);
  });

  it('delivery badges need enough data to mean something', () => {
    expect(awardBadges(emptyGrimoire(), { ...none, transactionCount: 2, noDeliveryDays: 9 }, 'd').awarded).toEqual([]);
  });

  it('normalizes older grimoires without losing data', () => {
    const old = { artifacts: [{ id: 'silver-coffin', date: 'x' }], diary: [{ date: 'x', text: 'y' }], evolutions: [] };
    const n = normalizeGrimoire(old);
    expect(n.artifacts).toEqual(old.artifacts);
    expect(n.badges).toEqual([]);
    expect(n.visits.streak).toBe(0);
    expect(normalizeGrimoire(undefined)).toEqual(emptyGrimoire());
  });
});
