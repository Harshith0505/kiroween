import type { BudgetPeriod, Budget, CategoryConfig, Transaction } from '../finance/types';

/** 2 added grimoire badges and visit streaks and the Feed the Goblin mini-game state, all under extras.game. */
export const STORAGE_VERSION = 2;
const KEY = 'debt-goblin:v1';
const BACKUP_SLOTS = 3;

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
  /** Rows dropped as invalid by the most recent load(); the raw blob is kept in `:corrupt.1` to `:corrupt.3` slots. */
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
  const extras = r.extras && typeof r.extras === 'object' ? { ...r.extras } : {};
  // v1 -> v2: give the saved game the new fields. Everything already saved is kept untouched.
  const game = extras.game;
  if ((typeof r.version !== 'number' || r.version < 2) && game && typeof game === 'object') {
    const g = game as Record<string, unknown>;
    const grim = g.grimoire && typeof g.grimoire === 'object' ? (g.grimoire as Record<string, unknown>) : {};
    extras.game = {
      ...g,
      grimoire: { badges: [], visits: { last: null, streak: 0, best: 0 }, ...grim },
      minigame: g.minigame ?? { lastPlayed: null, plays: 0, best: 0 },
    };
  }
  return {
    version: STORAGE_VERSION,
    transactions: Array.isArray(r.transactions) ? r.transactions.filter(isTransaction) : base.transactions,
    categoryConfig: r.categoryConfig ?? null,
    budget: r.budget ?? null,
    period: r.period ?? null,
    lastSeen: typeof r.lastSeen === 'string' ? r.lastSeen : null,
    extras,
  };
}

export function createStore(kv: KeyValueStore, key: string = KEY): DataStore {
  /**
   * Keep the unreadable raw string in rotating slots (`:corrupt.1` newest to `:corrupt.3` oldest) so a
   * later save or another corruption cannot destroy it. An identical blob is not stored twice.
   */
  const backupCorrupt = () => {
    try {
      const raw = kv.getItem(key);
      if (raw === null) return;
      const slots = [1, 2, 3].map((i) => `${key}:corrupt.${i}`);
      if (slots.some((k) => kv.getItem(k) === raw)) return;
      for (let i = BACKUP_SLOTS - 1; i > 0; i--) {
        const prev = kv.getItem(slots[i - 1]);
        if (prev !== null) kv.setItem(slots[i], prev);
      }
      kv.setItem(slots[0], raw);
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
      for (let i = 1; i <= BACKUP_SLOTS; i++) kv.removeItem(`${key}:corrupt.${i}`);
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
