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
  /** Rows dropped as invalid by the most recent load(); the raw blob is kept under a `:corrupt` key. */
  skippedRows(): number;
  /** Delete every byte this app stored. */
  reset(): void;
}

export function emptyData(): AppData {
  return { version: STORAGE_VERSION, transactions: [], categoryConfig: null, budget: null, period: null, lastSeen: null, extras: {} };
}

function isTransaction(t: unknown): t is Transaction {
  if (!t || typeof t !== 'object') return false;
  const x = t as Record<string, unknown>;
  return (
    typeof x.id === 'string' &&
    typeof x.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(x.date) &&
    typeof x.description === 'string' &&
    typeof x.amountCents === 'number' &&
    Number.isInteger(x.amountCents) &&
    typeof x.category === 'string'
  );
}

/** Upgrade older shapes and fill gaps. Unknown or corrupt input yields empty data. */
export function migrate(raw: unknown): AppData {
  if (!raw || typeof raw !== 'object') return emptyData();
  const r = raw as Partial<AppData>;
  const base = emptyData();
  return {
    version: STORAGE_VERSION,
    transactions: Array.isArray(r.transactions) ? r.transactions.filter(isTransaction) : base.transactions,
    categoryConfig: r.categoryConfig ?? null,
    budget: r.budget ?? null,
    period: r.period ?? null,
    lastSeen: typeof r.lastSeen === 'string' ? r.lastSeen : null,
    extras: r.extras && typeof r.extras === 'object' ? r.extras : {},
  };
}

export function createStore(kv: KeyValueStore, key: string = KEY): DataStore {
  /** Keep the unreadable raw string under a separate key so a later save cannot destroy it. */
  const backupCorrupt = () => {
    try {
      const raw = kv.getItem(key);
      if (raw !== null && kv.getItem(`${key}:corrupt`) === null) kv.setItem(`${key}:corrupt`, raw);
    } catch {
      /* storage unavailable, nothing more to do */
    }
  };
  let skipped = 0;
  const load = (): AppData => {
    try {
      const s = kv.getItem(key);
      if (!s) {
        skipped = 0;
        return emptyData();
      }
      const parsed: unknown = JSON.parse(s);
      const data = migrate(parsed);
      const rawRows = (parsed as { transactions?: unknown } | null)?.transactions;
      skipped = Array.isArray(rawRows) ? rawRows.length - data.transactions.length : 0;
      if (skipped > 0) backupCorrupt();
      return data;
    } catch {
      skipped = 0;
      backupCorrupt();
      return emptyData();
    }
  };
  return {
    load,
    skippedRows: () => skipped,
    save: (data) => kv.setItem(key, JSON.stringify({ ...data, version: STORAGE_VERSION })),
    exportJson: () => JSON.stringify(load(), null, 2),
    importJson(json) {
      const data = migrate(JSON.parse(json));
      kv.setItem(key, JSON.stringify(data));
      return data;
    },
    reset: () => {
      kv.removeItem(key);
      kv.removeItem(`${key}:corrupt`);
    },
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
