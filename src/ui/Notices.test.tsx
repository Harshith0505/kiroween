// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { NoticeDock } from './Notices';
import type { Notice } from './Notices';

afterEach(cleanup);

const list: Notice[] = [
  { id: 'evo', title: 'Gremlin evolved', text: 'Stage: possession.' },
  { id: 'badge', title: 'Badge earned: Cold Stove Cleansed', text: 'Three days without delivery.', read: true },
];

describe('notice dock', () => {
  it('shows at most one toast in the reserved slot, with the unread count on the bell', () => {
    const { container } = render(<NoticeDock notices={list} toastId="evo" open={false} onToggle={() => {}} onDismiss={() => {}} onDismissAll={() => {}} />);
    expect(container.querySelectorAll('.notice')).toHaveLength(1);
    const toast = container.querySelector('.dock-slot .notice[role=status]');
    expect(toast?.querySelector('strong')?.textContent).toBe('Gremlin evolved');
    const bell = screen.getByRole('button', { name: 'Notices, 1 unread' });
    expect(bell.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('region', { name: 'Haunted notices' })).toBeNull();
  });

  it('the open tray lists every notice with its own Dismiss button and a Dismiss all, and hides the toast', () => {
    const onDismiss = vi.fn();
    const onAll = vi.fn();
    const { container } = render(<NoticeDock notices={list} toastId="evo" open onToggle={() => {}} onDismiss={onDismiss} onDismissAll={onAll} />);
    const tray = screen.getByRole('region', { name: 'Haunted notices' });
    expect(screen.getByRole('button', { name: /Notices/ }).getAttribute('aria-expanded')).toBe('true');
    expect(container.querySelector('.dock-slot .notice')).toBeNull();
    const items = tray.querySelectorAll('.notice[role=status]');
    expect([...items].map((n) => n.querySelector('strong')?.textContent)).toEqual(['Gremlin evolved', 'Badge earned: Cold Stove Cleansed']);
    fireEvent.click(within(tray).getByRole('button', { name: 'Dismiss notice: Gremlin evolved' }));
    expect(onDismiss).toHaveBeenCalledWith('evo');
    fireEvent.click(within(tray).getByText('Dismiss all'));
    expect(onAll).toHaveBeenCalledOnce();
  });

  it('says so when the tray is empty', () => {
    render(<NoticeDock notices={[]} toastId={null} open onToggle={() => {}} onDismiss={() => {}} onDismissAll={() => {}} />);
    expect(screen.getByText(/The house is quiet/)).toBeTruthy();
    expect(screen.queryByText('Dismiss all')).toBeNull();
  });
});
