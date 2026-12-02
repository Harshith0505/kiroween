import type { EventKind } from '../events';
import type { Stage } from '../pet';
import type { Settings } from './state';

/**
 * Possession Lunge gating. Presentation only: it reads existing signals (stage, added transactions, fired events)
 * and never changes the pet or the ledger. The cooldown is in memory, so a reload never replays a lunge.
 */
export const LUNGE_COOLDOWN_MS = 90_000;
/** The whole sequence, after which the overlay closes on its own. */
export const LUNGE_DURATION_MS = 2800;

export const LUNGE_LINES = [
  'YOU FED ME AGAIN.',
  'I SAW THAT PURCHASE.',
  'YOUR WALLET BELONGS TO ME.',
  'ANOTHER LITTLE TREAT? HOW GENEROUS.',
  'I LIVE HERE NOW.',
  'I CAN SMELL YOUR SUBSCRIPTIONS.',
] as const;

export type LungeReason = 'possessed' | 'fed' | 'event';

/** Events that count as a severe signal. Both already require a bad stage and have their own long cooldowns. */
export const LUNGE_EVENTS: EventKind[] = ['fake-system-error', 'escape-attempt'];

export interface LungeSignal {
  prevStage?: Stage | null;
  stage: Stage;
  /** A transaction was just added. */
  added?: boolean;
  /** Event kinds that just fired. */
  events?: EventKind[];
}

/** Which existing signal (if any) asks for a lunge. */
export function lungeReason(s: LungeSignal): LungeReason | null {
  if (s.prevStage && s.prevStage !== 'possession' && s.stage === 'possession') return 'possessed';
  if (s.added && s.stage === 'possession' && (s.prevStage === undefined || s.prevStage === 'possession')) return 'fed';
  if (s.events?.some((k) => LUNGE_EVENTS.includes(k))) return 'event';
  return null;
}

export type LungeMode = 'off' | 'still' | 'full';

/** Horror 0 never lunges. Reduced motion or calm effects get a still card with no scaling or movement. */
export function lungeMode(settings: Pick<Settings, 'horror' | 'reducedMotion' | 'effects'>): LungeMode {
  if (settings.horror <= 0) return 'off';
  return settings.reducedMotion || settings.effects === 'calm' ? 'still' : 'full';
}

let lastLunge = Number.NEGATIVE_INFINITY;

/** Claims the cooldown if it has passed. Returns false when a lunge happened less than LUNGE_COOLDOWN_MS ago. */
export function claimLunge(now: number): boolean {
  if (now - lastLunge < LUNGE_COOLDOWN_MS) return false;
  lastLunge = now;
  return true;
}

export function resetLungeForTests(): void {
  lastLunge = Number.NEGATIVE_INFINITY;
}

/** Deterministic line pick from a seed string. */
export function lungeLine(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return LUNGE_LINES[Math.abs(h) % LUNGE_LINES.length];
}
