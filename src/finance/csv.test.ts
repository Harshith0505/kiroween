import { describe, expect, it } from 'vitest';
import { defaultCategoryConfig } from './categorize';
import { importCsv } from './csv';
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
