// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs script without types
import { buildLicenses, productionClosure, OUT } from '../scripts/gen-licenses.mjs';

const root = join(__dirname, '..');

describe('shipped third-party licenses', () => {
  const file = readFileSync(OUT, 'utf8') as string;
  const pkgs = productionClosure() as { key: string; pkg: { name: string } }[];

  it('is up to date with the production dependency closure (run: node scripts/gen-licenses.mjs)', () => {
    expect(file).toBe(buildLicenses());
  });

  it('lists every production package with a non-empty license text', () => {
    expect(pkgs.length).toBeGreaterThan(40);
    for (const { key } of pkgs) {
      const start = file.indexOf(`\n${'='.repeat(78)}\n${key}\n`);
      expect(start, key).toBeGreaterThan(-1);
      const next = file.indexOf(`\n${'='.repeat(78)}\n`, start + 1);
      const section = file.slice(start, next === -1 ? undefined : next);
      expect(section, key).toMatch(/--- [^\n]+ ---\n\S[^\n]{10,}|standard Apache License 2\.0 text follows/);
      expect(section.length, key).toBeGreaterThan(300);
    }
  });

  it('includes the closure packages named in the notices', () => {
    for (const n of ['react', 'react-dom', 'scheduler', 'papaparse', 'globe.gl', 'three', 'topojson-client', 'world-atlas', '@fontsource/silkscreen', '@mediapipe/tasks-vision']) {
      expect(pkgs.some((p) => p.pkg.name === n), n).toBe(true);
    }
  });

  it('carries the Apache-2.0 text for MediaPipe and ships the OFL and Natural Earth texts', () => {
    const mp = file.slice(file.indexOf('\n@mediapipe/tasks-vision@'));
    expect(mp.slice(0, 20000)).toContain('Apache License\n                           Version 2.0, January 2004');
    for (const f of ['OFL-silkscreen.txt', 'APACHE-2.0.txt', 'NATURAL-EARTH.txt']) expect(existsSync(join(root, 'public/licenses', f)), f).toBe(true);
    expect(readFileSync(join(root, 'public/licenses/OFL-silkscreen.txt'), 'utf8')).toContain('SIL OPEN FONT LICENSE');
  });
});
