// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { demoTransactions } from '../finance';
import { formatMoney } from '../util';
import { LedgerView, StatusView } from './Views';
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
