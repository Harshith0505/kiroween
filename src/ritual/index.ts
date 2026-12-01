import { isEssential, isLateNight } from '../finance';
import type { CategoryConfig, Transaction } from '../finance';
import type { Mutation } from '../mutation';
import type { PetState } from '../pet';
import { clamp } from '../util';

/** Phases in order. Gesture is optional and may be skipped. */
export type RitualPhase = 'inspect' | 'evidence' | 'action' | 'incantation' | 'gesture' | 'animation' | 'pact' | 'done';
export const RITUAL_PHASES: RitualPhase[] = ['inspect', 'evidence', 'action', 'incantation', 'gesture', 'animation', 'pact', 'done'];

export interface RitualState {
  phase: RitualPhase;
  mutationId: string | null;
  actionId: string | null;
  incantation: string;
  incantationMode: 'typed' | 'voice' | null;
  gesture: 'done' | 'skipped' | null;
}

export type RitualEvent =
  | { type: 'select'; mutationId: string }
  | { type: 'next' }
  | { type: 'chooseAction'; actionId: string }
  | { type: 'speak'; text: string; mode: 'typed' | 'voice' }
  | { type: 'gesture'; result: 'done' | 'skipped' }
  | { type: 'cancel' };

export const initialRitual = (): RitualState => ({ phase: 'inspect', mutationId: null, actionId: null, incantation: '', incantationMode: null, gesture: null });

export function validIncantation(text: string): boolean {
  return text.trim().split(/\s+/).filter(Boolean).length >= 2;
}

/** Pure transition. Invalid events leave the state unchanged. */
export function ritualStep(s: RitualState, e: RitualEvent, mutations: Mutation[]): RitualState {
  if (e.type === 'cancel') return initialRitual();
  switch (s.phase) {
    case 'inspect':
      if (e.type === 'select' && mutations.some((m) => m.id === e.mutationId && !m.benign)) return { ...s, mutationId: e.mutationId, phase: 'evidence' };
      return s;
    case 'evidence':
      return e.type === 'next' ? { ...s, phase: 'action' } : s;
    case 'action': {
      const m = mutations.find((x) => x.id === s.mutationId);
      return e.type === 'chooseAction' && m && m.recovery.id === e.actionId ? { ...s, actionId: e.actionId, phase: 'incantation' } : s;
    }
    case 'incantation':
      return e.type === 'speak' && validIncantation(e.text) ? { ...s, incantation: e.text.trim(), incantationMode: e.mode, phase: 'gesture' } : s;
    case 'gesture':
      return e.type === 'gesture' ? { ...s, gesture: e.result, phase: 'animation' } : s;
    case 'animation':
      return e.type === 'next' ? { ...s, phase: 'pact' } : s;
    case 'pact':
      return e.type === 'next' ? { ...s, phase: 'done' } : s;
    case 'done':
      return s;
  }
}

export interface Pact {
  mutationId: string;
  actionId: string;
  label: string;
  description: string;
  /** ISO date the pact was sworn. */
  sworn: string;
}

export interface RitualOutcome {
  pet: PetState;
  pact: Pact;
}

export const CALM_MS = 3_600_000;

/**
 * Finish a ritual. Only mood, trust and a temporary calm change on the pet.
 * Transactions are not an input, so they cannot be modified.
 */
export function completeRitual(pet: PetState, s: RitualState, mutations: Mutation[], today: string, now: number): RitualOutcome | null {
  const m = mutations.find((x) => x.id === s.mutationId);
  if (s.phase !== 'done' || !m || !s.actionId) return null;
  return {
    pet: { ...pet, mood: clamp(pet.mood + 10, 0, 100), trust: clamp(pet.trust + 5, 0, 100), calmUntil: now + CALM_MS, lastUpdated: now },
    pact: { mutationId: m.id, actionId: s.actionId, label: m.recovery.label, description: m.recovery.description, sworn: today },
  };
}

export interface PactProgress {
  /** Real spending in the pact's category since the pact was sworn. Read only. */
  spentSinceCents: number;
  purchasesSince: number;
}

const PACT_CATEGORY: Record<string, string> = {
  'caffeine-eyes': 'coffee',
  'impulse-horns': 'shopping',
  'delivery-jaws': 'delivery',
  'subscription-tentacles': 'subscriptions',
};

/** Observe how a pact is going from real transactions. Never writes. */
export function pactProgress(pact: Pact, txs: readonly Transaction[], config: CategoryConfig): PactProgress {
  const cat = PACT_CATEGORY[pact.mutationId];
  const lateNight = pact.mutationId === 'nocturnal-wings';
  // Essentials are never counted against the user, whatever the pact.
  const rows = txs.filter(
    (t) =>
      t.date >= pact.sworn &&
      t.amountCents < 0 &&
      t.category !== 'transfer' &&
      !isEssential(t.category, config) &&
      (cat ? t.category === cat : true) &&
      (lateNight ? isLateNight(t) : true),
  );
  return { spentSinceCents: rows.reduce((s, t) => s - t.amountCents, 0), purchasesSince: rows.length };
}
