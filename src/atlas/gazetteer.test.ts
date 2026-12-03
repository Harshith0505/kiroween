import { describe, expect, it } from 'vitest';
import { buildGazetteer, largestPolygonCentroid, loadAtlasData, lookupPlace, normalizePlace } from './gazetteer';
import type { Place } from './gazetteer';

const P = (name: string, adm0name: string, iso_a2: string, lat: number, lon: number, pop = 1000, nameascii = name): Place => ({ name, nameascii, adm0name, iso_a2, lat, lon, pop });
const small = buildGazetteer(
  [P('Lisbon', 'Portugal', 'PT', 38.72, -9.14, 2_800_000), P('Valencia', 'Spain', 'ES', 39.48, -0.38), P('Valencia', 'Venezuela', 'VE', 10.23, -67.98), P('São Paulo', 'Brazil', 'BR', -23.55, -46.63, 18_000_000, 'Sao Paulo'), P('Malta Town', 'Malta', 'MT', 35.9, 14.5)],
  [
    { name: 'Portugal', centroid: [-8.0, 39.6] },
    { name: 'Spain', centroid: [-3.6, 40.3] },
    { name: 'Venezuela', centroid: [-66.2, 7.1] },
    { name: 'Brazil', centroid: [-53, -10] },
    { name: 'Georgia', centroid: [43.5, 42.2] },
  ],
);

describe('place lookup (bundled data only)', () => {
  it('normalizes case, accents, punctuation and spacing', () => {
    expect(normalizePlace('  SÃO   Paulo ')).toBe('sao paulo');
    expect(normalizePlace("St. John's")).toBe('st johns');
  });

  it('matches "City, Country" first, by name, alias or ISO code', () => {
    expect(lookupPlace(small, 'Lisbon, Portugal')).toMatchObject({ level: 'city', city: 'Lisbon', lat: 38.72, lon: -9.14 });
    expect(lookupPlace(small, 'lisbon,PT')).toMatchObject({ level: 'city', city: 'Lisbon' });
    expect(lookupPlace(small, 'Valencia, Spain')).toMatchObject({ level: 'city', country: { name: 'Spain' }, lat: 39.48 });
    expect(lookupPlace(small, 'Valencia, Venezuela')).toMatchObject({ level: 'city', country: { name: 'Venezuela' } });
    expect(lookupPlace(small, 'sao paulo, brazil')).toMatchObject({ level: 'city', city: 'São Paulo' });
  });

  it('then a unique city name, then a country name at country level', () => {
    expect(lookupPlace(small, 'Lisbon')).toMatchObject({ level: 'city', city: 'Lisbon' });
    expect(lookupPlace(small, 'Portugal')).toMatchObject({ level: 'country', lat: 39.6, lon: -8.0 });
    expect(lookupPlace(small, 'Georgia')).toMatchObject({ level: 'country', country: { name: 'Georgia' } });
  });

  it('an unknown city in a known country maps to the country, never to invented coordinates', () => {
    expect(lookupPlace(small, 'Porto, Portugal')).toMatchObject({ level: 'country', key: 'country:portugal', lat: 39.6, lon: -8.0 });
  });

  it('leaves ambiguous, contradictory and unknown text unmapped', () => {
    expect(lookupPlace(small, 'Valencia')).toBeNull();
    expect(lookupPlace(small, 'Lisbon, Spain')).toBeNull();
    expect(lookupPlace(small, 'Arcade Row, Old Town')).toBeNull();
    expect(lookupPlace(small, 'Gotham')).toBeNull();
    expect(lookupPlace(small, '')).toBeNull();
    expect(lookupPlace(small, ' , ')).toBeNull();
    expect(lookupPlace(small, undefined)).toBeNull();
  });

  it('a country without a polygon uses its most populous bundled place as its country point', () => {
    expect(lookupPlace(small, 'Malta')).toMatchObject({ level: 'country', lat: 35.9, lon: 14.5 });
  });

  it('computes the centroid of the largest polygon', () => {
    const sq = (x: number, y: number, s: number) => [[[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]]];
    expect(largestPolygonCentroid({ type: 'MultiPolygon', coordinates: [sq(100, 0, 1), sq(0, 0, 4)] })).toEqual([2, 2]);
    expect(largestPolygonCentroid({ type: 'Point', coordinates: [1, 2] })).toBeNull();
  });
});

describe('the bundled Natural Earth gazetteer', () => {
  it('loads locally and resolves the demo places', async () => {
    const { gazetteer: g, features } = await loadAtlasData();
    expect(features.length).toBeGreaterThan(150);
    expect(g.cities.size).toBeGreaterThan(1000);
    expect(lookupPlace(g, 'Lisbon, Portugal')).toMatchObject({ level: 'city', city: 'Lisbon' });
    expect(lookupPlace(g, 'London, UK')).toMatchObject({ level: 'city', country: { name: 'United Kingdom' } });
    expect(lookupPlace(g, 'Edinburgh, United Kingdom')).toMatchObject({ level: 'city' });
    expect(lookupPlace(g, 'Paris')).toMatchObject({ level: 'city', country: { name: 'France' } });
    expect(lookupPlace(g, 'Porto, Portugal')).toMatchObject({ level: 'country', country: { name: 'Portugal' } });
    expect(lookupPlace(g, 'Spain')).toMatchObject({ level: 'country' });
    expect(lookupPlace(g, 'Valencia')).toBeNull();
    expect(lookupPlace(g, 'Arcade Row, Old Town')).toBeNull();
    const pt = lookupPlace(g, 'Portugal')!;
    // The Portugal centroid lies on the Iberian mainland.
    expect(pt.lat).toBeGreaterThan(37);
    expect(pt.lat).toBeLessThan(42.5);
    expect(pt.lon).toBeGreaterThan(-9.6);
    expect(pt.lon).toBeLessThan(-6);
    expect(lookupPlace(g, 'Congo (Kinshasa)')?.country.shapeName).toBe('Dem. Rep. Congo');
    expect(g.suggestions[0]).toBe('Tokyo, Japan');
    expect(new Set(g.suggestions).size).toBe(g.suggestions.length);
  });
});
