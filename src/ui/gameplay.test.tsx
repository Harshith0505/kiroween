// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { resetAudioForTests } from '../interaction';
import { createStore as createStoreWith, memoryKv, memoryLock } from '../storage';
import type { KeyValueStore } from '../storage';

const lock = memoryLock();
const createStore = (kv: KeyValueStore, key?: string) => createStoreWith(kv, key, lock);
import { App } from './App';

HTMLCanvasElement.prototype.getContext = (() => null) as never;

let created = 0;
class FakeCtx {
  currentTime = 0;
  state = 'running';
  destination = {};
  constructor() {
    created++;
  }
  createGain() {
    return { gain: { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: () => ({ connect() {} }) };
  }
  createOscillator() {
    return { type: '', frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: () => ({ connect() {} }), start() {}, stop() {} };
  }
  resume() {
    return Promise.resolve();
  }
}

beforeEach(() => {
  created = 0;
  resetAudioForTests();
  vi.stubGlobal('AudioContext', FakeCtx);
  (window as unknown as { AudioContext: unknown }).AudioContext = FakeCtx;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  resetAudioForTests();
});

/** One-click fictional demo path from the first onboarding screen. */
async function quickDemo(store: ReturnType<typeof createStore>) {
  render(<App store={store} />);
  fireEvent.click(screen.getByText(/Quick demo: fictional data/));
  expect(screen.getByText(/SUMMONING RITUAL 5\/5/)).toBeTruthy();
  fireEvent.click(screen.getByText('Begin the hatching'));
  fireEvent.click(await screen.findByText(/Meet /, {}, { timeout: 9000 }));
  expect(await screen.findByText('Ledger status')).toBeTruthy();
}

async function savedSession(mutate?: (g: Record<string, unknown>) => void) {
  const kv = memoryKv();
  const store = createStore(kv);
  await quickDemo(store);
  await waitFor(() => expect(kv.getItem('debt-goblin:v1')).not.toBeNull());
  cleanup();
  if (mutate) {
    const data = store.load();
    mutate(data.extras.game as Record<string, unknown>);
    store.save(data);
  }
  created = 0;
  resetAudioForTests();
  return store;
}

describe('quick fictional demo and mutation evidence', () => {
  it('reaches a running game in a few clicks without uploading anything, with demo transactions loaded', async () => {
    const store = createStore(memoryKv());
    await quickDemo(store);
    expect(store.load().transactions.length).toBeGreaterThan(50);
  }, 30000);

  it('inspecting a mutation names the body part, the responsible transactions and why they count', async () => {
    const store = createStore(memoryKv());
    await quickDemo(store);
    fireEvent.click(screen.getByText('Inspect', { selector: '.cbtn' }));
    const card = await screen.findByRole('article', { name: /evidence/ });
    expect(within(card).getByText(/Body part:/)).toBeTruthy();
    expect(within(card).getByText(/Why it grew:/)).toBeTruthy();
    expect(within(card).getByText(/Transactions responsible/)).toBeTruthy();
    expect(within(card).getAllByRole('row').length).toBeGreaterThan(1);
    expect(within(card).getByText('Why it counts')).toBeTruthy();
    expect(within(card).getByText('REAL RECOVERY')).toBeTruthy();
  }, 30000);

  it('keeps the incident report behind an expandable section, collapsed by default', async () => {
    const store = createStore(memoryKv());
    await quickDemo(store);
    const sec = screen.getByLabelText('Possession');
    const d = sec.querySelector('details') as HTMLDetailsElement;
    expect(d.open).toBe(false);
    expect(within(sec).getByText('Incident details')).toBeTruthy();
  }, 30000);
});

describe('audio starts only after an intentional interaction', () => {
  it('saved-session startup creates no AudioContext until a gesture, then starts once', async () => {
    const store = await savedSession();
    render(<App store={store} />);
    expect(await screen.findByText('Ledger status')).toBeTruthy();
    expect(created).toBe(0);
    fireEvent.pointerDown(window);
    expect(created).toBe(1);
  }, 30000);

  it('mute alone: a muted saved session never creates audio, even after gestures', async () => {
    const store = await savedSession((g) => ((g.settings as Record<string, unknown>).muted = true));
    render(<App store={store} />);
    expect(await screen.findByText(/Sound: off/)).toBeTruthy();
    fireEvent.pointerDown(window);
    fireEvent.keyDown(window, { key: 'a' });
    expect(created).toBe(0);
    fireEvent.click(screen.getByText(/Sound: off/));
    expect(created).toBe(1);
  }, 30000);

  it('reduced motion alone does not silence or delay audio and is applied at startup', async () => {
    const store = await savedSession((g) => ((g.settings as Record<string, unknown>).reducedMotion = true));
    const { container } = render(<App store={store} />);
    expect(await screen.findByText('Ledger status')).toBeTruthy();
    expect(container.querySelector('.app.reduced')).not.toBeNull();
    expect(created).toBe(0);
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(created).toBe(1);
  }, 30000);
});
