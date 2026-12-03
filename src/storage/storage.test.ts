import { describe, expect, it } from 'vitest';
import { demoTransactions } from '../finance/demoData';
import { createStore as createStoreWith, emptyData, LockUnavailableError, memoryKv, memoryLock, unavailableLock, webLock, mergeData, migrate, StaleGenerationError, STORAGE_VERSION } from './index';
import type { AppData, KeyValueStore, ResetLock } from './index';
import { fromAppData } from '../ui/state';

/** One in-process lock shared by every store in this file, standing in for the origin-wide Web Lock. */
const sharedLock = memoryLock();
const createStore = (kv: KeyValueStore, key?: string, lock: ResetLock = sharedLock) => createStoreWith(kv, key, lock);

/** Runs the body immediately with no mutual exclusion: models a tab that does not coordinate, and a body that lands mid-write in another tab. */
const inlineLock: ResetLock = {
  run: (_name, fn) => {
    try {
      return Promise.resolve(fn());
    } catch (e) {
      return Promise.reject(e);
    }
  },
};

describe('storage', () => {
  it('saves, exports, imports and resets', async () => {
    const kv = memoryKv();
    const store = createStore(kv);
    expect(store.load()).toEqual(emptyData());
    const data = { ...emptyData(), transactions: demoTransactions().slice(0, 5) };
    store.save(data);
    expect(store.load().transactions).toHaveLength(5);
    const json = store.exportJson();
    await store.reset();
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
  it('keeps a backup of unreadable data before it can be overwritten', async () => {
    const kv = memoryKv();
    kv.setItem('k', '{not json');
    const store = createStore(kv, 'k');
    expect(store.load().transactions).toEqual([]);
    store.save(emptyData());
    expect(kv.getItem('k:corrupt.1')).toBe('{not json');
    await store.reset();
    expect(kv.getItem('k:corrupt.1')).toBeNull();
  });

  it('rotates backup slots, keeps the newest three and skips duplicates', async () => {
    const kv = memoryKv();
    const store = createStore(kv, 'k');
    for (const raw of ['{a', '{b', '{b', '{c', '{d']) {
      kv.setItem('k', raw);
      store.load();
    }
    expect(kv.getItem('k:corrupt.1')).toBe('{d');
    expect(kv.getItem('k:corrupt.2')).toBe('{c');
    expect(kv.getItem('k:corrupt.3')).toBe('{b');
    await store.reset();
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

const tx = (id: string, description = 'Fictional Cafe', amountCents = -450) => ({ id, date: '2025-03-01', description, amountCents, category: 'coffee' });
const goodGame = () => ({
  onboarded: true,
  vessel: 'moon',
  pet: { name: 'Mortimer', personality: 'chaotic-goblin', health: 80, corruption: 20, stage: 'ghost', mood: 50, energy: 50, trust: 40, sleeping: false, mutationIds: [], trinkets: [], pokes: 0, lastUpdated: 1, calmUntil: 0 },
  settings: { muted: false, reducedMotion: false, horror: 2, voice: false },
  ritualsCompleted: 1,
});
const goodConfig = () => ({ categories: [{ id: 'coffee', name: 'Coffee', essential: false, keywords: ['cafe'] }], merchantOverrides: { 'fictional cafe': 'coffee' } });

describe('schema validation and salvage', () => {
  const load = (blob: unknown, key = 'k') => {
    const kv = memoryKv();
    const raw = JSON.stringify(blob);
    kv.setItem(key, raw);
    const store = createStore(kv, key);
    return { kv, raw, store, data: store.load() };
  };

  it('drops malformed categoryConfig pieces and keeps valid ones, backing up the original', () => {
    const cfg = { categories: [goodConfig().categories[0], { id: 5 }, { id: 'x', name: 'X', essential: 'no', keywords: [] }, 'junk'], merchantOverrides: { a: 'coffee', b: 7 } };
    const { data, store, kv, raw } = load({ version: 2, transactions: [tx('a#0')], categoryConfig: cfg });
    expect(data.categoryConfig?.categories.map((c) => c.id)).toEqual(['coffee']);
    expect(data.categoryConfig?.merchantOverrides).toEqual({ a: 'coffee' });
    expect(data.transactions).toHaveLength(1);
    expect(store.recovery()?.issues.length).toBeGreaterThan(0);
    expect(kv.getItem('k:corrupt.1')).toBe(raw);
  });

  it.each([['array', []], ['string', 'x'], ['no categories', { categories: [], merchantOverrides: {} }], ['wrong types', { categories: 'a', merchantOverrides: [] }]])('does not crash on categoryConfig that is %s', (_n, cfg) => {
    const { data, store } = load({ version: 2, transactions: [tx('a#0')], categoryConfig: cfg });
    expect(data.categoryConfig).toBeNull();
    expect(data.transactions).toHaveLength(1);
    expect(store.recovery()).not.toBeNull();
  });

  it('drops invalid budgets and keeps valid category budgets', () => {
    const a = load({ version: 2, budget: { monthlyCents: 12.5, perCategory: {} } }).data;
    expect(a.budget).toBeNull();
    const b = load({ version: 2, budget: { monthlyCents: -5 } }).data;
    expect(b.budget).toBeNull();
    const c = load({ version: 2, budget: { monthlyCents: 40000, perCategory: { coffee: 2000, food: 'lots', bad: -1, frac: 1.5 } } }).data;
    expect(c.budget).toEqual({ monthlyCents: 40000, perCategory: { coffee: 2000 } });
    expect(load({ version: 2, budget: 'x' }).data.budget).toBeNull();
    const d = load({ version: 2, budget: { monthlyCents: 100, perCategory: [1, 2] } }).data;
    expect(d.budget).toEqual({ monthlyCents: 100 });
  });

  it('salvages game state field by field', () => {
    const game = { ...goodGame(), vessel: 'cube', pet: { ...goodGame().pet, health: 'full', stage: 'zombie', name: 'Mortimer' }, settings: { muted: 'yes', reducedMotion: true, horror: 9, voice: false }, ritualsCompleted: -3, grimoire: { artifacts: [{ id: 'a', date: '2025-01-01' }, { id: 1 }], diary: 'no', visits: { last: 5, streak: 2, best: 2.5 } }, minigame: { plays: 'x', best: 3 }, pacts: [{ mutationId: 1 }], lastFired: { 'midnight-visitor': 'now' }, dialogueLog: ['ok', 3] };
    const { data, store } = load({ version: 2, transactions: [tx('a#0')], extras: { game } });
    const g = data.extras.game as Record<string, any>;
    expect(g.onboarded).toBe(true);
    expect(g.vessel).toBeUndefined();
    expect(g.pet.name).toBe('Mortimer');
    expect(g.pet.health).toBeUndefined();
    expect(g.pet.stage).toBeUndefined();
    expect(g.pet.trust).toBe(40);
    expect(g.settings).toEqual({ reducedMotion: true, voice: false });
    expect(g.ritualsCompleted).toBeUndefined();
    expect(g.grimoire.artifacts).toEqual([{ id: 'a', date: '2025-01-01' }]);
    expect(g.grimoire.diary).toBeUndefined();
    expect(g.grimoire.visits).toEqual({ streak: 2 });
    expect(g.minigame).toEqual({ best: 3 });
    expect(g.pacts).toEqual([]);
    expect(g.lastFired).toBeUndefined();
    expect(g.dialogueLog).toBeUndefined();
    expect(data.transactions).toHaveLength(1);
    expect(store.recovery()?.issues.length).toBeGreaterThan(8);
    // The app still builds a complete usable game from the salvage.
    const state = fromAppData(data, Date.UTC(2025, 2, 2));
    expect(state.pet.name).toBe('Mortimer');
    expect(state.pet.health).toBeGreaterThan(0);
    expect(state.settings.horror).toBe(2);
    expect(state.transactions).toHaveLength(1);
  });

  it.each([['pet', 5], ['settings', 'x'], ['grimoire', []], ['game', 'x'], ['extras', 7]])('does not crash when %s is not an object', (field, value) => {
    const extras = field === 'extras' ? value : { game: field === 'game' ? value : { ...goodGame(), [field]: value } };
    const { data } = load({ version: 2, transactions: [tx('a#0')], extras });
    const state = fromAppData(data, Date.UTC(2025, 2, 2));
    expect(state.transactions).toHaveLength(1);
    expect(state.pet.name.length).toBeGreaterThan(0);
  });

  it('does not crash on wrong top-level shapes and keeps the raw payload', () => {
    for (const blob of [[], 5, 'x', { transactions: 'nope', extras: [] }, { version: 99, transactions: [tx('a#0')] }]) {
      const { data, store, kv, raw } = load(blob);
      expect(data.version).toBe(STORAGE_VERSION);
      expect(store.recovery()).not.toBeNull();
      expect(kv.getItem('k:corrupt.1')).toBe(raw);
    }
  });

  it('drops duplicate transaction ids and bad lastSeen', () => {
    const { data } = load({ version: 2, transactions: [tx('a#0'), tx('a#0', 'dup')], lastSeen: 'yesterday-ish' });
    expect(data.transactions).toHaveLength(1);
    expect(data.lastSeen).toBeNull();
  });

  it('clean data creates no recovery and no backup', () => {
    const { store, kv } = load({ version: 2, transactions: [tx('a#0')], categoryConfig: goodConfig(), budget: { monthlyCents: 100, perCategory: { coffee: 5 } }, extras: { game: goodGame() } });
    expect(store.recovery()).toBeNull();
    expect(kv.getItem('k:corrupt.1')).toBeNull();
  });
});

describe('backup policy', () => {
  it('never overwrites the last known-good copy with damaged or salvaged data', () => {
    const kv = memoryKv();
    const a = createStore(kv, 'k');
    a.save({ ...emptyData(), transactions: [tx('a#0')] });
    a.save({ ...emptyData(), transactions: [tx('a#0'), tx('b#0')] });
    const good = kv.getItem('k:good');
    expect(JSON.parse(good!).transactions).toHaveLength(1);
    // Damage the saved payload with a nested error, then load and save repeatedly.
    const damaged = JSON.stringify({ ...JSON.parse(kv.getItem('k')!), budget: { monthlyCents: 'x' }, categoryConfig: { categories: 3 } });
    kv.setItem('k', damaged);
    const b = createStore(kv, 'k');
    const data = b.load();
    expect(b.recovery()).not.toBeNull();
    b.save(data);
    b.save({ ...data, transactions: [...data.transactions, tx('c#0')] });
    b.save({ ...data, transactions: [...data.transactions, tx('c#0'), tx('d#0')] });
    expect(kv.getItem('k:good')).toBe(good);
    expect(kv.getItem('k:corrupt.1')).toBe(damaged);
    // A reload still sees the recovery notice until acknowledged, and the good copy stays protected.
    const c = createStore(kv, 'k');
    c.load();
    expect(c.recovery()).not.toBeNull();
    c.save(c.load());
    expect(kv.getItem('k:good')).toBe(good);
    c.acknowledgeRecovery();
    c.save(c.load());
    c.save({ ...c.load(), lastSeen: '2025-03-02T00:00:00.000Z' });
    expect(kv.getItem('k:good')).not.toBe(good);
    expect(createStore(kv, 'k').rawBackups().map((x) => x.label)).toContain('Last known-good copy');
  });

  it('keeps the unreadable original in a corrupt slot while good copy survives rotation', () => {
    const kv = memoryKv();
    const s = createStore(kv, 'k');
    s.save({ ...emptyData(), transactions: [tx('a#0')] });
    s.save({ ...emptyData(), transactions: [tx('a#0'), tx('b#0')] });
    const good = kv.getItem('k:good');
    for (const raw of ['{1', '{2', '{3', '{4']) {
      kv.setItem('k', raw);
      createStore(kv, 'k').load();
    }
    expect(kv.getItem('k:good')).toBe(good);
  });

  it('backs up v1 data before the first v2 save, once', () => {
    const kv = memoryKv();
    const v1 = JSON.stringify({ version: 1, transactions: [tx('a#0')], extras: { game: { pet: { name: 'Mortimer' } } } });
    kv.setItem('k', v1);
    const s = createStore(kv, 'k');
    const data = s.load();
    expect(s.recovery()).toBeNull();
    s.save(data);
    expect(kv.getItem('k:v1-backup')).toBe(v1);
    expect(JSON.parse(kv.getItem('k')!).version).toBe(2);
    s.save({ ...data, transactions: [] });
    expect(kv.getItem('k:v1-backup')).toBe(v1);
  });

  it('reset removes every backup', async () => {
    const kv = memoryKv();
    kv.setItem('k', JSON.stringify({ version: 1, transactions: [tx('a#0')] }));
    const s = createStore(kv, 'k');
    s.save(s.load());
    s.save(s.load());
    kv.setItem('k:corrupt.1', 'x');
    await s.reset();
    for (const k of ['k', 'k:good', 'k:v1-backup', 'k:corrupt.1']) expect(kv.getItem(k)).toBeNull();
  });
});

describe('cross-tab generation guard', () => {
  it('rejects a stale tab write after delete-all and recreates nothing', async () => {
    const kv = memoryKv();
    const a = createStore(kv, 'k');
    const b = createStore(kv, 'k');
    a.save({ ...emptyData(), transactions: [tx('a#0')] });
    a.save({ ...emptyData(), transactions: [tx('a#0'), tx('a#1')] });
    b.load();
    await b.reset();
    expect(a.status()).toBe('deleted');
    expect(() => a.save({ ...emptyData(), transactions: [tx('a#0'), tx('a#1'), tx('a#2')] })).toThrow(StaleGenerationError);
    expect(() => a.importJson('{"transactions":[]}')).toThrow(StaleGenerationError);
    expect(kv.getItem('k')).toBeNull();
    expect(kv.getItem('k:good')).toBeNull();
    expect(kv.getItem('k:v1-backup')).toBeNull();
    expect(kv.getItem('k:corrupt.1')).toBeNull();
  });

  it('a stale tab cannot write corrupt-data backups either', async () => {
    const kv = memoryKv();
    const a = createStore(kv, 'k');
    await createStore(kv, 'k').reset();
    kv.setItem('k', '{broken');
    a.load();
    expect(kv.getItem('k:corrupt.1')).toBeNull();
  });

  it('after adopt() the stale tab can start over, and new tabs are not stale', async () => {
    const kv = memoryKv();
    const a = createStore(kv, 'k');
    a.save({ ...emptyData(), transactions: [tx('a#0')] });
    await createStore(kv, 'k').reset();
    a.adopt();
    expect(a.status()).toBe('ok');
    a.save({ ...emptyData(), transactions: [tx('n#0')] });
    expect(createStore(kv, 'k').load().transactions.map((t) => t.id)).toEqual(['n#0']);
  });

  it('a tab that deletes twice keeps bumping the generation', async () => {
    const kv = memoryKv();
    const a = createStore(kv, 'k');
    const b = createStore(kv, 'k');
    await a.reset();
    b.adopt();
    await b.reset();
    expect(() => a.save(emptyData())).toThrow(StaleGenerationError);
    expect(kv.getItem('k')).toBeNull();
  });

  it('a delete that lands between the check and the write wins', () => {
    const base = memoryKv();
    let armed = false;
    const racing = createStore(
      {
        getItem: (k) => base.getItem(k),
        removeItem: (k) => base.removeItem(k),
        setItem: (k, v) => {
          base.setItem(k, v);
          if (armed && k === 'k') {
            armed = false;
            void createStore(base, 'k', inlineLock).reset();
          }
        },
      },
      'k',
    );
    racing.save({ ...emptyData(), transactions: [tx('a#0')] });
    armed = true;
    expect(() => racing.save({ ...emptyData(), transactions: [tx('a#0'), tx('b#0')] })).toThrow(StaleGenerationError);
    expect(base.getItem('k')).toBeNull();
    expect(base.getItem('k:good')).toBeNull();
  });
});

describe('stale write racing a delete-all and a new generation', () => {
  const snapshot = (m: ReturnType<typeof memoryKv>, keys: string[]) => keys.map((k) => [k, m.getItem(k)]);
  it('a paused old-generation write cannot overwrite or delete the new generation', () => {
    const base = memoryKv();
    const writes: string[] = [];
    let beforePrimaryWrite: (() => void) | null = null;
    // Tab A's view of storage. It pauses right before its primary write, while tab B uses `base` directly.
    const aKv = {
      getItem: (k: string) => base.getItem(k),
      removeItem: (k: string) => base.removeItem(k),
      setItem: (k: string, v: string) => {
        if (k === 'k' && beforePrimaryWrite) {
          const run = beforePrimaryWrite;
          beforePrimaryWrite = null;
          run();
        }
        writes.push(k);
        base.setItem(k, v);
      },
    };
    const a = createStore(aKv, 'k');
    a.save({ ...emptyData(), transactions: [tx('old#0')] });
    a.load();
    const b = createStore(base, 'k', inlineLock);
    let bSaved: AppData | null = null;
    beforePrimaryWrite = () => {
      b.load();
      void b.reset();
      bSaved = b.save({ ...emptyData(), transactions: [tx('new#0', 'Fresh')] });
      expect(createStore(base, 'k').load().transactions.map((t) => t.id)).toEqual(['new#0']);
    };
    expect(() => a.save({ ...emptyData(), transactions: [tx('old#0'), tx('old#1')] })).toThrow(StaleGenerationError);
    expect(bSaved).not.toBeNull();
    // B's data and the generation counter are intact.
    expect(base.getItem('k:gen')).toBe('1');
    const fresh = createStore(base, 'k');
    expect(fresh.load().transactions.map((t) => t.id)).toEqual(['new#0']);
    expect(fresh.status()).toBe('ok');
    // The stale tab left nothing behind in the old namespace, and wrote nothing into the new one.
    for (const k of ['k', 'k:good', 'k:v1-backup', 'k:corrupt.1', 'k:corrupt.2', 'k:corrupt.3']) expect(base.getItem(k)).toBeNull();
    const before = snapshot(base, ['k:g1', 'k:g1:good', 'k:g1:corrupt.1', 'k:g1:v1-backup']);
    expect(() => a.save(emptyData())).toThrow(StaleGenerationError);
    expect(snapshot(base, ['k:g1', 'k:g1:good', 'k:g1:corrupt.1', 'k:g1:v1-backup'])).toEqual(before);
    expect(writes.filter((k) => k.startsWith('k:g1'))).toEqual([]);
  });

  it('a paused old-generation backup write cannot land in the new generation', async () => {
    const base = memoryKv();
    const a = createStore(base, 'k');
    a.save({ ...emptyData(), transactions: [tx('old#0')] });
    const b = createStore(base, 'k');
    await b.reset();
    b.save({ ...emptyData(), transactions: [tx('new#0')] });
    const before = [...Array(1)].map(() => base.getItem('k:g1'));
    base.setItem('k:g1:corrupt.1', 'sentinel');
    expect(() => a.save({ ...emptyData(), transactions: [tx('old#0'), tx('old#1')] })).toThrow(StaleGenerationError);
    expect(base.getItem('k:g1')).toBe(before[0]);
    expect(base.getItem('k:g1:corrupt.1')).toBe('sentinel');
  });
});

describe('simultaneous edits across tabs', () => {
  const seed = (): { kv: ReturnType<typeof memoryKv>; a: ReturnType<typeof createStore>; b: ReturnType<typeof createStore>; base: AppData } => {
    const kv = memoryKv();
    createStore(kv, 'k').save({ ...emptyData(), transactions: [tx('seed#0', 'Seed')], budget: { monthlyCents: 40000 }, extras: { game: { ritualsCompleted: 0, settings: { horror: 2, muted: false } } } });
    const a = createStore(kv, 'k');
    const b = createStore(kv, 'k');
    return { kv, a, b, base: a.load() };
  };

  it('keeps both tabs\' added transactions', () => {
    const { kv, a, b, base } = seed();
    b.load();
    a.save({ ...base, transactions: [...base.transactions, tx('a#0', 'From A')] });
    const merged = b.save({ ...base, transactions: [...base.transactions, tx('b#0', 'From B')] });
    expect(merged.transactions.map((t) => t.id).sort()).toEqual(['a#0', 'b#0', 'seed#0']);
    const stored = createStore(kv, 'k').load();
    expect(stored.transactions.map((t) => t.id).sort()).toEqual(['a#0', 'b#0', 'seed#0']);
    // A picks up B's row on its next save without writing over it.
    const back = a.save({ ...base, transactions: [...base.transactions, tx('a#0', 'From A'), tx('a#1', 'More from A')] });
    expect(back.transactions.map((t) => t.id).sort()).toEqual(['a#0', 'a#1', 'b#0', 'seed#0']);
  });

  it('merges unrelated field edits: budget in one tab, settings in the other', () => {
    const { a, b, base } = seed();
    b.load();
    a.save({ ...base, budget: { monthlyCents: 55000 } });
    const g = base.extras.game as Record<string, unknown>;
    const merged = b.save({ ...base, extras: { game: { ...g, settings: { horror: 3, muted: true } } } });
    expect(merged.budget).toEqual({ monthlyCents: 55000 });
    expect((merged.extras.game as { settings: unknown }).settings).toEqual({ horror: 3, muted: true });
  });

  it('keeps a delete in one tab and an add in the other', () => {
    const { a, b, base } = seed();
    b.load();
    a.save({ ...base, transactions: [] });
    const merged = b.save({ ...base, transactions: [...base.transactions, tx('b#0')] });
    expect(merged.transactions.map((t) => t.id)).toEqual(['b#0']);
  });

  it('does not write when the other tab has nothing new to merge, so tabs settle', () => {
    const { kv, a, b, base } = seed();
    b.load();
    a.save({ ...base, transactions: [...base.transactions, tx('a#0')] });
    const before = kv.getItem('k');
    expect(b.status()).toBe('changed');
    const r = b.save({ ...base, lastSeen: '2030-01-01T00:00:00.000Z' });
    expect(r.transactions).toHaveLength(2);
    expect(kv.getItem('k')).toBe(before);
    expect(b.status()).toBe('ok');
  });

  it('refresh folds the other tab in without writing, and the next save keeps both', async () => {
    const { kv, a, b, base } = seed();
    b.load();
    const mine = { ...base, transactions: [...base.transactions, tx('b#0')] };
    a.save({ ...base, transactions: [...base.transactions, tx('a#0')] });
    const before = kv.getItem('k');
    const seen = b.refresh(mine);
    expect(kv.getItem('k')).toBe(before);
    expect(seen.transactions.map((t) => t.id).sort()).toEqual(['a#0', 'b#0', 'seed#0']);
    b.save(seen);
    expect(createStore(kv, 'k').load().transactions.map((t) => t.id).sort()).toEqual(['a#0', 'b#0', 'seed#0']);
    await createStore(kv, 'k').reset();
    expect(() => b.refresh(seen)).toThrow(StaleGenerationError);
  });

  it('mergeData is a plain three-way merge', () => {
    const base = { ...emptyData(), transactions: [tx('1'), tx('2')] };
    const ours = { ...base, transactions: [tx('1', 'edited'), tx('3')] };
    const theirs = { ...base, transactions: [tx('1'), tx('2'), tx('4')] };
    const m = mergeData(base, ours, theirs);
    expect(m.transactions.map((t) => `${t.id}:${t.description}`).sort()).toEqual(['1:edited', '3:Fictional Cafe', '4:Fictional Cafe']);
  });
});

describe('peekLastSeen', () => {
  it('reads lastSeen without changing the merge base', () => {
    const kv = memoryKv();
    const a = createStore(kv, 'p');
    a.save({ ...emptyData(), lastSeen: '2026-01-01T00:00:00.000Z' });
    const b = createStore(kv, 'p');
    expect(b.peekLastSeen()).toBe('2026-01-01T00:00:00.000Z');
    expect(b.status()).toBe('changed');
    expect(createStore(memoryKv(), 'p').peekLastSeen()).toBeNull();
  });
});

describe('cross-tab coordinated reset', () => {
  const data = (...ids: string[]): AppData => ({ ...emptyData(), transactions: ids.map((i) => tx(i)) });
  const ids = (kv: KeyValueStore) => createStore(kv, 'k').load().transactions.map((t) => t.id);

  it('without mutual exclusion two resets from the same generation both bump (the race this design removes)', async () => {
    const base = memoryKv();
    const b = createStore(base, 'k', inlineLock);
    let pb: Promise<string> | null = null;
    // Tab B's whole reset lands after tab A has read the generation but before A's write.
    const aStore = createStore(
      { getItem: (k) => base.getItem(k), removeItem: (k) => base.removeItem(k), setItem: (k, v) => ((k === 'k:gen' && !pb ? (pb = b.reset()) : null), base.setItem(k, v)) },
      'k',
      inlineLock,
    );
    expect(await aStore.reset()).toBe('reset');
    expect(await pb).toBe('reset');
    // Both claimed the same new generation: B's data in it is now exposed to A's follow-up wipe/adopt logic.
    expect(base.getItem('k:gen')).toBe('1');
  });

  it('two resets from the same generation bump once: the second is idempotent', async () => {
    const kv = memoryKv();
    const a = createStore(kv, 'k');
    const b = createStore(kv, 'k');
    a.save(data('x#0'));
    b.load();
    const [ra, rb] = await Promise.all([a.reset(), b.reset()]);
    expect([ra, rb]).toEqual(['reset', 'already-reset']);
    expect(kv.getItem('k:gen')).toBe('1');
    expect(kv.getItem('k')).toBeNull();
    expect(b.status()).toBe('ok');
  });

  it('a save that lands between two queued resets is deleted by the second, as its warning says', async () => {
    const base = memoryKv();
    const saver = { current: null as ReturnType<typeof createStore> | null };
    let queuedB: Promise<string> | null = null;
    let bStore: ReturnType<typeof createStore> | null = null;
    const hooked: KeyValueStore = {
      getItem: (k) => base.getItem(k),
      removeItem: (k) => base.removeItem(k),
      setItem: (k, v) => {
        base.setItem(k, v);
        if (k === 'k:gen' && !saver.current) {
          // Right after A bumped (A still holds the lock): B's reset is queued, and a tab on the new generation saves.
          queuedB = bStore!.reset();
          saver.current = createStore(base, 'k');
          saver.current.save(data('new#0', 'new#1'));
        }
      },
    };
    const a = createStore(hooked, 'k');
    bStore = createStore(base, 'k');
    a.save(data('old#0'));
    bStore.load();
    expect(await a.reset()).toBe('reset');
    // B confirmed Delete All and the generation it joined holds data saved since: that data is deleted too.
    expect(await queuedB).toBe('reset');
    expect(base.getItem('k:gen')).toBe('2');
    expect(ids(base)).toEqual([]);
    expect(base.getItem('k:g1')).toBeNull();
    expect(() => saver.current!.save(data('late#0'))).toThrow(StaleGenerationError);
    expect(bStore.status()).toBe('ok');
  });

  it('a tab behind a generation that holds newer saved data deletes it on a confirmed reset', async () => {
    const kv = memoryKv();
    const stale = createStore(kv, 'k');
    const other = createStore(kv, 'k');
    stale.load();
    await other.reset();
    other.save(data('newer#0'));
    expect(await stale.reset()).toBe('reset');
    expect(kv.getItem('k:gen')).toBe('2');
    expect(ids(kv)).toEqual([]);
    expect(kv.getItem('k:g1')).toBeNull();
    expect(() => other.save(data('o#0'))).toThrow(StaleGenerationError);
  });

  it('the sweep removes every older generation with no bound when the store lists its keys', async () => {
    const m = new Map<string, string>();
    const kv: KeyValueStore = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), keys: () => [...m.keys()] };
    kv.setItem('k:gen', '1000');
    kv.setItem('k:g3', 'old');
    kv.setItem('k:g3:good', 'old');
    kv.setItem('k:g999', 'old');
    kv.setItem('k:g1000', 'cur');
    kv.setItem('k:g1001', 'newer');
    kv.setItem('other:g3', 'unrelated');
    await createStore(kv, 'k').sweepStale();
    for (const key of ['k:g3', 'k:g3:good', 'k:g999']) expect(kv.getItem(key)).toBeNull();
    for (const key of ['k:g1000', 'k:g1001', 'other:g3']) expect(kv.getItem(key)).not.toBeNull();
  });

  describe('backup-only generation', () => {
    const backups: Array<[string, string]> = [['k:g1:good', 'good'], ['k:g1:v1-backup', 'v1'], ['k:g1:corrupt.1', 'c1'], ['k:g1:corrupt.2', 'c2'], ['k:g1:corrupt.3', 'c3'], ['k:g1:corrupt', 'legacy']];
    for (const [bk, val] of backups) {
      it(`stale Delete All removes a lone ${bk.slice(5)} backup and advances the generation`, async () => {
        const kv = memoryKv();
        const stale = createStore(kv, 'k');
        await createStore(kv, 'k').reset();
        kv.setItem(bk, val);
        expect(kv.getItem('k:g1')).toBeNull();
        expect(await stale.reset()).toBe('reset');
        expect(kv.getItem('k:gen')).toBe('2');
        expect(kv.getItem(bk)).toBeNull();
      });
    }

    it('startFresh() then Delete All from a stale tab removes every backup', async () => {
      const kv = memoryKv();
      const stale = createStore(kv, 'k');
      const cur = createStore(kv, 'k');
      await cur.reset();
      for (const [bk, val] of backups) kv.setItem(bk, val);
      cur.startFresh();
      expect(kv.getItem('k:g1')).toBeNull();
      for (const [bk] of backups) expect(kv.getItem(bk)).not.toBeNull();
      expect(await stale.reset()).toBe('reset');
      expect(kv.getItem('k:gen')).toBe('2');
      for (const [bk] of backups) expect(kv.getItem(bk)).toBeNull();
      expect(await createStore(kv, 'k').reset()).toBe('reset');
      expect(kv.getItem('k:gen')).toBe('3');
    });

    it('simultaneous resets on a genuinely empty generation still bump once', async () => {
      const kv = memoryKv();
      const a = createStore(kv, 'k');
      const b = createStore(kv, 'k');
      expect((await Promise.all([a.reset(), b.reset()])).sort()).toEqual(['already-reset', 'reset']);
      expect(kv.getItem('k:gen')).toBe('1');
    });
  });

  it('a deliberate Delete All after a completed reset bumps again and removes the newer data', async () => {
    const kv = memoryKv();
    const a = createStore(kv, 'k');
    const b = createStore(kv, 'k');
    expect(await a.reset()).toBe('reset');
    expect(await b.reset()).toBe('already-reset');
    b.save(data('later#0'));
    expect(ids(kv)).toEqual(['later#0']);
    expect(await b.reset()).toBe('reset');
    expect(kv.getItem('k:gen')).toBe('2');
    expect(ids(kv)).toEqual([]);
    expect(kv.getItem('k:g1')).toBeNull();
    expect(() => a.save(data('a#0'))).toThrow(StaleGenerationError);
  });

  it('a stale tab saving after the deletion writes nothing anywhere', async () => {
    const kv = memoryKv();
    const writes: string[] = [];
    const stale = createStore({ getItem: (k) => kv.getItem(k), removeItem: (k) => kv.removeItem(k), setItem: (k, v) => (writes.push(k), kv.setItem(k, v)) }, 'k');
    stale.save(data('s#0'));
    const other = createStore(kv, 'k');
    other.load();
    await other.reset();
    writes.length = 0;
    expect(() => stale.save(data('s#0', 's#1'))).toThrow(StaleGenerationError);
    expect(() => stale.importJson('{"transactions":[]}')).toThrow(StaleGenerationError);
    expect(kv.getItem('k')).toBeNull();
    expect(kv.getItem('k:g1')).toBeNull();
    expect(writes).toEqual([]);
  });

  it('reloading after the reset returns the surviving current generation', async () => {
    const kv = memoryKv();
    const a = createStore(kv, 'k');
    const b = createStore(kv, 'k');
    a.save(data('old#0'));
    await Promise.all([a.reset(), b.reset()]);
    b.save(data('keep#0', 'keep#1'));
    const reloaded = createStore(kv, 'k');
    expect(reloaded.load().transactions.map((t) => t.id)).toEqual(['keep#0', 'keep#1']);
    expect(reloaded.status()).toBe('ok');
    await reloaded.sweepStale();
    expect(createStore(kv, 'k').load().transactions.map((t) => t.id)).toEqual(['keep#0', 'keep#1']);
    expect(kv.getItem('k:gen')).toBe('1');
  });

  it('keeps generation-zero data on the plain key until the first reset', async () => {
    const kv = memoryKv();
    kv.setItem('k', JSON.stringify({ version: 2, transactions: [tx('legacy#0')] }));
    const s = createStore(kv, 'k');
    expect(s.load().transactions.map((t) => t.id)).toEqual(['legacy#0']);
    await s.sweepStale();
    expect(ids(kv)).toEqual(['legacy#0']);
    await s.reset();
    expect(kv.getItem('k')).toBeNull();
  });

  it('startup sweep removes leftovers of an interrupted stale tab and never the current generation', async () => {
    const kv = memoryKv();
    const a = createStore(kv, 'k');
    await a.reset();
    await a.reset();
    a.save(data('cur#0'));
    // A stale tab on generation 0 and 1 was killed after its primary write, before its own cleanup.
    kv.setItem('k', 'stale0');
    kv.setItem('k:good', 'stale0');
    kv.setItem('k:g1', 'stale1');
    kv.setItem('k:g1:corrupt.2', 'stale1');
    const before = kv.getItem('k:g2');
    await createStore(kv, 'k').sweepStale();
    for (const key of ['k', 'k:good', 'k:g1', 'k:g1:corrupt.2']) expect(kv.getItem(key)).toBeNull();
    expect(kv.getItem('k:g2')).toBe(before);
    expect(kv.getItem('k:gen')).toBe('2');
    expect(ids(kv)).toEqual(['cur#0']);
    // Idempotent and safe to repeat, and a fresh store at generation 0 sweeps nothing.
    await createStore(kv, 'k').sweepStale();
    expect(ids(kv)).toEqual(['cur#0']);
    const fresh = memoryKv();
    fresh.setItem('k', JSON.stringify({ version: 2, transactions: [tx('z#0')] }));
    await createStore(fresh, 'k').sweepStale();
    expect(fresh.getItem('k')).not.toBeNull();
  });

  it('a reset after an interrupted stale write also sweeps the leftovers', async () => {
    const kv = memoryKv();
    const a = createStore(kv, 'k');
    await a.reset();
    kv.setItem('k', 'stale0');
    await a.reset();
    expect(kv.getItem('k')).toBeNull();
    expect(kv.getItem('k:gen')).toBe('2');
  });

  it('reports LockUnavailableError and changes nothing when cross-tab coordination is unavailable', async () => {
    const kv = memoryKv();
    const s = createStore(kv, 'k', unavailableLock());
    s.save(data('x#0'));
    const snap = JSON.stringify([kv.getItem('k'), kv.getItem('k:gen')]);
    await expect(s.reset()).rejects.toBeInstanceOf(LockUnavailableError);
    await expect(s.sweepStale()).rejects.toBeInstanceOf(LockUnavailableError);
    expect(JSON.stringify([kv.getItem('k'), kv.getItem('k:gen')])).toBe(snap);
    expect(s.status()).toBe('ok');
    // The default browser lock has no Web Locks in this environment and refuses the same way.
    const dflt = createStoreWith(kv, 'k');
    await expect(dflt.reset()).rejects.toThrow(/Web Locks is unavailable/);
    await expect(webLock().run('n', () => 1)).rejects.toBeInstanceOf(LockUnavailableError);
    expect(ids(kv)).toEqual(['x#0']);
  });

  it('memoryLock runs bodies one at a time in order', async () => {
    const lock = memoryLock();
    const log: string[] = [];
    const first = lock.run('n', async () => (log.push('a1'), await Promise.resolve(), log.push('a2')));
    const second = lock.run('n', () => log.push('b'));
    await Promise.all([first, second]);
    expect(log).toEqual(['a1', 'a2', 'b']);
  });
});

describe('optional transaction location (Haunted Atlas)', () => {
  const save = (blob: unknown, key = 'loc') => {
    const kv = memoryKv();
    kv.setItem(key, JSON.stringify(blob));
    return { kv, store: createStore(kv, key) };
  };

  it('loads an older save without any location byte-identically and reports nothing', () => {
    const data = { ...emptyData(), version: STORAGE_VERSION, transactions: [tx('a#0'), tx('b#0', 'Fictional Diner', -1200)] };
    const { store } = save(data);
    const loaded = store.load();
    expect(JSON.stringify(loaded.transactions)).toBe(JSON.stringify(data.transactions));
    expect(store.recovery()).toBeNull();
    expect(migrate(data).transactions).toEqual(data.transactions);
  });

  it('keeps a valid location as stored', () => {
    const rows = [{ ...tx('a#0'), location: 'Lisbon, Portugal' }];
    const { store } = save({ ...emptyData(), version: STORAGE_VERSION, transactions: rows });
    expect(JSON.stringify(store.load().transactions)).toBe(JSON.stringify(rows));
    expect(store.recovery()).toBeNull();
  });

  it.each([
    ['a number', 42],
    ['an object', { lat: 1, lon: 2 }],
    ['null', null],
    ['too long', 'x'.repeat(121)],
  ])('strips a location that is %s and keeps the row', (_n, location) => {
    const { store } = save({ ...emptyData(), version: STORAGE_VERSION, transactions: [{ ...tx('a#0'), location }, { ...tx('b#0'), location: 'Porto' }] });
    const loaded = store.load().transactions;
    expect(loaded).toHaveLength(2);
    expect(loaded[0]).toEqual(tx('a#0'));
    expect('location' in loaded[0]).toBe(false);
    expect(loaded[1].location).toBe('Porto');
    expect(store.recovery()?.issues).toContain('1 invalid transaction location removed (the transaction was kept)');
  });

  it('accepts a location of exactly 120 characters', () => {
    const location = 'y'.repeat(120);
    const { store } = save({ ...emptyData(), version: STORAGE_VERSION, transactions: [{ ...tx('a#0'), location }] });
    expect(store.load().transactions[0].location).toBe(location);
    expect(store.recovery()).toBeNull();
  });

  it('Delete All removes locations with the transactions', async () => {
    const kv = memoryKv();
    const s = createStore(kv, 'loc');
    s.save({ ...emptyData(), transactions: [{ ...tx('a#0'), location: 'Lisbon, Portugal' }] });
    expect(kv.getItem('loc')).toContain('Lisbon, Portugal');
    await s.reset();
    expect(kv.getItem('loc')).toBeNull();
    expect(createStore(kv, 'loc').load().transactions).toEqual([]);
  });

  it('a cross-tab merge keeps a location edited in one tab while the other tab adds a row', () => {
    const kv = memoryKv();
    createStore(kv, 'k').save({ ...emptyData(), transactions: [tx('seed#0', 'Seed')] });
    const a = createStore(kv, 'k');
    const b = createStore(kv, 'k');
    const base = a.load();
    b.load();
    a.save({ ...base, transactions: [{ ...base.transactions[0], location: 'Porto, Portugal' }] });
    const merged = b.save({ ...base, transactions: [...base.transactions, tx('b#0', 'From B')] });
    expect(merged.transactions.find((t) => t.id === 'seed#0')?.location).toBe('Porto, Portugal');
    expect(createStore(kv, 'k').load().transactions.map((t) => `${t.id}:${t.location ?? ''}`).sort()).toEqual(['b#0:', 'seed#0:Porto, Portugal']);
    expect(mergeData(base, { ...base, transactions: [{ ...base.transactions[0], location: 'Madrid' }] }, base).transactions[0].location).toBe('Madrid');
  });
});
