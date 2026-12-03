import { useEffect, useRef, useState } from 'react';
import { upsertCategory } from '../finance';
import type { Transaction } from '../finance';
import { ARTIFACTS, BADGES, buildHauntingReport, noDeliveryStreak } from '../grimoire';
import { MUTATION_REGISTRY, whyCounts } from '../mutation';
import type { Mutation } from '../mutation';
import { buildIncidentReport, PERSONALITIES } from '../dialogue';
import type { EventKind, HorrorIntensity } from '../events';
import { PERSONALITY_IDS, TRINKETS } from '../pet';
import type { CareAction, PersonalityId } from '../pet';
import { canSpeak, listVoices, onVoicesChanged, pickVoice } from '../interaction';
import type { VoiceInfo } from '../interaction';
import { Icon } from './Icons';
import type { IconName } from './Icons';
import { pactProgress } from '../ritual';
import { formatMoney } from '../util';
import { BudgetEditor, DataImporter } from './forms';
import { HauntingCard } from './HauntingCard';
import { MiniGame } from './MiniGame';
import { PetCanvas } from './PetCanvas';
import { titleOf } from './lines';
import { moodWord, topCause } from './Vitals';
import { VitalsMonitor } from './Monitor';
import { ReceiptSlip, evidenceIndex, overLimitIds, slipKind } from './Receipts';
import { pactsKept } from './state';
import { PRIVACY_FILES, PRIVACY_LEDGER, PRIVACY_LOCATION, PRIVACY_MODEL, PRIVACY_PERMISSIONS, PRIVACY_SPEECH } from './privacy';
import { useFocusTrap } from './useFocusTrap';
import { LocationEditor } from './LocationEditor';
import { CornerWeb } from './Haunt';
import { usePlaceBook } from './placeNames';
import type { Derived, GameState } from './state';

export interface ViewProps {
  state: GameState;
  d: Derived;
  today: string;
}

function Bar({ label, value, tone, hint }: { label: string; value: number; tone?: string; hint?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="bar">
      <span className="bar-label">{label}</span>
      <div className="bar-track" role="progressbar" aria-label={label} aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} title={hint}>
        <div className={`bar-fill ${tone ?? ''}`} style={{ width: `${v}%` }} />
      </div>
      <span className="bar-n num">{v}</span>
    </div>
  );
}

/** A friendly empty state: what is missing, why, and the next thing to do. */
export function Empty({ icon, title, children, actions }: { icon: IconName; title: string; children?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="empty">
      <span className="empty-icon" aria-hidden>
        <Icon name={icon} size={28} />
      </span>
      <p className="empty-title">{title}</p>
      {children && <p className="empty-text">{children}</p>}
      {actions && <div className="row empty-actions">{actions}</div>}
    </div>
  );
}

const catName = (s: GameState, id: string) => s.config.categories.find((c) => c.id === id)?.name ?? id;
const severityPips = (n: number) => (
  <span className="pips" aria-label={`Severity ${n} of 3`} role="img">
    {[1, 2, 3].map((i) => (
      <i key={i} className={i <= n ? 'on' : ''} />
    ))}
  </span>
);

export function StatusView({ state, d, onInspect, onNav }: ViewProps & { onInspect: (id: string) => void; onNav: (v: string) => void }) {
  const { ctx } = d;
  const s = ctx.summary;
  const pct = Math.round(ctx.utilization * 100);
  const pace = Math.round(ctx.health.pace * 100);
  const spent = s.discretionaryCents;
  const budget = ctx.budget.monthlyCents;
  const left = budget - spent;
  const tone = pct > 100 ? 'over' : pct >= 80 ? 'warn' : 'ok';
  const limits = ctx.budget.perCategory ?? {};
  // Category rows: every spending category this period, largest first. Display only, from summary.byCategory.
  const cats = Object.entries(s.byCategory)
    .filter(([c, v]) => v > 0 || limits[c] !== undefined)
    .sort((a, b) => b[1] - a[1]);
  for (const c of Object.keys(limits)) if (!cats.some(([x]) => x === c)) cats.push([c, 0]);
  const topCat = Math.max(1, ...cats.map(([, v]) => v));
  const essentialIds = new Set(state.config.categories.filter((c) => c.essential).map((c) => c.id));
  // Discretionary categories first (they count against the budget), essentials after.
  cats.sort((a, b) => Number(essentialIds.has(a[0])) - Number(essentialIds.has(b[0])));
  const byDate = (a: Transaction, b: Transaction) => b.date.localeCompare(a.date) || (b.time ?? '').localeCompare(a.time ?? '');
  const recent = [...state.transactions].sort(byDate).slice(0, 4);
  const overCats = ctx.health.overBudgetCategories;
  const evidence = evidenceIndex(d.mutations);
  const overIds = overLimitIds(ctx.txs, overCats);
  const cause = topCause(d.mutations);
  // Exhibit A: the newest real transaction the top mutation cites. Nothing is invented: it is one of its evidence rows.
  const txById = new Map(state.transactions.map((t) => [t.id, t]));
  const exhibit = cause ? cause.evidence.txIds.map((id) => txById.get(id)).filter((t): t is Transaction => !!t).sort(byDate)[0] : undefined;
  const paceText = pace > 100 ? `${ctx.health.pace.toFixed(1)} times faster than an even month allows.` : pace >= 85 ? 'Roughly in step with the month.' : 'Slower than an even month.';
  return (
    <div className="status">
      <div className="status-head">
        <h2>Ledger status</h2>
        <p className="small">
          {ctx.period.start} to {ctx.period.end} · as of {d.asOf}
        </p>
      </div>

      <div className="status-top">
        <section className={`hero-money tone-${tone}`} aria-label="This month">
          <div className="hero-top">
            <div>
              <p className="kicker">Spent this month</p>
              <p className="big-money num">{formatMoney(spent)}</p>
              <p className="small">of {formatMoney(budget)} budget</p>
            </div>
            <div className={`hero-left ${left < 0 ? 'bad' : 'good'}`}>
              <p className="kicker">{left >= 0 ? 'Remaining' : 'Over budget'}</p>
              <p className="mid-money num">{formatMoney(Math.abs(left))}</p>
            </div>
          </div>
          <div className="budget-bar">
            <div className="budget-track" role="progressbar" aria-label="Budget used" aria-valuenow={Math.min(pct, 999)} aria-valuemin={0} aria-valuemax={100} aria-valuetext={`${pct}% of the monthly budget used`}>
              <div className="budget-fill" style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
            </div>
            <p className="budget-legend">
              <span className="num">{pct}% used</span>
              <span>{pct > 100 ? `${pct - 100}% past the limit` : pct >= 80 ? 'Close to the limit' : 'Within the wards'}</span>
            </p>
          </div>
        </section>
        <VitalsMonitor health={ctx.health.health} corruption={ctx.health.corruption} pace={ctx.health.pace} utilization={ctx.utilization} stage={state.pet.stage} mood={moodWord(state.pet)} />
      </div>

      <section className={`case-note ${cause ? '' : 'calm'}`} aria-labelledby="st-diag">
        <i className="case-pin" aria-hidden />
        <div className="case-text">
          <p className="kicker" id="st-diag">
            Goblin diagnosis
          </p>
          {cause ? (
            <>
              <p className="diag-title">{titleOf(cause)}</p>
              <p className="diag-text">{cause.evidence.summary}.</p>
            </>
          ) : (
            <>
              <p className="diag-title calm">All calm</p>
              <p className="diag-text">No harmful mutation matches your spending.</p>
            </>
          )}
          {(overCats.length > 0 || (pace > 100 && left >= 0)) && (
            <ul className="scraps" aria-label="Overspending alerts">
              {overCats.map((c) => (
                <li key={c}>
                  <strong>{catName(state, c)}</strong> over its limit: <span className="num">{formatMoney(s.byCategory[c] ?? 0)}</span> of <span className="num">{formatMoney(limits[c] ?? 0)}</span>
                </li>
              ))}
              {pace > 100 && left >= 0 && (
                <li>
                  <strong>Ahead of pace.</strong> Under budget, but spending faster than the month.
                </li>
              )}
            </ul>
          )}
        </div>
        {cause && exhibit && (
          <div className="exhibit">
            <p className="exhibit-k" aria-hidden>
              Exhibit A
            </p>
            <ReceiptSlip as="div" t={exhibit} category={catName(state, exhibit.category)} evidence={cause} className="pinned" />
          </div>
        )}
        <div className="row case-actions">
          {cause && (
            <button type="button" className="btn" onClick={() => onInspect(cause.id)}>
              <Icon name="inspect" size={16} />
              Inspect the evidence
            </button>
          )}
          <button type="button" className={`btn ${cause ? 'alt' : ''}`} onClick={() => onNav('add')}>
            <Icon name="add" size={16} />
            Add expense
          </button>
        </div>
      </section>

      <section aria-labelledby="st-recent">
        <div className="sec-head">
          <h3 id="st-recent">Recent transactions</h3>
          <span className="sec-actions">
            <button type="button" className="btn tiny alt" onClick={() => onNav('csv')} title="Open the Ledger with the CSV upload drawer open">
              <Icon name="upload" size={14} />
              Use your own CSV
            </button>
            <button type="button" className="btn tiny alt" onClick={() => onNav('ledger')}>
              Open the Ledger
            </button>
          </span>
        </div>
        {recent.length === 0 ? (
          <Empty
            icon="feed"
            title="Nothing in the ledger yet"
            actions={
              <button type="button" className="btn" onClick={() => onNav('add')}>
                Add one by hand
              </button>
            }
          >
            The creature is hungry. Add an expense or import a CSV in the Ledger.
          </Empty>
        ) : (
          <ol className="slips slips-recent">
            {recent.map((t) => (
              <ReceiptSlip key={t.id} t={t} category={catName(state, t.category)} evidence={evidence.get(t.id)} overLimit={overIds.has(t.id)} />
            ))}
          </ol>
        )}
      </section>

      <details className="status-more">
        <summary>
          <span className="sm-title">Details</span>
          <span className="sm-hint">pace, vitals, totals, categories, mutations</span>
        </summary>
        <div className="status-grid">
          <section className="stat-card pace-card" aria-labelledby="st-pace">
            <h3 id="st-pace">Spend pace</h3>
            <p className={`mid-money num ${pace > 100 ? 'bad' : 'good'}`}>{pace}%</p>
            <p className="small">{paceText}</p>
            <p className="help">100% means spending in step with the days passed.</p>
          </section>
          <section className="stat-card" aria-labelledby="st-health">
            <h3 id="st-health">Creature vitals</h3>
            <Bar label="Financial health" value={ctx.health.health} tone="green" hint="Higher is better. Falls when you overspend." />
            <Bar label="Corruption" value={ctx.health.corruption} tone="red" hint="Higher is worse. Drives the creature's stage." />
          </section>
        </div>

        <h3>Totals</h3>
        <dl className="facts fact-tiles">
          <div>
            <dt>Discretionary spend</dt>
            <dd>
              {formatMoney(s.discretionaryCents)} of {formatMoney(ctx.budget.monthlyCents)} ({pct}%)
            </dd>
          </div>
          <div>
            <dt>Spend pace</dt>
            <dd>{pace}% of the budget expected by now</dd>
          </div>
          <div>
            <dt>Essentials</dt>
            <dd>{formatMoney(s.essentialCents)} (never counted against you)</dd>
          </div>
          <div>
            <dt>Income</dt>
            <dd>{formatMoney(s.incomeCents)}</dd>
          </div>
          <div>
            <dt>Refunds netted</dt>
            <dd>{formatMoney(s.refundCents)}</dd>
          </div>
          <div>
            <dt>Excluded transfers</dt>
            <dd>{s.excludedCount}</dd>
          </div>
        </dl>
        {s.refundCents > 0 && <p className="help">Refunds come off the category they returned to.</p>}

        <h3 id="st-cats">Where it went</h3>
        {cats.length === 0 ? (
          <Empty icon="ledger" title="No spending this period yet">
            Categories appear here once transactions arrive.
          </Empty>
        ) : (
          <ul className="cat-list" aria-labelledby="st-cats">
            {cats.slice(0, 8).map(([c, v]) => {
              const limit = limits[c];
              const over = limit !== undefined && v > limit;
              const w = limit !== undefined ? Math.min(100, (v / Math.max(limit, 1)) * 100) : (v / topCat) * 100;
              return (
                <li key={c} className={`cat-row ${over ? 'over' : ''} ${essentialIds.has(c) ? 'essential' : ''}`}>
                  <span className="cat-name">
                    {catName(state, c)}
                    {essentialIds.has(c) && <span className="tag ess-tag">essential</span>}
                    {over && <span className="tag over-tag">over</span>}
                  </span>
                  <span className="cat-amt num">
                    {formatMoney(v)}
                    {limit !== undefined && <span className="small"> / {formatMoney(limit)}</span>}
                  </span>
                  <span className="cat-track" aria-hidden>
                    <span style={{ width: `${w}%` }} />
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <p className="help">Bars compare each category to the largest one, or to its limit.</p>

        <h3 id="st-muts">Mutations</h3>
        {d.mutations.length === 0 ? (
          <p className="small">None yet. The creature is clean.</p>
        ) : (
          <div className="chips">
            {d.mutations.map((m) => (
              <button key={m.id} type="button" className={`chip mut-chip ${m.benign ? 'good' : ''}`} onClick={() => onInspect(m.id)}>
                <Icon name={m.benign ? 'star' : 'eye'} size={14} />
                {titleOf(m)}
              </button>
            ))}
          </div>
        )}
      </details>
    </div>
  );
}

const CARE: { act: CareAction; label: string; icon: IconName; hint: string; tone?: string }[] = [
  { act: 'feed', label: 'Feed', icon: 'feed', hint: 'Raises mood and energy a little' },
  { act: 'comfort', label: 'Comfort', icon: 'comfort', hint: 'Builds trust' },
  { act: 'poke', label: 'Poke', icon: 'poke', hint: 'Gets a reaction. Too many pokes in a row annoy it, and sometimes it finds a trinket' },
  { act: 'annoy', label: 'Tease', icon: 'tease', hint: 'Annoys it on purpose and lowers its mood', tone: 'alt' },
];

export function InteractView({ state, today, onAct, onTalk, onShred }: ViewProps & { onAct: (a: CareAction) => void; onTalk: () => void; onShred: (n: number) => void }) {
  const p = state.pet;
  return (
    <div className="interact">
      <h2>Interact with {p.name}</h2>
      <p className="small">
        {PERSONALITIES[p.personality].name} · {p.sleeping ? 'asleep. Wake it for livelier answers.' : `feeling ${moodWord(p).toLowerCase()}.`}
      </p>
      <div className="meters">
        <Bar label="Mood" value={p.mood} tone="amber" />
        <Bar label="Energy" value={p.energy} tone="green" />
        <Bar label="Trust" value={p.trust} tone="purple" />
      </div>
      <div className="care-grid" role="group" aria-label="Care actions">
        {CARE.map((c) => (
          <button key={c.act} type="button" className={`care-btn ${c.tone ?? ''}`} title={c.hint} aria-describedby={`care-${c.act}`} onClick={() => onAct(c.act)}>
            <Icon name={c.icon} size={24} />
            {c.label}
          </button>
        ))}
        <button type="button" className="care-btn talk" title="It says something about your spending" aria-describedby="care-talk" onClick={onTalk}>
          <Icon name="talk" size={24} />
          Ask it to talk
        </button>
      </div>
      <details className="more care-more">
        <summary>What each action does</summary>
        <ul className="care-hints small">
          {CARE.map((c) => (
            <li key={c.act} id={`care-${c.act}`}>
              <strong>{c.label}:</strong> {c.hint}.
            </li>
          ))}
          <li id="care-talk">
            <strong>Talk:</strong> it comments on your spending in its own voice.
          </li>
        </ul>
      </details>
      <MiniGame game={state.minigame} today={today} reduced={state.settings.reducedMotion} creature={p.name} onClaim={onShred} />
      <p className="small">Pokes so far: {p.pokes}. Tapping the creature pokes it too.</p>
      <h3>
        Trinkets found ({p.trinkets.length}/{TRINKETS.length})
      </h3>
      <ul className="trinkets">
        {TRINKETS.map((t) => {
          const got = p.trinkets.includes(t);
          return (
            <li key={t} className={got ? 'got' : ''}>
              <Icon name={got ? 'star' : 'lock'} size={14} />
              {got ? t.replace('-', ' ') : 'Not found yet'}
            </li>
          );
        })}
      </ul>
      {p.trinkets.length === 0 && <p className="small">None. Keep poking, carefully.</p>}
    </div>
  );
}

export function InspectView({ state, d, selected, onSelect, onRitual, txById, onNav }: ViewProps & { selected: string | null; onSelect: (id: string) => void; onRitual: (id: string) => void; txById: Map<string, Transaction>; onNav?: (v: string) => void }) {
  const current = d.mutations.find((m) => m.id === selected) ?? d.mutations[0];
  return (
    <div className="inspect">
      <h2>Inspect</h2>
      {d.mutations.length === 0 ? (
        <Empty
          icon="inspect"
          title="Nothing to inspect"
          actions={
            onNav && (
              <>
                <button type="button" className="btn" onClick={() => onNav('add')}>
                  Add expense
                </button>
                <button type="button" className="btn alt" onClick={() => onNav('ledger')}>
                  Import in the Ledger
                </button>
              </>
            )
          }
        >
          No mutations match your real spending. Mutations grow from patterns like repeated cafe visits or forgotten subscriptions.
        </Empty>
      ) : (
        <p className="small">Pick a mutation to see the receipts that grew it.</p>
      )}
      <div className="chips specimen-tags">
        {d.mutations.map((m) => (
          <button key={m.id} type="button" className={`chip mut-chip ${m.benign ? 'good' : ''}`} aria-pressed={current?.id === m.id} onClick={() => onSelect(m.id)}>
            <Icon name={m.benign ? 'star' : 'eye'} size={14} />
            {titleOf(m)}
          </button>
        ))}
      </div>
      {current && <MutationCard key={current.id} m={current} txById={txById} onRitual={onRitual} state={state} allLayers={d.mutations.flatMap((x) => x.layers)} />}
    </div>
  );
}

function MutationCard({ m, txById, onRitual, state, allLayers }: { m: Mutation; txById: Map<string, Transaction>; onRitual: (id: string) => void; state: GameState; allLayers: string[] }) {
  const ev = m.evidence;
  const rows = ev.txIds.map((id) => txById.get(id)).filter((t): t is Transaction => !!t);
  const pact = state.pacts.filter((p) => p.mutationId === m.id).at(-1);
  const progress = pact ? pactProgress(pact, state.transactions, state.config) : null;
  const shown = rows.slice(0, 8);
  const shownTotal = shown.reduce((n, t) => n + t.amountCents, 0);
  return (
    <article className={`card mutation-card ${m.benign ? 'benign' : ''}`} aria-label={`${m.name} evidence`}>
      <header className="mc-head">
        <div className="mc-specimen">
          <PetCanvas stage={state.pet.stage} vessel={state.vessel} layers={allLayers} sleeping={false} mood={state.pet.mood} corruption={state.pet.corruption} reducedMotion horror={0} label={`${state.pet.name} with the ${m.bodyPart} outlined`} highlight={m.layers} still />
        </div>
        <div className="mc-title">
          <p className="kicker">{m.benign ? 'Benign mutation' : 'Specimen record'}</p>
          <h3>{titleOf(m)}</h3>
          <p className="mc-meta">
            {severityPips(m.severity)}
            <span className="tag part-tag">{m.bodyPart}</span>
          </p>
        </div>
      </header>
      <p>
        <strong>Body part:</strong> {m.bodyPart} <span className="small">(outlined on the creature)</span>
      </p>
      <p className="why">
        <strong>Why it grew:</strong> {m.reason}
      </p>
      {rows.length > 0 ? (
        <>
          <h4>Transactions responsible ({ev.count > shown.length ? `showing ${shown.length} of ${ev.count}` : ev.count})</h4>
          <div className="table-wrap">
            <table className="tx evidence-tx">
              <caption className="sr-only">Real transactions behind {m.name}</caption>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Description</th>
                  <th scope="col" className="amt">
                    Amount
                  </th>
                  <th scope="col">Why it counts</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((t) => (
                  <tr key={t.id}>
                    <td className="num">{t.date}</td>
                    <td>{t.description}</td>
                    <td className="amt num">{formatMoney(t.amountCents)}</td>
                    <td className="why-cell">{whyCounts(m, t)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="help">
            The {shown.length} rows shown add up to <span className="num">{formatMoney(shownTotal)}</span>.
          </p>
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
          <Icon name="ritual" size={16} />
          Perform ritual against this
        </button>
      )}
    </article>
  );
}

const TABS = ['Mutations', 'Evidence', 'Transactions', 'Evolution', 'Rituals', 'Pacts', 'Artifacts', 'Badges', 'Haunting Report', 'Dialogue'] as const;
type GTab = (typeof TABS)[number];
const TAB_INTRO: Record<GTab, string> = {
  Mutations: 'Every mutation the creature can grow. Discovered ones are growing on it now.',
  Evidence: 'The incident report: what the ledger says this period.',
  Transactions: 'Every transaction in the current period, newest first.',
  Evolution: 'How the creature changed stage over time.',
  Rituals: 'Exorcisms performed. They calm the creature and never change your money.',
  Pacts: 'Promises sworn in rituals, checked against your real transactions.',
  Artifacts: 'Relics found by keeping up good habits.',
  Badges: 'Marks earned for streaks and restraint.',
  'Haunting Report': 'A shareable card with aggregate values only.',
  Dialogue: 'Everything it said to you, and its private diary.',
};

export function GrimoireView({ state, d, today, onNav }: ViewProps & { onNav?: (v: string) => void }) {
  const [tab, setTab] = useState<GTab>('Mutations');
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const g = state.grimoire;
  const found = MUTATION_REGISTRY.filter((def) => d.mutations.some((x) => x.id === def.id)).length;
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const n = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : null;
    if (n === null) return;
    e.preventDefault();
    const j = (n + TABS.length) % TABS.length;
    setTab(TABS[j]);
    tabRefs.current[j]?.focus();
  };
  const idOf = (t: GTab) => `gt-${t.replace(/\s+/g, '-').toLowerCase()}`;
  const ritualBtn = onNav && (
    <button type="button" className="btn" onClick={() => onNav('ritual')}>
      Begin a ritual
    </button>
  );
  return (
    <div className="grimoire">
      <h2>Grimoire</h2>
      <p className="small">
        The cursed encyclopedia of {state.pet.name}: {found} of {MUTATION_REGISTRY.length} mutations discovered, {g.artifacts.length} of {ARTIFACTS.length} artifacts and {g.badges.length} of {BADGES.length} badges collected.
      </p>
      <div className="book web-host">
        <CornerWeb corner="br" size={56} />
        <div className="tabs bookmarks" role="tablist" aria-label="Grimoire chapters">
          {TABS.map((t, i) => (
            <button
              key={t}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              id={idOf(t)}
              type="button"
              role="tab"
              aria-selected={tab === t}
              aria-controls="grimoire-page"
              tabIndex={tab === t ? 0 : -1}
              className={`tab ${tab === t ? 'on' : ''}`}
              onClick={() => setTab(t)}
              onKeyDown={(e) => onKey(e, i)}
            >
              {t}
            </button>
          ))}
        </div>
        <div role="tabpanel" id="grimoire-page" aria-labelledby={idOf(tab)} className="page" key={tab}>
          <p className="page-intro">{TAB_INTRO[tab]}</p>
          {tab === 'Mutations' && (
            <ul className="entries">
              {MUTATION_REGISTRY.map((def) => {
                const m = d.mutations.find((x) => x.id === def.id);
                return (
                  <li key={def.id} className={`entry ${m ? 'found' : 'unknown'} ${def.benign ? 'benign' : ''}`}>
                    <span className="entry-seal" aria-hidden>
                      <Icon name={m ? (def.benign ? 'star' : 'eye') : 'lock'} size={18} />
                    </span>
                    <div>
                      <p className="entry-name">{m ? titleOf(m) : def.name.toUpperCase()}</p>
                      <p className="entry-status">{m ? `Discovered on the ${def.bodyPart}` : `Undiscovered. Grows on the ${def.bodyPart}`}</p>
                      <p className="small">{m ? m.evidence.summary : `Not present. ${def.rule}`}</p>
                      {m && severityPips(m.severity)}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {tab === 'Evidence' && (
            <ol className="journal">
              {buildIncidentReport({ analysis: d.ctx, stage: state.pet.stage, mutations: d.mutations }).map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ol>
          )}
          {tab === 'Transactions' &&
            (d.ctx.txs.length === 0 ? (
              <Empty
                icon="ledger"
                title="No transactions this period"
                actions={
                  onNav && (
                    <button type="button" className="btn" onClick={() => onNav('ledger')}>
                      Open the Ledger
                    </button>
                  )
                }
              >
                Import a CSV or add an expense and they are recorded here.
              </Empty>
            ) : (
              <div className="table-wrap">
                <table className="tx">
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
                    {[...d.ctx.txs].reverse().map((t) => (
                      <tr key={t.id}>
                        <td className="num">{t.date}</td>
                        <td>{t.description}</td>
                        <td>{catName(state, t.category)}</td>
                        <td className={`amt num ${t.amountCents > 0 ? 'good' : ''}`}>{formatMoney(t.amountCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          {tab === 'Evolution' &&
            (g.evolutions.length === 0 ? (
              <Empty icon="egg" title="No evolutions recorded yet">
                Current stage: {state.pet.stage}. When spending pushes it into a new stage, the date is written here.
              </Empty>
            ) : (
              <ol className="timeline">
                {g.evolutions.map((e, i) => (
                  <li key={i} className={`tl-${e.to}`}>
                    <span className="tl-date num">{e.date}</span>
                    <span className="tl-text">
                      <strong className={`stage-word-${e.from}`}>{e.from}</strong> to <strong className={`stage-word-${e.to}`}>{e.to}</strong>
                      {e.mutationIds.length ? <span className="small"> ({e.mutationIds.join(', ')})</span> : null}
                    </span>
                  </li>
                ))}
              </ol>
            ))}
          {tab === 'Rituals' &&
            (state.ritualsCompleted === 0 ? (
              <Empty icon="ritual" title="No rituals performed" actions={ritualBtn}>
                Rituals change only the creature's mood and trust. They never change your transactions.
              </Empty>
            ) : (
              <div className="ritual-count">
                <p className="big-money num">{state.ritualsCompleted}</p>
                <p>{state.ritualsCompleted} rituals completed. Rituals change only the creature's mood and trust. They never change your transactions.</p>
              </div>
            ))}
          {tab === 'Pacts' &&
            (state.pacts.length === 0 ? (
              <Empty icon="shield" title="No pacts sworn" actions={ritualBtn}>
                Complete a ritual to swear one. Each pact is then checked against your real transactions.
              </Empty>
            ) : (
              <ul className="list real-box pacts">
                <li className="tag real-tag">REAL RECOVERY, measured from your transactions</li>
                {state.pacts.map((p, i) => {
                  const pr = pactProgress(p, state.transactions, state.config);
                  return (
                    <li key={i} className="pact">
                      <strong>{p.label}</strong> <span className="small">(sworn {p.sworn})</span>: {pr.purchasesSince} matching purchases, <span className="num">{formatMoney(-pr.spentSinceCents)}</span> since. {p.description}
                    </li>
                  );
                })}
                <li>Pacts kept so far: {pactsKept(state.pacts, state.transactions, today, state.config)}</li>
              </ul>
            ))}
          {tab === 'Artifacts' && (
            <>
              {g.artifacts.length === 0 && <p className="small">No artifacts yet. Each locked slot says how to earn it.</p>}
              <ul className="relics">
                {ARTIFACTS.map((a) => {
                  const got = g.artifacts.find((x) => x.id === a.id);
                  return (
                    <li key={a.id} className={`relic ${got ? 'good got' : 'dim'}`}>
                      <span className="relic-medal" aria-hidden>
                        <Icon name={got ? 'star' : 'lock'} size={22} />
                      </span>
                      <span>
                        {got ? `${a.name} (found ${got.date})` : `??? ${a.name}`}: {a.description}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {tab === 'Badges' && (
            <div>
              <p>
                Visit streak: {g.visits.streak} day{g.visits.streak === 1 ? '' : 's'} (best {g.visits.best}). Days without delivery: {noDeliveryStreak(state.transactions, state.config, d.asOf)}. Feedings: {state.minigame.plays}.
              </p>
              {g.badges.length === 0 && <p className="small">No badges yet. Each locked slot says how to earn it.</p>}
              <ul className="relics">
                {BADGES.map((b) => {
                  const got = g.badges.find((x) => x.id === b.id);
                  return (
                    <li key={b.id} className={`relic badge ${got ? 'good got' : 'dim'}`}>
                      <span className="relic-medal" aria-hidden>
                        <Icon name={got ? 'shield' : 'lock'} size={22} />
                      </span>
                      <span>
                        {got ? `${b.name} (earned ${got.date})` : `??? ${b.name}`}: {b.description}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {tab === 'Haunting Report' && <HauntingCard report={buildHauntingReport(d.ctx, d.mutations, state.pet.stage, state.pet.name, g.visits.streak)} />}
          {tab === 'Dialogue' && (
            <div className="diary">
              <h3>What it said</h3>
              {state.dialogueLog.length === 0 ? (
                <Empty icon="talk" title="Silence so far.">
                  Ask it to talk from Interact, or wait. It speaks up on its own.
                </Empty>
              ) : (
                <ol className="journal said">
                  {[...state.dialogueLog].reverse().map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                </ol>
              )}
              <h3>Diary</h3>
              {g.diary.length === 0 ? (
                <p className="small">Empty. It writes here when it finds trinkets or seals pacts.</p>
              ) : (
                <ul className="list journal">
                  {[...g.diary].reverse().map((e, i) => (
                    <li key={i}>
                      <span className="num small">{e.date}</span> {e.text}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Ledger filters. Display only: each slip's kind comes from `slipKind` (the same one the receipt slips use). */
export type LedgerFilter = 'all' | 'out' | 'in' | 'transfer';
const FILTER_LABEL: Record<LedgerFilter, string> = { all: 'All', out: 'Expenses', in: 'Money in', transfer: 'Transfers' };
const FILTER_HINT: Record<LedgerFilter, string> = { all: 'Every transaction', out: 'Purchases only', in: 'Income and refunds', transfer: 'Transfers between your own accounts' };
export function matchesFilter(t: Transaction, f: LedgerFilter): boolean {
  if (f === 'all') return true;
  const k = slipKind(t);
  if (f === 'out') return k === 'purchase';
  if (f === 'in') return k === 'income' || k === 'refund';
  return k === 'transfer';
}

export function LedgerView({ state, d, onSetCategory, onSetLocation, onDelete, onConfig, onImport, onNav, csvOpen }: ViewProps & { onSetCategory: (id: string, cat: string) => void; onSetLocation?: (id: string, text: string) => void; onDelete: (id: string) => void; onConfig: (c: GameState['config']) => void; onImport: (txs: Transaction[], note: string) => void; onNav?: (v: string) => void; csvOpen?: boolean }) {
  const [limit, setLimit] = useState(40);
  /** The one slip whose location editor is open. */
  const [placing, setPlacing] = useState<string | null>(null);
  const book = usePlaceBook(placing !== null);
  const placeBtn = useRef<Map<string, HTMLButtonElement>>(new Map());
  const closePlacing = (id: string) => {
    setPlacing(null);
    requestAnimationFrame(() => placeBtn.current.get(id)?.focus());
  };
  const [filter, setFilter] = useState<LedgerFilter>('all');
  const [drawer, setDrawer] = useState(!!csvOpen || state.transactions.length === 0);
  const drawerRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (csvOpen) drawerRef.current?.querySelector('summary')?.focus();
  }, [csvOpen]);
  const [newCat, setNewCat] = useState('');
  const [essential, setEssential] = useState(false);
  const [catMsg, setCatMsg] = useState('');
  const newestFirst = [...state.transactions].reverse();
  const filtered = filter === 'all' ? newestFirst : newestFirst.filter((t) => matchesFilter(t, filter));
  const rows = filtered.slice(0, limit);
  const counts: Record<LedgerFilter, number> = { all: newestFirst.length, out: 0, in: 0, transfer: 0 };
  for (const t of newestFirst) for (const f of ['out', 'in', 'transfer'] as const) if (matchesFilter(t, f)) counts[f]++;
  const filters = (['all', 'out', 'in', 'transfer'] as const).filter((f) => f !== 'transfer' || counts.transfer > 0);
  const pickFilter = (f: LedgerFilter) => {
    setFilter(f);
    setLimit(40);
  };
  const addCat = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newCat.trim();
    if (!name) return setCatMsg('Type a name first, for example Board games.');
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (!/[a-z0-9]/.test(id)) return setCatMsg('Use at least one letter or number in the name.');
    const exists = state.config.categories.some((c) => c.id === id);
    onConfig(upsertCategory(state.config, { id, name, essential, keywords: [id] }));
    setCatMsg(exists ? `Updated ${name}.` : `Added ${name}. You can now choose it on any transaction above.`);
    setNewCat('');
  };
  const evidence = evidenceIndex(d.mutations);
  const overIds = overLimitIds(d.ctx.txs, d.ctx.health.overBudgetCategories);
  const cited = rows.filter((t) => evidence.has(t.id)).length;
  return (
    <div className="ledger">
      <div className="ledger-head web-host">
        <CornerWeb corner="tr" size={52} />
        <h2>Ledger and categories</h2>
        <p className="small">Every receipt the creature has seen. Change a category and it re-reads your spending.</p>
      </div>
      <details ref={drawerRef} className="csv-drawer" open={drawer} onToggle={(e) => setDrawer((e.currentTarget as HTMLDetailsElement).open)}>
        <summary>
          <span className="csv-drawer-icon" aria-hidden>
            <Icon name="upload" size={18} />
          </span>
          <span className="csv-drawer-k">Use your own CSV</span>
          <span className="csv-drawer-hint">Upload a bank export. It is read in this browser only.</span>
        </summary>
        <div className="csv-drawer-body">
          <DataImporter existing={state.transactions} config={state.config} onImport={onImport} showDemo={false} />
        </div>
      </details>
      {state.transactions.length === 0 ? (
        <Empty
          icon="ledger"
          title="No transactions yet."
          actions={
            onNav && (
              <button type="button" className="btn" onClick={() => onNav('add')}>
                Add expense
              </button>
            )
          }
        >
          The ledger is empty, so the creature has nothing to react to. Add one by hand, or drop a bank CSV in Use your own CSV above.
        </Empty>
      ) : (
        <>
          <div className="ledger-tools">
            <div className="ledger-filter" role="group" aria-label="Show transactions">
              {filters.map((f) => (
                <button key={f} type="button" className={`lf-btn lf-${f}`} aria-pressed={filter === f} title={FILTER_HINT[f]} onClick={() => pickFilter(f)}>
                  {FILTER_LABEL[f]}
                  <span className="lf-n num">{counts[f]}</span>
                </button>
              ))}
            </div>
            {cited > 0 && (
              <p className="ledger-cited" title="Receipts on this page that a mutation cites as evidence">
                <strong className="num">{cited}</strong> stamped evidence
              </p>
            )}
          </div>
          {rows.length === 0 && <p className="small ledger-none">No {FILTER_LABEL[filter].toLowerCase()} in the ledger.</p>}
          <ol className="slips ledger-slips" aria-label={filter === 'all' ? 'All transactions, newest first' : `${FILTER_LABEL[filter]}, newest first`}>
            {rows.map((t) => (
              <ReceiptSlip
                key={t.id}
                t={t}
                category={catName(state, t.category)}
                evidence={evidence.get(t.id)}
                overLimit={overIds.has(t.id)}
                categoryControl={
                  <select className="slip-select" aria-label={`Category for ${t.description}`} value={t.category} onChange={(e) => onSetCategory(t.id, e.target.value)}>
                    {state.config.categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                }
                place={t.location}
                actions={
                  <>
                    {onSetLocation && (
                      <button
                        type="button"
                        ref={(el) => void (el ? placeBtn.current.set(t.id, el) : placeBtn.current.delete(t.id))}
                        className="btn tiny alt loc-btn"
                        aria-label={`${t.location ? 'Edit' : 'Set'} location for ${t.description}`}
                        aria-expanded={placing === t.id}
                        onClick={() => setPlacing(placing === t.id ? null : t.id)}
                      >
                        {t.location ? 'Edit location' : 'Set location'}
                      </button>
                    )}
                    <button type="button" className="btn tiny alt" aria-label={`Delete ${t.description}`} onClick={() => onDelete(t.id)}>
                      Remove
                    </button>
                  </>
                }
                below={
                  placing === t.id &&
                  onSetLocation && (
                    <LocationEditor
                      description={t.description}
                      value={t.location ?? ''}
                      book={book}
                      onCancel={() => closePlacing(t.id)}
                      onSave={(text) => {
                        onSetLocation(t.id, text);
                        closePlacing(t.id);
                      }}
                    />
                  )
                }
              />
            ))}
          </ol>
          <p className="small" aria-live="polite">
            Showing {rows.length} of {filtered.length}
            {filter === 'all' ? '' : ` ${FILTER_LABEL[filter].toLowerCase()} (${state.transactions.length} in total)`}, newest first. Remove deletes it from this browser only.
          </p>
        </>
      )}
      {filtered.length > limit && (
        <button type="button" className="btn alt" onClick={() => setLimit(limit + 60)}>
          Show more
        </button>
      )}
      <section className="ledger-sec" aria-labelledby="lg-cats">
        <h3 id="lg-cats">Categories</h3>
        <p className="help">Essential categories never count against your budget.</p>
        <ul className="cat-toggles">
          {state.config.categories.map((c) => (
            <li key={c.id} className={c.essential ? 'on' : ''}>
              <label className="check">
                <input type="checkbox" checked={c.essential} onChange={(e) => onConfig(upsertCategory(state.config, { ...c, essential: e.target.checked }))} /> {c.name} is essential
              </label>
            </li>
          ))}
        </ul>
        <form className="form cat-form" onSubmit={addCat}>
          <label>
            New category
            <input value={newCat} onChange={(e) => (setNewCat(e.target.value), setCatMsg(''))} placeholder="Board games" />
          </label>
          <label className="check">
            <input type="checkbox" checked={essential} onChange={(e) => setEssential(e.target.checked)} /> Essential
          </label>
          <button type="submit" className="btn">
            Add category
          </button>
          {catMsg && <p className="note">{catMsg}</p>}
        </form>
      </section>
    </div>
  );
}

/** Shown before Delete all runs. Delete all is global, so the stale-tab consequence is stated outright. */
export const DELETE_ALL_WARNING = 'This will delete all Debt Goblin data across every open tab, including transactions and changes saved since this tab last synced. This cannot be undone.';

/** Settings copy when the browser has no speech synthesis at all, and when it has the API but no voices listed yet. */
export const SPEECH_UNSUPPORTED = 'This browser does not support speech synthesis, so the goblin stays silent. Text bubbles still work.';
export const SPEECH_LOADING = 'Your browser has not listed any voices yet. It may still be loading them, so its default voice is used until they appear.';

export interface SettingsViewProps {
  onSettings: (p: Partial<GameState['settings']>) => void;
  onPersonality: (p: PersonalityId) => void;
  onTestVoice: () => void;
  onNav: (v: string) => void;
  saveFailed: boolean;
  onBudget: (b: GameState['budget']) => void;
  onReset: () => void;
  onDeleteAll: () => Promise<string | null>;
  onExport: () => void;
  onReport: () => void;
  hasReport: boolean;
}

function Toggle({ id, checked, onChange, label, help, tip, disabled }: { id: string; checked: boolean; onChange: (v: boolean) => void; label: string; help: string; tip?: string; disabled?: boolean }) {
  return (
    <div className={`setting ${disabled ? 'is-disabled' : ''}`}>
      <label className="check toggle" title={tip}>
        <input type="checkbox" checked={checked} disabled={disabled} aria-describedby={`${id}-help`} onChange={(e) => onChange(e.target.checked)} />
        <span>{label}</span>
      </label>
      <p id={`${id}-help`} className="help">
        {help}
      </p>
    </div>
  );
}

function Group({ id, icon, title, intro, children, danger }: { id: string; icon: IconName; title: string; intro: string; children: React.ReactNode; danger?: boolean }) {
  return (
    <section className={`sgroup web-host ${danger ? 'danger-zone' : ''}`} aria-labelledby={`sg-${id}`}>
      <CornerWeb corner="tr" size={44} />
      <h3 id={`sg-${id}`} className="sgroup-title">
        <Icon name={icon} size={16} />
        {title}
      </h3>
      <p className="sgroup-intro">{intro}</p>
      {children}
    </section>
  );
}

export function SettingsView({ state, onSettings, onPersonality, onTestVoice, onNav, saveFailed, onBudget, onReset, onDeleteAll, onExport, onReport, hasReport }: ViewProps & SettingsViewProps) {
  const st = state.settings;
  const [confirm, setConfirm] = useState<'' | 'reset' | 'delete'>('');
  const [deleteMsg, setDeleteMsg] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [savedAt, setSavedAt] = useState(0);
  // Read the voices on the first render too, so a saved voice is selected at once instead of after an effect.
  const [voices, setVoices] = useState<VoiceInfo[]>(() => listVoices());
  const speechOk = canSpeak();
  const opener = useRef<HTMLElement | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const deletingRef = useRef(false);
  deletingRef.current = deleting;

  useEffect(() => onVoicesChanged(setVoices), []);
  useEffect(() => {
    if (!savedAt) return;
    const t = setTimeout(() => setSavedAt(0), 2500);
    return () => clearTimeout(t);
  }, [savedAt]);
  // The confirm dialog takes focus on Cancel (the safe choice), traps Tab, closes on Escape and gives focus back to its opener.
  useFocusTrap(!!confirm, dialogRef, cancelRef, () => opener.current, () => {
    if (!deletingRef.current) setConfirm('');
  });

  const change = (p: Partial<GameState['settings']>) => {
    onSettings(p);
    setSavedAt(Date.now());
  };
  const open = (kind: 'reset' | 'delete', e: React.MouseEvent<HTMLElement>) => {
    opener.current = e.currentTarget;
    if (kind === 'delete') setDeleteMsg(null);
    setConfirm(kind);
  };
  const auto = pickVoice(voices, state.pet.personality);
  const chosen = st.voiceURI && voices.some((v) => v.uri === st.voiceURI) ? st.voiceURI : '';
  const fx = st.effects ?? 'full';

  return (
    <div className="settings">
      <div className="settings-head">
        <h2>Settings</h2>
        <p className={`save-state ${saveFailed ? 'bad' : savedAt ? 'on' : ''}`} role="status">
          {saveFailed ? 'Not saved: browser storage is full or blocked. Export your data.' : savedAt ? 'Saved in this browser.' : 'Changes save automatically in this browser.'}
        </p>
      </div>

      <Group id="creature" icon="interact" title="Creature" intro="Who it is and how hard it haunts you.">
        <div className="setting">
          <label>
            Personality
            <select value={state.pet.personality} aria-describedby="set-persona-help" onChange={(e) => (onPersonality(e.target.value as PersonalityId), setSavedAt(Date.now()))}>
              {PERSONALITY_IDS.map((id) => (
                <option key={id} value={id}>
                  {PERSONALITIES[id].name}
                </option>
              ))}
            </select>
          </label>
          <p id="set-persona-help" className="help">
            Changes how it talks and sounds. Mood, mutations and numbers stay the same.
          </p>
        </div>
        <div className="setting">
          <label title="Controls scares, fake error pop-ups, screen shake and the lunge">
            Horror intensity
            <select value={st.horror} aria-describedby="set-horror-help" onChange={(e) => change({ horror: Number(e.target.value) as HorrorIntensity })}>
              <option value={0}>0 Off: no events, no scares</option>
              <option value={1}>1 Gentle</option>
              <option value={2}>2 Spooky</option>
              <option value={3}>3 Maximum</option>
            </select>
          </label>
          <p id="set-horror-help" className="help">
            0 turns off every scare, including the lunge. Higher means more fictional events.
          </p>
        </div>
        <Toggle id="set-chatter" checked={st.chatter !== false} onChange={(v) => change({ chatter: v })} label="Creature talks on its own" help="A comment about every 24 seconds. Off keeps it quiet until you interact." />
        {hasReport && (
          <button type="button" className="btn alt" onClick={onReport}>
            Show incident report
          </button>
        )}
      </Group>

      <Group id="audio" icon="soundOn" title="Audio" intro="Effects are made in your browser. Speech uses its built-in voices.">
        <Toggle id="set-mute" checked={st.muted} onChange={(v) => change({ muted: v })} label="Mute all sound" help="Silences effects, hum and speech. Same as the console Sound button." />
        <Toggle id="set-sfx" checked={st.sfx !== false} onChange={(v) => change({ sfx: v })} label="Sound effects and ambient hum" help="Beeps, chimes, creaks and the low drone." />
        <Toggle
          id="set-voice"
          checked={st.voice && speechOk}
          disabled={!speechOk}
          onChange={(v) => change({ voice: v })}
          label="Creature speaks aloud (browser speech synthesis)"
          help={speechOk ? 'A voice installed in your browser or system reads the lines. Not a custom or AI voice. This app sends no audio anywhere.' : SPEECH_UNSUPPORTED}
        />
        <div className={`setting ${speechOk ? '' : 'is-disabled'}`}>
          <label>
            Voice
            <select value={speechOk ? chosen : ''} disabled={!speechOk} aria-describedby="set-voicepick-help" onChange={(e) => change({ voiceURI: e.target.value || undefined })}>
              <option value="">Automatic{auto ? `: ${auto.name}` : ''}</option>
              {voices.map((v) => (
                <option key={v.uri} value={v.uri}>
                  {v.name} ({v.lang || 'unknown language'}){v.local ? '' : ', online'}
                </option>
              ))}
            </select>
          </label>
          <p id="set-voicepick-help" className="help">
            {!speechOk
              ? 'No voices to choose from in this browser.'
              : voices.length === 0
                ? SPEECH_LOADING
                : 'Automatic picks an English voice, one per personality when it can. Online voices may be processed by your browser vendor.'}
          </p>
        </div>
        <button
          type="button"
          className="btn alt"
          disabled={!speechOk || !st.voice || st.muted}
          aria-describedby={speechOk ? undefined : 'set-voice-help'}
          onClick={onTestVoice}
          title={!speechOk ? 'Speech synthesis is not supported in this browser' : !st.voice ? 'Turn on speech first' : st.muted ? 'Sound is muted' : 'Hear a short sample line'}
        >
          Test voice
        </button>
      </Group>

      <Group id="access" icon="inspect" title="Accessibility" intro="Motion, effects and readability.">
        <Toggle id="set-motion" checked={st.reducedMotion} onChange={(v) => change({ reducedMotion: v })} label="Reduced motion (no walking, glitching or shaking)" help="No walking or shaking, and the lunge becomes a still card. Starts from your system setting." />
        <div className="setting">
          <label>
            Visual effects
            <select value={fx} aria-describedby="set-fx-help" onChange={(e) => change({ effects: e.target.value === 'calm' ? 'calm' : 'full' })}>
              <option value="full">Full: scanlines, CRT flicker and glitches</option>
              <option value="calm">Calm: no scanlines, flicker or glitch</option>
            </select>
          </label>
          <p id="set-fx-help" className="help">
            Calm removes scanlines and glitches and shows the lunge as a still card.
          </p>
        </div>
        <Toggle id="set-text" checked={!!st.largeText} onChange={(v) => change({ largeText: v })} label="Larger text" help="Body text and numbers about 15% larger." />
        <p className="help">Nothing flashes faster than once per second.</p>
      </Group>

      <Group id="finance" icon="ledger" title="Financial" intro="The numbers the creature reacts to.">
        <BudgetEditor state={state} headingLevel={4} onChange={(b) => (onBudget(b), setSavedAt(Date.now()))} />
        <div className="setting">
          <button type="button" className="btn alt" onClick={() => onNav('ledger')}>
            Manage categories in the Ledger
          </button>
          <p className="help">Essentials, new categories and recategorizing.</p>
        </div>
      </Group>

      <Group id="data" icon="settings" title="Data and privacy" intro="Everything stays in this browser unless you export it.">
        <div className="row">
          <button type="button" className="btn alt" onClick={() => onNav('ledger')} title="Opens the Ledger, where you can choose a CSV file or paste CSV text">
            Import a CSV in the Ledger
          </button>
          <button type="button" className="btn alt" onClick={onExport}>
            Export my data (JSON)
          </button>
        </div>
        <details className="more privacy-more">
          <summary>Where your data goes</summary>
          <ul className="list privacy">
            <li>{PRIVACY_LEDGER}</li>
            <li>{PRIVACY_FILES}</li>
            <li>{PRIVACY_LOCATION}</li>
            <li>{PRIVACY_MODEL}</li>
            <li>{PRIVACY_SPEECH}</li>
            <li>{PRIVACY_PERMISSIONS}</li>
          </ul>
        </details>
        <p className="help">
          <strong>Not financial advice.</strong> A game with fictional scares. Check real balances with your bank.
        </p>
      </Group>

      <Group id="danger" icon="ritual" title="Danger zone" intro="These cannot be undone. Each asks you to confirm first." danger>
        <div className="row">
          <button type="button" className="btn alt" onClick={(e) => open('reset', e)}>
            Reset creature
          </button>
          <button type="button" className="btn danger" onClick={(e) => open('delete', e)}>
            Delete all data
          </button>
        </div>
        <p className="help">Reset keeps your transactions. Delete all removes everything this app saved, in every tab.</p>
        {deleteMsg && (
          <p className="card" role="alert">
            {deleteMsg}
          </p>
        )}
      </Group>

      {confirm && (
        <div className="modal-backdrop" onClick={() => !deleting && setConfirm('')}>
          <div
            className="card modal"
            ref={dialogRef}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            aria-describedby="confirm-text"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="confirm-title" className="modal-title">{confirm === 'reset' ? 'Reset the creature?' : 'Delete everything?'}</h3>
            <p id="confirm-text">{confirm === 'reset' ? 'Reset the creature, grimoire and pacts? Your transactions are kept.' : DELETE_ALL_WARNING}</p>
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
              <button ref={cancelRef} type="button" className="btn" onClick={() => setConfirm('')}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export type { EventKind };
