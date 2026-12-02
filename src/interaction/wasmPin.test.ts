import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('MediaPipe self-hosting', () => {
  it('pins an exact npm version and loads WASM from the app, not a CDN', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { dependencies: Record<string, string> };
    expect(pkg.dependencies['@mediapipe/tasks-vision']).toMatch(/^\d+\.\d+\.\d+$/);
    const src = readFileSync('src/interaction/gesture.ts', 'utf8');
    expect(src).toContain('BASE_URL}mediapipe');
    expect(src).not.toMatch(/cdn\.jsdelivr|unpkg/);
  });

  it('copy script and prebuild hooks exist and public/mediapipe is generated, not committed', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> };
    expect(existsSync('scripts/copy-mediapipe.mjs')).toBe(true);
    for (const k of ['postinstall', 'prebuild', 'predev']) expect(pkg.scripts[k]).toContain('copy-mediapipe');
    expect(readFileSync('.gitignore', 'utf8')).toContain('public/mediapipe');
  });
});
