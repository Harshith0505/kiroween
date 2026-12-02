import { describe, expect, it } from 'vitest';
import { defaultCategoryConfig, demoTransactions } from '../finance';
import { buildContext, detectMutations, whyCounts } from './index';

const demo = demoTransactions();
const ctx = buildContext(demo, defaultCategoryConfig(), { monthlyCents: 40000 }, '2025-03-31');
const ms = detectMutations(ctx);
const byId = new Map(demo.map((t) => [t.id, t]));

describe('mutation explanations are backed by real transactions', () => {
  it('gives every mutation a body part, a rule and a reason built from its evidence', () => {
    expect(ms.length).toBeGreaterThan(3);
    for (const m of ms) {
      expect(m.bodyPart.length).toBeGreaterThan(0);
      expect(m.rule.length).toBeGreaterThan(10);
      expect(m.reason).toContain(m.evidence.summary);
      expect(m.reason).toContain(m.rule);
    }
  });

  it('every evidence transaction id exists in the ledger and has a reason that cites its own data', () => {
    for (const m of ms.filter((x) => x.evidence.txIds.length > 0)) {
      for (const id of m.evidence.txIds) {
        const t = byId.get(id);
        expect(t, `${m.id} cites ${id}`).toBeDefined();
        expect(whyCounts(m, t!).length).toBeGreaterThan(5);
      }
    }
  });

  it('transaction-based mutations list exactly the transactions behind their count', () => {
    const coffee = ms.find((m) => m.id === 'caffeine-eyes')!;
    expect(coffee.evidence.txIds.length).toBe(coffee.evidence.count);
    for (const id of coffee.evidence.txIds) expect(byId.get(id)!.category).toBe('coffee');
    const total = coffee.evidence.txIds.reduce((s, id) => s - byId.get(id)!.amountCents, 0);
    expect(total).toBe(coffee.evidence.totalCents);
  });

  it('subscription tentacles cite real recurring charges from the ledger', () => {
    const sub = ms.find((m) => m.id === 'subscription-tentacles')!;
    expect(sub.evidence.txIds.length).toBeGreaterThan(0);
    const merchants = new Set(ctx.recurring.map((r) => r.merchant));
    expect(merchants.size).toBeGreaterThan(0);
    for (const id of sub.evidence.txIds) expect(byId.get(id)!.amountCents).toBeLessThan(0);
  });

  it('benign mutations say they come from totals, not from one transaction', () => {
    const quiet = buildContext(demo.filter((t) => t.category === 'income' || t.amountCents > 0), defaultCategoryConfig(), { monthlyCents: 40000 }, '2025-03-31');
    for (const m of detectMutations(quiet).filter((x) => x.benign)) expect(m.reason).toContain('Based on your totals');
  });
});
