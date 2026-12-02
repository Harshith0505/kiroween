import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('touch target sizing', () => {
  it('.btn.tiny (notice Dismiss buttons) guarantees a clickable height of at least 24 CSS px independent of font metrics', () => {
    const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
    const rule = css.split('\n').find((l) => l.startsWith('.btn.tiny'));
    expect(rule).toBeDefined();
    const m = /min-height:\s*(\d+)px/.exec(rule ?? '');
    expect(Number(m?.[1])).toBeGreaterThanOrEqual(24);
  });
});
