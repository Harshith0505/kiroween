// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createStore, memoryKv, memoryLock } from '../storage';
import { App } from './App';
import { resetLungeForTests } from './lunge';

HTMLCanvasElement.prototype.getContext = (() => null) as never;
beforeEach(resetLungeForTests);
afterEach(cleanup);

async function possessedDemo() {
  const store = createStore(memoryKv(), undefined, memoryLock());
  render(<App store={store} />);
  fireEvent.click(screen.getByText(/Quick demo: fictional data/));
  fireEvent.click(screen.getByText('Begin the hatching'));
  fireEvent.click(await screen.findByText(/Meet /, {}, { timeout: 9000 }));
  expect(await screen.findByText('Ledger status')).toBeTruthy();
  expect(screen.getByLabelText('Possession')).toBeTruthy();
  return store;
}

function feed(desc: string) {
  fireEvent.click(screen.getByText('Add expense', { selector: '.tab' }));
  fireEvent.change(screen.getByLabelText('Description'), { target: { value: desc } });
  fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '9.99' } });
  fireEvent.click(screen.getByText('Feed it this transaction'));
}

describe('Possession Lunge in the app', () => {
  it('hatching a possessed creature does not lunge; feeding it does, once per cooldown, and the ledger is unchanged by it', async () => {
    const store = await possessedDemo();
    expect(screen.queryByRole('dialog')).toBeNull();
    const before = store.load().transactions.length;
    feed('Fictional Moth Cafe');
    const dlg = await screen.findByRole('dialog');
    expect(dlg.textContent).toMatch(/Shoo it back/);
    await waitFor(() => expect(store.load().transactions.length).toBe(before + 1));
    fireEvent.click(screen.getByText('Shoo it back'));
    expect(screen.queryByRole('dialog')).toBeNull();
    feed('Fictional Bat Diner');
    await waitFor(() => expect(store.load().transactions.length).toBe(before + 2));
    expect(screen.queryByRole('dialog')).toBeNull();
  }, 30000);

  it('horror 0 never lunges', async () => {
    await possessedDemo();
    fireEvent.click(screen.getByText('Settings', { selector: '.tab' }));
    fireEvent.change(screen.getByLabelText('Horror intensity'), { target: { value: '0' } });
    feed('Fictional Owl Cafe');
    await screen.findByText('Ledger status');
    expect(screen.queryByRole('dialog')).toBeNull();
  }, 30000);
});
