// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createStore, memoryKv } from '../storage';
import { App } from './App';

HTMLCanvasElement.prototype.getContext = (() => null) as never;

afterEach(cleanup);

async function summon(store: ReturnType<typeof createStore>) {
  render(<App store={store} />);
  fireEvent.change(screen.getByLabelText('Creature name'), { target: { value: 'Mortimer' } });
  fireEvent.click(screen.getByText('Next'));
  fireEvent.click(screen.getByText('Next'));
  fireEvent.click(screen.getByText('Load demo data'));
  expect(await screen.findByText(/Loaded the fictional demo/)).toBeTruthy();
  fireEvent.click(screen.getByText('Next'));
  fireEvent.click(screen.getByText('Next'));
  fireEvent.click(screen.getByText('Begin the hatching'));
  fireEvent.click(await screen.findByText('Meet Mortimer', {}, { timeout: 9000 }));
}

describe('Debt Goblin app', () => {
  it('summons from demo data, reacts to a new expense, and restores after reload', async () => {
    const store = createStore(memoryKv());
    await summon(store);
    expect(await screen.findByText('Ledger status')).toBeTruthy();
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(expect.arrayContaining(['Interact', 'Inspect', 'Grimoire', 'Ritual', 'Sleep']));
    const before = store.load().transactions.length;
    expect(before).toBeGreaterThan(50);

    fireEvent.click(screen.getByText('Add expense', { selector: '.tab' }));
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Midnight Cafe espresso' } });
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '6.25' } });
    fireEvent.click(screen.getByText('Feed it this transaction'));
    await waitFor(() => expect(store.load().transactions.length).toBe(before + 1));
    expect(screen.getByText('Ledger status')).toBeTruthy();

    cleanup();
    render(<App store={store} />);
    expect(screen.queryByText(/Summoning Ritual/i)).toBeNull();
    expect(await screen.findByText('Ledger status')).toBeTruthy();
    expect(store.load().transactions.length).toBe(before + 1);
    expect((store.load().extras.game as { pet: { name: string } }).pet.name).toBe('Mortimer');
  }, 30000);

  it('every console button works and settings can delete all data', async () => {
    const store = createStore(memoryKv());
    await summon(store);
    fireEvent.click(screen.getByText('Interact', { selector: '.cbtn' }));
    expect(screen.getByText(/Interact with Mortimer/)).toBeTruthy();
    fireEvent.click(screen.getByText('Inspect', { selector: '.cbtn' }));
    expect(screen.getByText('Inspect', { selector: 'h3' })).toBeTruthy();
    fireEvent.click(screen.getByText('Grimoire', { selector: '.cbtn' }));
    expect(screen.getByText('Grimoire', { selector: 'h3' })).toBeTruthy();
    fireEvent.click(screen.getByText('Ritual', { selector: '.cbtn' }));
    expect(screen.getByText('Exorcism ritual')).toBeTruthy();
    fireEvent.click(screen.getByText('Sleep', { selector: '.cbtn' }));
    expect(screen.getByText('Wake', { selector: '.cbtn' })).toBeTruthy();
    fireEvent.click(screen.getByText(/Sound: on/));
    expect(screen.getByText(/Sound: off/)).toBeTruthy();
    fireEvent.click(screen.getByText('Parallel Universe', { selector: '.tab' }));
    expect(screen.getAllByText(/HYPOTHETICAL/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByText('Settings', { selector: '.tab' }));
    fireEvent.click(screen.getByText('Delete all data'));
    const dlg = screen.getByRole('alertdialog');
    fireEvent.click(within(dlg).getByText(/Yes, delete/));
    await waitFor(() => expect(store.load().transactions.length).toBe(0));
    expect(screen.getByText(/SUMMONING RITUAL/)).toBeTruthy();
  }, 30000);

  it('opens malformed saved data with a recovery notice instead of crashing, keeping valid parts', async () => {
    const kv = memoryKv();
    const blob = {
      version: 2,
      transactions: [{ id: 'a#0', date: '2025-03-01', description: 'Fictional Owl Cafe', amountCents: -450, category: 'coffee' }, { id: 7 }],
      categoryConfig: { categories: 'broken', merchantOverrides: 3 },
      budget: { monthlyCents: 'lots', perCategory: { coffee: 'x' } },
      extras: { game: { onboarded: true, pet: { name: 'Mortimer', health: 'max', stage: 'zombie', mutationIds: 'none' }, settings: 5, grimoire: { diary: 'x', visits: [] }, pacts: 'x' } },
    };
    const raw = JSON.stringify(blob);
    kv.setItem('debt-goblin:v1', raw);
    const store = createStore(kv);
    render(<App store={store} />);
    expect(await screen.findByText('Ledger status')).toBeTruthy();
    expect(screen.getByText(/Some saved data was damaged/)).toBeTruthy();
    expect(kv.getItem('debt-goblin:v1:corrupt.1')).toBe(raw);
    fireEvent.click(screen.getByText('Ledger', { selector: '.tab' }));
    expect(screen.getByText('Fictional Owl Cafe')).toBeTruthy();
    fireEvent.click(screen.getByText('Start fresh (backups are kept)'));
    expect(await screen.findByText(/SUMMONING RITUAL/)).toBeTruthy();
    expect(kv.getItem('debt-goblin:v1:corrupt.1')).toBe(raw);
  }, 30000);

  it('a stale tab returns to onboarding and writes nothing after another tab deletes all data', async () => {
    const kv = memoryKv();
    const store = createStore(kv);
    await summon(store);
    await waitFor(() => expect(kv.getItem('debt-goblin:v1')).not.toBeNull());
    createStore(kv).reset();
    fireEvent.click(screen.getByText('Sleep', { selector: '.cbtn' }));
    expect(await screen.findByText(/deleted in another tab/)).toBeTruthy();
    expect(screen.getByText(/SUMMONING RITUAL/)).toBeTruthy();
    expect(kv.getItem('debt-goblin:v1')).toBeNull();
    expect(kv.getItem('debt-goblin:v1:good')).toBeNull();
  }, 30000);
});
