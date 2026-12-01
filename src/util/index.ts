/** Small deterministic helpers shared by pure modules. No clock, no Math.random. */

export function formatMoney(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(Math.round(cents));
  return `${sign}$${Math.floor(abs / 100).toLocaleString('en-US')}.${String(abs % 100).padStart(2, '0')}`;
}

/** FNV-1a string hash to uint32. */
export function hashSeed(input: string | number): number {
  const s = String(input);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** mulberry32 PRNG, returns a function giving floats in [0, 1). */
export function rng(seed: string | number): () => number {
  let a = hashSeed(seed);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

/** Pick one item, preferring those whose key is not in `recent`. Returns undefined for empty input. */
export function pickAvoiding<T>(items: T[], key: (t: T) => string, recent: string[], seed: string | number): T | undefined {
  if (items.length === 0) return undefined;
  const fresh = items.filter((i) => !recent.includes(key(i)));
  const pool = fresh.length > 0 ? fresh : items;
  return pool[Math.floor(rng(seed)() * pool.length)];
}
