import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { defaultCategoryConfig } from './categorize';
import { detectColumns, importCsv } from './csv';
import { mergeImport } from './dedupe';
import { demoCsv, demoTransactions } from './demoData';

const config = defaultCategoryConfig();

describe('csv import', () => {
  it('handles a single signed amount column', () => {
    const r = importCsv('Date,Description,Amount\n2025-01-02,Cafe Cobweb latte,-4.75\n2025-01-03,Payroll salary,"2,000.00"\n', config);
    expect(r.needsMapping).toBe(false);
    expect(r.transactions.map((t) => t.amountCents)).toEqual([-475, 200000]);
    expect(r.transactions[0].category).toBe('coffee');
  });
  it('handles debit and credit columns with day first dates', () => {
    const csv = 'Posted Date;Memo;Debit;Credit\n';
    const r = importCsv(csv.replace(/;/g, ',') + '25/01/2025,Greenleaf Grocers,54.20,\n26/01/2025,Refund Greenleaf,,5.00\n', config, { dayFirst: true });
    expect(r.transactions.map((t) => [t.date, t.amountCents])).toEqual([
      ['2025-01-25', -5420],
      ['2025-01-26', 500],
    ]);
  });
  it('asks for manual mapping then accepts it', () => {
    const text = 'when,what,howmuch\n2025-01-02,Cafe Cobweb,-3.00\nbad,row,x\n';
    const auto = importCsv(text, config);
    expect(auto.needsMapping).toBe(true);
    const manual = importCsv(text, config, { mapping: { date: 'when', description: 'what', amount: 'howmuch' } });
    expect(manual.transactions).toHaveLength(1);
    expect(manual.skippedRows).toBe(1);
  });
  it('supports inverted sign, BOM and time column', () => {
    const r = importCsv('\uFEFFDate,Time,Description,Amount\n2025-01-02,23:30,Snackdash delivery,20.00\n', config, { invertSign: true });
    expect(r.transactions[0]).toMatchObject({ amountCents: -2000, time: '23:30' });
  });
  it('round trips the demo CSV and re-import adds nothing', () => {
    const r = importCsv(demoCsv(), config);
    const demo = demoTransactions();
    expect(r.transactions).toHaveLength(demo.length);
    const first = mergeImport([], r.transactions);
    expect(mergeImport(first.merged, r.transactions).added).toBe(0);
  });
});

/** Verbatim copy of detectColumns before location detection was added. Used as the oracle below. */
function detectColumnsBefore(headers: string[]) {
  const find = (hs: string[], patterns: RegExp[]): string | undefined => {
    for (const p of patterns) {
      const h = hs.find((x) => p.test(x.trim()));
      if (h) return h;
    }
    return undefined;
  };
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

describe('optional location columns', () => {
  const VOCAB = ['Date', 'Posted Date', 'Transaction Date', 'Description', 'Merchant', 'Memo', 'Name', 'Amount', 'Value', 'Debit', 'Credit', 'Time', 'Category', 'Location', 'Place', 'City', 'Town', 'Country', 'Merchant City', 'Merchant Country', 'Merchant Location', 'Notes', 'Balance'];
  const OLD_KEYS = ['date', 'description', 'amount', 'debit', 'credit', 'time', 'category'] as const;

  it('never changes the detection of the existing fields (oracle: the previous detectColumns)', () => {
    fc.assert(
      fc.property(fc.uniqueArray(fc.constantFrom(...VOCAB), { maxLength: 10 }), (headers) => {
        const before = detectColumnsBefore(headers);
        const now = detectColumns(headers);
        if (before === null) return now === null;
        if (now === null) return false;
        return OLD_KEYS.every((k) => now[k] === before[k]);
      }),
      { numRuns: 2000 },
    );
  });

  it('adds location keys only when a free header matches, and never reuses a header', () => {
    expect(detectColumns(['Date', 'Description', 'Amount'])).toStrictEqual(detectColumnsBefore(['Date', 'Description', 'Amount']));
    expect(detectColumns(['Date', 'Description', 'Amount', 'Location'])?.location).toBe('Location');
    const m = detectColumns(['Date', 'Merchant City', 'Amount']);
    expect(m?.description).toBe('Merchant City');
    expect(m?.city).toBeUndefined();
    expect(detectColumns(['Date', 'Description', 'Amount', 'City', 'Country'])).toMatchObject({ city: 'City', country: 'Country' });
  });

  it('imports without a location mapping are deep-equal to the same file without the column', () => {
    const row = fc.record({
      day: fc.integer({ min: 1, max: 28 }),
      desc: fc.constantFrom('Cafe Cobweb latte', 'Greenleaf Grocers', 'Gadget Crypt order refund', 'Payroll salary', 'Transfer to savings'),
      cents: fc.integer({ min: -500000, max: 500000 }).filter((c) => c !== 0),
      place: fc.constantFrom('', 'Lisbon', 'Porto, Portugal', '  Paris ,  France  '),
    });
    fc.assert(
      fc.property(fc.array(row, { minLength: 1, maxLength: 12 }), fc.boolean(), (rows, invertSign) => {
        const amt = (c: number) => `${c < 0 ? '-' : ''}${Math.floor(Math.abs(c) / 100)}.${String(Math.abs(c) % 100).padStart(2, '0')}`;
        const plain = ['Date,Description,Amount', ...rows.map((r) => `2025-01-${String(r.day).padStart(2, '0')},${r.desc},${amt(r.cents)}`)].join('\n');
        const withCol = ['Date,Description,Amount,Notes', ...rows.map((r) => `2025-01-${String(r.day).padStart(2, '0')},${r.desc},${amt(r.cents)},"${r.place}"`)].join('\n');
        const a = importCsv(plain, config, { invertSign });
        const b = importCsv(withCol, config, { invertSign, mapping: { date: 'Date', description: 'Description', amount: 'Amount' } });
        expect(b.transactions).toStrictEqual(a.transactions);
        expect(a.transactions.every((t) => !('location' in t))).toBe(true);
        // With the column mapped, only the location field differs and ids (dedupe keys) are identical.
        const c = importCsv(withCol, config, { invertSign, mapping: { date: 'Date', description: 'Description', amount: 'Amount', location: 'Notes' } });
        expect(c.transactions.map(({ location: _l, ...rest }) => rest)).toStrictEqual(a.transactions);
        expect(c.transactions.map((t) => t.id)).toEqual(a.transactions.map((t) => t.id));
      }),
      { numRuns: 300 },
    );
  });

  it('trims, joins city and country, caps at 120 characters and leaves blanks empty', () => {
    const csv = ['Date,Description,Amount,City,Country,Location', '2025-01-02,A,-1.00, Lisbon , Portugal ,', '2025-01-03,B,-1.00,,France,', '2025-01-04,C,-1.00,,,  ', `2025-01-05,D,-1.00,,,${'z'.repeat(130)}`, '2025-01-06,E,-1.00,Porto,Portugal,Old Town Harbour'].join('\n');
    const r = importCsv(csv, config);
    expect(r.mapping).toMatchObject({ location: 'Location', city: 'City', country: 'Country' });
    expect(r.transactions.map((t) => t.location)).toEqual(['Lisbon, Portugal', 'France', undefined, 'z'.repeat(120), 'Old Town Harbour']);
    expect('location' in r.transactions[2]).toBe(false);
  });

  it('re-importing the same file with a location column adds no duplicates (location is not part of the dedupe key)', () => {
    const plain = 'Date,Description,Amount\n2025-01-02,Cafe Cobweb latte,-4.75\n';
    const withLoc = 'Date,Description,Amount,Location\n2025-01-02,Cafe Cobweb latte,-4.75,Lisbon\n';
    const first = mergeImport([], importCsv(plain, config).transactions);
    const again = mergeImport(first.merged, importCsv(withLoc, config).transactions);
    expect(again.added).toBe(0);
    expect(again.merged[0].location).toBeUndefined();
  });
});
