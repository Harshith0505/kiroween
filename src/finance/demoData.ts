import { categorize, defaultCategoryConfig } from './categorize';
import { assignIds } from './dedupe';
import type { Transaction } from './types';

/** Fictional merchants only. Deterministic: no randomness, no clock. */
type Row = [date: string, time: string | undefined, description: string, cents: number];

function build(): Row[] {
  const rows: Row[] = [];
  const months = ['2025-01', '2025-02', '2025-03'];
  months.forEach((m, i) => {
    rows.push([`${m}-01`, '09:00', 'Payroll Moonlight Labs salary', 320000]);
    rows.push([`${m}-02`, '08:10', 'Raven Court rent', -120000]);
    rows.push([`${m}-05`, '12:00', 'Hollow Electric utility', -6850 - i * 300]);
    rows.push([`${m}-06`, '07:30', 'Hollow Internet', -4500]);
    rows.push([`${m}-03`, '10:00', 'Streamly subscription', -1599]);
    rows.push([`${m}-10`, '10:00', 'Musicbox subscription', -999]);
    rows.push([`${m}-15`, '10:00', 'Cloudlocker subscription', -299]);
    rows.push([`${m}-20`, '10:00', 'Gymzone subscription', -3500]);
    rows.push([`${m}-04`, '18:00', 'Greenleaf Grocers', -5420]);
    rows.push([`${m}-11`, '18:20', 'Greenleaf Grocers', -4875 - i * 125]);
    rows.push([`${m}-18`, '17:45', 'Greenleaf Grocers', -6110]);
    rows.push([`${m}-25`, '18:05', 'Greenleaf Grocers', -3990]);
    rows.push([`${m}-07`, '08:00', 'Metro transit pass', -6500]);
    rows.push([`${m}-14`, '15:00', 'Pale Pharmacy', -1840]);
    rows.push([`${m}-28`, '09:30', 'Transfer to savings', -20000]);
    rows.push([`${m}-27`, '09:35', 'Credit card payment thank you', -45000]);
    // coffee habit: grows each month
    for (let d = 2; d < 2 + 6 + i * 4; d++) {
      rows.push([`${m}-${String(d + 3).padStart(2, '0')}`, '08:15', 'Cafe Cobweb latte', -475 - (d % 3) * 25]);
    }
    // delivery, some late at night
    for (let k = 0; k < 3 + i * 2; k++) {
      const day = String(8 + k * 3).padStart(2, '0');
      rows.push([`${m}-${day}`, k % 2 ? '23:40' : '19:30', 'Snackdash delivery', -2250 - k * 130]);
    }
    rows.push([`${m}-12`, '01:15', 'Grubway delivery late', -3180]);
    rows.push([`${m}-22`, '02:05', 'Grubway delivery late', -2940]);
    rows.push([`${m}-09`, '13:00', 'Gadget Crypt online order', -8999 - i * 1500]);
    rows.push([`${m}-23`, '23:55', 'Gadget Crypt online order', -5499]);
    rows.push([`${m}-16`, '20:00', 'Phantom Cinema ticket', -1650]);
    rows.push([`${m}-21`, '21:00', 'Pixel Arcade game', -2000]);
    rows.push([`${m}-24`, '19:00', 'Bistro Bat restaurant', -4800 - i * 400]);
  });
  // refunds and an identical same-day pair (two real coffees)
  rows.push(['2025-02-13', '14:00', 'Gadget Crypt online order refund', 8999 + 1500]);
  rows.push(['2025-03-19', '11:00', 'Snackdash delivery refund', 2250]);
  rows.push(['2025-03-30', '08:20', 'Cafe Cobweb latte', -500]);
  rows.push(['2025-03-30', '08:20', 'Cafe Cobweb latte', -500]);
  return rows;
}

/**
 * Fictional-but-plausible merchant locations for the Haunted Atlas demo. Real city and country names only; no
 * coordinates. Online services, income and transfers have no location. "Porto, Portugal" maps to Portugal (Porto is not
 * in the bundled gazetteer), "Valencia" is ambiguous, "Spain" is country level and "Arcade Row, Old Town" is unrecognized.
 */
function demoLocation(date: string, description: string): string | undefined {
  const month = Number(date.slice(5, 7)) - 1;
  if (date === '2025-03-30' && description === 'Cafe Cobweb latte') return 'Spain';
  if (date === '2025-03-18' && description === 'Greenleaf Grocers') return 'Valencia';
  switch (description) {
    case 'Raven Court rent':
    case 'Hollow Electric utility':
    case 'Greenleaf Grocers':
    case 'Snackdash delivery':
    case 'Snackdash delivery refund':
    case 'Grubway delivery late':
      return 'Lisbon, Portugal';
    case 'Metro transit pass':
      return 'Lisbon, PT';
    case 'Gymzone subscription':
      return 'Lisbon';
    case 'Pale Pharmacy':
      return 'Porto, Portugal';
    case 'Cafe Cobweb latte':
      return ['Lisbon, Portugal', 'Seville, Spain', 'Barcelona, Spain'][month];
    case 'Phantom Cinema ticket':
      return ['Paris, France', 'London, United Kingdom', 'Lyon, France'][month];
    case 'Bistro Bat restaurant':
      return ['Paris, France', 'Edinburgh, UK', 'Madrid, Spain'][month];
    case 'Pixel Arcade game':
      return 'Arcade Row, Old Town';
    default:
      return undefined;
  }
}

export function demoTransactions(): Transaction[] {
  const config = defaultCategoryConfig();
  const rows = build()
    .map(([date, time, description, amountCents]) => {
      const location = demoLocation(date, description);
      return {
        date,
        time,
        description,
        amountCents,
        category: categorize(description, config, amountCents),
        ...(location ? { location } : {}),
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '') || a.description.localeCompare(b.description));
  return assignIds(rows);
}

export function demoCsv(): string {
  const lines = ['Date,Time,Description,Amount'];
  for (const t of demoTransactions()) {
    const sign = t.amountCents < 0 ? '-' : '';
    const abs = Math.abs(t.amountCents);
    lines.push(`${t.date},${t.time ?? ''},${t.description},${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`);
  }
  return lines.join('\n') + '\n';
}
