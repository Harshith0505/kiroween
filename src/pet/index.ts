import { isEssential, isTransfer } from '../finance';
import type { CategoryConfig, HealthReport, Transaction } from '../finance';
import type { AnalysisContext, Mutation } from '../mutation';
import { clamp, rng } from '../util';

export type PersonalityId = 'sarcastic-accountant' | 'chaotic-goblin' | 'passive-aggressive-ghost' | 'dramatic-victorian-demon' | 'corporate-lich';
export const PERSONALITY_IDS: PersonalityId[] = ['sarcastic-accountant', 'chaotic-goblin', 'passive-aggressive-ghost', 'dramatic-victorian-demon', 'corporate-lich'];

export type Stage = 'ghost' | 'glitching' | 'mutated' | 'possession';
export const STAGES: Stage[] = ['ghost', 'glitching', 'mutated', 'possession'];

export const TRINKETS = ['rusty-key', 'bent-coin', 'moth-wing', 'cracked-mirror', 'candle-stub', 'tiny-bone'];

export interface PetState {
  name: string;
  personality: PersonalityId;
  /** 0-100 */
  health: number;
  corruption: number;
  stage: Stage;
  mood: number;
  energy: number;
  trust: number;
  sleeping: boolean;
  mutationIds: string[];
  /** Collectible trinkets found while playing. Cosmetic only. */
  trinkets: string[];
  pokes: number;
  /** Epoch ms of the last simulation update. */
  lastUpdated: number;
  /** Epoch ms until which the pet is temporarily calm after a ritual. */
  calmUntil: number;
}

export function createPet(name: string, personality: PersonalityId, now: number): PetState {
  return {
    name,
    personality,
    health: 100,
    corruption: 0,
    stage: 'ghost',
    mood: 60,
    energy: 80,
    trust: 40,
    sleeping: false,
    mutationIds: [],
    trinkets: [],
    pokes: 0,
    lastUpdated: now,
    calmUntil: 0,
  };
}

/**
 * Stage comes from budget utilization and spend pace, never from the calendar.
 * A fine pace at month end stays Ghost.
 */
export function stageFor(report: HealthReport, utilization: number): Stage {
  if (report.corruption >= 75 || report.pace >= 2 || utilization > 1.5) return 'possession';
  if (report.corruption >= 45 || utilization > 1) return 'mutated';
  if (report.corruption >= 15) return 'glitching';
  return 'ghost';
}

const bound = (n: number) => clamp(Math.round(n), 0, 100);

function normalize(p: PetState): PetState {
  return { ...p, health: bound(p.health), corruption: bound(p.corruption), mood: bound(p.mood), energy: bound(p.energy), trust: bound(p.trust) };
}

/** Align the pet with freshly calculated finances and mutations. Does not read or change transactions. */
export function syncPet(pet: PetState, ctx: AnalysisContext, mutations: Mutation[]): PetState {
  const stage = stageFor(ctx.health, ctx.utilization);
  const rose = STAGES.indexOf(stage) > STAGES.indexOf(pet.stage);
  return normalize({
    ...pet,
    health: ctx.health.health,
    corruption: ctx.health.corruption,
    stage,
    mutationIds: mutations.map((m) => m.id),
    mood: pet.mood + (rose ? -3 : 0),
  });
}

/** Baseline mood the pet drifts toward, set by mutation personality effects. */
export function moodBaseline(mutations: Mutation[]): number {
  return clamp(50 + mutations.reduce((s, m) => s + m.personality.mood, 0), 20, 80);
}

const MAX_CATCHUP_HOURS = 72;

/**
 * Offline catch-up by timestamps. The pet drifts and rests but is never killed, never loses trust
 * and never loses health because the user was away.
 */
export function catchUp(pet: PetState, now: number, baseline = 50): PetState {
  const hours = clamp((now - pet.lastUpdated) / 3_600_000, 0, MAX_CATCHUP_HOURS);
  if (hours === 0) return { ...pet, lastUpdated: Math.max(pet.lastUpdated, now) };
  let { energy, mood, sleeping } = pet;
  if (sleeping) {
    energy = Math.min(100, energy + hours * 6);
    if (energy >= 100) sleeping = false;
  } else {
    energy = Math.max(30, energy - hours * 0.5);
  }
  const step = Math.min(Math.abs(baseline - mood), hours);
  mood += Math.sign(baseline - mood) * step;
  return normalize({ ...pet, energy, mood, sleeping, lastUpdated: now });
}

export type CareAction = 'poke' | 'annoy' | 'feed' | 'comfort' | 'sleep' | 'wake';

export interface ActionResult {
  pet: PetState;
  /** A trinket id if one was discovered. */
  found?: string;
}

export function applyAction(pet: PetState, action: CareAction, now: number): ActionResult {
  const base = { ...pet, lastUpdated: now };
  switch (action) {
    case 'poke': {
      if (pet.sleeping) return { pet: normalize({ ...base, mood: pet.mood - 2 }) };
      const pokes = pet.pokes + 1;
      const roll = rng(`${pet.name}|poke|${pokes}`)();
      const missing = TRINKETS.filter((t) => !pet.trinkets.includes(t));
      const found = roll < 0.15 && missing.length > 0 ? missing[Math.floor(rng(`${pet.name}|trinket|${pokes}`)() * missing.length)] : undefined;
      return { pet: normalize({ ...base, pokes, mood: pet.mood + 1, trust: pet.trust + 0.5, trinkets: found ? [...pet.trinkets, found] : pet.trinkets }), found };
    }
    case 'annoy':
      // Annoying lowers mood only. Trust is never reduced by player actions.
      return { pet: normalize({ ...base, mood: pet.mood - 8 }) };
    case 'feed':
      return { pet: normalize({ ...base, mood: pet.mood + 8, energy: pet.energy + 10, trust: pet.trust + 2 }) };
    case 'comfort':
      return { pet: normalize({ ...base, mood: pet.mood + 12, trust: pet.trust + 3 }) };
    case 'sleep':
      return { pet: { ...base, sleeping: true } };
    case 'wake':
      return { pet: { ...base, sleeping: false } };
  }
}

export interface Reaction {
  kind: 'ignored' | 'refund' | 'essential' | 'spend' | 'big-spend';
  moodDelta: number;
}

/** React to a newly added transaction. Essentials and transfers never upset the creature. */
export function reactToTransaction(pet: PetState, tx: Transaction, config: CategoryConfig, now: number): { pet: PetState; reaction: Reaction } {
  let reaction: Reaction;
  if (isTransfer(tx) || tx.amountCents >= 0 && tx.category !== 'refund') reaction = { kind: 'ignored', moodDelta: 0 };
  else if (tx.category === 'refund') reaction = { kind: 'refund', moodDelta: 3 };
  else if (isEssential(tx.category, config)) reaction = { kind: 'essential', moodDelta: 0 };
  else if (-tx.amountCents >= 5000) reaction = { kind: 'big-spend', moodDelta: -6 };
  else reaction = { kind: 'spend', moodDelta: -2 };
  return { pet: normalize({ ...pet, mood: pet.mood + reaction.moodDelta, lastUpdated: now }), reaction };
}

/** Feed the Goblin: a once-a-day receipt shredding game. Pure scoring, no clock, no randomness. */
export interface MiniGameState {
  /** ISO date of the last claimed round, or null. */
  lastPlayed: string | null;
  /** Number of days a round was claimed. */
  plays: number;
  best: number;
}

export const emptyMiniGame = (): MiniGameState => ({ lastPlayed: null, plays: 0, best: 0 });

/** Receipts in one round. */
export const SHRED_TARGET = 12;

export function canPlayToday(m: MiniGameState, today: string): boolean {
  return m.lastPlayed !== today;
}

/** Shredded receipts to a mood bonus: 1 per 3 receipts, at most 4. Small by design. */
export function shredBonus(shredded: number): { mood: number; trust: number } {
  const n = clamp(Math.floor(Number.isFinite(shredded) ? shredded : 0), 0, SHRED_TARGET);
  return { mood: Math.min(4, Math.floor(n / 3)), trust: n >= SHRED_TARGET ? 1 : 0 };
}

/** Claim a round. A second claim on the same day changes nothing. Trust and mood only go up. */
export function claimShred(pet: PetState, m: MiniGameState, shredded: number, today: string, now: number): { pet: PetState; game: MiniGameState; granted: boolean } {
  if (!canPlayToday(m, today)) return { pet, game: m, granted: false };
  const n = clamp(Math.floor(Number.isFinite(shredded) ? shredded : 0), 0, SHRED_TARGET);
  const b = shredBonus(n);
  return {
    pet: normalize({ ...pet, mood: pet.mood + b.mood, trust: pet.trust + b.trust, lastUpdated: Math.max(pet.lastUpdated, now) }),
    game: { lastPlayed: today, plays: m.plays + 1, best: Math.max(m.best, n) },
    granted: true,
  };
}
