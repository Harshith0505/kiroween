// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { BudgetEditor, DataImporter } from './forms';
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
