// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { buildIncidentReport } from '../dialogue';
import { demoTransactions } from '../finance';
import { caseSeverity, IncidentFile, parseIncident } from './CaseFile';
import { defaultState, derive } from './state';

afterEach(cleanup);

describe('incident case file', () => {
  const state = { ...defaultState(0), transactions: demoTransactions() };
  const d = derive(state, '2025-03-30');
  const lines = buildIncidentReport({ analysis: d.ctx, stage: 'possession', mutations: d.mutations });

  it('shows every line of buildIncidentReport, and only those, as title, fields, suspects and footer', () => {
    const parsed = parseIncident(lines);
    expect(parsed).toHaveLength(lines.length);
    expect(parsed[0]).toEqual({ kind: 'title', text: 'INCIDENT REPORT' });
    expect(parsed.at(-1)?.kind).toBe('foot');
    expect(parsed.filter((p) => p.kind === 'suspect')).toHaveLength(d.mutations.filter((m) => !m.benign).length);
    const { container } = render(<IncidentFile lines={lines} name="Gremlin" stage="possession" corruption={d.ctx.health.corruption} health={d.ctx.health.health} />);
    const text = container.textContent!.replace(/\s+/g, ' ');
    for (const p of parsed) {
      expect(text).toContain(p.text);
      if (p.label) expect(text).toContain(p.label);
      if (p.recovery) expect(text).toContain(p.recovery);
    }
  });

  it('derives severity from corruption and hides the decorative redaction from assistive tech', () => {
    expect(caseSeverity(0)).toBe(1);
    expect(caseSeverity(45)).toBe(2);
    expect(caseSeverity(100)).toBe(4);
    const { container } = render(<IncidentFile lines={lines} name="Gremlin" stage="possession" corruption={45} health={55} />);
    expect(container.querySelector('.cf-pips')?.getAttribute('aria-label')).toBe('Severity 2 of 4, from corruption 45 of 100');
    expect(container.querySelector('.cf-redact')?.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelector('.cf-stamp')?.getAttribute('aria-hidden')).toBe('true');
  });
});
