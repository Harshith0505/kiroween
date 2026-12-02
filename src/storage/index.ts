import type { BudgetPeriod, Budget, CategoryConfig, Transaction } from '../finance/types';
import { Issues, isRec, sanitizeBudget, sanitizeCategoryConfig, sanitizeExtras, sanitizePeriod, sanitizeTransactions } from './validate';

/** 2 added grimoire badges and visit streaks and the Feed the Goblin mini-game state, all under extras.game. */
export const STORAGE_VERSION = 2;
const KEY = 'debt-goblin:v1';
const GOOD = 'good';
const V1 = 'v1-backup';
const GEN = 'gen';
const BACKUP_SLOTS = 3;
/** Fallback bound when the store cannot list its keys: how many generations below the current one a sweep revisits. With a listable store (localStorage, memoryKv) every older generation is removed, with no bound. */
const SWEEP_WINDOW = 200;

/** Minimal key-value surface so a Supabase-backed store can replace localStorage later. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  /** Optional key listing (localStorage exposes `length` and `key(i)` instead). Lets a sweep find every old generation. */
  keys?(): string[];
}

function listKeys(kv: KeyValueStore): string[] | null {
  try {
    if (typeof kv.keys === 'function') return kv.keys();
    const ls = kv as unknown as { length?: unknown; key?: unknown };
    if (typeof ls.length === 'number' && typeof ls.key === 'function') {
      const out: string[] = [];
      for (let i = 0; i < ls.length; i++) {
        const k = (ls.key as (i: number) => string | null).call(kv, i);
        if (k !== null) out.push(k);
      }
      return out;
    }
  } catch {
    /* fall through to the bounded sweep */
  }
  return null;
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

/** Thrown at the write boundary when another tab deleted all data after this tab loaded its generation. */
export class StaleGenerationError extends Error {
  constructor() {
    super('Saved data was deleted in another tab. This tab must not write it back.');
    this.name = 'StaleGenerationError';
  }
}

/** Thrown when a reset or sweep cannot be coordinated across tabs. Nothing is changed when it is thrown. */
export class LockUnavailableError extends Error {
  constructor() {
    super('Delete all could not run safely because this browser cannot coordinate between tabs (Web Locks is unavailable). Nothing was deleted. Close other Debt Goblin tabs or use a current browser, then try again.');
    this.name = 'LockUnavailableError';
  }
}

/** Cross-tab mutual exclusion. Only one `fn` per lock name runs at a time, across every tab of the origin. */
export interface ResetLock {
  run<T>(name: string, fn: () => T): Promise<T>;
}

/** The browser's Web Locks API (exclusive mode). Rejects with LockUnavailableError when it is missing. */
export function webLock(): ResetLock {
  return {
    run: async (name, fn) => {
      const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
      if (!locks || typeof locks.request !== 'function') throw new LockUnavailableError();
      return locks.request(name, { mode: 'exclusive' }, async () => fn());
    },
  };
}

/** Deterministic in-process lock for tests: first come, first served per name. */
export function memoryLock(): ResetLock {
  const tails = new Map<string, Promise<unknown>>();
  return {
    run(name, fn) {
      const prev = tails.get(name) ?? Promise.resolve();
      const result = prev.then(() => fn());
      tails.set(name, result.catch(() => undefined));
      return result;
    },
  };
}

/** A lock that is never available. For tests of the error path. */
export function unavailableLock(): ResetLock {
  return { run: () => Promise.reject(new LockUnavailableError()) };
}

/** 'reset': this call deleted everything and started a new generation. 'already-reset': another tab had already done it, so nothing newer was touched. */
export type ResetOutcome = 'reset' | 'already-reset';

export interface RecoveryInfo {
  /** Human-readable list of what was invalid and dropped. */
  issues: string[];
}

export interface RawBackup {
  label: string;
  key: string;
  raw: string;
}

export interface DataStore {
  load(): AppData;
  /** The saved lastSeen timestamp. Read-only: does not touch the merge base or recovery state. */
  peekLastSeen(): string | null;
  /**
   * Write data. Throws StaleGenerationError (and writes nothing, not even backups) when all data was
   * deleted from another tab. When another tab saved since this tab last read, the two are merged
   * (three-way, against what this tab last saw) and the merged result is returned and written.
   */
  save(data: AppData): AppData;
  /**
   * Fold another tab's saved changes into `current` WITHOUT writing, and return the merged data.
   * Use on a cross-tab notification; the merged result is written by the next ordinary save.
   * Throws StaleGenerationError after a delete-all elsewhere.
   */
  refresh(current: AppData): AppData;
  /** Set when the last load found invalid saved data. Stays set until acknowledgeRecovery(). */
  recovery(): RecoveryInfo | null;
  acknowledgeRecovery(): void;
  /** Every preserved raw payload (corrupt slots, last known-good, v1 pre-migration). */
  rawBackups(): RawBackup[];
  /** 'deleted': all data was deleted in another tab. 'changed': another tab saved. 'ok': nothing new. */
  status(): 'ok' | 'changed' | 'deleted';
  /** Accept the current generation after learning of a deletion, so this tab starts clean. */
  adopt(): void;
  /** Drop the current saved payload only. Backups are kept. For the recovery path. */
  startFresh(): void;
  exportJson(): string;
  importJson(json: string): AppData;
  /** Rows dropped as invalid by the most recent load(); the raw blob is kept in `:corrupt.1` to `:corrupt.3` slots. */
  skippedRows(): number;
  /**
   * Delete every byte this app stored, coordinated across tabs under a lock. Resolves 'already-reset'
   * (touching nothing) when another tab reset after this tab last synced and nothing has been saved since, so concurrent requests cause one
   * generation bump. A later deliberate call from a synced tab bumps again. Rejects with
   * LockUnavailableError, changing nothing, when cross-tab coordination is unavailable.
   */
  reset(): Promise<ResetOutcome>;
  /**
   * Under the lock, delete every namespace older than the current generation (leftovers of tabs that
   * were stale or closed mid-write). Generations only increase, so an older one can never be current
   * again. Never touches the current or a newer generation. Rejects with LockUnavailableError if no lock.
   */
  sweepStale(): Promise<void>;
}

export function emptyData(): AppData {
  return { version: STORAGE_VERSION, transactions: [], categoryConfig: null, budget: null, period: null, lastSeen: null, extras: {} };
}

/**
 * Validate and upgrade saved data. Never throws. Invalid parts are dropped and listed in `issues`,
 * every independently valid part is kept.
 */
export function migrateWithIssues(raw: unknown): { data: AppData; issues: string[] } {
  const issues = new Issues();
  if (!isRec(raw)) {
    if (raw !== null && raw !== undefined) issues.add('saved data is not an object');
    return { data: emptyData(), issues: issues.list };
  }
  const r = raw;
  if (typeof r.version === 'number' && r.version > STORAGE_VERSION) issues.add(`saved by a newer version (${r.version}), some fields may be lost`);
  const extras = sanitizeExtras(r.extras, issues);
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
  const data: AppData = {
    version: STORAGE_VERSION,
    transactions: sanitizeTransactions(r.transactions, issues),
    categoryConfig: sanitizeCategoryConfig(r.categoryConfig, issues),
    budget: sanitizeBudget(r.budget, issues),
    period: sanitizePeriod(r.period, issues),
    lastSeen: typeof r.lastSeen === 'string' && !Number.isNaN(Date.parse(r.lastSeen)) ? r.lastSeen : null,
    extras,
  };
  if (r.lastSeen !== undefined && r.lastSeen !== null && data.lastSeen === null) issues.add('lastSeen is not a valid timestamp and was dropped');
  return { data, issues: issues.list };
}

/** Upgrade older shapes and fill gaps. Unknown or corrupt input yields empty data. */
export function migrate(raw: unknown): AppData {
  return migrateWithIssues(raw).data;
}

const J = (v: unknown) => JSON.stringify(v ?? null);
const txOrder = (a: Transaction, b: Transaction) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '') || a.id.localeCompare(b.id);

/** Per key: this tab's value if it changed since `base`, otherwise the other tab's value. */
function mergeRecord(base: Record<string, unknown>, ours: Record<string, unknown>, theirs: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of new Set([...Object.keys(base), ...Object.keys(ours), ...Object.keys(theirs)])) {
    const v = J(ours[k]) !== J(base[k]) ? ours[k] : theirs[k];
    if (v !== undefined) out[k] = v;
  }
  return out;
}

/**
 * Three-way merge so two tabs editing at once do not lose each other's work.
 * Transactions merge by id (added, removed and edited rows from this tab are applied onto the other tab's list).
 * Other fields take this tab's value only when this tab changed it.
 */
export function mergeData(base: AppData, ours: AppData, theirs: AppData): AppData {
  const baseTx = new Map(base.transactions.map((t) => [t.id, t]));
  const oursIds = new Set(ours.transactions.map((t) => t.id));
  const rows = new Map(theirs.transactions.filter((t) => !(baseTx.has(t.id) && !oursIds.has(t.id))).map((t) => [t.id, t]));
  for (const t of ours.transactions) {
    const b = baseTx.get(t.id);
    if (!b || J(b) !== J(t)) rows.set(t.id, t);
  }
  const pick = <T,>(b: T, o: T, t: T): T => (J(o) !== J(b) ? o : t);
  const extras = mergeRecord(base.extras, ours.extras, theirs.extras);
  const og = ours.extras.game;
  const tg = theirs.extras.game;
  if (isRec(og) && isRec(tg)) {
    const bg = isRec(base.extras.game) ? base.extras.game : {};
    extras.game = mergeRecord(bg, og, tg);
  }
  const lastSeen = [ours.lastSeen, theirs.lastSeen].filter((x): x is string => !!x).sort().pop() ?? null;
  return {
    version: STORAGE_VERSION,
    transactions: [...rows.values()].sort(txOrder),
    categoryConfig: pick(base.categoryConfig, ours.categoryConfig, theirs.categoryConfig),
    budget: pick(base.budget, ours.budget, theirs.budget),
    period: pick(base.period, ours.period, theirs.period),
    lastSeen,
    extras,
  };
}

interface Stored {
  raw: string | null;
  data: AppData;
  issues: string[];
  rev: number;
  salvaged: string[];
  /** Version number found in the payload, or null when absent or unreadable. */
  version: number | null;
  unreadable: boolean;
  rows: number;
}

/**
 * Keys that hold data for one generation. Generation 0 uses the plain key so existing saves keep working.
 * Later generations use `${key}:g${n}` as their own namespace, so a tab still on an older generation can
 * only ever touch keys the newer generation never reads or writes.
 */
export function generationBase(key: string, gen: string): string {
  return gen === '0' ? key : `${key}:g${gen}`;
}

export function createStore(kv: KeyValueStore, key: string = KEY, lock: ResetLock = webLock()): DataStore {
  const genKey = `${key}:${GEN}`;
  const lockName = `${key}:reset-lock`;
  const readGen = (): string => {
    try {
      return kv.getItem(genKey) ?? '0';
    } catch {
      return '0';
    }
  };
  /** The generation this tab believes is current. Only changes by reset() here or adopt(). */
  let gen = readGen();
  const keysFor = (g: string) => {
    const base = generationBase(key, g);
    return { primary: base, slots: [1, 2, 3].map((i) => `${base}:corrupt.${i}`), good: `${base}:${GOOD}`, v1: `${base}:${V1}`, legacy: `${base}:corrupt` };
  };
  /** Every application-owned key of a generation, derived from the key set so new keys are covered automatically. */
  const allKeys = (k: ReturnType<typeof keysFor>): string[] => Object.values(k).flat();
  let K = keysFor(gen);
  const setGen = (g: string) => {
    gen = g;
    K = keysFor(g);
  };
  let baseData: AppData = emptyData();
  let baseRev = 0;
  let recoveryInfo: RecoveryInfo | null = null;
  let skipped = 0;
  let baseKnown = false;
  let acknowledged = false;

  const assertFresh = () => {
    if (readGen() !== gen) throw new StaleGenerationError();
  };

  const readStored = (): Stored => {
    const raw = kv.getItem(K.primary);
    const none = { raw, data: emptyData(), issues: [] as string[], rev: 0, salvaged: [] as string[], version: null, unreadable: false, rows: 0 };
    if (raw === null || raw === '') return { ...none, raw: raw === '' ? raw : null, unreadable: raw === '' };
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return { ...none, issues: ['saved data is not readable JSON'], unreadable: true };
    }
    const { data, issues } = migrateWithIssues(parsed);
    const o = isRec(parsed) ? parsed : {};
    const rows = Array.isArray(o.transactions) ? o.transactions.length : 0;
    return {
      raw,
      data,
      issues,
      rev: typeof o.rev === 'number' && Number.isInteger(o.rev) && o.rev >= 0 ? o.rev : 0,
      salvaged: Array.isArray(o.salvaged) ? o.salvaged.filter((x): x is string => typeof x === 'string') : [],
      version: typeof o.version === 'number' ? o.version : null,
      unreadable: !isRec(parsed),
      rows,
    };
  };

  /**
   * Keep the unreadable raw string in rotating slots (`:corrupt.1` newest to `:corrupt.3` oldest) so a
   * later save or another corruption cannot destroy it. An identical blob is not stored twice.
   * The last known-good copy lives in its own key and is never touched here.
   */
  const backupCorrupt = (raw: string | null) => {
    try {
      if (raw === null) return;
      assertFresh();
      if (K.slots.some((k) => kv.getItem(k) === raw)) return;
      for (let i = BACKUP_SLOTS - 1; i > 0; i--) {
        const prev = kv.getItem(K.slots[i - 1]);
        if (prev !== null) kv.setItem(K.slots[i], prev);
      }
      kv.setItem(K.slots[0], raw);
    } catch {
      /* storage unavailable or stale, nothing more to do */
    }
  };

  /** Remove every key of one generation. Only ever called for this tab's own generation or one below the current one. */
  const wipe = (g: string = gen) => {
    for (const x of allKeys(keysFor(g))) kv.removeItem(x);
  };

  /** Wipe every generation below `current`. Generation 0 is the plain key. Bounded so a corrupt counter cannot loop. */
  const sweepBelow = (current: string) => {
    const n = Number.parseInt(current, 10) || 0;
    if (n <= 0) return;
    wipe('0');
    const all = listKeys(kv);
    if (all) {
      const prefix = `${key}:g`;
      for (const k of all) {
        if (!k.startsWith(prefix)) continue;
        const m = /^(\d+)(?::|$)/.exec(k.slice(prefix.length));
        if (m && Number.parseInt(m[1], 10) < n) kv.removeItem(k);
      }
      return;
    }
    for (let g = Math.max(1, n - SWEEP_WINDOW); g < n; g++) wipe(String(g));
  };

  const readInto = (st: Stored) => {
    baseData = st.data;
    baseRev = st.rev;
    baseKnown = true;
    skipped = st.rows - st.data.transactions.length;
  };

  const load = (): AppData => {
    try {
      const st = readStored();
      readInto(st);
      if (st.issues.length > 0) {
        skipped = Math.max(0, skipped);
        backupCorrupt(st.raw);
        recoveryInfo = { issues: st.issues };
      } else if (st.salvaged.length > 0 && !acknowledged) {
        recoveryInfo = recoveryInfo ?? { issues: st.salvaged };
      }
      return st.data;
    } catch {
      skipped = 0;
      return emptyData();
    }
  };

  /** Back up what is about to be replaced. The caller has already checked the generation. */
  const preserveBeforeWrite = (cur: Stored) => {
    if (cur.raw === null) return;
    if (cur.issues.length > 0) {
      backupCorrupt(cur.raw);
      return;
    }
    // Pre-v2 data is kept once, before the first v2 save replaces it.
    if ((cur.version === null || cur.version < 2) && kv.getItem(K.v1) === null) kv.setItem(K.v1, cur.raw);
    // Last known-good: only ever a payload that validated clean and was not a salvaged recovery.
    if (cur.salvaged.length === 0 && kv.getItem(K.good) !== cur.raw) kv.setItem(K.good, cur.raw);
  };

  const write = (data: AppData, cur: Stored): AppData => {
    const payload = JSON.stringify({ ...data, version: STORAGE_VERSION, rev: cur.rev + 1, ...(recoveryInfo ? { salvaged: recoveryInfo.issues } : {}) });
    kv.setItem(K.primary, payload);
    // The write above landed in this tab's own generation namespace, so a newer generation is never touched.
    // If a delete-all raced it, remove only what this stale tab just created.
    if (readGen() !== gen) {
      wipe();
      throw new StaleGenerationError();
    }
    baseData = data;
    baseRev = cur.rev + 1;
    baseKnown = true;
    return data;
  };

  const canon = (a: AppData) => J({ ...a, lastSeen: null, transactions: [...a.transactions].sort(txOrder) });
  const sameIgnoringSeen = (a: AppData, b: AppData) => canon(a) === canon(b);

  return {
    load,
    peekLastSeen() {
      try {
        return readStored().data.lastSeen;
      } catch {
        return null;
      }
    },
    skippedRows: () => skipped,
    recovery: () => recoveryInfo,
    acknowledgeRecovery: () => {
      recoveryInfo = null;
      acknowledged = true;
    },
    rawBackups() {
      const out: RawBackup[] = [];
      const add = (label: string, k: string) => {
        const raw = kv.getItem(k);
        if (raw !== null) out.push({ label, key: k, raw });
      };
      K.slots.forEach((k, i) => add(`Unreadable data copy ${i + 1}`, k));
      add('Last known-good copy', K.good);
      add('Copy from before the version 2 upgrade', K.v1);
      return out;
    },
    status() {
      if (readGen() !== gen) return 'deleted';
      try {
        const raw = kv.getItem(K.primary);
        if (raw === null) return baseRev === 0 ? 'ok' : 'changed';
        const parsed: unknown = JSON.parse(raw);
        const rev = isRec(parsed) && typeof parsed.rev === 'number' ? parsed.rev : 0;
        return rev === baseRev ? 'ok' : 'changed';
      } catch {
        return 'changed';
      }
    },
    adopt() {
      setGen(readGen());
      baseData = emptyData();
      baseRev = 0;
      baseKnown = false;
      recoveryInfo = null;
      skipped = 0;
    },
    startFresh() {
      setGen(readGen());
      kv.removeItem(K.primary);
      baseData = emptyData();
      baseRev = 0;
      baseKnown = true;
      recoveryInfo = null;
      skipped = 0;
    },
    refresh(current) {
      assertFresh();
      const cur = readStored();
      if (!baseKnown) readInto(cur);
      if (cur.issues.length > 0 || cur.raw === null || cur.rev === baseRev) return current;
      const merged = mergeData(baseData, current, cur.data);
      // What this tab has now seen of storage. Its own edits stay "ours" until the next save.
      baseData = cur.data;
      baseRev = cur.rev;
      return merged;
    },
    save(data) {
      assertFresh();
      const cur = readStored();
      if (!baseKnown) readInto(cur);
      preserveBeforeWrite(cur);
      const clean = cur.issues.length === 0 && cur.raw !== null;
      if (clean && cur.rev !== baseRev) {
        const merged = mergeData(baseData, data, cur.data);
        if (sameIgnoringSeen(merged, cur.data)) {
          // Nothing of ours to add: adopt the other tab's state without writing, so tabs cannot ping-pong.
          baseData = cur.data;
          baseRev = cur.rev;
          return cur.data;
        }
        return write(merged, cur);
      }
      return write(data, cur);
    },
    exportJson: () => JSON.stringify(load(), null, 2),
    importJson(json) {
      const data = migrate(JSON.parse(json));
      assertFresh();
      const cur = readStored();
      preserveBeforeWrite(cur);
      return write(data, cur);
    },
    reset: () =>
      lock.run(lockName, (): ResetOutcome => {
        // Everything below runs while holding the lock, so the generation read here cannot change under us.
        const stored = readGen();
        const clear = () => {
          baseData = emptyData();
          baseRev = 0;
          baseKnown = true;
          recoveryInfo = null;
          skipped = 0;
        };
        if (stored !== gen) {
          // Another tab already reset after this tab last synced. Join its generation. If nothing was saved there
          // yet, the reset this call asked for is already done (racing requests bump once). If data was saved
          // there since, the user confirmed deleting it ("changes saved since this tab last synced"), so reset again.
          setGen(stored);
          // startFresh() removes only the primary key, so backups alone still count as data.
          if (!allKeys(K).some((k) => kv.getItem(k) !== null)) {
            sweepBelow(stored);
            clear();
            return 'already-reset';
          }
        }
        const next = String((Number.parseInt(stored, 10) || 0) + 1);
        // Bump first: any tab still on an older generation is rejected from here on and can only write
        // into namespaces that the sweep below removes. The new generation's keys are never touched.
        kv.setItem(genKey, next);
        setGen(next);
        sweepBelow(next);
        clear();
        return 'reset';
      }),
    sweepStale: () => lock.run(lockName, () => sweepBelow(readGen())),
  };
}

/** The key that holds the current generation's saved payload. For code that reads the raw string directly. */
export function currentPrimaryKey(kv: KeyValueStore, key: string = KEY): string {
  let g = '0';
  try {
    g = kv.getItem(`${key}:${GEN}`) ?? '0';
  } catch {
    /* unreadable generation counts as 0 */
  }
  return generationBase(key, g);
}

/** In-memory store for tests and non-browser environments. */
export function memoryKv(): KeyValueStore {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

export function browserStore(): DataStore {
  return createStore(typeof localStorage !== 'undefined' ? localStorage : memoryKv());
}
