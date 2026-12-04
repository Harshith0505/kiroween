import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

function trackedFiles(): string[] | null {
  try {
    return execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n').filter(Boolean);
  } catch {
    return null;
  }
}

describe('tracked file names', () => {
  it('do not collide on case-insensitive file systems', () => {
    const files = trackedFiles();
    if (!files) return;
    const seen = new Map<string, string>();
    const clashes: string[] = [];
    for (const f of files) {
      const key = f.toLowerCase();
      const prev = seen.get(key);
      if (prev !== undefined) clashes.push(`${prev} vs ${f}`);
      else seen.set(key, f);
    }
    expect(clashes).toEqual([]);
  });

  it('do not share a module name that differs only by case within src', () => {
    const files = trackedFiles();
    if (!files) return;
    const seen = new Map<string, string>();
    const clashes: string[] = [];
    for (const f of files.filter((p) => /^src\/.*\.(ts|tsx)$/.test(p) && !/\.test\.tsx?$/.test(p))) {
      const key = f.replace(/\.tsx?$/, '').toLowerCase();
      const prev = seen.get(key);
      if (prev !== undefined && prev !== f) clashes.push(`${prev} vs ${f}`);
      else seen.set(key, f);
    }
    expect(clashes).toEqual([]);
  });
});
