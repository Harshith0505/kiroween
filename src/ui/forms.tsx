import { useState } from 'react';
import { demoTransactions, detectColumns, importCsv, mergeImport } from '../finance';
import type { CategoryConfig, ColumnMapping, Transaction } from '../finance';
import { formatMoney } from '../util';
import { buildManual, DEFAULT_BUDGET } from './state';
import type { GameState } from './state';

export function AddExpenseForm({ state, defaultDate, onAdd, submitLabel = 'Feed it this transaction' }: { state: GameState; defaultDate: string; onAdd: (tx: Transaction) => void; submitLabel?: string }) {
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [time, setTime] = useState('');
  const [category, setCategory] = useState('auto');
  const [moneyIn, setMoneyIn] = useState(false);
  const [error, setError] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const r = buildManual(state, { description, amount, moneyIn, date, time, category });
    if (!r.ok) return setError(r.error);
    setError('');
    onAdd(r.tx);
    setDescription('');
    setAmount('');
  };

  return (
    <form className="form" onSubmit={submit} aria-label="Add transaction">
      <label>
        Description
        <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Corner cafe latte" />
      </label>
      <label>
        Amount
        <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="4.50" />
      </label>
      <label>
        Date
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      <label>
        Time (optional)
        <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
      </label>
      <label>
        Category
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="auto">Auto detect</option>
          {state.config.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label className="check">
        <input type="checkbox" checked={moneyIn} onChange={(e) => setMoneyIn(e.target.checked)} /> Money in (income or refund)
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn">
        {submitLabel}
      </button>
    </form>
  );
}

const MAP_FIELDS: { key: keyof ColumnMapping; label: string; required?: boolean }[] = [
  { key: 'date', label: 'Date', required: true },
  { key: 'description', label: 'Description', required: true },
  { key: 'amount', label: 'Amount (signed)' },
  { key: 'debit', label: 'Debit (money out)' },
  { key: 'credit', label: 'Credit (money in)' },
  { key: 'time', label: 'Time' },
];

/** CSV import with automatic column detection and a manual mapping fallback. Also loads the fictional demo. */
export function DataImporter({ existing, config, onImport, showDemo = true }: { existing: Transaction[]; config: CategoryConfig; onImport: (merged: Transaction[], note: string) => void; showDemo?: boolean }) {
  const [text, setText] = useState('');
  const [headers, setHeaders] = useState<string[] | null>(null);
  const [mapping, setMapping] = useState<Partial<ColumnMapping>>({});
  const [invert, setInvert] = useState(false);
  const [dayFirst, setDayFirst] = useState(false);
  const [msg, setMsg] = useState('');
  const [problems, setProblems] = useState<string[]>([]);

  const run = (raw: string, m?: ColumnMapping) => {
    const r = importCsv(raw, config, { mapping: m, invertSign: invert, dayFirst });
    if (r.needsMapping) {
      setHeaders(r.headers);
      setMapping(detectColumns(r.headers) ?? {});
      setProblems([]);
      setMsg('I could not guess the columns. Choose them below.');
      return;
    }
    const merged = mergeImport(existing, r.transactions);
    setHeaders(null);
    const note = `Imported ${merged.added} new, skipped ${merged.skipped} already known${r.skippedRows ? `, ${r.skippedRows} rows not imported (see reasons below)` : ''}.`;
    const shown = r.skipped.slice(0, 10).map((x) => `Row ${x.row}: ${x.reason} Fix it in the file and import again.`);
    if (r.skipped.length > shown.length) shown.push(`...and ${r.skipped.length - shown.length} more rows with problems.`);
    setProblems([...r.warnings, ...shown]);
    setMsg(note);
    onImport(merged.merged, note);
    setText('');
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const t = await f.text();
    setText(t);
    run(t);
  };

  const applyMapping = () => {
    if (!mapping.date || !mapping.description || !(mapping.amount || mapping.debit || mapping.credit)) {
      setMsg('Pick a date, a description, and an amount or debit/credit column.');
      return;
    }
    run(text, mapping as ColumnMapping);
  };

  const demo = () => {
    const merged = mergeImport(existing, demoTransactions());
    const note = `Loaded the fictional demo: ${merged.added} transactions.`;
    setMsg(note);
    onImport(merged.merged, note);
  };

  return (
    <div className="importer">
      <div className="row">
        <label className="btn file">
          Choose CSV file
          <input type="file" accept=".csv,text/csv,text/plain" onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
        {showDemo && (
          <button type="button" className="btn alt" onClick={demo}>
            Load demo data
          </button>
        )}
      </div>
      <label>
        Or paste CSV text
        <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Date,Description,Amount\n2025-03-01,Corner Cafe,-4.50'} />
      </label>
      <div className="row">
        <label className="check">
          <input type="checkbox" checked={invert} onChange={(e) => setInvert(e.target.checked)} /> Bank shows spending as positive
        </label>
        <label className="check">
          <input type="checkbox" checked={dayFirst} onChange={(e) => setDayFirst(e.target.checked)} /> Dates are day first
        </label>
      </div>
      <button type="button" className="btn" disabled={!text.trim()} onClick={() => run(text)}>
        Import pasted text
      </button>
      {headers && (
        <fieldset className="mapping">
          <legend>Match your columns</legend>
          {MAP_FIELDS.map((f) => (
            <label key={f.key}>
              {f.label}
              {f.required ? ' *' : ''}
              <select value={mapping[f.key] ?? ''} onChange={(e) => setMapping({ ...mapping, [f.key]: e.target.value || undefined })}>
                <option value="">(none)</option>
                {headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <button type="button" className="btn" onClick={applyMapping}>
            Use these columns
          </button>
        </fieldset>
      )}
      {msg && (
        <p className="note" role="status">
          {msg}
        </p>
      )}
      {problems.length > 0 && (
        <ul className="small import-problems" aria-label="Rows that were not imported">
          {problems.map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ul>
      )}
      <p className="small">Your file is read in this browser. The transactions are not uploaded.</p>
    </div>
  );
}

/** Monthly discretionary budget and optional per-category limits, in dollars. */
export function BudgetEditor({ state, onChange }: { state: GameState; onChange: (b: GameState['budget']) => void }) {
  const dollars = (c: number | undefined) => (c === undefined ? '' : String(c / 100));
  const toCents = (v: string) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : undefined;
  };
  const [monthly, setMonthly] = useState(dollars(state.budget.monthlyCents));
  const cats = state.config.categories.filter((c) => !c.essential && !['income', 'transfer', 'refund'].includes(c.id));
  return (
    <div className="form">
      <label>
        Monthly discretionary budget ($)
        <input
          type="number"
          min={1}
          placeholder={dollars(DEFAULT_BUDGET.monthlyCents)}
          value={monthly}
          onChange={(e) => {
            setMonthly(e.target.value);
            if (e.target.value.trim() === '') return onChange({ ...state.budget, monthlyCents: DEFAULT_BUDGET.monthlyCents });
            const c = toCents(e.target.value);
            if (c !== undefined && c > 0) onChange({ ...state.budget, monthlyCents: c });
          }}
        />
      </label>
      <p className="small">Leave it empty to use the default of ${dollars(DEFAULT_BUDGET.monthlyCents)}.</p>
      <p className="small">Rent, groceries, utilities and other essentials are never counted against this budget.</p>
      <h4>Category limits (optional)</h4>
      {cats.map((c) => (
        <label key={c.id}>
          {c.name} ($/month)
          <input
            type="number"
            min={0}
            placeholder="no limit"
            value={dollars(state.budget.perCategory?.[c.id])}
            onChange={(e) => {
              const per = { ...(state.budget.perCategory ?? {}) };
              const v = toCents(e.target.value);
              if (e.target.value === '' || v === undefined) delete per[c.id];
              else per[c.id] = v;
              onChange({ ...state.budget, perCategory: per });
            }}
          />
        </label>
      ))}
    </div>
  );
}

export const money = formatMoney;
