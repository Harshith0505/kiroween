import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs script without types
import { CSP_TARGETS, readCsp } from '../scripts/sync-csp.mjs';

describe('deployment config', () => {
  it('has one CSP source and every copy matches it', () => {
    const csp: string = readCsp();
    expect(csp).toContain("connect-src 'self' https://storage.googleapis.com");
    for (const rel of CSP_TARGETS as string[]) {
      const text = readFileSync(rel, 'utf8');
      expect(text, rel).toContain(JSON.stringify(csp));
      expect(text.match(/default-src/g)?.length, rel).toBe(1);
    }
  });
  it('documents the same connect-src host as the policy', () => {
    expect(readFileSync('deploy/README.md', 'utf8')).toContain("`'self' https://storage.googleapis.com`");
  });
});
