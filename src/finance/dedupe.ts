import type { Transaction } from './types';

type Draft = Omit<Transaction, 'id'>;

export function transactionKey(t: Draft): string {
  const desc = t.description.toLowerCase().replace(/\s+/g, ' ').trim();
  return `${t.date}|${t.time ?? ''}|${desc}|${t.amountCents}`;
}

/**
 * Assign deterministic ids: key plus occurrence index within the list. Genuinely identical
 * same-day rows in one import get distinct ids (#0, #1) and are all kept.
 */
export function assignIds(rows: Draft[]): Transaction[] {
  const seen = new Map<string, number>();
  return rows.map((r) => {
    const key = transactionKey(r);
    const n = seen.get(key) ?? 0;
    seen.set(key, n + 1);
    return { ...r, id: `${key}#${n}` };
  });
}

export interface MergeResult {
  merged: Transaction[];
  added: number;
  skipped: number;
}

/**
 * Merge an import into existing data. Ids are key#n, so re-importing the same file drops every
 * row already present, while extra identical rows beyond what exists are still added.
 */
export function mergeImport(existing: Transaction[], incoming: Transaction[]): MergeResult {
  const ids = new Set(existing.map((t) => t.id));
  const fresh = incoming.filter((t) => !ids.has(t.id));
  const merged = [...existing, ...fresh].sort(
    (a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '') || a.id.localeCompare(b.id),
  );
  return { merged, added: fresh.length, skipped: incoming.length - fresh.length };
}
