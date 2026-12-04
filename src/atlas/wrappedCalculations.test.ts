import { describe, expect, it } from 'vitest';
import { defaultCategoryConfig, demoTransactions, monthPeriod, summarize } from '../finance';
import { PERSONALITY_IDS } from '../pet';
import { memoResolver } from './aggregate';
import { loadAtlasData, lookupPlace } from './gazetteer';
import { buildWrapped, placeLine, wrappedLine, wrappedYears } from './wrappedCalculations';
import { arcDegrees, circleAround, countryFill, hotspotsOf, nearestHotspot, tierOf } from './scene';
import { invert, project, projectClamped } from './projection';

const config = defaultCategoryConfig();
const BANNED = /\b(visit|visited|went|travel|trip|been to|unhealthy|healthy|bad|guilt|shame|irresponsible|too much|overspen|waste)/i;

describe('Goblin Wrapped', () => {
  it('summarises the year from the real numbers', async () => {
    const { gazetteer } = await loadAtlasData();
    const demo = demoTransactions();
    expect(wrappedYears(demo)).toEqual([2025]);
    const w = buildWrapped(demo, config, 2025, memoResolver((t) => lookupPlace(gazetteer, t)));
    expect(w.totalCents).toBe(summarize(demo, config, { start: '2025-01-01', end: '2025-12-31' }).netSpendCents);
    expect(w.agg.mappedCents + w.agg.unmappedCents).toBe(w.totalCents);
    expect(w.months).toHaveLength(12);
    expect(w.months[0].cents).toBe(summarize(demo, config, monthPeriod('2025-01-01')).netSpendCents);
    expect(w.months.slice(3).every((m) => m.cents === 0)).toBe(true);
    expect(w.busiestMonth).not.toBeNull();
    expect(w.top).toHaveLength(3);
    expect(w.top[0].label).toBe('Lisbon, Portugal');
    expect(w.cities).toEqual(expect.arrayContaining(['Lisbon, Portugal', 'Paris, France', 'Madrid, Spain', 'London, United Kingdom']));
    expect([...w.countries].sort()).toEqual(['France', 'Portugal', 'Spain', 'United Kingdom']);
    expect(w.categories.length).toBeGreaterThan(2);
    for (const p of PERSONALITY_IDS) {
      const line = wrappedLine(p, w, (id) => id, 'Mortimer');
      expect(line.length).toBeGreaterThan(20);
      expect(line).not.toMatch(BANNED);
      for (const place of w.agg.places) expect(placeLine(p, place, (id) => id, 0)).not.toMatch(BANNED);
    }
  });
});

describe('scene encoding and the Lite projection', () => {
  it('sizes and colours hotspots by share of the largest place only', () => {
    expect([tierOf(0.1), tierOf(0.5), tierOf(0.9)]).toEqual(['low', 'mid', 'high']);
    const agg = { places: [{ key: 'a', label: 'A', lat: 0, lon: 0, netCents: 1000, count: 1 }, { key: 'b', label: 'B', lat: 0, lon: 10, netCents: 250, count: 1 }, { key: 'c', label: 'C', lat: 0, lon: 20, netCents: 0, count: 1 }] } as never;
    const hs = hotspotsOf(agg);
    expect(hs.map((h) => [h.key, h.share, h.tier])).toEqual([
      ['a', 1, 'high'],
      ['b', 0.25, 'low'],
    ]);
    expect(countryFill(0, false)).not.toBe(countryFill(1, false));
    expect(nearestHotspot(hs, 1, 9)?.key).toBe('b');
    expect(nearestHotspot(hs, 1, 150)).toBeNull();
  });

  it('projects orthographically and inverts', () => {
    const v = { lng0: 10, lat0: 40 };
    expect(project(10, 40, v)).toMatchObject({ x: 0, visible: true });
    expect(project(-170, -40, v).visible).toBe(false);
    for (const [lng, lat] of [[0, 30], [25, 55], [10, 40], [-20, 10]]) {
      const p = project(lng, lat, v);
      const back = invert(p.x, p.y, v)!;
      expect(back[0]).toBeCloseTo(lng, 6);
      expect(back[1]).toBeCloseTo(lat, 6);
    }
    const c = projectClamped(-170, -40, v);
    expect(Math.hypot(c.x, c.y)).toBeCloseTo(1, 6);
    expect(invert(2, 0, v)).toBeNull();
    for (const pt of circleAround(38, -9, 3)) expect(arcDegrees(38, -9, pt.lat, pt.lng)).toBeCloseTo(3, 4);
  });
});
