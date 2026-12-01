import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('MediaPipe version pin', () => {
  it('uses the same exact version for the npm package and the CDN WASM URL', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { dependencies: Record<string, string> };
    const version = pkg.dependencies['@mediapipe/tasks-vision'];
    expect(version).toMatch(/^\d+\.\d+\.\d+$/);
    const src = readFileSync('src/interaction/gesture.ts', 'utf8');
    expect(src).toContain(`@mediapipe/tasks-vision@${version}/wasm`);
  });
});
