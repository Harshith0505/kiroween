import { afterEach, describe, expect, it } from 'vitest';
import { claimLunge, LUNGE_COOLDOWN_MS, LUNGE_DURATION_MS, LUNGE_LINES, lungeLine, lungeMode, lungeReason, resetLungeForTests } from './lunge';

afterEach(resetLungeForTests);

describe('Possession Lunge gating', () => {
  it('triggers only from existing signals', () => {
    expect(lungeReason({ prevStage: 'mutated', stage: 'possession' })).toBe('possessed');
    expect(lungeReason({ prevStage: null, stage: 'possession' })).toBeNull(); // first stage seen is a baseline (boot, reload, hatch)
    expect(lungeReason({ prevStage: 'possession', stage: 'possession' })).toBeNull(); // re-render while possessed
    expect(lungeReason({ prevStage: 'possession', stage: 'possession', added: true })).toBe('fed');
    expect(lungeReason({ prevStage: 'mutated', stage: 'mutated', added: true })).toBeNull();
    expect(lungeReason({ stage: 'mutated', events: ['escape-attempt'] })).toBe('event');
    expect(lungeReason({ stage: 'possession', events: ['fake-system-error'] })).toBe('event');
    expect(lungeReason({ stage: 'possession', events: ['intervention'] as never })).toBeNull();
  });

  it('horror 0 never lunges; reduced motion and calm effects get the still card', () => {
    expect(lungeMode({ horror: 0, reducedMotion: false })).toBe('off');
    expect(lungeMode({ horror: 0, reducedMotion: true })).toBe('off');
    expect(lungeMode({ horror: 2, reducedMotion: true })).toBe('still');
    expect(lungeMode({ horror: 3, reducedMotion: false, effects: 'calm' })).toBe('still');
    expect(lungeMode({ horror: 1, reducedMotion: false })).toBe('full');
  });

  it('has an in-memory cooldown of at least 90 seconds and ends by itself within 3 seconds', () => {
    expect(LUNGE_COOLDOWN_MS).toBeGreaterThanOrEqual(90_000);
    expect(LUNGE_DURATION_MS).toBeLessThanOrEqual(3000);
    const t = 1_000_000;
    expect(claimLunge(t)).toBe(true);
    expect(claimLunge(t + 1)).toBe(false);
    expect(claimLunge(t + LUNGE_COOLDOWN_MS - 1)).toBe(false);
    expect(claimLunge(t + LUNGE_COOLDOWN_MS)).toBe(true);
  });

  it('picks a line deterministically from the fixed list', () => {
    expect(lungeLine('fed|a#0')).toBe(lungeLine('fed|a#0'));
    expect(LUNGE_LINES).toContain(lungeLine('anything'));
  });
});
