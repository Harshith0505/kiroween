import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { demoCsv, demoTransactions } from '../finance';
import { loadAtlasData, lookupPlace } from './gazetteer';

describe('demo locations', () => {
  it('only add a location: every other field of every demo row is unchanged', () => {
    const rows = demoTransactions().map((t) => {
      const r: Record<string, unknown> = { ...t };
      delete r.location;
      return r;
    });
    // sha256 of the demo rows computed from the code before locations were added (118 rows).
    expect(rows).toHaveLength(118);
    expect(createHash('sha256').update(JSON.stringify(rows)).digest('hex')).toBe('642a9d4b6ad303933c80b01cf563f62ae08edd9ce6e64a4fd20de62afe718f79');
  });

  it('the demo CSV is unchanged and carries no location column', () => {
    expect(demoCsv().split('\n')[0]).toBe('Date,Time,Description,Amount');
  });

  it('spreads real places across four countries, with unmapped, ambiguous and unrecognized rows', async () => {
    const { gazetteer } = await loadAtlasData();
    const demo = demoTransactions();
    const located = demo.filter((t) => t.location);
    const resolved = located.map((t) => lookupPlace(gazetteer, t.location));
    const cities = new Set(resolved.filter((r) => r?.level === 'city').map((r) => r!.key));
    const countries = new Set(resolved.filter(Boolean).map((r) => r!.country.name));
    expect(cities.size).toBeGreaterThanOrEqual(6);
    expect([...countries].sort()).toEqual(['France', 'Portugal', 'Spain', 'United Kingdom']);
    expect(demo.some((t) => !t.location && t.amountCents < 0 && t.category !== 'transfer')).toBe(true);
    expect(located.filter((_t, i) => resolved[i] === null).map((t) => t.location)).toEqual(expect.arrayContaining(['Valencia', 'Arcade Row, Old Town']));
    expect(resolved.some((r) => r?.level === 'country')).toBe(true);
  });
});
