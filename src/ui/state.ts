import { assignIds, categorize, dayNumber, defaultCategoryConfig, monthPeriod, parseAmountToCents, summarize, transactionKey } from '../finance';
import type { Budget, CategoryConfig, Transaction } from '../finance';
import { awardArtifacts, awardBadges, emptyGrimoire, noDeliveryStreak, normalizeGrimoire, recordEvolution, recordVisit } from '../grimoire';
import type { ArtifactDef, BadgeDef, GrimoireState } from '../grimoire';
import { buildContext, detectMutations } from '../mutation';
import type { AnalysisContext, Mutation } from '../mutation';
import { catchUp, createPet, emptyMiniGame, moodBaseline, reactToTransaction, syncPet } from '../pet';
import type { MiniGameState, PersonalityId, PetState, Reaction } from '../pet';
import { pactProgress } from '../ritual';
import type { Pact } from '../ritual';
import type { EventKind, HorrorIntensity } from '../events';
import type { VesselId } from '../render';
import { emptyData } from '../storage';
import type { AppData } from '../storage';

export interface Settings {
  muted: boolean;
  reducedMotion: boolean;
  horror: HorrorIntensity;
  /** Creature speaks aloud with speech synthesis. */
  voice: boolean;
  /**
   * Optional preferences added by the haunted console redesign. Missing on older saves, so every reader uses the
   * documented default. They live in the same generation-scoped saved game, so Delete all removes them too.
   */
  /** Browser voiceURI picked in Settings. Missing means the automatic per-personality pick. */
  voiceURI?: string;
  /** Sound effects and ambient hum. Missing means on. Mute all still wins. */
  sfx?: boolean;
  /** 'calm' hides scanlines, CRT flicker and glitch and makes the lunge a still card. Missing means 'full'. */
  effects?: 'full' | 'calm';
  /** Larger body text. Missing means off. */
  largeText?: boolean;
  /** Creature talks on its own every so often. Missing means on. */
  chatter?: boolean;
}

/** Drop optional settings that are present but malformed. Older saves without them pass through unchanged. */
export function normalizeSettings(s: Settings): Settings {
  const out: Settings = { ...s };
  if (out.voiceURI !== undefined && (typeof out.voiceURI !== 'string' || out.voiceURI.length > 300)) delete out.voiceURI;
  if (out.sfx !== undefined && typeof out.sfx !== 'boolean') delete out.sfx;
  if (out.effects !== undefined && out.effects !== 'full' && out.effects !== 'calm') delete out.effects;
  if (out.largeText !== undefined && typeof out.largeText !== 'boolean') delete out.largeText;
  if (out.chatter !== undefined && typeof out.chatter !== 'boolean') delete out.chatter;
  return out;
}

export interface GameState {
  onboarded: boolean;
  vessel: VesselId;
  pet: PetState;
  transactions: Transaction[];
  config: CategoryConfig;
  budget: Budget;
  grimoire: GrimoireState;
  pacts: Pact[];
  ritualsCompleted: number;
  lastFired: Partial<Record<EventKind, number>>;
  recentLines: string[];
  /** Everything the creature has said, newest last. Shown in the Grimoire. */
  dialogueLog: string[];
  settings: Settings;
  minigame: MiniGameState;
}

export const DEFAULT_BUDGET: Budget = { monthlyCents: 40000, perCategory: {} };

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function todayIso(now: number): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function defaultState(now: number): GameState {
  return {
    onboarded: false,
    vessel: 'ember',
    pet: createPet('Gremlin', 'sarcastic-accountant', now),
    transactions: [],
    config: defaultCategoryConfig(),
    budget: { ...DEFAULT_BUDGET, perCategory: {} },
    grimoire: emptyGrimoire(),
    pacts: [],
    ritualsCompleted: 0,
    lastFired: {},
    recentLines: [],
    dialogueLog: [],
    settings: { muted: false, reducedMotion: prefersReducedMotion(), horror: 2, voice: false },
    minigame: emptyMiniGame(),
  };
}

export interface Derived {
  asOf: string;
  ctx: AnalysisContext;
  mutations: Mutation[];
}

/** All numbers on screen come from here. The reference date is the newest transaction, or today when there is none. */
export function derive(s: GameState, today: string): Derived {
  const newest = s.transactions.reduce((m, t) => (t.date > m ? t.date : m), '');
  const asOf = newest || today;
  const ctx = buildContext(s.transactions, s.config, s.budget, asOf, monthPeriod(asOf));
  return { asOf, ctx, mutations: detectMutations(ctx) };
}

export function pactsKept(pacts: Pact[], txs: Transaction[], asOf: string, config: CategoryConfig): number {
  return pacts.filter((p) => dayNumber(asOf) - dayNumber(p.sworn) >= 3 && pactProgress(p, txs, config).purchasesSince === 0).length;
}

function underBudgetPeriods(s: GameState, current: string): number {
  const months = new Set(s.transactions.map((t) => t.date.slice(0, 7)));
  let n = 0;
  for (const m of months) {
    const p = monthPeriod(`${m}-01`);
    if (p.end >= current.slice(0, 7) + '-01' || p.end >= current) continue;
    if (summarize(s.transactions, s.config, p).discretionaryCents <= s.budget.monthlyCents) n++;
  }
  return n;
}

export interface Recomputed {
  state: GameState;
  awarded: ArtifactDef[];
  badges: BadgeDef[];
  evolved: boolean;
  derived: Derived;
}

/** Sync the creature with the real numbers, log evolution, award artifacts. Never edits transactions. */
export function recompute(s: GameState, today: string, now: number): Recomputed {
  const d = derive(s, today);
  const from = s.pet.stage;
  let pet = syncPet(s.pet, d.ctx, d.mutations);
  let grimoire = s.grimoire;
  const evolved = pet.stage !== from;
  if (evolved) grimoire = recordEvolution(grimoire, today, from, pet.stage, pet.mutationIds);
  pet = { ...pet, lastUpdated: Math.max(pet.lastUpdated, now) };
  const res = awardArtifacts(
    grimoire,
    {
      health: d.ctx.health.health,
      pace: d.ctx.health.pace,
      transactionCount: d.ctx.txs.length,
      hasCategoryBudgets: Object.keys(s.budget.perCategory ?? {}).length > 0,
      overBudgetCategories: d.ctx.health.overBudgetCategories.length,
      ritualsCompleted: s.ritualsCompleted,
      pactsKept: pactsKept(s.pacts, s.transactions, today, s.config),
      underBudgetPeriods: underBudgetPeriods(s, d.asOf),
    },
    today,
  );
  const visited = recordVisit(res.grimoire, today);
  const badgeRes = awardBadges(
    visited,
    {
      ritualsCompleted: s.ritualsCompleted,
      pactsKept: pactsKept(s.pacts, s.transactions, today, s.config),
      transactionCount: s.transactions.length,
      noDeliveryDays: noDeliveryStreak(s.transactions, s.config, d.asOf),
      visitStreak: visited.visits.streak,
      goblinFeedings: s.minigame.plays,
    },
    today,
  );
  return { state: { ...s, pet, grimoire: badgeRes.grimoire }, awarded: res.awarded, badges: badgeRes.awarded, evolved, derived: d };
}

export interface ManualDraft {
  description: string;
  /** Text as typed. Positive means spend unless moneyIn is set. */
  amount: string;
  moneyIn?: boolean;
  date: string;
  time?: string;
  category?: string;
  /** Optional free-text place, e.g. "Lisbon, Portugal". Only its length is checked. */
  location?: string;
}

/** Same limit storage enforces on load. */
export const MAX_LOCATION = 120;

export type DraftResult = { ok: true; tx: Transaction } | { ok: false; error: string };

/** Turn form input into a transaction with a unique key#n id, even for identical same-day purchases. */
export function buildManual(s: GameState, d: ManualDraft): DraftResult {
  const desc = d.description.trim();
  if (!desc) return { ok: false, error: 'Add a description.' };
  const cents = parseAmountToCents(d.amount);
  if (cents === null || cents === 0) return { ok: false, error: 'Enter an amount like 4.50.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return { ok: false, error: 'Enter a date.' };
  const location = (d.location ?? '').replace(/\s+/g, ' ').trim();
  if (location.length > MAX_LOCATION) return { ok: false, error: `Keep the location to ${MAX_LOCATION} characters or fewer, for example Lisbon, Portugal.` };
  const amountCents = d.moneyIn ? Math.abs(cents) : -Math.abs(cents);
  const draft = { date: d.date, time: d.time || undefined, description: desc, amountCents, category: '' };
  const key = transactionKey(draft);
  let n = 0;
  const ids = new Set(s.transactions.map((t) => t.id));
  while (ids.has(`${key}#${n}`)) n++;
  const category = d.category && d.category !== 'auto' ? d.category : categorize(desc, s.config, amountCents);
  return { ok: true, tx: { ...draft, id: `${key}#${n}`, category, ...(location ? { location } : {}) } };
}

/**
 * Set or clear the location of one transaction, replacing that transaction object by id. No other field changes.
 * Blank text clears it. Returns null when the text is too long.
 */
export function setTransactionLocation(s: GameState, id: string, text: string | undefined): GameState | null {
  const location = (text ?? '').replace(/\s+/g, ' ').trim();
  if (location.length > MAX_LOCATION) return null;
  return {
    ...s,
    transactions: s.transactions.map((t) => {
      if (t.id !== id) return t;
      const next: Transaction = { ...t };
      if (location) next.location = location;
      else delete next.location;
      return next;
    }),
  };
}

export interface AddResult {
  state: GameState;
  reaction: Reaction;
  tx: Transaction;
}

export function addTransaction(s: GameState, tx: Transaction, now: number): AddResult {
  const transactions = [...s.transactions, tx].sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '') || a.id.localeCompare(b.id));
  const r = reactToTransaction(s.pet, tx, s.config, now);
  return { state: { ...s, transactions, pet: r.pet }, reaction: r.reaction, tx };
}

export function seedTransactions(rows: Omit<Transaction, 'id'>[]): Transaction[] {
  return assignIds(rows);
}

const EXTRA_KEY = 'game';

export function toAppData(s: GameState, now: number): AppData {
  const { transactions, config, budget, ...rest } = s;
  return { ...emptyData(), transactions, categoryConfig: config, budget, lastSeen: new Date(now).toISOString(), extras: { [EXTRA_KEY]: rest } };
}

export function fromAppData(data: AppData, now: number): GameState {
  const base = defaultState(now);
  const saved = data.extras[EXTRA_KEY] as Partial<GameState> | undefined;
  if (!saved || typeof saved !== 'object') return { ...base, transactions: data.transactions, config: data.categoryConfig ?? base.config, budget: data.budget ?? base.budget };
  const merged: GameState = {
    ...base,
    ...saved,
    pet: { ...base.pet, ...(saved.pet ?? {}) },
    vessel: saved.vessel ?? base.vessel,
    transactions: data.transactions,
    config: data.categoryConfig ?? base.config,
    budget: data.budget ?? base.budget,
    settings: normalizeSettings({ ...base.settings, ...(saved.settings ?? {}) }),
    grimoire: normalizeGrimoire(saved.grimoire),
    minigame: { ...emptyMiniGame(), ...(saved.minigame ?? {}) },
    pacts: saved.pacts ?? [],
    lastFired: saved.lastFired ?? {},
    recentLines: saved.recentLines ?? [],
    dialogueLog: saved.dialogueLog ?? [],
  };
  // Offline catch-up by timestamps. Never kills, never punishes.
  const d = derive(merged, todayIso(now));
  return { ...merged, pet: catchUp(merged.pet, now, moodBaseline(d.mutations)) };
}

export function newPet(name: string, personality: PersonalityId, now: number): PetState {
  return createPet(name.trim() || 'Gremlin', personality, now);
}
