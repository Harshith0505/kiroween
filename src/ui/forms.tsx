import { useId, useMemo, useRef, useState } from 'react';
import Papa from 'papaparse';
import { demoTransactions, detectColumns, importCsv, mergeImport } from '../finance';
import type { CategoryConfig, ColumnMapping, Transaction } from '../finance';
import { formatMoney } from '../util';
import { Icon } from './Icons';
import { buildManual, DEFAULT_BUDGET } from './state';
import { PlaceDatalist, usePlaceSuggestions } from './placeNames';
import type { GameState } from './state';

/**
 * Add one transaction by hand. `claim` renders the same fields as the cursed claim form on the Add expense screen:
 * four numbered sections (what, how much, when, filed under) and a stamp-style submit. Labels, ids, validation
 * and the submitted transaction are identical in both layouts.
 */
export function AddExpenseForm({ state, defaultDate, onAdd, submitLabel = 'Feed it this transaction', claim = false }: { state: GameState; defaultDate: string; onAdd: (tx: Transaction) => void; submitLabel?: string; claim?: boolean }) {
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [time, setTime] = useState('');
  const [category, setCategory] = useState('auto');
  const [moneyIn, setMoneyIn] = useState(false);
  const [location, setLocation] = useState('');
  const [placesWanted, setPlacesWanted] = useState(false);
  const places = usePlaceSuggestions(placesWanted);
  const [error, setError] = useState('');
  const id = useId();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const r = buildManual(state, { description, amount, moneyIn, date, time, category, location });
    if (!r.ok) return setError(r.error);
    setError('');
    onAdd(r.tx);
    setDescription('');
    setAmount('');
  };

  const desc = (
    <div className="field field-wide">
      <label htmlFor={`${id}-desc`}>Description</label>
      <input id={`${id}-desc`} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Corner cafe latte" aria-describedby={`${id}-desc-h`} autoComplete="off" />
      <p id={`${id}-desc-h`} className="help">
        The shop or what it was for. Words like cafe or grocer pick the category automatically.
      </p>
    </div>
  );
  const amt = (
    <div className="field">
      <label htmlFor={`${id}-amt`}>Amount</label>
      <div className="money-input">
        <span aria-hidden>$</span>
        <input id={`${id}-amt`} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="4.50" aria-describedby={`${id}-amt-h`} aria-invalid={!!error || undefined} />
      </div>
      <p id={`${id}-amt-h`} className="help">
        Dollars and cents, without a minus sign.
      </p>
    </div>
  );
  const cat = (
    <div className="field">
      <label htmlFor={`${id}-cat`}>Category</label>
      <select id={`${id}-cat`} value={category} onChange={(e) => setCategory(e.target.value)}>
        <option value="auto">Auto detect</option>
        {state.config.categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </div>
  );
  const dateF = (
    <div className="field">
      <label htmlFor={`${id}-date`}>Date</label>
      <input id={`${id}-date`} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
    </div>
  );
  const timeF = (
    <div className="field">
      <label htmlFor={`${id}-time`}>Time (optional)</label>
      <input id={`${id}-time`} type="time" value={time} onChange={(e) => setTime(e.target.value)} />
    </div>
  );
  const locF = (
    <div className="field field-wide">
      <label htmlFor={`${id}-loc`}>Location (optional)</label>
      <input
        id={`${id}-loc`}
        value={location}
        onChange={(e) => setLocation(e.target.value)}
        onFocus={() => setPlacesWanted(true)}
        list={`${id}-places`}
        placeholder="Lisbon, Portugal"
        autoComplete="off"
        aria-describedby={`${id}-loc-h`}
      />
      <PlaceDatalist id={`${id}-places`} options={places} />
      <p id={`${id}-loc-h`} className="help">
        Where the merchant is, as text. Kept in this browser and used only by the Haunted Atlas. No GPS.
      </p>
    </div>
  );
  const inToggle = (
    <label className="check toggle field-wide">
      <input type="checkbox" checked={moneyIn} onChange={(e) => setMoneyIn(e.target.checked)} /> <span>Money in (income or refund)</span>
    </label>
  );
  const err = error && (
    <p className="error form-error field-wide" role="alert">
      <Icon name="warn" size={14} /> {error}
    </p>
  );
  const submitBtn = (
    <button type="submit" className={`btn ${claim ? 'stamp-btn' : ''}`}>
      <Icon name="feed" size={16} />
      {submitLabel}
    </button>
  );

  if (claim) {
    return (
      <form className="form expense-form claim-form" onSubmit={submit} aria-label="Add transaction" noValidate>
        <fieldset className="claim-sec sec-what">
          <legend>
            <span className="sec-n" aria-hidden>
              1
            </span>
            What was it
          </legend>
          {desc}
        </fieldset>
        <fieldset className="claim-sec sec-much">
          <legend>
            <span className="sec-n" aria-hidden>
              2
            </span>
            How much
          </legend>
          {amt}
          {inToggle}
        </fieldset>
        <fieldset className="claim-sec sec-when">
          <legend>
            <span className="sec-n" aria-hidden>
              3
            </span>
            When and where
          </legend>
          {dateF}
          {timeF}
          {locF}
        </fieldset>
        <fieldset className="claim-sec sec-file">
          <legend>
            <span className="sec-n" aria-hidden>
              4
            </span>
            Filed under
          </legend>
          {cat}
        </fieldset>
        {err}
        <div className="field-wide form-actions claim-actions">
          <p className="claim-sign" aria-hidden>
            Signed, in ink you cannot see
          </p>
          {submitBtn}
        </div>
      </form>
    );
  }

  return (
    <form className="form expense-form" onSubmit={submit} aria-label="Add transaction" noValidate>
      {desc}
      {amt}
      {cat}
      {dateF}
      {timeF}
      {inToggle}
      {err}
      <div className="field-wide form-actions">{submitBtn}</div>
    </form>
  );
}

const MAP_FIELDS: { key: keyof ColumnMapping; label: string; required?: boolean; hint: string }[] = [
  { key: 'date', label: 'Date', required: true, hint: 'When it happened, for example 2025-03-01 or 01/03/2025.' },
  { key: 'description', label: 'Description', required: true, hint: 'Merchant or memo, for example CORNER CAFE.' },
  { key: 'amount', label: 'Amount (signed)', hint: 'One column for both directions, for example -4.50 for money out.' },
  { key: 'debit', label: 'Debit (money out)', hint: 'Only spending, for example 4.50. Use with Credit instead of Amount.' },
  { key: 'credit', label: 'Credit (money in)', hint: 'Only income and refunds, for example 1200.00.' },
  { key: 'time', label: 'Time', hint: 'Optional, for example 14:05.' },
  { key: 'location', label: 'Location (optional)', hint: 'A place as text, for example Lisbon, Portugal. Used only by the Haunted Atlas.' },
  { key: 'city', label: 'City (optional)', hint: 'For example Lisbon. Joined with Country as "Lisbon, Portugal".' },
  { key: 'country', label: 'Country (optional)', hint: 'For example Portugal. Location wins when both are chosen.' },
];

/** File types a bank CSV export arrives as. Anything else is refused before it is read. */
const isCsvFile = (f: File) => /\.(csv|txt)$/i.test(f.name) || ['text/csv', 'text/plain', 'application/vnd.ms-excel'].includes(f.type);

/** A few raw values per column, read only to show examples next to the mapping selects. The import itself uses importCsv. */
function sampleValues(text: string): Record<string, string> {
  try {
    const p = Papa.parse<Record<string, string>>(text.replace(/^\uFEFF/, ''), { header: true, preview: 1, skipEmptyLines: 'greedy', transformHeader: (h) => h.trim() });
    return p.data[0] ?? {};
  } catch {
    return {};
  }
}

interface ImportSummary {
  added: number;
  skipped: number;
  problems: number;
  demo?: boolean;
  rows: Transaction[];
  burst: number;
  /** The file had a location, city or country column. */
  located?: boolean;
}

/** CSV import with automatic column detection and a manual mapping fallback. Also loads the fictional demo. */
export function DataImporter({ existing, config, onImport, showDemo = true }: { existing: Transaction[]; config: CategoryConfig; onImport: (merged: Transaction[], note: string) => void; showDemo?: boolean }) {
  const [text, setText] = useState('');
  const [headers, setHeaders] = useState<string[] | null>(null);
  const [mapping, setMapping] = useState<Partial<ColumnMapping>>({});
  const [invert, setInvert] = useState(false);
  const [dayFirst, setDayFirst] = useState(false);
  const [msg, setMsg] = useState('');
  const [msgTone, setMsgTone] = useState<'ok' | 'bad' | ''>('');
  const [problems, setProblems] = useState<string[]>([]);
  const [drag, setDrag] = useState(false);
  const [fileName, setFileName] = useState('');
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const depth = useRef(0);
  const id = useId();
  const catName = (cid: string) => config.categories.find((c) => c.id === cid)?.name ?? cid;

  const say = (m: string, tone: 'ok' | 'bad' | '') => {
    setMsg(m);
    setMsgTone(tone);
  };

  const run = (raw: string, m?: ColumnMapping) => {
    const r = importCsv(raw, config, { mapping: m, invertSign: invert, dayFirst });
    if (r.needsMapping) {
      setHeaders(r.headers);
      setMapping(detectColumns(r.headers) ?? {});
      setProblems([]);
      setSummary(null);
      say('I could not guess the columns. Choose them below.', '');
      return;
    }
    const merged = mergeImport(existing, r.transactions);
    setHeaders(null);
    const note = `Imported ${merged.added} new, skipped ${merged.skipped} already known${r.skippedRows ? `, ${r.skippedRows} rows not imported (see reasons below)` : ''}.`;
    const shown = r.skipped.slice(0, 10).map((x) => `Row ${x.row}: ${x.reason} Fix it in the file and import again.`);
    if (r.skipped.length > shown.length) shown.push(`...and ${r.skipped.length - shown.length} more rows with problems.`);
    setProblems([...r.warnings, ...shown]);
    say(note, merged.added > 0 ? 'ok' : r.skippedRows ? 'bad' : '');
    const located = !!(r.mapping?.location || r.mapping?.city || r.mapping?.country);
    setSummary({ added: merged.added, skipped: merged.skipped, problems: r.skippedRows, rows: r.transactions.slice(0, 5), burst: Date.now(), located });
    onImport(merged.merged, note);
    setText('');
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (!isCsvFile(f)) {
      setSummary(null);
      setProblems([]);
      say(`"${f.name}" is not a CSV file, so it was not read. Export your statement from your bank as CSV (a file ending in .csv, for example statement.csv) and drop that instead.`, 'bad');
      return;
    }
    setFileName(f.name);
    let t: string;
    try {
      t = await f.text();
    } catch {
      say(`"${f.name}" could not be read. Try choosing it again, or open it and paste the text below.`, 'bad');
      return;
    }
    if (!t.trim()) {
      say(`"${f.name}" is empty. Check you exported the right statement.`, 'bad');
      return;
    }
    setText(t);
    run(t);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    depth.current = 0;
    setDrag(false);
    const files = e.dataTransfer?.files;
    if (!files || files.length === 0) return say('Nothing was dropped. Drag a .csv file from your computer onto this box.', 'bad');
    if (files.length > 1) return say(`You dropped ${files.length} files. Drop one CSV file at a time.`, 'bad');
    void onFile(files[0]);
  };

  const applyMapping = () => {
    if (!mapping.date || !mapping.description || !(mapping.amount || mapping.debit || mapping.credit)) {
      say('Pick a date, a description, and an amount or debit/credit column.', 'bad');
      return;
    }
    run(text, mapping as ColumnMapping);
  };

  const demo = () => {
    const merged = mergeImport(existing, demoTransactions());
    const note = `Loaded the fictional demo: ${merged.added} transactions.`;
    say(note, 'ok');
    setProblems([]);
    setSummary({ added: merged.added, skipped: merged.skipped, problems: 0, demo: true, rows: [], burst: Date.now() });
    onImport(merged.merged, note);
  };

  // Live preview of pasted text, before anything is merged. Uses the same parser and options as the import.
  const preview = useMemo(() => {
    if (!text.trim() || headers) return null;
    const r = importCsv(text, config, { invertSign: invert, dayFirst });
    return r.needsMapping ? null : r;
  }, [text, headers, config, invert, dayFirst]);
  const samples = useMemo(() => (headers ? sampleValues(text) : {}), [headers, text]);

  return (
    <div className="importer">
      {showDemo && (
        <div className="import-demo">
          <div>
            <p className="import-demo-k">
              <Icon name="star" size={14} /> Fictional demo ledger
            </p>
            <p className="small">A ready-made ledger of invented transactions. Good for trying everything without a bank file.</p>
          </div>
          <button type="button" className="btn alt" onClick={demo}>
            Load demo data
          </button>
        </div>
      )}
      <div
        className={`dropzone ${drag ? 'over' : ''}`}
        onDragEnter={(e) => {
          e.preventDefault();
          depth.current++;
          setDrag(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
        }}
        onDragLeave={() => {
          depth.current = Math.max(0, depth.current - 1);
          if (depth.current === 0) setDrag(false);
        }}
        onDrop={onDrop}
      >
        <span className="dropzone-icon" aria-hidden>
          <Icon name="upload" size={28} />
        </span>
        <p className="dropzone-k">{drag ? 'Let go to feed it this file' : 'Drop a bank CSV here'}</p>
        <p className="small">Most banks offer Export or Download as CSV on the statement page. One file at a time.</p>
        <label className="btn file">
          Choose CSV file
          <input type="file" accept=".csv,text/csv,text/plain" onChange={(e) => (onFile(e.target.files?.[0]), (e.target.value = ''))} />
        </label>
        {fileName && <p className="small">Last file: {fileName}</p>}
      </div>
      <div className="field">
        <label htmlFor={`${id}-paste`}>Or paste CSV text</label>
        <textarea id={`${id}-paste`} rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Date,Description,Amount\n2025-03-01,Corner Cafe,-4.50'} spellCheck={false} />
      </div>
      <div className="import-options">
        <label className="check">
          <input type="checkbox" checked={invert} onChange={(e) => setInvert(e.target.checked)} /> Bank shows spending as positive
        </label>
        <label className="check">
          <input type="checkbox" checked={dayFirst} onChange={(e) => setDayFirst(e.target.checked)} /> Dates are day first
        </label>
      </div>
      {preview && (
        <div className="import-preview" aria-live="polite">
          <p className="import-preview-k">
            Preview: {preview.transactions.length} row{preview.transactions.length === 1 ? '' : 's'} ready
            {preview.skippedRows > 0 ? `, ${preview.skippedRows} with problems` : ''}. Nothing is saved until you import.
          </p>
          {preview.transactions.length > 0 && <TxPreview rows={preview.transactions.slice(0, 5)} catName={catName} />}
          {preview.skipped.slice(0, 3).map((s) => (
            <p key={s.row} className="small bad">
              Row {s.row} will be skipped: {s.reason}
            </p>
          ))}
        </div>
      )}
      <button type="button" className="btn" disabled={!text.trim()} onClick={() => run(text)}>
        Import pasted text
      </button>
      {headers && (
        <fieldset className="mapping">
          <legend>Match your columns</legend>
          <p className="help">Your file has these columns: {headers.join(', ')}. Pick which one holds each value. Starred ones are required, plus either Amount or Debit/Credit.</p>
          {MAP_FIELDS.map((f) => {
            const sel = mapping[f.key];
            return (
              <div key={f.key} className="map-row">
                <label>
                  {f.label}
                  {f.required ? ' *' : ''}
                  <select value={sel ?? ''} onChange={(e) => setMapping({ ...mapping, [f.key]: e.target.value || undefined })}>
                    <option value="">(none)</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="help">
                  {f.hint}
                  {sel && samples[sel] !== undefined ? (
                    <>
                      {' '}
                      Your first row: <code>{samples[sel] || '(empty)'}</code>
                    </>
                  ) : null}
                </p>
              </div>
            );
          })}
          <button type="button" className="btn" onClick={applyMapping}>
            Use these columns
          </button>
        </fieldset>
      )}
      {msg && (
        <p className={`note import-status ${msgTone}`} role="status" key={summary?.burst ?? 0}>
          {msgTone === 'ok' && <Icon name="check" size={14} />}
          {msgTone === 'bad' && <Icon name="warn" size={14} />} {msg}
        </p>
      )}
      {summary && (
        <div className="import-result">
          {msgTone === 'ok' && (
            <span className="import-burst" aria-hidden key={summary.burst}>
              <i />
              <i />
              <i />
              <i />
              <i />
            </span>
          )}
          <ul className="import-tally" aria-label="Import summary">
            <li className="good">
              <strong className="num">{summary.added}</strong> new
            </li>
            {!summary.demo && (
              <li title="Rows that match a transaction already in your ledger (same date, time, description and amount) are never added twice.">
                <strong className="num">{summary.skipped}</strong> duplicates skipped
              </li>
            )}
            {!summary.demo && (
              <li className={summary.problems ? 'bad' : ''}>
                <strong className="num">{summary.problems}</strong> rows with problems
              </li>
            )}
          </ul>
          {summary.skipped > 0 && (
            <p className="small">
              Duplicates are rows already in your ledger with the same date, time, description and amount. They were left out so nothing counts twice.
              {summary.located ? ' A location in the file is not added to rows already in your ledger. Set those in the Ledger with Set location.' : ''}
            </p>
          )}
          {summary.rows.length > 0 && (
            <details className="import-rows">
              <summary>First rows read from the file</summary>
              <TxPreview rows={summary.rows} catName={catName} />
            </details>
          )}
        </div>
      )}
      {problems.length > 0 && (
        <ul className="small import-problems" aria-label="Rows that were not imported">
          {problems.map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ul>
      )}
      <p className="small import-privacy">
        <Icon name="lock" size={12} /> Your file is read in this browser. The transactions are not uploaded.
      </p>
    </div>
  );
}

function TxPreview({ rows, catName }: { rows: Transaction[]; catName: (id: string) => string }) {
  return (
    <div className="table-wrap">
      <table className="tx tx-preview">
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Description</th>
            <th scope="col">Category</th>
            <th scope="col" className="amt">
              Amount
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((t, i) => (
            <tr key={`${t.date}-${i}`}>
              <td className="num">{t.date}</td>
              <td>{t.description}</td>
              <td>{catName(t.category)}</td>
              <td className={`amt num ${t.amountCents > 0 ? 'good' : ''}`}>{formatMoney(t.amountCents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Monthly discretionary budget and optional per-category limits, in dollars. */
export function BudgetEditor({ state, onChange, headingLevel = 3 }: { state: GameState; onChange: (b: GameState['budget']) => void; headingLevel?: 3 | 4 }) {
  const H = headingLevel === 4 ? 'h4' : 'h3';
  const dollars = (c: number | undefined) => (c === undefined ? '' : String(c / 100));
  const toCents = (v: string) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : undefined;
  };
  const [monthly, setMonthly] = useState(dollars(state.budget.monthlyCents));
  const id = useId();
  const cats = state.config.categories.filter((c) => !c.essential && !['income', 'transfer', 'refund'].includes(c.id));
  const mc = toCents(monthly);
  const monthlyBad = monthly.trim() !== '' && (mc === undefined || mc <= 0);
  return (
    <div className="form budget-editor">
      <div className="field budget-main">
        <label htmlFor={`${id}-monthly`}>Monthly discretionary budget ($)</label>
        <div className="money-input big">
          <span aria-hidden>$</span>
          <input
            id={`${id}-monthly`}
            type="number"
            min={1}
            placeholder={dollars(DEFAULT_BUDGET.monthlyCents)}
            value={monthly}
            aria-describedby={`${id}-monthly-h`}
            aria-invalid={monthlyBad || undefined}
            onChange={(e) => {
              setMonthly(e.target.value);
              if (e.target.value.trim() === '') return onChange({ ...state.budget, monthlyCents: DEFAULT_BUDGET.monthlyCents });
              const c = toCents(e.target.value);
              if (c !== undefined && c > 0) onChange({ ...state.budget, monthlyCents: c });
            }}
          />
        </div>
        {monthlyBad ? (
          <p id={`${id}-monthly-h`} className="error" role="alert">
            Enter an amount above $0, for example 400. The last valid budget ({formatMoney(state.budget.monthlyCents)}) is kept until then.
          </p>
        ) : (
          <p id={`${id}-monthly-h`} className="help">
            Leave it empty to use the default of ${dollars(DEFAULT_BUDGET.monthlyCents)}. Now in use: {formatMoney(state.budget.monthlyCents)} a month.
          </p>
        )}
      </div>
      <p className="small">Rent, groceries, utilities and other essentials are never counted against this budget.</p>
      <H className="be-title">Category limits (optional)</H>
      <p className="small">A limit makes the creature react when one category runs over, even if the whole budget is fine. Leave a box empty for no limit.</p>
      <div className="limit-grid">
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
    </div>
  );
}

export const money = formatMoney;
