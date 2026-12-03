// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PossessionLunge } from './PossessionLunge';
import { LUNGE_DURATION_MS } from './lunge';

HTMLCanvasElement.prototype.getContext = (() => null) as never;
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const props = { name: 'Mortimer', stage: 'possession' as const, vessel: 'ember' as const, layers: ['head.horns'], line: 'I LIVE HERE NOW.' };

describe('PossessionLunge', () => {
  it('is a labelled dialog that takes focus, closes on Escape and gives focus back', () => {
    const opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();
    const onDone = vi.fn();
    const { unmount } = render(<PossessionLunge {...props} mode="full" onDone={onDone} />);
    const dlg = screen.getByRole('dialog', { name: 'I LIVE HERE NOW.' });
    expect(dlg.getAttribute('aria-describedby')).toBe('lunge-desc');
    expect(document.activeElement?.textContent).toBe('Shoo it back');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onDone).toHaveBeenCalledTimes(1);
    unmount();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });

  it('closes on a click anywhere or the button, and ends by itself', () => {
    vi.useFakeTimers();
    const onDone = vi.fn();
    render(<PossessionLunge {...props} mode="still" onDone={onDone} />);
    fireEvent.click(screen.getByRole('dialog'));
    fireEvent.click(screen.getByText('Shoo it back'));
    expect(onDone).toHaveBeenCalledTimes(2);
    act(() => void vi.advanceTimersByTime(LUNGE_DURATION_MS));
    expect(onDone).toHaveBeenCalledTimes(3);
    expect(screen.getByRole('dialog').className).toContain('lunge-still');
  });
});
