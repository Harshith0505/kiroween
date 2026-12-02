// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { demoTransactions } from '../finance';
import { formatMoney } from '../util';
import { LedgerView, StatusView } from './Views';
import { evidenceIndex, slipKind } from './Receipts';
import { titleOf } from './lines';
import { topCause } from './Vitals';
import { defaultState, derive } from './state';

HTMLCanvasElement.prototype.getContext = (() => null) as never;
afterEach(cleanup);

describe('Status dashboard (display-only derivations)', () => {
  it('shows spend, remaining or over as budget minus spend, and the budget-used bar from utilization', () => {
    const state = { ...defaultState(0), transactions: demoTransactions() };
    const d = derive(state, '2025-03-30');
    const spent = d.ctx.summary.discretionaryCents;
    const left = d.ctx.budget.monthlyCents - spent;
    render(<StatusView state={state} d={d} today="2025-03-30" onInspect={() => {}} onNav={() => {}} />);
    expect(screen.getByText('Ledger status')).toBeTruthy();
    expect(screen.getByText(left >= 0 ? 'Remaining' : 'Over budget')).toBeTruthy();
    expect(screen.getAllByText(formatMoney(Math.abs(left))).length).toBeGreaterThan(0);
    const bar = screen.getByRole('progressbar', { name: 'Budget used' });
    expect(bar.getAttribute('aria-valuetext')).toBe(`${Math.round(d.ctx.utilization * 100)}% of the monthly budget used`);
    expect(screen.getByRole('progressbar', { name: 'Financial health' })).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Corruption' })).toBeTruthy();
    // The original facts list keeps its exact wording for the release script.
    expect(document.querySelector('dl.facts')?.textContent).toContain(`${formatMoney(spent)} of ${formatMoney(d.ctx.budget.monthlyCents)}`);
    expect(screen.getByText('Recent transactions')).toBeTruthy();
  });
});

describe('Ledger empty state', () => {
  it('explains an empty ledger and offers a real next action', () => {
    const state = defaultState(0);
    const onNav = vi.fn();
    render(<LedgerView state={state} d={derive(state, '2025-03-30')} today="2025-03-30" onSetCategory={() => {}} onDelete={() => {}} onConfig={() => {}} onImport={() => {}} onNav={onNav} />);
    expect(screen.getByText('No transactions yet.')).toBeTruthy();
    fireEvent.click(screen.getByText('Add expense'));
    expect(onNav).toHaveBeenCalledWith('add');
    expect(screen.getByText('Choose CSV file')).toBeTruthy();
  });
});

describe('receipts and evidence (display only, from existing data)', () => {
  const state = { ...defaultState(0), transactions: demoTransactions() };
  const d = derive(state, '2025-03-30');

  it('stamps EVIDENCE only on transactions an active harmful mutation cites', () => {
    const idx = evidenceIndex(d.mutations);
    for (const [id, m] of idx) {
      expect(m.benign).toBe(false);
      expect(m.evidence.txIds).toContain(id);
    }
    const { container } = render(<LedgerView state={state} d={d} today="2025-03-30" onSetCategory={() => {}} onDelete={() => {}} onConfig={() => {}} onImport={() => {}} />);
    const shown = [...state.transactions].reverse().slice(0, 40);
    const slips = container.querySelectorAll('ol.ledger-slips > li.slip');
    expect(slips).toHaveLength(shown.length);
    shown.forEach((t, i) => {
      const stamp = slips[i].querySelector('.stamp');
      expect(!!stamp).toBe(idx.has(t.id));
      if (stamp) expect(stamp.textContent).toContain(titleOf(idx.get(t.id)!));
      expect(slips[i].querySelector('.slip-merchant')?.textContent).toBe(t.description);
      expect(within(slips[i] as HTMLElement).getByLabelText(`Category for ${t.description}`)).toBeTruthy();
      expect(within(slips[i] as HTMLElement).getByLabelText(`Delete ${t.description}`).textContent).toBe('Remove');
    });
  });

  it('marks refunds, money in and transfers by kind', () => {
    expect(slipKind({ id: 'a', date: '2025-03-01', description: 'x refund', amountCents: 500, category: 'refund' })).toBe('refund');
    expect(slipKind({ id: 'b', date: '2025-03-01', description: 'pay', amountCents: 500, category: 'income' })).toBe('income');
    expect(slipKind({ id: 'c', date: '2025-03-01', description: 'move', amountCents: -500, category: 'transfer' })).toBe('transfer');
    expect(slipKind({ id: 'd', date: '2025-03-01', description: 'cafe', amountCents: -500, category: 'coffee' })).toBe('purchase');
  });

  it('the goblin diagnosis names the top mutation and pins one of its own evidence receipts as Exhibit A', () => {
    const cause = topCause(d.mutations)!;
    const { container } = render(<StatusView state={state} d={d} today="2025-03-30" onInspect={() => {}} onNav={() => {}} />);
    const note = container.querySelector('.case-note') as HTMLElement;
    expect(within(note).getByText('Goblin diagnosis')).toBeTruthy();
    expect(note.querySelector('.diag-title')?.textContent).toBe(titleOf(cause));
    expect(note.querySelector('.exhibit .stamp')?.textContent).toContain(titleOf(cause));
    const merchant = note.querySelector('.exhibit .slip-merchant')?.textContent;
    const cited = cause.evidence.txIds.map((id) => state.transactions.find((t) => t.id === id)?.description);
    expect(cited).toContain(merchant);
    // Secondary detail sits in one disclosure, closed by default, and still holds the facts list.
    const more = container.querySelector('details.status-more') as HTMLDetailsElement;
    expect(more.open).toBe(false);
    expect(more.querySelector('dl.facts')).not.toBeNull();
  });
});
