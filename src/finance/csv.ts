import Papa from 'papaparse';
import { categorize } from './categorize';
import { parseAmountToCents, parseDate } from './parse';
import { assignIds } from './dedupe';
import type { CategoryConfig, Transaction } from './types';

export interface ColumnMapping {
  date: string;
  description: string;
  /** Single signed amount column. */
  amount?: string;
  /** Separate columns: debit = money out, credit = money in. */
  debit?: string;
  credit?: string;
  time?: string;
  category?: string;
}

export interface CsvImportResult {
  transactions: Transaction[];
  headers: string[];
  mapping: ColumnMapping | null;
  /** True when auto detection failed and the UI should ask for a manual mapping. */
  needsMapping: boolean;
  skippedRows: number;
  errors: string[];
}

export interface CsvOptions {
  mapping?: ColumnMapping;
  dayFirst?: boolean;
  /** Flip sign when the bank exports spend as positive numbers. */
  invertSign?: boolean;
}

const find = (headers: string[], patterns: RegExp[]): string | undefined => {
  for (const p of patterns) {
    const h = headers.find((x) => p.test(x.trim()));
    if (h) return h;
  }
  return undefined;
};

export function detectColumns(headers: string[]): ColumnMapping | null {
  const date = find(headers, [/^(transaction\s*)?date$/i, /^posted/i, /date/i]);
  const description = find(headers, [/^description$/i, /^(merchant|payee|memo|details|narrative|name)$/i, /desc|merchant|payee|memo|detail/i]);
  const amount = find(headers, [/^amount$/i, /^(transaction\s*)?amount/i, /^value$/i]);
  const debit = find(headers, [/^(debit|withdrawal|money out|paid out)s?$/i]);
  const credit = find(headers, [/^(credit|deposit|money in|paid in)s?$/i]);
  if (!date || !description || (!amount && !debit && !credit)) return null;
  const time = find(headers, [/^time$/i]);
  const category = find(headers, [/^category$/i]);
  return { date, description, amount, debit, credit, time, category };
}

/** Parse CSV text into transactions. Never throws on bad rows; they are counted and skipped. */
export function importCsv(text: string, config: CategoryConfig, options: CsvOptions = {}): CsvImportResult {
  const parsed = Papa.parse<Record<string, string>>(text.replace(/^\uFEFF/, ''), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim(),
  });
  const headers = parsed.meta.fields ?? [];
  const errors = parsed.errors.map((e) => e.message);
  const mapping = options.mapping ?? detectColumns(headers);
  if (!mapping) {
    return { transactions: [], headers, mapping: null, needsMapping: true, skippedRows: 0, errors };
  }
  const rows: Omit<Transaction, 'id'>[] = [];
  let skipped = 0;
  for (const row of parsed.data) {
    const d = parseDate(row[mapping.date] ?? '', options.dayFirst ?? false);
    const description = (row[mapping.description] ?? '').trim();
    let cents: number | null = null;
    if (mapping.amount) {
      cents = parseAmountToCents(row[mapping.amount] ?? '');
    } else {
      const out = mapping.debit ? parseAmountToCents(row[mapping.debit] ?? '') : null;
      const inn = mapping.credit ? parseAmountToCents(row[mapping.credit] ?? '') : null;
      if (out !== null && out !== 0) cents = -Math.abs(out);
      else if (inn !== null && inn !== 0) cents = Math.abs(inn);
    }
    if (!d || !description || cents === null) {
      skipped++;
      continue;
    }
    if (options.invertSign) cents = -cents;
    const time = (mapping.time && parseDate(`2000-01-01 ${row[mapping.time] ?? ''}`)?.time) || d.time;
    const given = mapping.category ? (row[mapping.category] ?? '').trim().toLowerCase() : '';
    const known = config.categories.some((c) => c.id === given);
    rows.push({
      date: d.date,
      time,
      description,
      amountCents: cents,
      category: known ? given : categorize(description, config, cents),
    });
  }
  return { transactions: assignIds(rows), headers, mapping, needsMapping: false, skippedRows: skipped, errors };
}
