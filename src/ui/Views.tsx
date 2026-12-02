import { useState } from 'react';
import { upsertCategory } from '../finance';
import type { Transaction } from '../finance';
import { ARTIFACTS, BADGES, buildHauntingReport, noDeliveryStreak } from '../grimoire';
import { MUTATION_REGISTRY, whyCounts } from '../mutation';
import type { Mutation } from '../mutation';
import { buildIncidentReport, PERSONALITIES } from '../dialogue';
import type { EventKind, HorrorIntensity } from '../events';
import { TRINKETS } from '../pet';
import type { CareAction } from '../pet';
import { pactProgress } from '../ritual';
import { formatMoney } from '../util';
import { BudgetEditor, DataImporter } from './forms';
import { HauntingCard } from './HauntingCard';
import { MiniGame } from './MiniGame';
import { titleOf } from './lines';
import { pactsKept } from './state';
import { PRIVACY_FILES, PRIVACY_LEDGER, PRIVACY_MODEL, PRIVACY_PERMISSIONS, PRIVACY_SPEECH } from './privacy';
import type { Derived, GameState } from './state';

export interface ViewProps {
  state: GameState;
  d: Derived;
  today: string;
}

function Bar({ label, value, tone }: { label: string; value: number; tone?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="bar">
      <span>{label}</span>
      <div className="bar-track" role="progressbar" aria-label={label} aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
        <div className={`bar-fill ${tone ?? ''}`} style={{ width: `${v}%` }} />
      </div>
      <span className="bar-n">{v}</span>
    </div>
  );
}

const catName = (s: GameState, id: string) => s.config.categories.find((c) => c.id === id)?.name ?? id;

export function StatusView({ state, d, onInspect, onNav }: ViewProps & { onInspect: (id: string) => void; onNav: (v: string) => void }) {
  const { ctx } = d;
  const s = ctx.summary;
  const pct = Math.round(ctx.utilization * 100);
  return (
    <div>
      <h3>Ledger status</h3>
      <p className="small">
        Period {ctx.period.start} to {ctx.period.end}, as of {d.asOf}. {ctx.txs.length} transactions this period.
      </p>
      <Bar label="Financial health" value={ctx.health.health} tone="green" />
      <Bar label="Corruption" value={ctx.health.corruption} tone="red" />
      <dl className="facts">
        <dt>Discretionary spend</dt>
        <dd>
          {formatMoney(s.discretionaryCents)} of {formatMoney(ctx.budget.monthlyCents)} ({pct}%)
        </dd>
        <dt>Spend pace</dt>
        <dd>{Math.round(ctx.health.pace * 100)}% of the budget expected by now</dd>
        <dt>Essentials</dt>
        <dd>{formatMoney(s.essentialCents)} (never counted against you)</dd>
        <dt>Income</dt>
        <dd>{formatMoney(s.incomeCents)}</dd>
        <dt>Refunds netted</dt>
        <dd>{formatMoney(s.refundCents)}</dd>
        <dt>Excluded transfers</dt>
        <dd>{s.excludedCount}</dd>
      </dl>
      {Object.entries(ctx.budget.perCategory ?? {}).length > 0 && (
        <div>
          <h4>Category limits</h4>
          {Object.entries(ctx.budget.perCategory ?? {}).map(([c, limit]) => (
            <p key={c} className={(s.byCategory[c] ?? 0) > limit ? 'bad' : ''}>
              {catName(state, c)}: {formatMoney(s.byCategory[c] ?? 0)} / {formatMoney(limit)}
              {(s.byCategory[c] ?? 0) > limit ? ' (over)' : ''}
            </p>
          ))}
        </div>
      )}
      <h4>Mutations</h4>
      {d.mutations.length === 0 ? (
        <p>None yet. The creature is clean.</p>
      ) : (
        <div className="chips">
          {d.mutations.map((m) => (
            <button key={m.id} type="button" className={`chip ${m.benign ? 'good' : ''}`} onClick={() => onInspect(m.id)}>
              {titleOf(m)}
            </button>
          ))}
        </div>
      )}
      <div className="row">
        <button type="button" className="btn" onClick={() => onNav('add')}>
          Add expense
        </button>
        <button type="button" className="btn alt" onClick={() => onNav('parallel')}>
          Parallel Universe
        </button>
      </div>
      <p className="small">Not financial advice. Fictional creature, real arithmetic.</p>
    </div>
  );
}

export function InteractView({ state, today, onAct, onTalk, onShred }: ViewProps & { onAct: (a: CareAction) => void; onTalk: () => void; onShred: (n: number) => void }) {
  const p = state.pet;
  return (
    <div>
      <h3>Interact with {p.name}</h3>
      <p className="small">{PERSONALITIES[p.personality].name}</p>
      <Bar label="Mood" value={p.mood} tone="amber" />
      <Bar label="Energy" value={p.energy} tone="green" />
      <Bar label="Trust" value={p.trust} tone="purple" />
      <div className="row">
        <button type="button" className="btn" onClick={() => onAct('feed')}>
          Feed
        </button>
        <button type="button" className="btn" onClick={() => onAct('comfort')}>
          Comfort
        </button>
        <button type="button" className="btn" onClick={() => onAct('poke')}>
          Poke
        </button>
        <button type="button" className="btn alt" onClick={() => onAct('annoy')}>
          Tease
        </button>
        <button type="button" className="btn alt" onClick={onTalk}>
          Ask it to talk
        </button>
      </div>
      <MiniGame game={state.minigame} today={today} reduced={state.settings.reducedMotion} creature={p.name} onClaim={onShred} />
      <p className="small">Pokes: {p.pokes}. You can also poke by clicking the creature. Click a mutation to inspect it.</p>
      <h4>Trinkets found</h4>
      <p>{p.trinkets.length === 0 ? 'None. Keep poking, carefully.' : p.trinkets.map((t) => t.replace('-', ' ')).join(', ')} ({p.trinkets.length}/{TRINKETS.length})</p>
    </div>
  );
}

export function InspectView({ state, d, selected, onSelect, onRitual, txById }: ViewProps & { selected: string | null; onSelect: (id: string) => void; onRitual: (id: string) => void; txById: Map<string, Transaction> }) {
  const current = d.mutations.find((m) => m.id === selected) ?? d.mutations[0];
  return (
    <div>
      <h3>Inspect</h3>
      {d.mutations.length === 0 && <p>Nothing to inspect. No mutations match your real spending.</p>}
      <div className="chips">
        {d.mutations.map((m) => (
          <button key={m.id} type="button" className={`chip ${m.benign ? 'good' : ''}`} aria-pressed={current?.id === m.id} onClick={() => onSelect(m.id)}>
            {titleOf(m)}
          </button>
        ))}
      </div>
      {current && <MutationCard m={current} txById={txById} onRitual={onRitual} state={state} />}
    </div>
  );
}

function MutationCard({ m, txById, onRitual, state }: { m: Mutation; txById: Map<string, Transaction>; onRitual: (id: string) => void; state: GameState }) {
  const ev = m.evidence;
  const rows = ev.txIds.map((id) => txById.get(id)).filter((t): t is Transaction => !!t);
  const pact = state.pacts.filter((p) => p.mutationId === m.id).at(-1);
  const progress = pact ? pactProgress(pact, state.transactions, state.config) : null;
  return (
    <article className="card mutation-card" aria-label={`${m.name} evidence`}>
      <h4>{titleOf(m)}</h4>
      <p>
        <strong>Body part:</strong> {m.bodyPart}. <span className="small">It is outlined on the creature while this card is open.</span>
      </p>
      <p className="why">
        <strong>Why it grew:</strong> {m.reason}
      </p>
      {rows.length > 0 ? (
        <>
          <h5>Transactions responsible ({ev.count > rows.length ? `showing ${Math.min(rows.length, 8)} of ${ev.count}` : ev.count})</h5>
          <table className="tx">
            <caption className="sr-only">Real transactions behind {m.name}</caption>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Description</th>
                <th scope="col">Amount</th>
                <th scope="col">Why it counts</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 8).map((t) => (
                <tr key={t.id}>
                  <td>{t.date}</td>
                  <td>{t.description}</td>
                  <td>{formatMoney(t.amountCents)}</td>
                  <td>{whyCounts(m, t)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <p className="small">No single transaction is responsible. This one comes from your overall totals.</p>
      )}
      <details className="more">
        <summary>More detail</summary>
        <p>Severity {m.severity}/3. {m.benign ? 'A benign mutation earned by restraint.' : 'Grown from real transactions.'}</p>
        {ev.merchants.length > 0 && <p>Merchants: {ev.merchants.join(', ')}</p>}
        <p className="small">Personality effect: {m.personality.traits.join(', ') || 'none'} ({PERSONALITIES[state.pet.personality].name} voice)</p>
      </details>
      <div className="real-box">
        <span className="tag real-tag">REAL RECOVERY</span>
        <p>
          Suggested: <strong>{m.recovery.label}</strong>. {m.recovery.description}
        </p>
        {progress && pact ? (
          <p>
            Since you sealed this pact on {pact.sworn}, your real transactions show {progress.purchasesSince} matching purchases, {formatMoney(-progress.spentSinceCents)}.
          </p>
        ) : (
          <p className="small">Real recovery is measured from your actual transactions after you seal a pact. It is never a what-if.</p>
        )}
      </div>
      {!m.benign && (
        <button type="button" className="btn" onClick={() => onRitual(m.id)}>
          Perform ritual against this
        </button>
      )}
    </article>
  );
}

const TABS = ['Mutations', 'Evidence', 'Transactions', 'Evolution', 'Rituals', 'Pacts', 'Artifacts', 'Badges', 'Haunting Report', 'Dialogue'] as const;

export function GrimoireView({ state, d, today }: ViewProps) {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Mutations');
  const g = state.grimoire;
  return (
    <div>
      <h3>Grimoire</h3>
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} className={`tab ${tab === t ? 'on' : ''}`} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === 'Mutations' && (
          <ul className="list">
            {MUTATION_REGISTRY.map((def) => {
              const m = d.mutations.find((x) => x.id === def.id);
              return <li key={def.id}>{m ? `${titleOf(m)}: ${m.evidence.summary}` : `${def.name.toUpperCase()}: not present`}</li>;
            })}
          </ul>
        )}
        {tab === 'Evidence' && (
          <ul className="list">
            {buildIncidentReport({ analysis: d.ctx, stage: state.pet.stage, mutations: d.mutations }).map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        )}
        {tab === 'Transactions' && (
          <table className="tx">
            <thead>
              <tr>
                <th>Date</th>
                <th>Description</th>
                <th>Category</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              {[...d.ctx.txs].reverse().map((t) => (
                <tr key={t.id}>
                  <td>{t.date}</td>
                  <td>{t.description}</td>
                  <td>{catName(state, t.category)}</td>
                  <td>{formatMoney(t.amountCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {tab === 'Evolution' &&
          (g.evolutions.length === 0 ? (
            <p>No evolutions recorded yet. Current stage: {state.pet.stage}.</p>
          ) : (
            <ul className="list">
              {g.evolutions.map((e, i) => (
                <li key={i}>
                  {e.date}: {e.from} to {e.to}
                  {e.mutationIds.length ? ` (${e.mutationIds.join(', ')})` : ''}
                </li>
              ))}
            </ul>
          ))}
        {tab === 'Rituals' && <p>{state.ritualsCompleted} rituals completed. Rituals change only the creature's mood and trust. They never change your transactions.</p>}
        {tab === 'Pacts' &&
          (state.pacts.length === 0 ? (
            <p>No pacts sworn. Complete a ritual to swear one.</p>
          ) : (
            <ul className="list real-box">
              <li className="tag real-tag">REAL RECOVERY, measured from your transactions</li>
              {state.pacts.map((p, i) => {
                const pr = pactProgress(p, state.transactions, state.config);
                return (
                  <li key={i}>
                    {p.label} (sworn {p.sworn}): {pr.purchasesSince} matching purchases, {formatMoney(-pr.spentSinceCents)} since. {p.description}
                  </li>
                );
              })}
              <li>Pacts kept so far: {pactsKept(state.pacts, state.transactions, today, state.config)}</li>
            </ul>
          ))}
        {tab === 'Artifacts' && (
          <ul className="list">
            {ARTIFACTS.map((a) => {
              const got = g.artifacts.find((x) => x.id === a.id);
              return (
                <li key={a.id} className={got ? 'good' : 'dim'}>
                  {got ? `${a.name} (found ${got.date})` : `??? ${a.name}`}: {a.description}
                </li>
              );
            })}
          </ul>
        )}
        {tab === 'Badges' && (
          <div>
            <p>
              Visit streak: {g.visits.streak} day{g.visits.streak === 1 ? '' : 's'} (best {g.visits.best}). Days without delivery: {noDeliveryStreak(state.transactions, state.config, d.asOf)}. Feedings: {state.minigame.plays}.
            </p>
            <ul className="list">
              {BADGES.map((b) => {
                const got = g.badges.find((x) => x.id === b.id);
                return (
                  <li key={b.id} className={got ? 'good' : 'dim'}>
                    {got ? `${b.name} (earned ${got.date})` : `??? ${b.name}`}: {b.description}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {tab === 'Haunting Report' && <HauntingCard report={buildHauntingReport(d.ctx, d.mutations, state.pet.stage, state.pet.name, g.visits.streak)} />}
        {tab === 'Dialogue' && (
          <div>
            <ul className="list">{state.dialogueLog.length === 0 ? <li>Silence so far.</li> : [...state.dialogueLog].reverse().map((l, i) => <li key={i}>{l}</li>)}</ul>
            <h4>Diary</h4>
            <ul className="list">{g.diary.length === 0 ? <li>Empty.</li> : [...g.diary].reverse().map((e, i) => <li key={i}>{e.date}: {e.text}</li>)}</ul>
          </div>
        )}
      </div>
    </div>
  );
}

export function LedgerView({ state, onSetCategory, onDelete, onConfig, onImport }: ViewProps & { onSetCategory: (id: string, cat: string) => void; onDelete: (id: string) => void; onConfig: (c: GameState['config']) => void; onImport: (txs: Transaction[], note: string) => void }) {
  const [limit, setLimit] = useState(40);
  const [newCat, setNewCat] = useState('');
  const [essential, setEssential] = useState(false);
  const rows = [...state.transactions].reverse().slice(0, limit);
  const addCat = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newCat.trim();
    if (!name) return;
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    onConfig(upsertCategory(state.config, { id, name, essential, keywords: [id] }));
    setNewCat('');
  };
  return (
    <div>
      <h3>Ledger and categories</h3>
      <p className="small">Change a category and the creature re-reads your spending. Marking a category essential means it is never roasted.</p>
      <table className="tx">
        <thead>
          <tr>
            <th>Date</th>
            <th>Description</th>
            <th>Category</th>
            <th>Amount</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr key={t.id}>
              <td>{t.date}</td>
              <td>{t.description}</td>
              <td>
                <select aria-label={`Category for ${t.description}`} value={t.category} onChange={(e) => onSetCategory(t.id, e.target.value)}>
                  {state.config.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </td>
              <td>{formatMoney(t.amountCents)}</td>
              <td>
                <button type="button" className="btn tiny alt" aria-label={`Delete ${t.description}`} onClick={() => onDelete(t.id)}>
                  Remove
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {state.transactions.length > limit && (
        <button type="button" className="btn alt" onClick={() => setLimit(limit + 60)}>
          Show more
        </button>
      )}
      {state.transactions.length === 0 && <p>No transactions yet.</p>}
      <h4>Categories</h4>
      <ul className="list">
        {state.config.categories.map((c) => (
          <li key={c.id}>
            <label className="check">
              <input type="checkbox" checked={c.essential} onChange={(e) => onConfig(upsertCategory(state.config, { ...c, essential: e.target.checked }))} /> {c.name} is essential
            </label>
          </li>
        ))}
      </ul>
      <form className="form" onSubmit={addCat}>
        <label>
          New category
          <input value={newCat} onChange={(e) => setNewCat(e.target.value)} />
        </label>
        <label className="check">
          <input type="checkbox" checked={essential} onChange={(e) => setEssential(e.target.checked)} /> Essential
        </label>
        <button type="submit" className="btn">
          Add category
        </button>
      </form>
      <h4>Import more data</h4>
      <DataImporter existing={state.transactions} config={state.config} onImport={onImport} showDemo={false} />
    </div>
  );
}

/** Shown before Delete all runs. Delete all is global, so the stale-tab consequence is stated outright. */
export const DELETE_ALL_WARNING = 'This will delete all Debt Goblin data across every open tab, including transactions and changes saved since this tab last synced. This cannot be undone.';

export function SettingsView({ state, onSettings, onBudget, onReset, onDeleteAll, onExport, onReport, hasReport }: ViewProps & { onSettings: (p: Partial<GameState['settings']>) => void; onBudget: (b: GameState['budget']) => void; onReset: () => void; onDeleteAll: () => Promise<string | null>; onExport: () => void; onReport: () => void; hasReport: boolean }) {
  const st = state.settings;
  const [confirm, setConfirm] = useState<'' | 'reset' | 'delete'>('');
  const [deleteMsg, setDeleteMsg] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  return (
    <div>
      <h3>Settings</h3>
      <div className="form">
        <label className="check">
          <input type="checkbox" checked={st.muted} onChange={(e) => onSettings({ muted: e.target.checked })} /> Mute all sound
        </label>
        <label className="check">
          <input type="checkbox" checked={st.reducedMotion} onChange={(e) => onSettings({ reducedMotion: e.target.checked })} /> Reduced motion (no walking, glitching or shaking)
        </label>
        <label className="check">
          <input type="checkbox" checked={st.voice} onChange={(e) => onSettings({ voice: e.target.checked })} /> Creature speaks aloud (browser speech synthesis)
        </label>
        <label>
          Horror intensity
          <select value={st.horror} onChange={(e) => onSettings({ horror: Number(e.target.value) as HorrorIntensity })}>
            <option value={0}>0 Off: no events, no scares</option>
            <option value={1}>1 Gentle</option>
            <option value={2}>2 Spooky</option>
            <option value={3}>3 Maximum</option>
          </select>
        </label>
        <p className="small">Nothing on screen flashes faster than once per second at any setting.</p>
      </div>
      {hasReport && (
        <button type="button" className="btn alt" onClick={onReport}>
          Show incident report
        </button>
      )}
      <h4>Budget</h4>
      <BudgetEditor state={state} onChange={onBudget} />
      <h4>Privacy</h4>
      <ul className="list privacy">
        <li>{PRIVACY_LEDGER}</li>
        <li>{PRIVACY_FILES}</li>
        <li>{PRIVACY_MODEL}</li>
        <li>{PRIVACY_SPEECH}</li>
        <li>{PRIVACY_PERMISSIONS}</li>
      </ul>
      <p>
        <strong>Not financial advice.</strong> Debt Goblin is a game. Its creatures, scares and error messages are fictional. Check real balances with your bank.
      </p>
      <h4>Your data</h4>
      <div className="row">
        <button type="button" className="btn alt" onClick={onExport}>
          Export my data (JSON)
        </button>
        <button type="button" className="btn alt" onClick={() => setConfirm('reset')}>
          Reset creature
        </button>
        <button type="button" className="btn danger" onClick={() => (setDeleteMsg(null), setConfirm('delete'))}>
          Delete all data
        </button>
      </div>
      {deleteMsg && (
        <p className="card" role="alert">
          {deleteMsg}
        </p>
      )}
      {confirm && (
        <div className="card" role="alertdialog" aria-label="Confirm">
          <p>{confirm === 'reset' ? 'Reset the creature, grimoire and pacts? Your transactions are kept.' : DELETE_ALL_WARNING}</p>
          <div className="row">
            <button
              type="button"
              className="btn danger"
              disabled={deleting}
              onClick={() => {
                if (confirm === 'reset') {
                  onReset();
                  setConfirm('');
                  return;
                }
                setDeleting(true);
                onDeleteAll().then(
                  (msg) => (setDeleteMsg(msg), setDeleting(false), setConfirm('')),
                  () => (setDeleteMsg('Delete all failed. Try again.'), setDeleting(false), setConfirm('')),
                );
              }}
            >
              Yes, {confirm === 'reset' ? 'reset' : 'delete'}
            </button>
            <button type="button" className="btn" onClick={() => setConfirm('')}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export type { EventKind };
