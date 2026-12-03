// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createStore as createStoreWith, memoryKv, memoryLock, unavailableLock } from '../storage';
import type { AppData, KeyValueStore, ResetLock } from '../storage';
import { DELETE_ALL_WARNING } from './Views';
import { App } from './App';

const lock = memoryLock();
const createStore = (kv: KeyValueStore, key?: string, l: ResetLock = lock) => createStoreWith(kv, key, l);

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
    expect(screen.getByText('Inspect', { selector: 'h2' })).toBeTruthy();
    fireEvent.click(screen.getByText('Grimoire', { selector: '.cbtn' }));
    expect(screen.getByText('Grimoire', { selector: 'h2' })).toBeTruthy();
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

  it('adds the Haunted Atlas tab before Settings, opens it lazily, and sets a location from the Ledger', async () => {
    const store = createStore(memoryKv());
    await summon(store);
    expect([...document.querySelectorAll('nav.tabs .tab')].map((t) => t.textContent)).toEqual(['Status', 'Add expense', 'Ledger', 'Parallel Universe', 'Haunted Atlas', 'Settings']);
    fireEvent.click(screen.getByText('Haunted Atlas', { selector: '.tab' }));
    expect(document.querySelector('.layout.atlas-open')).not.toBeNull();
    expect(await screen.findByText('Total spending', {}, { timeout: 9000 })).toBeTruthy();
    expect(screen.getByText('The Haunted Atlas')).toBeTruthy();
    fireEvent.click(screen.getByText('Ledger', { selector: '.tab' }));
    expect(document.querySelector('.layout.atlas-open')).toBeNull();
    const before = store.load().transactions;
    const target = [...before].reverse().find((t) => !t.location)!;
    fireEvent.click(screen.getAllByRole('button', { name: `Set location for ${target.description}` })[0]);
    fireEvent.change(screen.getByLabelText(/^Location/, { selector: 'input' }), { target: { value: 'Rome, Italy' } });
    fireEvent.click(screen.getByText('Save'));
    await waitFor(() => expect(store.load().transactions.find((t) => t.id === target.id)?.location).toBe('Rome, Italy'));
    const after = store.load().transactions;
    expect(after.filter((t) => t.id !== target.id)).toEqual(before.filter((t) => t.id !== target.id));
    expect({ ...after.find((t) => t.id === target.id), location: undefined }).toEqual({ ...target, location: undefined });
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
    await createStore(kv).reset();
    fireEvent.click(screen.getByText('Sleep', { selector: '.cbtn' }));
    expect(await screen.findByText(/deleted in another tab/)).toBeTruthy();
    expect(screen.getByText(/SUMMONING RITUAL/)).toBeTruthy();
    expect(kv.getItem('debt-goblin:v1')).toBeNull();
    expect(kv.getItem('debt-goblin:v1:good')).toBeNull();
  }, 30000);

  async function openDelete() {
    fireEvent.click(screen.getByText('Settings', { selector: '.tab' }));
    fireEvent.click(screen.getByText('Delete all data'));
    return screen.getByRole('alertdialog');
  }

  it('Delete all states its global scope and deletes nothing until confirmed or after cancel', async () => {
    const kv = memoryKv();
    const store = createStore(kv);
    await summon(store);
    await waitFor(() => expect(store.load().transactions.length).toBeGreaterThan(50));
    const n = store.load().transactions.length;
    const dlg = await openDelete();
    expect(dlg.textContent).toContain('This will delete all Debt Goblin data across every open tab, including transactions and changes saved since this tab last synced. This cannot be undone.');
    expect(DELETE_ALL_WARNING).toBe('This will delete all Debt Goblin data across every open tab, including transactions and changes saved since this tab last synced. This cannot be undone.');
    expect(store.load().transactions.length).toBe(n);
    fireEvent.click(within(dlg).getByText('Cancel'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(kv.getItem('debt-goblin:v1:gen')).toBeNull();
    expect(store.load().transactions.length).toBe(n);
  }, 30000);

  it('a stale tab that has not synced deletes the newer data too once the user confirms, as the warning says', async () => {
    const kv = memoryKv();
    const real = createStore(kv);
    // Models a tab that has not yet noticed anything: no save or sync reaches storage until it is "unfrozen".
    let frozen = false;
    const stale = { ...real, save: (d: AppData) => (frozen ? d : real.save(d)), status: () => (frozen ? ('ok' as const) : real.status()) };
    await summon(stale);
    await waitFor(() => expect(kv.getItem('debt-goblin:v1')).not.toBeNull());
    // Another tab deletes everything and saves new data, with no storage event reaching this tab.
    const synced = real.load();
    const other = createStore(kv);
    other.load();
    await other.reset();
    other.save({ ...synced, transactions: [], extras: { ...synced.extras, marker: 'newer' } });
    frozen = true;
    const dlg = await openDelete();
    expect(kv.getItem('debt-goblin:v1:g1')).not.toBeNull();
    // Without clicking confirm, nothing changes at all.
    expect(kv.getItem('debt-goblin:v1:gen')).toBe('1');
    fireEvent.click(within(dlg).getByText(/Yes, delete/));
    expect(await screen.findByText(/SUMMONING RITUAL/)).toBeTruthy();
    expect(kv.getItem('debt-goblin:v1:gen')).toBe('2');
    expect(kv.getItem('debt-goblin:v1:g1')).toBeNull();
    expect(createStore(kv).load().extras.marker).toBeUndefined();
  }, 30000);

  it('a synced tab confirming Delete all removes everything, and shows an error when coordination is unavailable', async () => {
    const kv = memoryKv();
    const store = createStore(kv, undefined, unavailableLock());
    await summon(store);
    await waitFor(() => expect(kv.getItem('debt-goblin:v1')).not.toBeNull());
    const dlg = await openDelete();
    fireEvent.click(within(dlg).getByText(/Yes, delete/));
    expect(await screen.findByText(/cannot coordinate between tabs/)).toBeTruthy();
    expect(kv.getItem('debt-goblin:v1')).not.toBeNull();
    expect(kv.getItem('debt-goblin:v1:gen')).toBeNull();
  }, 30000);
});
