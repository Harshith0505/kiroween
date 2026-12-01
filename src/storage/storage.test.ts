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
