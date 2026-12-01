import type { AnalysisContext, Mutation } from '../mutation';
import type { Stage } from '../pet';

/**
 * The shareable Haunting Report. This model is built to be safe to post: it holds only a stage,
 * rounded percentages, mutation names and a streak. It has no merchant names, no dollar amounts,
 * no dates and no transaction ids, and it is the only input the card renderer receives.
 */
export interface HauntingReport {
  title: string;
  creature: string;
  stage: Stage;
  /** 0 to 100. */
  health: number;
  /** Rounded percent of the discretionary budget used. */
  budgetUsedPercent: number;
  /** Share of discretionary spend by category, whole percents, largest first. At most 5 rows. */
  categoryShares: { name: string; percent: number }[];
  mutations: string[];
  /** Days in a row opening the app. */
  visitStreak: number;
  footer: string;
}

export const HAUNTING_FOOTER = 'Fictional creature. Real arithmetic. Not financial advice.';

export function buildHauntingReport(ctx: AnalysisContext, mutations: Mutation[], stage: Stage, creature: string, visitStreak: number): HauntingReport {
  const rows = Object.entries(ctx.summary.byCategory)
    .filter(([id, cents]) => cents > 0 && !ctx.config.categories.find((c) => c.id === id)?.essential && id !== 'income' && id !== 'transfer' && id !== 'refund')
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const total = rows.reduce((s, [, c]) => s + c, 0);
  const shares = rows.slice(0, 5).map(([id, cents]) => ({ name: ctx.config.categories.find((c) => c.id === id)?.name ?? 'Other', percent: total === 0 ? 0 : Math.round((cents / total) * 100) }));
  return {
    title: 'HAUNTING REPORT',
    creature: creature.slice(0, 16),
    stage,
    health: Math.round(ctx.health.health),
    budgetUsedPercent: Math.round(ctx.utilization * 100),
    categoryShares: shares,
    mutations: mutations.filter((m) => !m.benign).map((m) => m.name),
    visitStreak,
    footer: HAUNTING_FOOTER,
  };
}
