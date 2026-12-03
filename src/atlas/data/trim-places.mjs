// One-off build step, not part of the app or the build: trims Natural Earth populated places to the fields the
// Atlas needs. Run with the downloaded file as the argument; it writes places.json next to this script.
//   curl -LO https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_populated_places_simple.geojson
//   node src/atlas/data/trim-places.mjs ne_50m_populated_places_simple.geojson
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const round = (n) => Math.round(n * 1e4) / 1e4;
const places = src.features
  .map(({ properties: p }) => ({ name: p.name, nameascii: p.nameascii, adm0name: p.adm0name, iso_a2: p.iso_a2, lat: round(p.latitude), lon: round(p.longitude), pop: p.pop_max }))
  .filter((p) => p.name && Number.isFinite(p.lat) && Number.isFinite(p.lon))
  .sort((a, b) => b.pop - a.pop || a.name.localeCompare(b.name));
const out = join(dirname(fileURLToPath(import.meta.url)), 'places.json');
writeFileSync(out, '[\n' + places.map((p) => JSON.stringify(p)).join(',\n') + '\n]\n');
console.log(`${places.length} places written to ${out}`);
