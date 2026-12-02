import type { Cents } from './types';

const CURRENCY = /^(?:[$€£¥₹]|(?:USD|EUR|GBP|CAD|AUD|JPY|INR)\b)\s*/i;
const CURRENCY_END = /\s*(?:[$€£¥₹]|\b(?:USD|EUR|GBP|CAD|AUD|JPY|INR))$/i;

/**
 * Parse a money string into integer cents without floating point. Returns null if invalid.
 *
 * Supported: optional sign (leading or trailing "-", leading "+"), parentheses for negatives,
 * a currency symbol or ISO code at either end, CR/DR/DEBIT/CREDIT suffix, grouping with comma,
 * dot, space or apostrophe, and a comma or dot decimal separator with at most 2 decimals.
 * Anything else (letters inside the number such as "1O0.00", stray symbols) is rejected rather
 * than silently stripped, so a typo can never become a different amount.
 */
export function parseAmountToCents(input: string): Cents | null {
  let s = input.trim();
  if (!s) return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1).trim();
  }
  if (/\b(DR|DEBIT)\s*$/i.test(s)) negative = true;
  s = s.replace(/\s*\b(CR|DR|DEBIT|CREDIT)\s*$/i, '').trim();
  let currency = false;
  const stripCurrency = () => {
    const noPrefix = s.replace(CURRENCY, '').trim();
    const t = noPrefix.replace(CURRENCY_END, '').trim();
    const markers = (noPrefix !== s ? 1 : 0) + (t !== noPrefix ? 1 : 0);
    if (markers > 1) return false;
    if (markers === 1) {
      if (currency) return false;
      currency = true;
      s = t;
    }
    return true;
  };
  if (!stripCurrency()) return null;
  if (s.endsWith('-')) {
    negative = true;
    s = s.slice(0, -1).trim();
  }
  if (s.startsWith('-')) {
    negative = true;
    s = s.slice(1).trim();
  } else if (s.startsWith('+')) {
    s = s.slice(1).trim();
  }
  if (!stripCurrency()) return null;
  // Grouping spaces and apostrophes are only valid between digits.
  if (!/^\d(?:[\d.,]|[ '](?=\d))*$/.test(s) && !/^[.,]\d+$/.test(s)) return null;
  if (/[.,]{2}/.test(s)) return null;
  // Space and apostrophe grouping is validated BEFORE it is removed: one consistent separator, a leading
  // group of 1 to 3 digits, then groups of exactly 3, and nothing after an optional decimal part.
  // "1 2.34", "1'2.34" and "1.2 3" are malformed and must never collapse into 1234 or 123 cents.
  if (/[ ']/.test(s) && !/^\d{1,3}([ '])\d{3}(?:\1\d{3})*(?:[.,]\d{1,2})?$/.test(s)) return null;
  s = s.replace(/[ ']/g, '');
  const sep = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  let intPart = s;
  let frac = '';
  if (sep !== -1) {
    const sepChar = s[sep];
    const otherSep = sepChar === '.' ? ',' : '.';
    const count = s.split(sepChar).length - 1;
    const after = s.length - sep - 1;
    // "1,234" is thousands; "1,23" or "1.5" is decimal; mixed separators: last one is decimal.
    const decimal = count === 1 && (s.includes(otherSep) || after !== 3 || sepChar === '.');
    if (decimal) {
      intPart = s.slice(0, sep);
      frac = s.slice(sep + 1);
    }
  }
  // Whatever separators remain in the integer part are grouping and must form valid groups,
  // so "1.2.3" or "1,2,3" is rejected instead of becoming 123.
  if (/[.,]/.test(intPart)) {
    if (/\./.test(intPart) && /,/.test(intPart)) return null;
    const groups = intPart.split(/[.,]/);
    const last = groups.length - 1;
    const ok = groups.every((g, i) => (i === 0 ? /^\d{1,3}$/.test(g) : i === last ? /^\d{3}$/.test(g) : /^\d{2,3}$/.test(g)));
    if (!ok) return null;
  }
  intPart = intPart.replace(/[.,]/g, '');
  if (!/^\d*$/.test(frac) || frac.length > 2) return null;
  const cents = parseInt(intPart || '0', 10) * 100 + parseInt((frac + '00').slice(0, 2), 10);
  if (!Number.isSafeInteger(cents)) return null;
  return negative ? -cents : cents;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function valid(y: number, m: number, d: number): boolean {
  if (m < 1 || m > 12 || d < 1) return false;
  return d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function iso(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export interface ParsedDate {
  date: string;
  time?: string;
}

/** Parse common date formats. `dayFirst` resolves ambiguous 01/02/2025 style dates. */
export function parseDate(input: string, dayFirst = false): ParsedDate | null {
  const s = input.trim();
  if (!s) return null;
  let time: string | undefined;
  const t = s.match(/[T\s](\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?/i);
  if (t) {
    let h = parseInt(t[1], 10);
    if (t[3]) {
      const pm = t[3].toLowerCase() === 'pm';
      h = (h % 12) + (pm ? 12 : 0);
    }
    if (h <= 23) time = `${String(h).padStart(2, '0')}:${t[2]}`;
  }
  const datePart = t ? s.slice(0, t.index).trim() || s : s;
  let m: RegExpMatchArray | null;
  if ((m = datePart.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) {
    const [y, mo, d] = [+m[1], +m[2], +m[3]];
    return valid(y, mo, d) ? { date: iso(y, mo, d), time } : null;
  }
  if ((m = datePart.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/))) {
    const a = +m[1];
    const b = +m[2];
    let y = +m[3];
    if (m[3].length === 2) y += 2000;
    let day: number;
    let mo: number;
    if (a > 12) [day, mo] = [a, b];
    else if (b > 12) [mo, day] = [a, b];
    else if (dayFirst) [day, mo] = [a, b];
    else [mo, day] = [a, b];
    return valid(y, mo, day) ? { date: iso(y, mo, day), time } : null;
  }
  if ((m = datePart.match(/^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})$/))) {
    const mo = MONTHS.indexOf(m[1].toLowerCase()) + 1;
    return mo && valid(+m[3], mo, +m[2]) ? { date: iso(+m[3], mo, +m[2]), time } : null;
  }
  if ((m = datePart.match(/^(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?,?\s+(\d{4})$/))) {
    const mo = MONTHS.indexOf(m[2].toLowerCase()) + 1;
    return mo && valid(+m[3], mo, +m[1]) ? { date: iso(+m[3], mo, +m[1]), time } : null;
  }
  return null;
}

/** Days since epoch for an ISO date. */
export function dayNumber(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}
