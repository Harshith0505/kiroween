import { describe, expect, it } from 'vitest';
import { demoTransactions } from '../finance/demoData';
import { createStore, emptyData, memoryKv, migrate, STORAGE_VERSION } from './index';

describe('storage', () => {
  it('saves, exports, imports and resets', () => {
    const kv = memoryKv();
    const store = createStore(kv);
    expect(store.load()).toEqual(emptyData());
    const data = { ...emptyData(), transactions: demoTransactions().slice(0, 5) };
    store.save(data);
    expect(store.load().transactions).toHaveLength(5);
    const json = store.exportJson();
    store.reset();
    expect(kv.getItem('debt-goblin:v1')).toBeNull();
    expect(store.load().transactions).toHaveLength(0);
    expect(store.importJson(json).transactions).toHaveLength(5);
  });
  it('survives corrupt data', () => {
    const kv = memoryKv();
    kv.setItem('debt-goblin:v1', '{not json');
    expect(createStore(kv).load()).toEqual(emptyData());
  });
});

describe('storage hardening', () => {
  it('keeps a backup of unreadable data before it can be overwritten', () => {
    const kv = memoryKv();
    kv.setItem('k', '{not json');
    const store = createStore(kv, 'k');
    expect(store.load().transactions).toEqual([]);
    store.save(emptyData());
    expect(kv.getItem('k:corrupt.1')).toBe('{not json');
    store.reset();
    expect(kv.getItem('k:corrupt.1')).toBeNull();
  });

  it('rotates backup slots, keeps the newest three and skips duplicates', () => {
    const kv = memoryKv();
    const store = createStore(kv, 'k');
    for (const raw of ['{a', '{b', '{b', '{c', '{d']) {
      kv.setItem('k', raw);
      store.load();
    }
    expect(kv.getItem('k:corrupt.1')).toBe('{d');
    expect(kv.getItem('k:corrupt.2')).toBe('{c');
    expect(kv.getItem('k:corrupt.3')).toBe('{b');
    store.reset();
    for (const i of [1, 2, 3]) expect(kv.getItem(`k:corrupt.${i}`)).toBeNull();
  });

  it('drops malformed transactions on import', () => {
    const store = createStore(memoryKv());
    const good = { id: 'a#1', date: '2025-03-01', description: 'x', amountCents: -500, category: 'coffee' };
    const json = JSON.stringify({ transactions: [good, { id: 'b' }, { ...good, amountCents: 1.5 }, null] });
    expect(store.importJson(json).transactions).toEqual([good]);
  });

  it('backs up and reports rows dropped as invalid', () => {
    const kv = memoryKv();
    const good = { id: 'a#1', date: '2025-03-01', description: 'x', amountCents: -500, category: 'coffee' };
    const raw = JSON.stringify({ transactions: [good, { id: 'bad' }, null] });
    kv.setItem('k', raw);
    const store = createStore(kv, 'k');
    expect(store.load().transactions).toEqual([good]);
    expect(store.skippedRows()).toBe(2);
    store.save(emptyData());
    expect(kv.getItem('k:corrupt.1')).toBe(raw);
  });

  it('reports zero skipped rows for clean data', () => {
    const store = createStore(memoryKv());
    store.load();
    expect(store.skippedRows()).toBe(0);
  });
});

describe('storage schema migration', () => {
  const v1 = {
    version: 1,
    transactions: demoTransactions().slice(0, 3),
    categoryConfig: null,
    budget: { monthlyCents: 55000 },
    period: null,
    lastSeen: '2025-03-01T00:00:00.000Z',
    extras: {
      game: {
        onboarded: true,
        pet: { name: 'Mortimer', trust: 77 },
        ritualsCompleted: 2,
        grimoire: { artifacts: [{ id: 'silver-coffin', date: '2025-02-01' }], diary: [{ date: '2025-02-01', text: 'Hello.' }], evolutions: [] },
      },
    },
  };

  it('bumps the version to 2', () => {
    expect(STORAGE_VERSION).toBe(2);
    expect(migrate(v1).version).toBe(2);
  });

  it('keeps every v1 field and adds the new ones', () => {
    const m = migrate(v1);
    expect(m.transactions).toHaveLength(3);
    expect(m.budget).toEqual({ monthlyCents: 55000 });
    expect(m.lastSeen).toBe(v1.lastSeen);
    const g = m.extras.game as { pet: { name: string; trust: number }; ritualsCompleted: number; onboarded: boolean; grimoire: Record<string, unknown>; minigame: unknown };
    expect(g.pet).toEqual({ name: 'Mortimer', trust: 77 });
    expect(g.ritualsCompleted).toBe(2);
    expect(g.onboarded).toBe(true);
    expect(g.grimoire.artifacts).toEqual([{ id: 'silver-coffin', date: '2025-02-01' }]);
    expect(g.grimoire.diary).toHaveLength(1);
    expect(g.grimoire.badges).toEqual([]);
    expect(g.grimoire.visits).toEqual({ last: null, streak: 0, best: 0 });
    expect(g.minigame).toEqual({ lastPlayed: null, plays: 0, best: 0 });
  });

  it('does not overwrite v2 data and does not mutate its input', () => {
    const snapshot = JSON.stringify(v1);
    migrate(v1);
    expect(JSON.stringify(v1)).toBe(snapshot);
    const v2 = { ...v1, version: 2, extras: { game: { grimoire: { badges: [{ id: 'first-exorcism', date: 'x' }] }, minigame: { lastPlayed: 'd', plays: 3, best: 9 } } } };
    const g = migrate(v2).extras.game as { grimoire: { badges: unknown[] }; minigame: { plays: number } };
    expect(g.grimoire.badges).toHaveLength(1);
    expect(g.minigame.plays).toBe(3);
  });

  it('loads a stored v1 blob through the store', () => {
    const kv = memoryKv();
    kv.setItem('debt-goblin:v1', JSON.stringify(v1));
    const loaded = createStore(kv).load();
    expect(loaded.version).toBe(2);
    expect(loaded.transactions).toHaveLength(3);
  });
});
