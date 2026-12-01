import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { assignIds, defaultCategoryConfig, demoTransactions } from '../finance';
import { buildContext, detectMutations } from '../mutation';
import { PERSONALITY_IDS } from '../pet';
import type { Stage } from '../pet';
import { buildIncidentReport, candidateLines, generateLine, IDENTITY_WORDS } from './index';
import type { DialogueContext } from './index';

const config = defaultCategoryConfig();
const budget = { monthlyCents: 60000 };

function dc(txs: ReturnType<typeof assignIds>, stage: Stage, asOf = '2025-03-31'): DialogueContext {
  const analysis = buildContext(txs, config, budget, asOf);
  return { analysis, stage, mutations: detectMutations(analysis) };
}

describe('dialogue', () => {
  it('produces the spec coffee line from a real $7.25 purchase', () => {
    const txs = assignIds([{ date: '2025-03-02', description: 'Cafe Cobweb latte', amountCents: -725, category: 'coffee' }]);
    const lines = candidateLines(dc(txs, 'ghost'), 'sarcastic-accountant').map((l) => l.text);
    expect(lines).toContain('$7.25 at the coffee shop. Again. I hope they name a chair after you.');
  });

  it('includes the subscription and possession example lines when grounded', () => {
    const d = dc(demoTransactions(), 'possession');
    const all = candidateLines(d, 'sarcastic-accountant').map((l) => l.text);
    expect(all).toContain('I AM THE FREE TRIAL YOU FORGOT TO CANCEL.');
    expect(all).toContain('ERROR 666: WALLET INTEGRITY COMPROMISED.');
    const ghost = candidateLines(dc(demoTransactions(), 'ghost'), 'sarcastic-accountant').map((l) => l.text);
    expect(ghost).toContain('Your subscriptions have formed a small religious organization.');
  });

  it('healthy ghost says it was fed well', () => {
    const txs = assignIds([{ date: '2025-03-02', description: 'Cafe A latte', amountCents: -500, category: 'coffee' }]);
    expect(candidateLines(dc(txs, 'ghost'), 'chaotic-goblin').map((l) => l.text)).toContain('YOU HAVE FED ME WELL, HUMAN.');
  });

  it('does not claim data that is absent', () => {
    const txs = assignIds([{ date: '2025-03-02', description: 'Greenleaf Grocers', amountCents: -5000, category: 'groceries' }]);
    const topics = candidateLines(dc(txs, 'ghost'), 'sarcastic-accountant').map((l) => l.topic);
    expect(topics).not.toContain('coffee');
    expect(topics).not.toContain('subscriptions');
    expect(topics).not.toContain('late');
  });

  it('never roasts essential-only spending, including medical', () => {
    const cats = ['rent', 'groceries', 'utilities', 'transport', 'health'];
    fc.assert(
      fc.property(fc.array(fc.tuple(fc.constantFrom(...cats), fc.integer({ min: 100, max: 90000 })), { minLength: 1, maxLength: 30 }), fc.constantFrom(...PERSONALITY_IDS), fc.constantFrom<Stage>('ghost', 'glitching', 'mutated'), (rows, p, stage) => {
        const txs = assignIds(rows.map(([category, c], i) => ({ date: `2025-03-${String((i % 28) + 1).padStart(2, '0')}`, time: '23:50', description: `Place ${category}`, amountCents: -c, category })));
        const lines = candidateLines(dc(txs, stage), p);
        expect(lines.some((l) => l.roast)).toBe(false);
      }),
    );
  });

  it('never uses identity attacks and every line is grounded in used facts', () => {
    for (const stage of ['ghost', 'glitching', 'mutated', 'possession'] as Stage[]) {
      for (const p of PERSONALITY_IDS) {
        for (const l of candidateLines(dc(demoTransactions(), stage), p)) {
          expect(IDENTITY_WORDS.some((w) => new RegExp(`\\b${w}\\b`, 'i').test(l.text))).toBe(false);
          expect(l.text).not.toMatch(/[{}]/);
          expect(l.text).not.toContain('\u2014');
        }
      }
    }
  });

  it('varies by seed and avoids recent repeats', () => {
    const d = dc(demoTransactions(), 'glitching');
    const a = generateLine(d, 'sarcastic-accountant', 1);
    expect(generateLine(d, 'sarcastic-accountant', 1).id).toBe(a.id);
    const seen = new Set<string>();
    let recent: string[] = [];
    for (let i = 0; i < 6; i++) {
      const l = generateLine(d, 'sarcastic-accountant', i, recent);
      expect(recent).not.toContain(l.id);
      recent = [l.id, ...recent].slice(0, 3);
      seen.add(l.id);
    }
    expect(seen.size).toBeGreaterThan(2);
  });

  it('incident report cites calculated values', () => {
    const report = buildIncidentReport(dc(demoTransactions(), 'possession')).join('\n');
    expect(report).toContain('INCIDENT REPORT');
    expect(report).toContain('Caffeine Eyes');
    expect(report).toContain('not financial advice');
  });
});
