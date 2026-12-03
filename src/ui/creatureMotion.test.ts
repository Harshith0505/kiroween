import { describe, expect, it } from 'vitest';
import { BEHAVIOURS, ROAM, behaviourWeights, cheer, createMotion, pickBehaviour, poke, stepMotion } from './creatureMotion';
import type { Behaviour, MotionInput } from './creatureMotion';

const base = (over: Partial<MotionInput> = {}): MotionInput => ({
  mood: 60,
  energy: 60,
  stage: 'ghost',
  sleeping: false,
  calm: false,
  speaking: false,
  pointerX: NaN,
  pointerY: NaN,
  props: [16, 142],
  floatX: NaN,
  floatY: NaN,
  ...over,
});

/** Simulate `ms` of motion at 30 fps and collect what happened. */
function run(input: MotionInput, ms: number, seed = 7) {
  const m = createMotion(seed, 50);
  const seen = new Set<Behaviour>();
  const xs: number[] = [];
  let maxLift = 0;
  let minSy = 1;
  let maxSy = 1;
  let maxLean = 0;
  for (let t = 0; t < ms; t += 33) {
    const p = stepMotion(m, input, 33);
    seen.add(m.b);
    xs.push(p.x);
    maxLift = Math.max(maxLift, p.lift);
    minSy = Math.min(minSy, p.sy);
    maxSy = Math.max(maxSy, p.sy);
    maxLean = Math.max(maxLean, Math.abs(p.lean));
  }
  return { m, seen, xs, maxLift, minSy, maxSy, maxLean };
}

describe('creature motion', () => {
  it('is deterministic for a seed', () => {
    const a = run(base(), 60000, 3);
    const b = run(base(), 60000, 3);
    expect(a.xs).toEqual(b.xs);
    expect(run(base(), 60000, 4).xs).not.toEqual(a.xs);
  });

  it('uses varied behaviours over a couple of minutes, stays in the room and keeps squash and lean small', () => {
    const r = run(base({ mood: 70, energy: 80 }), 180000);
    for (const b of ['rest', 'bob', 'shift', 'shuffle', 'scoot', 'hop', 'peek'] as Behaviour[]) expect(r.seen.has(b), b).toBe(true);
    expect(Math.min(...r.xs)).toBeGreaterThanOrEqual(ROAM.minX - 6);
    expect(Math.max(...r.xs)).toBeLessThanOrEqual(ROAM.maxX + 6);
    expect(Math.max(...r.xs) - Math.min(...r.xs)).toBeGreaterThan(20);
    expect(r.maxLift).toBeGreaterThan(4);
    expect(r.maxLift).toBeLessThanOrEqual(10);
    expect(r.minSy).toBeGreaterThanOrEqual(0.84);
    expect(r.maxSy).toBeLessThanOrEqual(1.14);
    expect(r.maxLean).toBeLessThanOrEqual(4);
  });

  it('is not hyperactive: it spends a good share of the time resting or near still', () => {
    const m = createMotion(11, 50);
    let calmFrames = 0;
    let frames = 0;
    for (let t = 0; t < 120000; t += 33) {
      stepMotion(m, base(), 33);
      frames++;
      if (m.b === 'rest' || m.b === 'shift' || m.b === 'bob') calmFrames++;
    }
    expect(calmFrames / frames).toBeGreaterThan(0.45);
  });

  it('never moves across the floor while asleep or Calm, only breathes slowly', () => {
    for (const over of [{ sleeping: true }, { calm: true }]) {
      const r = run(base({ mood: 90, energy: 90, ...over }), 60000);
      expect(new Set(r.xs)).toEqual(new Set([50]));
      expect(r.seen).toEqual(new Set(['rest']));
      expect(r.maxLift).toBe(0);
      expect(r.maxSy - r.minSy).toBeLessThan(0.05);
    }
    expect(behaviourWeights({ ...base(), sleeping: true }).scoot).toBe(0);
  });

  it('weights behaviours by mood, energy and stage', () => {
    const happy = behaviourWeights(base({ mood: 90, energy: 90 }));
    const sulky = behaviourWeights(base({ mood: 10, energy: 10 }));
    expect(happy.hop).toBeGreaterThan(sulky.hop);
    expect(sulky.rest).toBeGreaterThan(happy.rest);
    expect(behaviourWeights(base({ stage: 'possession' })).scoot).toBeGreaterThan(behaviourWeights(base()).scoot);
    expect(behaviourWeights(base()).look).toBe(0);
    expect(behaviourWeights(base({ floatX: 40, floatY: 40 })).look).toBeGreaterThan(0);
    const r = { seed: 1 };
    for (let i = 0; i < 200; i++) expect(BEHAVIOURS).toContain(pickBehaviour(r, base()));
  });

  it('crouches before a hop (anticipation) and then leaves the floor', () => {
    const m = createMotion(5, 50);
    const i = base();
    cheer(m, i);
    expect(m.b).toBe('hop');
    const early = stepMotion(m, i, 150);
    expect(early.lift).toBe(0);
    expect(early.sy).toBeLessThan(0.97);
    let air = 0;
    for (let t = 0; t < 600; t += 33) air = Math.max(air, stepMotion(m, i, 33).lift);
    expect(air).toBeGreaterThan(5);
  });

  it('recoils away from a poke, then settles back', () => {
    const m = createMotion(5, 50);
    const i = base();
    stepMotion(m, i, 33);
    poke(m, 95); // right of the centre (50 + 40), so it recoils left
    let minX = 50;
    let minSy = 1;
    for (let t = 0; t < 300; t += 33) {
      const p = stepMotion(m, i, 33);
      minX = Math.min(minX, p.x);
      minSy = Math.min(minSy, p.sy);
    }
    expect(minX).toBeLessThan(47);
    expect(minSy).toBeLessThan(0.95);
    for (let t = 0; t < 900; t += 33) stepMotion(m, i, 33);
    expect(Math.abs(m.pose.x - 50)).toBeLessThan(1.5);
  });

  it('leans toward a nearby pointer and looks at it', () => {
    const m = createMotion(5, 50);
    let p = stepMotion(m, base({ pointerX: 120, pointerY: 70 }), 33);
    for (let t = 0; t < 600; t += 33) p = stepMotion(m, base({ pointerX: 120, pointerY: 70 }), 33);
    expect(p.lookX).toBe(1);
    expect(p.lean).toBeGreaterThan(1);
  });

  it('reacts to a mood change: bounces up when better, droops when worse', () => {
    const up = createMotion(5, 50);
    stepMotion(up, base({ mood: 40 }), 33);
    let lift = 0;
    for (let t = 0; t < 400; t += 33) lift = Math.max(lift, stepMotion(up, base({ mood: 70 }), 33).lift);
    expect(lift).toBeGreaterThan(1);
    const down = createMotion(5, 50);
    stepMotion(down, base({ mood: 70 }), 33);
    let sy = 1;
    for (let t = 0; t < 600; t += 33) sy = Math.min(sy, stepMotion(down, base({ mood: 40 }), 33).sy);
    expect(sy).toBeLessThan(0.97);
  });

  it('opens and closes the mouth smoothly while speaking', () => {
    const m = createMotion(5, 50);
    const levels = new Set<number>();
    for (let t = 0; t < 3000; t += 33) levels.add(Math.round(stepMotion(m, base({ speaking: true }), 33).mouth * 4));
    expect(levels.size).toBeGreaterThanOrEqual(4);
    expect(stepMotion(m, base(), 33).mouth).toBe(0);
  });
});
