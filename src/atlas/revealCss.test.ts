import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('Atlas reveal animation', () => {
  it('never scales the reveal below 1, so its 28px close control stays at least 28px', () => {
    const css = readFileSync(new URL('./atlas.css', import.meta.url), 'utf8');
    const m = css.match(/@keyframes atlas-reveal\s*\{[^@]*\}\s*(?=\n|$)/);
    expect(m).not.toBeNull();
    const scales = [...(m?.[0] ?? '').matchAll(/scale\(([\d.]+)\)/g)].map((x) => Number(x[1]));
    expect(scales.every((v) => v >= 1)).toBe(true);
    expect(css).toMatch(/\.atlas \.reveal-x \{[^}]*width: 28px; height: 28px/);
  });
});
