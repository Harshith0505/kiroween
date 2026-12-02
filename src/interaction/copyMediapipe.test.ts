import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs script without types
import { copyMediapipe } from '../../scripts/copy-mediapipe.mjs';

describe('copyMediapipe (works without npm lifecycle scripts)', () => {
  it('copies the runtime from any working directory and fails loudly when required and missing', () => {
    const dir = mkdtempSync(join(tmpdir(), 'mp-'));
    try {
      const src = join(dir, 'src');
      mkdirSync(src);
      writeFileSync(join(src, 'vision_wasm_internal.wasm'), 'wasm');
      const dest = join(dir, 'out/mediapipe');
      expect(copyMediapipe({ src, dest })).toBe(1);
      expect(readFileSync(join(dest, 'vision_wasm_internal.wasm'), 'utf8')).toBe('wasm');
      expect(() => copyMediapipe({ src: join(dir, 'nope'), dest, required: true })).toThrow(/not found/);
      expect(copyMediapipe({ src: join(dir, 'nope'), dest: join(dir, 'x') })).toBe(0);
      expect(existsSync(join(dir, 'x'))).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
