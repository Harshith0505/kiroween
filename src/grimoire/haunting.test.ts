import { describe, expect, it } from 'vitest';
import { defaultCategoryConfig, demoTransactions } from '../finance';
import { buildContext, detectMutations } from '../mutation';
import { buildHauntingReport, HAUNTING_FOOTER } from './index';

describe('haunting report model', () => {
  const txs = demoTransactions();
  const ctx = buildContext(txs, defaultCategoryConfig(), { monthlyCents: 40000 }, '2025-03-31');
  const mutations = detectMutations(ctx);
  const report = buildHauntingReport(ctx, mutations, 'mutated', 'Mortimer', 4);
  const json = JSON.stringify(report);

  it('only exposes the whitelisted aggregate fields', () => {
    expect(Object.keys(report).sort()).toEqual(['budgetUsedPercent', 'categoryShares', 'creature', 'footer', 'health', 'mutations', 'stage', 'title', 'visitStreak']);
    for (const row of report.categoryShares) {
      expect(Object.keys(row).sort()).toEqual(['name', 'percent']);
      expect(Number.isInteger(row.percent)).toBe(true);
    }
  });

  it('contains no merchants, ids, dates or money amounts', () => {
    const lower = json.toLowerCase();
    const merchants = new Set(txs.map((t) => t.description.toLowerCase()));
    for (const m of merchants) expect(lower).not.toContain(m);
    for (const t of txs) {
      expect(json).not.toContain(t.id);
      expect(json).not.toContain(t.date);
    }
    expect(json).not.toContain('$');
    expect(json).not.toMatch(/\d{1,3}(,\d{3})*\.\d{2}/);
    expect(json).not.toMatch(/amount|cents|description|merchant/i);
  });

  it('percentages are sane and the footer disclaims advice', () => {
    expect(report.categoryShares.length).toBeGreaterThan(0);
    expect(report.categoryShares.length).toBeLessThanOrEqual(5);
    const sum = report.categoryShares.reduce((s, r) => s + r.percent, 0);
    expect(sum).toBeLessThanOrEqual(104);
    expect(report.categoryShares.map((r) => r.percent)).toEqual([...report.categoryShares.map((r) => r.percent)].sort((a, b) => b - a));
    expect(report.footer).toBe(HAUNTING_FOOTER);
    expect(report.footer).toContain('Not financial advice');
    expect(json).not.toContain('\u2014');
  });

  it('does not list essentials and handles an empty ledger', () => {
    expect(report.categoryShares.map((r) => r.name)).not.toContain('Rent');
    const empty = buildHauntingReport(buildContext([], defaultCategoryConfig(), { monthlyCents: 40000 }, '2025-03-31'), [], 'ghost', 'G', 0);
    expect(empty.categoryShares).toEqual([]);
    expect(empty.mutations).toEqual([]);
  });
});
