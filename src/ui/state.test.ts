import { describe, expect, it } from 'vitest';
import { demoTransactions } from '../finance';
import { createStore, memoryKv } from '../storage';
import { addTransaction, buildManual, defaultState, derive, fromAppData, recompute, toAppData } from './state';

const NOW = Date.parse('2025-03-25T12:00:00Z');
const TODAY = '2025-03-25';

function demoState() {
  const s = defaultState(NOW);
  return { ...s, onboarded: true, transactions: demoTransactions(), budget: { monthlyCents: 30000, perCategory: {} } };
}

describe('game state', () => {
  it('recompute syncs the creature with real finances without touching transactions', () => {
    const s = demoState();
    const before = JSON.stringify(s.transactions);
    const r = recompute(s, TODAY, NOW);
    expect(JSON.stringify(r.state.transactions)).toBe(before);
    expect(r.state.pet.mutationIds).toEqual(r.derived.mutations.map((m) => m.id));
  });

  it('adding an expense changes totals and keeps identical purchases distinct', () => {
    const s = demoState();
    const a = buildManual(s, { description: 'Test Cafe latte', amount: '4.50', date: '2025-03-20' });
    if (!a.ok) throw new Error('bad');
    const s1 = addTransaction(s, a.tx, NOW).state;
    const b = buildManual(s1, { description: 'Test Cafe latte', amount: '4.50', date: '2025-03-20' });
    if (!b.ok) throw new Error('bad');
    expect(b.tx.id).not.toBe(a.tx.id);
    const s2 = addTransaction(s1, b.tx, NOW).state;
    expect(s2.transactions.length).toBe(s.transactions.length + 2);
    expect(derive(s2, TODAY).ctx.summary.discretionaryCents).toBe(derive(s, TODAY).ctx.summary.discretionaryCents + 900);
  });

  it('rejects bad manual input', () => {
    const s = defaultState(NOW);
    expect(buildManual(s, { description: '', amount: '1', date: TODAY }).ok).toBe(false);
    expect(buildManual(s, { description: 'x', amount: 'abc', date: TODAY }).ok).toBe(false);
  });

  it('round trips through storage and restores state', () => {
    const store = createStore(memoryKv());
    const s = recompute(demoState(), TODAY, NOW).state;
    store.save(toAppData(s, NOW));
    const back = fromAppData(store.load(), NOW + 3_600_000);
    expect(back.onboarded).toBe(true);
    expect(back.transactions).toEqual(s.transactions);
    expect(back.pet.name).toBe(s.pet.name);
    expect(back.pet.stage).toBe(s.pet.stage);
  });

  it('records evolution once when the stage rises', () => {
    const r = recompute(demoState(), TODAY, NOW);
    const again = recompute(r.state, TODAY, NOW);
    expect(again.state.grimoire.evolutions.length).toBe(r.state.grimoire.evolutions.length);
  });
});

describe('optional settings added by the console redesign', () => {
  const legacy = { muted: true, reducedMotion: false, horror: 1, voice: true };
  const saveWith = (settings: unknown) => {
    const kv = memoryKv();
    const store = createStore(kv);
    const g = toAppData({ ...demoState(), settings: legacy as never }, NOW);
    store.save({ ...g, extras: { game: { ...(g.extras.game as object), settings } } });
    return createStore(kv).load();
  };

  it('older saved settings without the new fields still load unchanged and save back unchanged', () => {
    const data = saveWith(legacy);
    const g = fromAppData(data, NOW);
    expect(g.settings).toEqual(legacy);
    expect((toAppData(g, NOW).extras.game as { settings: unknown }).settings).toEqual(legacy);
  });

  it('keeps valid new fields and drops malformed ones without touching the old fields', () => {
    const good = fromAppData(saveWith({ ...legacy, voiceURI: 'v-1', sfx: false, effects: 'calm', largeText: true, chatter: false }), NOW);
    expect(good.settings).toEqual({ ...legacy, voiceURI: 'v-1', sfx: false, effects: 'calm', largeText: true, chatter: false });
    const bad = fromAppData(saveWith({ ...legacy, voiceURI: 7, sfx: 'yes', effects: 'max', largeText: 1, chatter: null }), NOW);
    expect(bad.settings).toEqual(legacy);
  });
});
