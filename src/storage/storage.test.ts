import { describe, expect, it } from 'vitest';
import { demoTransactions } from '../finance/demoData';
import { createStore, emptyData, memoryKv } from './index';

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
