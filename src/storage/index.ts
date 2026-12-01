import type { BudgetPeriod, Budget, CategoryConfig, Transaction } from '../finance/types';

export const STORAGE_VERSION = 1;
const KEY = 'debt-goblin:v1';

/** Minimal key-value surface so a Supabase-backed store can replace localStorage later. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface AppData {
  version: number;
  transactions: Transaction[];
  categoryConfig: CategoryConfig | null;
  budget: Budget | null;
  period: BudgetPeriod | null;
  /** ISO timestamp of the last time the pet was updated. */
  lastSeen: string | null;
  /** Free-form per-feature state (pet, grimoire, settings). */
  extras: Record<string, unknown>;
}

export interface DataStore {
  load(): AppData;
  save(data: AppData): void;
  exportJson(): string;
  importJson(json: string): AppData;
  /** Delete every byte this app stored. */
  reset(): void;
}

export function emptyData(): AppData {
  return { version: STORAGE_VERSION, transactions: [], categoryConfig: null, budget: null, period: null, lastSeen: null, extras: {} };
}

/** Upgrade older shapes and fill gaps. Unknown or corrupt input yields empty data. */
export function migrate(raw: unknown): AppData {
  if (!raw || typeof raw !== 'object') return emptyData();
  const r = raw as Partial<AppData>;
  const base = emptyData();
  return {
    version: STORAGE_VERSION,
    transactions: Array.isArray(r.transactions) ? r.transactions : base.transactions,
    categoryConfig: r.categoryConfig ?? null,
    budget: r.budget ?? null,
    period: r.period ?? null,
    lastSeen: typeof r.lastSeen === 'string' ? r.lastSeen : null,
    extras: r.extras && typeof r.extras === 'object' ? r.extras : {},
  };
}

export function createStore(kv: KeyValueStore, key: string = KEY): DataStore {
  const load = (): AppData => {
    try {
      const s = kv.getItem(key);
      return s ? migrate(JSON.parse(s)) : emptyData();
    } catch {
      return emptyData();
    }
  };
  return {
    load,
    save: (data) => kv.setItem(key, JSON.stringify({ ...data, version: STORAGE_VERSION })),
    exportJson: () => JSON.stringify(load(), null, 2),
    importJson(json) {
      const data = migrate(JSON.parse(json));
      kv.setItem(key, JSON.stringify(data));
      return data;
    },
    reset: () => kv.removeItem(key),
  };
}

/** In-memory store for tests and non-browser environments. */
export function memoryKv(): KeyValueStore {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

export function browserStore(): DataStore {
  return createStore(typeof localStorage !== 'undefined' ? localStorage : memoryKv());
}
