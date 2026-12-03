/**
 * Bundled, offline place lookup for the Haunted Atlas. Pure functions over Natural Earth data (public domain) that ships
 * with the app. Nothing here touches the network, GPS or any geocoding service. Coordinates are never stored on a
 * transaction: they are resolved from its free-text `location` at view time, and text that is not recognized stays unmapped.
 *
 * Lookup rules, in order:
 * 1. "City, Country" (the last comma part is the country, the first is the city; middle parts are ignored).
 *    - The country part may be a country name, a common alias (USA, UK, ...) or a two-letter ISO code.
 *    - If the country part is not a recognized country, the text is unmapped (no guessing from the city alone).
 *    - The city is matched inside that country. One match: city level.
 *    - No match in that country: if the city name exists in another country, the text contradicts itself and stays
 *      unmapped; otherwise it maps to the country at country level. Several matches in that country: country level.
 * 2. A single name that matches exactly one bundled city: city level.
 * 3. A single name that matches a country name or alias: country level (country centroid).
 * 4. A city name shared by several countries with no country given is ambiguous and stays unmapped.
 * Matching ignores case, accents, punctuation such as dots and apostrophes, and repeated spaces.
 */

export interface Place {
  name: string;
  nameascii: string;
  adm0name: string;
  iso_a2: string;
  lat: number;
  lon: number;
  pop: number;
}

export interface CountryShape {
  /** Name as in the world-atlas topojson, e.g. "Dem. Rep. Congo". */
  name: string;
  /** Centroid of the largest polygon, [lon, lat]. */
  centroid: [number, number];
}

export interface Country {
  /** Stable key: the normalized display name. */
  key: string;
  /** Display name, e.g. "Portugal". */
  name: string;
  iso: string | null;
  /** Name of the matching polygon in the bundled topojson, when the 110m map has one. */
  shapeName: string | null;
  lat: number;
  lon: number;
}

export type Resolved =
  | { level: 'city'; key: string; city: string; country: Country; lat: number; lon: number }
  | { level: 'country'; key: string; country: Country; lat: number; lon: number };

export interface Gazetteer {
  countries: Map<string, Country>;
  /** Normalized country name, alias or ISO code (codes only used in the country position) to country key. */
  countryNames: Map<string, string>;
  isoCodes: Map<string, string>;
  /** Normalized city name to every bundled place with that name. */
  cities: Map<string, Place[]>;
  /** "City, Country" suggestions for a datalist, most populous first, then country names. */
  suggestions: string[];
}

export const normalizePlace = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[.'’`]/g, '')
    .replace(/[-_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Natural Earth places name some countries differently from the 110m country polygons. */
const SHAPE_ALIASES: Record<string, string> = {
  'Congo (Kinshasa)': 'Dem. Rep. Congo',
  'Congo (Brazzaville)': 'Congo',
  'Ivory Coast': "Côte d'Ivoire",
  'Dominican Republic': 'Dominican Rep.',
  'Central African Republic': 'Central African Rep.',
  'Bosnia and Herzegovina': 'Bosnia and Herz.',
  'North Macedonia': 'Macedonia',
  'Guinea Bissau': 'Guinea-Bissau',
  'East Timor': 'Timor-Leste',
  'The Bahamas': 'Bahamas',
  'South Sudan': 'S. Sudan',
  'Equatorial Guinea': 'Eq. Guinea',
  'The Gambia': 'Gambia',
  'Solomon Islands': 'Solomon Is.',
  'Falkland Islands': 'Falkland Is.',
  'Western Sahara': 'W. Sahara',
};

/** Everyday names people type for a few countries, mapped to the display name. */
const COUNTRY_ALIASES: Record<string, string> = {
  usa: 'United States of America',
  us: 'United States of America',
  'united states': 'United States of America',
  america: 'United States of America',
  uk: 'United Kingdom',
  'great britain': 'United Kingdom',
  britain: 'United Kingdom',
  england: 'United Kingdom',
  scotland: 'United Kingdom',
  wales: 'United Kingdom',
  'northern ireland': 'United Kingdom',
  holland: 'Netherlands',
  'the netherlands': 'Netherlands',
  'czech republic': 'Czechia',
  'south korea': 'South Korea',
  korea: 'South Korea',
  uae: 'United Arab Emirates',
};

export function buildGazetteer(places: readonly Place[], shapes: readonly CountryShape[]): Gazetteer {
  const shapeByName = new Map(shapes.map((s) => [s.name, s]));
  const countries = new Map<string, Country>();
  const countryNames = new Map<string, string>();
  const isoCodes = new Map<string, string>();
  const byCountry = new Map<string, Place[]>();
  for (const p of places) byCountry.set(p.adm0name, [...(byCountry.get(p.adm0name) ?? []), p]);

  const add = (name: string, shape: CountryShape | undefined, iso: string | null, fallback?: Place) => {
    const key = normalizePlace(name);
    if (countries.has(key)) return;
    // Country centroid from the bundled polygon. Small countries without a 110m polygon use their most populous bundled place.
    const at = shape ? { lon: shape.centroid[0], lat: shape.centroid[1] } : fallback ? { lon: fallback.lon, lat: fallback.lat } : null;
    if (!at) return;
    countries.set(key, { key, name, iso, shapeName: shape?.name ?? null, lat: at.lat, lon: at.lon });
    countryNames.set(key, key);
    if (shape) countryNames.set(normalizePlace(shape.name), key);
    if (iso && /^[A-Z]{2}$/.test(iso)) isoCodes.set(iso.toLowerCase(), key);
  };
  for (const [adm0, list] of byCountry) {
    const top = [...list].sort((a, b) => b.pop - a.pop)[0];
    const shape = shapeByName.get(SHAPE_ALIASES[adm0] ?? adm0);
    add(adm0, shape, top.iso_a2 && top.iso_a2 !== '-99' ? top.iso_a2 : null, top);
  }
  for (const s of shapes) if (!countryNames.has(normalizePlace(s.name))) add(s.name, s, null);
  for (const [alias, name] of Object.entries(COUNTRY_ALIASES)) {
    const key = normalizePlace(name);
    if (countries.has(key) && !countryNames.has(alias)) countryNames.set(alias, key);
  }
  // "UK" is the everyday code for the United Kingdom, whose ISO code is GB.
  if (countryNames.has('uk')) isoCodes.set('uk', countryNames.get('uk')!);

  const cities = new Map<string, Place[]>();
  for (const p of places) {
    for (const n of new Set([normalizePlace(p.name), normalizePlace(p.nameascii)])) {
      if (!n) continue;
      const list = cities.get(n) ?? [];
      if (!list.includes(p)) list.push(p);
      cities.set(n, list);
    }
  }
  const sorted = [...places].sort((a, b) => b.pop - a.pop || a.name.localeCompare(b.name));
  const suggestions = [...new Set([...sorted.map((p) => `${p.name}, ${p.adm0name}`), ...[...countries.values()].map((c) => c.name).sort()])];
  return { countries, countryNames, isoCodes, cities, suggestions };
}

const countryOf = (g: Gazetteer, p: Place): Country | undefined => g.countries.get(normalizePlace(p.adm0name));

const cityHit = (g: Gazetteer, p: Place): Resolved | null => {
  const country = countryOf(g, p);
  if (!country) return null;
  return { level: 'city', key: `city:${country.key}|${normalizePlace(p.name)}`, city: p.name, country, lat: p.lat, lon: p.lon };
};
const countryHit = (c: Country): Resolved => ({ level: 'country', key: `country:${c.key}`, country: c, lat: c.lat, lon: c.lon });

/** Resolve free text to a bundled place, or null (unmapped). Never invents a coordinate. */
export function lookupPlace(g: Gazetteer, text: string | undefined): Resolved | null {
  if (!text) return null;
  const parts = text.split(',').map(normalizePlace).filter(Boolean);
  if (parts.length === 0) return null;
  if (parts.length === 1) {
    const [only] = parts;
    const hits = g.cities.get(only) ?? [];
    if (hits.length === 1) return cityHit(g, hits[0]);
    const ck = g.countryNames.get(only);
    if (ck) return countryHit(g.countries.get(ck)!);
    return null; // unknown, or a city name shared by several countries
  }
  const cityName = parts[0];
  const qualifier = parts[parts.length - 1];
  const ck = g.countryNames.get(qualifier) ?? g.isoCodes.get(qualifier);
  if (!ck) return null;
  const country = g.countries.get(ck)!;
  const all = g.cities.get(cityName) ?? [];
  const inCountry = all.filter((p) => normalizePlace(p.adm0name) === ck);
  if (inCountry.length === 1) return cityHit(g, inCountry[0]);
  if (inCountry.length === 0 && all.length > 0) return null; // the city exists, but in another country: contradictory text
  return countryHit(country);
}

/** Planar centroid of the largest polygon of a GeoJSON (Multi)Polygon, in [lon, lat]. */
export function largestPolygonCentroid(geometry: { type: string; coordinates: unknown }): [number, number] | null {
  const polys = (geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.type === 'MultiPolygon' ? geometry.coordinates : []) as number[][][][];
  let best: { area: number; c: [number, number] } | null = null;
  for (const poly of polys) {
    const ring = poly[0];
    if (!ring || ring.length < 3) continue;
    let a = 0;
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < ring.length - 1; i++) {
      const [x0, y0] = ring[i];
      const [x1, y1] = ring[i + 1];
      const f = x0 * y1 - x1 * y0;
      a += f;
      cx += (x0 + x1) * f;
      cy += (y0 + y1) * f;
    }
    if (a === 0) continue;
    const c: [number, number] = [cx / (3 * a), cy / (3 * a)];
    if (!best || Math.abs(a) > best.area) best = { area: Math.abs(a), c };
  }
  return best?.c ?? null;
}

export interface CountryFeature {
  type: 'Feature';
  id?: string | number;
  properties: { name: string };
  geometry: { type: string; coordinates: unknown };
}

export interface AtlasData {
  gazetteer: Gazetteer;
  /** Country polygons for drawing, from the bundled world-atlas topojson. */
  features: CountryFeature[];
}

let cache: Promise<AtlasData> | null = null;

/** Loads the bundled data as lazy chunks (never from the network at runtime beyond this app's own files). */
export function loadAtlasData(): Promise<AtlasData> {
  cache ??= Promise.all([import('./data/places.json'), import('world-atlas/countries-110m.json'), import('topojson-client')])
    .then(([places, topo, topojson]) => {
      const t = (topo as { default?: unknown }).default ?? topo;
      const fc = topojson.feature(t as never, (t as { objects: { countries: never } }).objects.countries) as unknown as { features: CountryFeature[] };
      const shapes: CountryShape[] = [];
      for (const f of fc.features) {
        const c = largestPolygonCentroid(f.geometry);
        if (c) shapes.push({ name: f.properties.name, centroid: c });
      }
      const list = ((places as { default?: Place[] }).default ?? places) as Place[];
      return { gazetteer: buildGazetteer(list, shapes), features: fc.features };
    })
    .catch((e) => {
      cache = null;
      throw e;
    });
  return cache;
}
