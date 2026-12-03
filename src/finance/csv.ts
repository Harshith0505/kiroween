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
  /** Optional free-text place column, e.g. "Lisbon, Portugal". Wins over city and country when both are mapped. */
  location?: string;
  /** Optional separate city and country columns, joined as "City, Country". */
  city?: string;
  country?: string;
}

export interface CsvImportResult {
  transactions: Transaction[];
  headers: string[];
  mapping: ColumnMapping | null;
  /** True when auto detection failed and the UI should ask for a manual mapping. */
  needsMapping: boolean;
  skippedRows: number;
  /** One entry per skipped row with a plain-language reason. Skipped rows never reach the ledger. */
  skipped: SkippedRow[];
  /** Non-fatal notices, for example an option that was ignored for this column layout. */
  warnings: string[];
  errors: string[];
}

export interface SkippedRow {
  /** 1-based data row number (the header is not counted). */
  row: number;
  reason: string;
}

export interface CsvOptions {
  mapping?: ColumnMapping;
  dayFirst?: boolean;
  /**
   * Flip sign when the bank exports spend as positive numbers. Only applies to a single signed
   * amount column. Separate Debit/Credit columns already carry explicit direction.
   */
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
  const out: ColumnMapping = { date, description, amount, debit, credit, time, category };
  // Location columns are detected last and only among headers no other field uses, so they can never change the
  // detection above. They are added only when found, so a file without them gets exactly the mapping it got before.
  const used = new Set([date, description, amount, debit, credit, time, category].filter(Boolean));
  const free = headers.filter((h) => !used.has(h));
  const location = find(free, [/^(location|place|merchant location|transaction location)$/i]);
  const city = find(free, [/^(city|town|merchant city)$/i]);
  const country = find(free, [/^(country|merchant country|country name)$/i]);
  if (location) out.location = location;
  if (city) out.city = city;
  if (country) out.country = country;
  return out;
}

export const MAX_LOCATION_LENGTH = 120;

/** Location text for one row: the location column, else "City, Country" from whichever of the two is filled. Trimmed, capped, empty when blank. */
export function locationFromRow(row: Record<string, string>, mapping: ColumnMapping): string {
  const cell = (c?: string) => (c ? (row[c] ?? '').replace(/\s+/g, ' ').trim() : '');
  const text = cell(mapping.location) || [cell(mapping.city), cell(mapping.country)].filter(Boolean).join(', ');
  return text.slice(0, MAX_LOCATION_LENGTH).trim();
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
    return { transactions: [], headers, mapping: null, needsMapping: true, skippedRows: 0, skipped: [], warnings: [], errors };
  }
  const rows: Omit<Transaction, 'id'>[] = [];
  const skipped: SkippedRow[] = [];
  const warnings: string[] = [];
  const signed = !!mapping.amount;
  if (options.invertSign && !signed) {
    warnings.push('"Bank shows spending as positive" was ignored because Debit/Credit columns already say which way money moved.');
  }
  const amountOf = (raw: string, column: string): { cents: number | null; reason?: string } => {
    const text = raw.trim();
    if (!text) return { cents: null };
    const c = parseAmountToCents(text);
    return c === null ? { cents: null, reason: `Column "${column}" has "${text}", which is not a valid amount.` } : { cents: c };
  };
  parsed.data.forEach((row, index) => {
    const skip = (reason: string) => skipped.push({ row: index + 1, reason });
    const dateText = row[mapping.date] ?? '';
    const d = parseDate(dateText, options.dayFirst ?? false);
    if (!d) return skip(`Column "${mapping.date}" has "${dateText.trim()}", which is not a readable date.`);
    const description = (row[mapping.description] ?? '').trim();
    if (!description) return skip(`Column "${mapping.description}" is empty.`);
    let cents: number;
    if (signed) {
      const a = amountOf(row[mapping.amount!] ?? '', mapping.amount!);
      if (a.cents === null) return skip(a.reason ?? `Column "${mapping.amount}" is empty.`);
      cents = options.invertSign ? -a.cents : a.cents;
    } else {
      const out = mapping.debit ? amountOf(row[mapping.debit] ?? '', mapping.debit) : { cents: null };
      const inn = mapping.credit ? amountOf(row[mapping.credit] ?? '', mapping.credit) : { cents: null };
      const bad = out.reason ?? inn.reason;
      if (bad) return skip(bad);
      const o = out.cents === null || out.cents === 0 ? null : Math.abs(out.cents);
      const i = inn.cents === null || inn.cents === 0 ? null : Math.abs(inn.cents);
      if (o !== null && i !== null) return skip('Both the debit and credit columns have an amount, so the direction is unclear.');
      // Direction comes from the column, never from the number's own sign.
      if (o !== null) cents = -o;
      else if (i !== null) cents = i;
      else return skip('The debit and credit columns are both empty or zero.');
    }
    const time = (mapping.time && parseDate(`2000-01-01 ${row[mapping.time] ?? ''}`)?.time) || d.time;
    const given = mapping.category ? (row[mapping.category] ?? '').trim().toLowerCase() : '';
    const known = config.categories.some((c) => c.id === given);
    const location = locationFromRow(row, mapping);
    rows.push({
      date: d.date,
      time,
      description,
      amountCents: cents,
      category: known ? given : categorize(description, config, cents),
      // Only present when the file gives a place, so imports without location columns are unchanged.
      ...(location ? { location } : {}),
    });
  });
  return { transactions: assignIds(rows), headers, mapping, needsMapping: false, skippedRows: skipped.length, skipped, warnings, errors };
}
