import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { defaultCategoryConfig, demoTransactions } from '../finance';
import { buildContext, detectMutations } from '../mutation';
import { createPet } from '../pet';
import { completeRitual, initialRitual, pactProgress, ritualStep } from './index';
import type { RitualEvent, RitualState } from './index';

const txs = demoTransactions();
const mutations = detectMutations(buildContext(txs, defaultCategoryConfig(), { monthlyCents: 60000 }, '2025-03-31'));
const target = mutations.find((m) => !m.benign)!;

function run(events: RitualEvent[]): RitualState {
  return events.reduce((s, e) => ritualStep(s, e, mutations), initialRitual());
}
const full: RitualEvent[] = [
  { type: 'select', mutationId: target.id },
  { type: 'next' },
  { type: 'chooseAction', actionId: target.recovery.id },
  { type: 'speak', text: 'begone foul habit', mode: 'typed' },
  { type: 'gesture', result: 'skipped' },
  { type: 'next' },
  { type: 'next' },
];

describe('ritual', () => {
  it('walks through every phase and gesture may be skipped', () => {
    expect(run(full).phase).toBe('done');
  });

  it('rejects out of order events and weak incantations', () => {
    expect(run([{ type: 'next' }]).phase).toBe('inspect');
    expect(run(full.slice(0, 3).concat({ type: 'speak', text: 'hi', mode: 'typed' })).phase).toBe('incantation');
    expect(run([{ type: 'select', mutationId: 'healthy-halo' }]).phase).toBe('inspect');
  });

  it('exorcism changes mood and trust but leaves transactions unchanged', () => {
    const before = JSON.stringify(txs);
    const pet = createPet('Gob', 'chaotic-goblin', 0);
    const out = completeRitual(pet, run(full), mutations, '2025-03-31', 1000)!;
    expect(out.pet.mood).toBeGreaterThan(pet.mood);
    expect(out.pet.trust).toBeGreaterThan(pet.trust);
    expect(out.pet.calmUntil).toBeGreaterThan(1000);
    expect(JSON.stringify(txs)).toBe(before);
    pactProgress(out.pact, txs, defaultCategoryConfig());
    expect(JSON.stringify(txs)).toBe(before);
  });

  it('cannot complete before the done phase', () => {
    expect(completeRitual(createPet('G', 'chaotic-goblin', 0), run(full.slice(0, 4)), mutations, '2025-03-31', 1)).toBeNull();
  });

  it('random event streams never leave a valid phase', () => {
    const ev = fc.oneof(
      fc.constant<RitualEvent>({ type: 'next' }),
      fc.constant<RitualEvent>({ type: 'select', mutationId: target.id }),
      fc.constant<RitualEvent>({ type: 'chooseAction', actionId: target.recovery.id }),
      fc.constant<RitualEvent>({ type: 'speak', text: 'a b c', mode: 'voice' }),
      fc.constant<RitualEvent>({ type: 'gesture', result: 'done' }),
    );
    fc.assert(fc.property(fc.array(ev, { maxLength: 30 }), (es) => {
      expect(['inspect', 'evidence', 'action', 'incantation', 'gesture', 'animation', 'pact', 'done']).toContain(run(es).phase);
    }));
  });

  it('pact progress counts real spend since the oath', () => {
    const p = { mutationId: 'caffeine-eyes', actionId: 'brew-at-home', label: '', description: '', sworn: '2025-03-20' };
    const prog = pactProgress(p, txs, defaultCategoryConfig());
    expect(prog.spentSinceCents).toBeGreaterThanOrEqual(0);
  });

  it('pact progress never counts essentials and honors the late-night rule', () => {
    const cfg = defaultCategoryConfig();
    const essential = cfg.categories.find((c) => c.essential)!.id;
    const mk = (id: string, category: string, time?: string) => ({ id, date: '2025-03-21', time, description: id, amountCents: -1000, category });
    const rows = [mk('a', essential, '23:30'), mk('b', 'shopping', '12:00'), mk('c', 'shopping', '23:30')];
    const base = { actionId: 'x', label: '', description: '', sworn: '2025-03-20' };
    expect(pactProgress({ ...base, mutationId: 'hypnotic-eyes' }, rows, cfg).purchasesSince).toBe(2);
    expect(pactProgress({ ...base, mutationId: 'nocturnal-wings' }, rows, cfg).purchasesSince).toBe(1);
  });
});
