// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { demoTransactions } from '../finance';
import { formatMoney } from '../util';
import { LedgerView, SettingsView, StatusView } from './Views';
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

describe('Ledger filter and the CSV drawer (display only)', () => {
  const base = demoTransactions();
  // Enough rows that Show more matters inside a filter as well.
  const many = [...base, ...base.map((t, i) => ({ ...t, id: `${t.id}-x${i}`, description: `${t.description} again` }))];
  const state = { ...defaultState(0), transactions: many };
  const d = derive(state, '2025-03-30');
  const view = () => render(<LedgerView state={state} d={d} today="2025-03-30" onSetCategory={() => {}} onDelete={() => {}} onConfig={() => {}} onImport={() => {}} />);
  const slips = (c: HTMLElement) => [...c.querySelectorAll('ol.ledger-slips > li.slip')];

  it('filters by the slip kind, keeps the per-row names, and never changes the data', () => {
    const before = JSON.stringify(state.transactions);
    const { container } = view();
    const outs = [...many].reverse().filter((t) => slipKind(t) === 'purchase');
    const ins = [...many].reverse().filter((t) => slipKind(t) === 'income' || slipKind(t) === 'refund');
    expect(screen.getByRole('button', { name: /^All/ }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: /^Expenses/ }).textContent).toContain(String(outs.length));
    fireEvent.click(screen.getByRole('button', { name: /^Money in/ }));
    expect(screen.getByRole('button', { name: /^Money in/ }).getAttribute('aria-pressed')).toBe('true');
    const shown = slips(container);
    expect(shown).toHaveLength(Math.min(40, ins.length));
    shown.forEach((li, i) => {
      expect(li.querySelector('.slip-merchant')?.textContent).toBe(ins[i].description);
      expect(within(li as HTMLElement).getByLabelText(`Category for ${ins[i].description}`)).toBeTruthy();
      expect(within(li as HTMLElement).getByLabelText(`Delete ${ins[i].description}`)).toBeTruthy();
    });
    expect(JSON.stringify(state.transactions)).toBe(before);
  });

  it('Show more pages within the filter and resets when the filter changes', () => {
    const { container } = view();
    const outs = [...many].reverse().filter((t) => slipKind(t) === 'purchase');
    expect(outs.length).toBeGreaterThan(100);
    fireEvent.click(screen.getByRole('button', { name: /^Expenses/ }));
    expect(slips(container)).toHaveLength(40);
    fireEvent.click(screen.getByText('Show more'));
    expect(slips(container)).toHaveLength(100);
    expect(slips(container).every((li) => li.classList.contains('kind-purchase'))).toBe(true);
    expect(container.textContent).toContain(`Showing 100 of ${outs.length} expenses`);
    fireEvent.click(screen.getByRole('button', { name: /^All/ }));
    expect(slips(container)).toHaveLength(40);
  });

  it('keeps the importer behind a closed "Use your own CSV" disclosure, opened on request', () => {
    const { container, unmount } = view();
    const drawer = container.querySelector('details.csv-drawer') as HTMLDetailsElement;
    expect(drawer.open).toBe(false);
    expect(within(drawer).getByText('Use your own CSV')).toBeTruthy();
    expect(within(drawer).getByLabelText('Or paste CSV text')).toBeTruthy();
    expect(within(drawer).getByText('Import pasted text')).toBeTruthy();
    unmount();
    const r = render(<LedgerView state={state} d={d} today="2025-03-30" csvOpen onSetCategory={() => {}} onDelete={() => {}} onConfig={() => {}} onImport={() => {}} />);
    expect((r.container.querySelector('details.csv-drawer') as HTMLDetailsElement).open).toBe(true);
  });

  it('Status offers Use your own CSV next to the recent receipts', () => {
    const onNav = vi.fn();
    render(<StatusView state={state} d={d} today="2025-03-30" onInspect={() => {}} onNav={onNav} />);
    fireEvent.click(screen.getByRole('button', { name: /Use your own CSV/ }));
    expect(onNav).toHaveBeenCalledWith('csv');
  });
});

describe('Ledger location control (Haunted Atlas)', () => {
  const state = { ...defaultState(0), transactions: demoTransactions() };
  const d = derive(state, '2025-03-30');
  const newest = [...state.transactions].reverse();

  it('sets, edits, clears and cancels a location on one slip through onSetLocation', async () => {
    const onSetLocation = vi.fn();
    const { container } = render(<LedgerView state={state} d={d} today="2025-03-30" onSetCategory={() => {}} onSetLocation={onSetLocation} onDelete={() => {}} onConfig={() => {}} onImport={() => {}} />);
    const unplaced = newest.find((t) => !t.location)!;
    const placed = newest.find((t) => t.location)!;
    const slipOf = (t: typeof unplaced) => [...container.querySelectorAll('ol.ledger-slips > li.slip')][newest.indexOf(t)] as HTMLElement;
    expect(within(slipOf(placed)).getByText(placed.location!)).toBeTruthy();
    expect(slipOf(unplaced).querySelector('.slip-place')).toBeNull();
    // Set a new one.
    fireEvent.click(within(slipOf(unplaced)).getByRole('button', { name: `Set location for ${unplaced.description}` }));
    const form = within(slipOf(unplaced)).getByRole('form', { name: `Location for ${unplaced.description}` });
    const input = within(form).getByLabelText(/^Location/, { selector: 'input' }) as HTMLInputElement;
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: 'Paris, France' } });
    expect(await within(form).findByText('On the map: Paris, France.')).toBeTruthy();
    fireEvent.change(input, { target: { value: 'Valencia' } });
    expect(within(form).getByText(/Not on the bundled map/)).toBeTruthy();
    fireEvent.change(input, { target: { value: 'Paris, France' } });
    fireEvent.click(within(form).getByText('Save'));
    expect(onSetLocation).toHaveBeenLastCalledWith(unplaced.id, 'Paris, France');
    expect(container.querySelector('form.loc-edit')).toBeNull();
    // Edit an existing one, then cancel: nothing is saved.
    fireEvent.click(within(slipOf(placed)).getByRole('button', { name: `Edit location for ${placed.description}` }));
    expect((within(slipOf(placed)).getByLabelText(/^Location/, { selector: 'input' }) as HTMLInputElement).value).toBe(placed.location);
    fireEvent.click(within(slipOf(placed)).getByText('Cancel'));
    expect(onSetLocation).toHaveBeenCalledTimes(1);
    // Clear.
    fireEvent.click(within(slipOf(placed)).getByRole('button', { name: `Edit location for ${placed.description}` }));
    fireEvent.click(within(slipOf(placed)).getByText('Clear'));
    expect(onSetLocation).toHaveBeenLastCalledWith(placed.id, '');
    // Too long: an error, nothing saved.
    fireEvent.click(within(slipOf(placed)).getByRole('button', { name: `Edit location for ${placed.description}` }));
    fireEvent.change(within(slipOf(placed)).getByLabelText(/^Location/, { selector: 'input' }), { target: { value: 'z'.repeat(121) } });
    fireEvent.click(within(slipOf(placed)).getByText('Save'));
    expect(within(slipOf(placed)).getByRole('alert').textContent).toMatch(/120 characters or fewer/);
    expect(onSetLocation).toHaveBeenCalledTimes(2);
  });

  it('without onSetLocation the Ledger has no location buttons (category and delete names unchanged)', () => {
    render(<LedgerView state={state} d={d} today="2025-03-30" onSetCategory={() => {}} onDelete={() => {}} onConfig={() => {}} onImport={() => {}} />);
    expect(screen.queryAllByRole('button', { name: /location for/ })).toHaveLength(0);
    expect(screen.getAllByLabelText(`Delete ${newest[0].description}`).length).toBeGreaterThan(0);
  });
});

describe('Settings confirmation dialogs', () => {
  const setup = (over: Partial<Parameters<typeof SettingsView>[0]> = {}) => {
    const state = defaultState(0);
    const props = {
      state,
      d: derive(state, '2025-03-30'),
      today: '2025-03-30',
      onSettings: vi.fn(),
      onPersonality: vi.fn(),
      onTestVoice: vi.fn(),
      onNav: vi.fn(),
      saveFailed: false,
      onBudget: vi.fn(),
      onReset: vi.fn(),
      onDeleteAll: vi.fn(() => Promise.resolve(null)),
      onExport: vi.fn(),
      onReport: vi.fn(),
      hasReport: false,
      ...over,
    } as unknown as Parameters<typeof SettingsView>[0];
    render(<SettingsView {...props} />);
    return props;
  };
  const tab = (shift = false) => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Tab', shiftKey: shift });

  it('labels the dialog, focuses Cancel and makes the background inert', () => {
    setup();
    const opener = screen.getByRole('button', { name: 'Delete all data' });
    opener.focus();
    fireEvent.click(opener);
    const dlg = screen.getByRole('alertdialog');
    expect(dlg.getAttribute('aria-modal')).toBe('true');
    expect(document.getElementById(dlg.getAttribute('aria-labelledby') ?? '')?.textContent).toBe('Delete everything?');
    expect(dlg.getAttribute('aria-describedby')).toBe('confirm-text');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }));
    expect(document.querySelector('.modal-backdrop')?.previousElementSibling?.hasAttribute('inert')).toBe(true);
  });

  it('Tab and Shift+Tab cycle inside the dialog', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Reset creature' }));
    const yes = screen.getByRole('button', { name: 'Yes, reset' });
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    expect(document.activeElement).toBe(cancel);
    tab(); // last -> first
    expect(document.activeElement).toBe(yes);
    tab(true); // first -> last
    expect(document.activeElement).toBe(cancel);
    (document.activeElement as HTMLElement).blur();
    tab();
    expect(screen.getByRole('alertdialog').contains(document.activeElement)).toBe(true);
  });

  it('Escape closes from any focus and focus returns to the opener without side effects', () => {
    const p = setup();
    const opener = screen.getByRole('button', { name: 'Delete all data' });
    fireEvent.click(opener);
    screen.getByRole('button', { name: 'Yes, delete' }).focus();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(document.querySelector('[inert]')).toBeNull();
    expect(p.onDeleteAll).not.toHaveBeenCalled();
    expect(p.onReset).not.toHaveBeenCalled();
  });

  it('Cancel does nothing and restores focus; confirm calls once', async () => {
    const p = setup();
    const opener = screen.getByRole('button', { name: 'Reset creature' });
    fireEvent.click(opener);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(p.onReset).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(opener);
    fireEvent.click(opener);
    fireEvent.click(screen.getByRole('button', { name: 'Yes, reset' }));
    expect(p.onReset).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('keeps the trap and ignores Escape while a delete is running', async () => {
    let done: (m: string | null) => void = () => {};
    const p = setup({ onDeleteAll: vi.fn(() => new Promise<string | null>((r) => (done = r))) });
    fireEvent.click(screen.getByRole('button', { name: 'Delete all data' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));
    expect((screen.getByRole('button', { name: 'Yes, delete' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    (document.activeElement as HTMLElement).blur();
    tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }));
    expect(p.onDeleteAll).toHaveBeenCalledTimes(1);
    done(null);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  });
});
