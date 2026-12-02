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
import { canSpeak, onVoicesChanged, pickVoice } from '../interaction';
import type { VoiceInfo } from '../interaction';
import { Icon } from './Icons';
import type { IconName } from './Icons';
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

function Toggle({ id, checked, onChange, label, help, tip }: { id: string; checked: boolean; onChange: (v: boolean) => void; label: string; help: string; tip?: string }) {
  return (
    <div className="setting">
      <label className="check toggle" title={tip}>
        <input type="checkbox" checked={checked} aria-describedby={`${id}-help`} onChange={(e) => onChange(e.target.checked)} />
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
    <section className={`sgroup ${danger ? 'danger-zone' : ''}`} aria-labelledby={`sg-${id}`}>
      <h4 id={`sg-${id}`} className="sgroup-title">
        <Icon name={icon} size={16} />
        {title}
      </h4>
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
  const [voices, setVoices] = useState<VoiceInfo[]>([]);
  const speechOk = canSpeak();
  const opener = useRef<HTMLElement | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => onVoicesChanged(setVoices), []);
  useEffect(() => {
    if (!savedAt) return;
    const t = setTimeout(() => setSavedAt(0), 2500);
    return () => clearTimeout(t);
  }, [savedAt]);
  // The confirm dialog takes focus on Cancel (the safe choice) and gives it back to the button that opened it.
  useEffect(() => {
    if (!confirm) return;
    cancelRef.current?.focus({ preventScroll: true });
    return () => {
      const o = opener.current;
      if (o && o.isConnected) o.focus({ preventScroll: true });
    };
  }, [confirm]);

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
        <h3>Settings</h3>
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
            Changes how it talks, its speech bubble and its voice settings. Mood, mutations and your numbers stay exactly the same.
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
            0 turns off every scare, including the possession lunge. Higher levels allow more frequent fictional events and screen shake.
          </p>
        </div>
        <Toggle id="set-chatter" checked={st.chatter !== false} onChange={(v) => change({ chatter: v })} label="Creature talks on its own" help="About every 24 seconds it comments on your spending. Off keeps it quiet until you interact. Scares still follow Horror intensity." />
        {hasReport && (
          <button type="button" className="btn alt" onClick={onReport}>
            Show incident report
          </button>
        )}
      </Group>

      <Group id="audio" icon="soundOn" title="Audio" intro="Sound effects are made in your browser. Speech uses your browser's built-in voices.">
        <Toggle id="set-mute" checked={st.muted} onChange={(v) => change({ muted: v })} label="Mute all sound" help="Silences everything: effects, ambient hum and speech. Same as the Sound button on the console." />
        <Toggle id="set-sfx" checked={st.sfx !== false} onChange={(v) => change({ sfx: v })} label="Sound effects and ambient hum" help="Beeps, chimes, creaks and the low drone. Speech is controlled separately below." />
        <Toggle
          id="set-voice"
          checked={st.voice}
          onChange={(v) => change({ voice: v })}
          label="Creature speaks aloud (browser speech synthesis)"
          help={speechOk ? 'Lines are read by a voice installed in your browser or operating system. It is not a custom or AI voice, and no audio is sent anywhere by this app.' : 'This browser has no speech synthesis, so the creature cannot speak aloud here. Its lines still appear in the speech bubble.'}
        />
        {speechOk && voices.length > 0 && (
          <div className="setting">
            <label>
              Voice
              <select value={chosen} aria-describedby="set-voicepick-help" onChange={(e) => change({ voiceURI: e.target.value || undefined })}>
                <option value="">Automatic{auto ? `: ${auto.name}` : ''}</option>
                {voices.map((v) => (
                  <option key={v.uri} value={v.uri}>
                    {v.name} ({v.lang || 'unknown language'}){v.local ? '' : ', online'}
                  </option>
                ))}
              </select>
            </label>
            <p id="set-voicepick-help" className="help">
              Automatic picks an English voice on this device, a different one per personality when several exist. Voices marked online may be processed by your browser vendor.
            </p>
          </div>
        )}
        {speechOk && voices.length === 0 && <p className="help">Your browser has not listed any voices yet, so its default voice is used.</p>}
        {speechOk && (
          <button type="button" className="btn alt" disabled={!st.voice || st.muted} onClick={onTestVoice} title={!st.voice ? 'Turn on speech first' : st.muted ? 'Sound is muted' : 'Hear a short sample line'}>
            Test voice
          </button>
        )}
      </Group>

      <Group id="access" icon="inspect" title="Accessibility" intro="Motion, effects and readability.">
        <Toggle id="set-motion" checked={st.reducedMotion} onChange={(v) => change({ reducedMotion: v })} label="Reduced motion (no walking, glitching or shaking)" help="The creature stays still, scares never shake the screen, and the lunge becomes a still card. Your system setting is used when you first open the app." />
        <div className="setting">
          <label>
            Visual effects
            <select value={fx} aria-describedby="set-fx-help" onChange={(e) => change({ effects: e.target.value === 'calm' ? 'calm' : 'full' })}>
              <option value="full">Full: scanlines, CRT flicker and glitches</option>
              <option value="calm">Calm: no scanlines, flicker or glitch</option>
            </select>
          </label>
          <p id="set-fx-help" className="help">
            Calm keeps the creature animated but removes screen texture and glitching, and shows the lunge as a still card.
          </p>
        </div>
        <Toggle id="set-text" checked={!!st.largeText} onChange={(v) => change({ largeText: v })} label="Larger text" help="Makes body text, numbers and settings about 15% larger." />
        <p className="help">Nothing on screen flashes faster than once per second at any setting.</p>
      </Group>

      <Group id="finance" icon="ledger" title="Financial" intro="The numbers the creature reacts to. Changes apply immediately.">
        <BudgetEditor state={state} onChange={(b) => (onBudget(b), setSavedAt(Date.now()))} />
        <div className="setting">
          <button type="button" className="btn alt" onClick={() => onNav('ledger')}>
            Manage categories in the Ledger
          </button>
          <p className="help">Mark categories essential (never roasted), add new ones and recategorize transactions.</p>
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
        <p className="help">Reset creature clears the creature, grimoire and pacts but keeps your transactions. Delete all data removes everything this app saved, in every tab.</p>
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
            role="alertdialog"
            aria-label="Confirm"
            aria-describedby="confirm-text"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && !deleting) setConfirm('');
            }}
          >
            <h4 className="modal-title">{confirm === 'reset' ? 'Reset the creature?' : 'Delete everything?'}</h4>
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
