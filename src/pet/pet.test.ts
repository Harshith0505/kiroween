import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { defaultCategoryConfig } from '../finance';
import type { HealthReport } from '../finance';
import { applyAction, catchUp, createPet, reactToTransaction, stageFor } from './index';
import type { CareAction, PetState } from './index';

const HOUR = 3_600_000;
const actions: CareAction[] = ['poke', 'annoy', 'feed', 'comfort', 'sleep', 'wake'];
const inBounds = (p: PetState) => [p.health, p.corruption, p.mood, p.energy, p.trust].every((n) => n >= 0 && n <= 100 && Number.isFinite(n));
const report = (pace: number, corruption: number): HealthReport => ({ health: 100 - corruption, corruption, pace, overBudgetCategories: [] });

describe('pet', () => {
  it('stays in bounds under any action sequence and any catch-up gap', () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(fc.constantFrom(...actions), fc.integer({ min: 0, max: 10_000 })), { maxLength: 80 }), (steps) => {
        let p = createPet('Gob', 'chaotic-goblin', 0);
        let now = 0;
        for (const [a, gap] of steps) {
          now += gap * HOUR;
          p = applyAction(catchUp(p, now), a, now).pet;
          expect(inBounds(p)).toBe(true);
        }
      }),
    );
  });

  it('absence never kills or punishes: trust and health are untouched', () => {
    const p = createPet('Gob', 'sarcastic-accountant', 0);
    const later = catchUp(p, 1000 * 24 * HOUR);
    expect(later.trust).toBe(p.trust);
    expect(later.health).toBe(p.health);
    expect(later.energy).toBeGreaterThanOrEqual(30);
    expect(later.mood).toBeGreaterThanOrEqual(0);
  });

  it('annoying never lowers trust', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 30 }), (n) => {
      let p = createPet('Gob', 'chaotic-goblin', 0);
      for (let i = 0; i < n; i++) p = applyAction(p, 'annoy', i).pet;
      expect(p.trust).toBeGreaterThanOrEqual(40);
    }));
  });

  it('sleep restores energy over time', () => {
    let p = { ...createPet('Gob', 'chaotic-goblin', 0), energy: 20 };
    p = applyAction(p, 'sleep', 0).pet;
    expect(catchUp(p, 5 * HOUR).energy).toBe(50);
  });

  it('derives stages from pace and utilization, not month end', () => {
    expect(stageFor(report(0.9, 0), 0.9)).toBe('ghost');
    expect(stageFor(report(1.0, 0), 1.0)).toBe('ghost');
    expect(stageFor(report(1.3, 21), 0.5)).toBe('glitching');
    expect(stageFor(report(1.7, 49), 0.8)).toBe('mutated');
    expect(stageFor(report(1.0, 0), 1.2)).toBe('mutated');
    expect(stageFor(report(2.2, 70), 0.9)).toBe('possession');
  });

  it('poke can discover trinkets deterministically', () => {
    const run = () => {
      let p = createPet('Gob', 'chaotic-goblin', 0);
      for (let i = 0; i < 200; i++) p = applyAction(p, 'poke', i).pet;
      return p.trinkets;
    };
    expect(run().length).toBeGreaterThan(0);
    expect(run()).toEqual(run());
  });

  it('essentials do not upset the creature, shopping does', () => {
    const cfg = defaultCategoryConfig();
    const p = createPet('Gob', 'chaotic-goblin', 0);
    const tx = (category: string, amountCents: number) => ({ id: 'x', date: '2025-03-01', description: 'x', amountCents, category });
    expect(reactToTransaction(p, tx('rent', -100000), cfg, 1).pet.mood).toBe(p.mood);
    expect(reactToTransaction(p, tx('shopping', -2000), cfg, 1).pet.mood).toBeLessThan(p.mood);
  });
});
