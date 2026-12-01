// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { BudgetEditor } from './forms';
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
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ monthlyCents: DEFAULT_BUDGET.monthlyCents }));
    fireEvent.change(input, { target: { value: '120.5' } });
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ monthlyCents: 12050 }));
  });
});
