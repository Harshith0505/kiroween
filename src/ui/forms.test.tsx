// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AddExpenseForm, BudgetEditor, DataImporter } from './forms';
import { defaultCategoryConfig } from '../finance';
import { DEFAULT_BUDGET, defaultState } from './state';

afterEach(cleanup);

describe('BudgetEditor', () => {
  it('clearing the monthly input falls back to the default budget without erroring', () => {
    const onChange = vi.fn();
    const state = { ...defaultState(0), budget: { ...DEFAULT_BUDGET, monthlyCents: 55000 } };
    render(<BudgetEditor state={state} onChange={onChange} />);
    const input = screen.getByLabelText('Monthly discretionary budget ($)') as HTMLInputElement;
    expect(input.value).toBe('550');
    fireEvent.change(input, { target: { value: '' } });
    expect(input.value).toBe('');
    expect(DEFAULT_BUDGET.monthlyCents).toBe(40000);
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ monthlyCents: 40000 }));
    fireEvent.change(input, { target: { value: '120.5' } });
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ monthlyCents: 12050 }));
  });
});

describe('DataImporter', () => {
  it('shows a visible reason for a malformed amount and imports only valid rows', () => {
    const onImport = vi.fn();
    render(<DataImporter existing={[]} config={defaultCategoryConfig()} onImport={onImport} showDemo={false} />);
    fireEvent.change(screen.getByLabelText('Or paste CSV text'), { target: { value: 'Date,Description,Amount\n2025-01-02,Cafe Cobweb,1O0.00\n2025-01-03,Cafe Cobweb,-4.00\n' } });
    fireEvent.click(screen.getByText('Import pasted text'));
    expect(screen.getByText(/Row 1:.*1O0\.00.*not a valid amount/)).toBeTruthy();
    expect(onImport.mock.calls[0][0]).toHaveLength(1);
    expect(onImport.mock.calls[0][0][0].amountCents).toBe(-400);
  });
});

describe('DataImporter drag and drop and preview', () => {
  const csv = 'Date,Description,Amount\n2025-01-03,Cafe Cobweb,-4.00\n2025-01-04,Moth Market,-12.50\n';

  it('imports a dropped CSV file through the same path as the file input', async () => {
    const onImport = vi.fn();
    const { container } = render(<DataImporter existing={[]} config={defaultCategoryConfig()} onImport={onImport} showDemo={false} />);
    const file = new File([csv], 'statement.csv', { type: 'text/csv' });
    fireEvent.drop(container.querySelector('.dropzone') as Element, { dataTransfer: { files: [file] } });
    await waitFor(() => expect(onImport).toHaveBeenCalledTimes(1));
    expect(onImport.mock.calls[0][0]).toHaveLength(2);
    expect(screen.getByRole('status').textContent).toContain('Imported 2 new, skipped 0 already known');
  });

  it('refuses a dropped file that is not a CSV, with a plain reason, and imports nothing', async () => {
    const onImport = vi.fn();
    const { container } = render(<DataImporter existing={[]} config={defaultCategoryConfig()} onImport={onImport} showDemo={false} />);
    const file = new File(['%PDF-1.4'], 'statement.pdf', { type: 'application/pdf' });
    fireEvent.drop(container.querySelector('.dropzone') as Element, { dataTransfer: { files: [file] } });
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/"statement\.pdf" is not a CSV file/));
    expect(onImport).not.toHaveBeenCalled();
  });

  it('previews pasted rows before anything is imported', () => {
    const onImport = vi.fn();
    render(<DataImporter existing={[]} config={defaultCategoryConfig()} onImport={onImport} showDemo={false} />);
    fireEvent.change(screen.getByLabelText('Or paste CSV text'), { target: { value: csv } });
    expect(screen.getByText(/Preview: 2 rows ready/)).toBeTruthy();
    expect(screen.getByText('Moth Market')).toBeTruthy();
    expect(onImport).not.toHaveBeenCalled();
  });
});

describe('AddExpenseForm as the claim form', () => {
  it('keeps the labels and submit text, groups them in numbered sections and adds the same transaction', () => {
    const onAdd = vi.fn();
    const { container } = render(<AddExpenseForm state={defaultState(0)} defaultDate="2025-03-10" onAdd={onAdd} claim />);
    expect(container.querySelector('form[aria-label="Add transaction"]')).not.toBeNull();
    expect([...container.querySelectorAll('fieldset legend')].map((l) => l.textContent)).toEqual(['1What was it', '2How much', '3When', '4Filed under']);
    for (const l of ['Description', 'Amount', 'Date', 'Time (optional)', 'Category']) expect(screen.getByLabelText(l)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Fictional Claim Cafe' } });
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '4.20' } });
    fireEvent.click(screen.getByText('Feed it this transaction'));
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(onAdd.mock.calls[0][0]).toMatchObject({ description: 'Fictional Claim Cafe', amountCents: -420, date: '2025-03-10' });
  });
});
