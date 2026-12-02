import { describe, expect, it } from 'vitest';
import { demoTransactions } from '../finance/demoData';
import { createStore, emptyData, memoryKv, mergeData, migrate, StaleGenerationError, STORAGE_VERSION } from './index';
import type { AppData } from './index';
import { fromAppData } from '../ui/state';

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

  it('reset removes every backup', () => {
    const kv = memoryKv();
    kv.setItem('k', JSON.stringify({ version: 1, transactions: [tx('a#0')] }));
    const s = createStore(kv, 'k');
    s.save(s.load());
    s.save(s.load());
    kv.setItem('k:corrupt.1', 'x');
    s.reset();
    for (const k of ['k', 'k:good', 'k:v1-backup', 'k:corrupt.1']) expect(kv.getItem(k)).toBeNull();
  });
});

describe('cross-tab generation guard', () => {
  it('rejects a stale tab write after delete-all and recreates nothing', () => {
    const kv = memoryKv();
    const a = createStore(kv, 'k');
    const b = createStore(kv, 'k');
    a.save({ ...emptyData(), transactions: [tx('a#0')] });
    a.save({ ...emptyData(), transactions: [tx('a#0'), tx('a#1')] });
    b.load();
    b.reset();
    expect(a.status()).toBe('deleted');
    expect(() => a.save({ ...emptyData(), transactions: [tx('a#0'), tx('a#1'), tx('a#2')] })).toThrow(StaleGenerationError);
    expect(() => a.importJson('{"transactions":[]}')).toThrow(StaleGenerationError);
    expect(kv.getItem('k')).toBeNull();
    expect(kv.getItem('k:good')).toBeNull();
    expect(kv.getItem('k:v1-backup')).toBeNull();
    expect(kv.getItem('k:corrupt.1')).toBeNull();
  });

  it('a stale tab cannot write corrupt-data backups either', () => {
    const kv = memoryKv();
    const a = createStore(kv, 'k');
    createStore(kv, 'k').reset();
    kv.setItem('k', '{broken');
    a.load();
    expect(kv.getItem('k:corrupt.1')).toBeNull();
  });

  it('after adopt() the stale tab can start over, and new tabs are not stale', () => {
    const kv = memoryKv();
    const a = createStore(kv, 'k');
    a.save({ ...emptyData(), transactions: [tx('a#0')] });
    createStore(kv, 'k').reset();
    a.adopt();
    expect(a.status()).toBe('ok');
    a.save({ ...emptyData(), transactions: [tx('n#0')] });
    expect(createStore(kv, 'k').load().transactions.map((t) => t.id)).toEqual(['n#0']);
  });

  it('a tab that deletes twice keeps bumping the generation', () => {
    const kv = memoryKv();
    const a = createStore(kv, 'k');
    const b = createStore(kv, 'k');
    a.reset();
    b.adopt();
    b.reset();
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
            createStore(base, 'k').reset();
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
    const b = createStore(base, 'k');
    let bSaved: AppData | null = null;
    beforePrimaryWrite = () => {
      b.load();
      b.reset();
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

  it('a paused old-generation backup write cannot land in the new generation', () => {
    const base = memoryKv();
    const a = createStore(base, 'k');
    a.save({ ...emptyData(), transactions: [tx('old#0')] });
    const b = createStore(base, 'k');
    b.reset();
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

  it('refresh folds the other tab in without writing, and the next save keeps both', () => {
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
    createStore(kv, 'k').reset();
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
