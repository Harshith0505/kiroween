import { useEffect, useMemo, useRef, useState } from 'react';
import { PERSONALITIES } from '../dialogue';
import { PERSONALITY_IDS, stageFor } from '../pet';
import type { PersonalityId } from '../pet';
import { demoTransactions, mergeImport } from '../finance';
import { VESSELS } from '../render';
import type { VesselId } from '../render';
import { playSfx, setMuted } from '../interaction';
import { formatMoney } from '../util';
import { EggCanvas, PetCanvas } from './PetCanvas';
import { AddExpenseForm, BudgetEditor, DataImporter } from './forms';
import { Icon } from './Icons';
import type { IconName } from './Icons';
import { HATCH_LINES, LINES } from './lines';
import { STAGE_LABEL } from './Vitals';
import { addTransaction, derive } from './state';
import type { GameState } from './state';

type Step = 'name' | 'vessel' | 'data' | 'budget' | 'hatch';
const STEPS: Step[] = ['name', 'vessel', 'data', 'budget', 'hatch'];
const TITLES: Record<Step, string> = { name: 'Name the specimen', vessel: 'Choose a vessel', data: 'Feed it your ledger', budget: 'Set the wards', hatch: 'The hatching' };
/** Short labels for the progress rail. Never "Next", so the Next button stays the only element with that text. */
const RAIL: Record<Step, { label: string; icon: IconName }> = {
  name: { label: 'Name', icon: 'interact' },
  vessel: { label: 'Vessel', icon: 'egg' },
  data: { label: 'Ledger', icon: 'ledger' },
  budget: { label: 'Wards', icon: 'shield' },
  hatch: { label: 'Hatch', icon: 'star' },
};
const INTROS: Record<Step, string> = {
  name: 'Debt Goblin is a pixel pet that lives inside your spending. It grows strange mutations from real transactions, shows you the receipts behind each one, and calms down when you pledge to do better.',
  vessel: 'Pick the egg it hatches from. This only changes its colours, never how it reads your money.',
  data: 'The creature reacts to transactions. Use the fictional demo, import a CSV export from your bank, or type a few in by hand. You can skip this and add them later.',
  budget: 'Wards are your monthly limits. Only discretionary spending counts against them: rent, groceries, utilities and other essentials never do.',
  hatch: 'Everything is ready. Start the hatching to see what your ledger has grown.',
};
/** One line per personality on how it behaves. The quote under it is a real line it can say. */
const FLAVOUR: Record<PersonalityId, string> = {
  'sarcastic-accountant': 'Dry, precise, files every poke as a complaint.',
  'chaotic-goblin': 'Loud, gleeful and a little bitey.',
  'passive-aggressive-ghost': 'Soft-spoken, wounded, remembers everything.',
  'dramatic-victorian-demon': 'Theatrical doom in candlelit prose.',
  'corporate-lich': 'Undead middle management. Opens a ticket for everything.',
};

export function Onboarding({ state, setState, onFinish, today }: { state: GameState; setState: (f: (s: GameState) => GameState) => void; onFinish: () => void; today: string }) {
  const [step, setStep] = useState<Step>('name');
  const [dir, setDir] = useState<'fwd' | 'back'>('fwd');
  const [name, setName] = useState(state.pet.name === 'Gremlin' ? '' : state.pet.name);
  const [personality, setPersonality] = useState<PersonalityId>(state.pet.personality);
  const [note, setNote] = useState('');
  const [hatchLine, setHatchLine] = useState(0);
  const [hatching, setHatching] = useState(false);
  const headRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  const idx = STEPS.indexOf(step);
  const reduced = state.settings.reducedMotion;
  const trimmed = name.trim();
  const nameBad = trimmed.length > 0 && !/[\p{L}\p{N}]/u.test(trimmed);

  // Move focus to the step heading on every step change, so keyboard and screen reader users land on the new content.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headRef.current?.focus({ preventScroll: true });
  }, [step]);

  const go = (s: Step, d: 'fwd' | 'back') => {
    setDir(d);
    setStep(s);
  };
  const next = () => {
    if (step === 'name' && nameBad) return;
    playSfx('blip');
    if (step === 'name') setState((s) => ({ ...s, pet: { ...s.pet, name: trimmed || 'Gremlin', personality } }));
    go(STEPS[idx + 1], 'fwd');
  };
  const back = () => go(STEPS[idx - 1], 'back');
  /** One click for judges and curious visitors: fictional ledger, default wards, straight to the hatching. */
  const quickDemo = () => {
    playSfx('blip');
    setState((s) => ({
      ...s,
      pet: { ...s.pet, name: (nameBad ? '' : trimmed) || 'Gremlin', personality },
      transactions: mergeImport(s.transactions, demoTransactions()).merged,
    }));
    go('hatch', 'fwd');
  };

  useEffect(() => {
    if (!hatching) return;
    if (hatchLine >= HATCH_LINES.length - 1) return;
    const t = setTimeout(() => setHatchLine((n) => n + 1), reduced ? 400 : 1400);
    return () => clearTimeout(t);
  }, [hatching, hatchLine, reduced]);

  const startHatch = () => {
    setHatching(true);
    setHatchLine(0);
    playSfx('hatch');
  };

  const done = hatching && hatchLine >= HATCH_LINES.length - 1;

  return (
    <main id="main" className={`onboarding ${reduced ? 'still' : ''}`} aria-labelledby="ob-title">
      <div className="ob-card">
        <header className="ob-head">
          <h1 className="logo">DEBT GOBLIN</h1>
          <p className="tagline">Your spending habits have come back to haunt you.</p>
        </header>
        <ol className="ob-rail" aria-label="Summoning progress">
          {STEPS.map((s, i) => (
            <li key={s} className={i < idx ? 'done' : i === idx ? 'here' : ''} aria-current={i === idx ? 'step' : undefined}>
              <span className="ob-rail-dot" aria-hidden>
                <Icon name={i < idx ? 'check' : RAIL[s].icon} size={14} />
              </span>
              <span className="ob-rail-label">
                <span className="sr-only">{i < idx ? 'Done: ' : i === idx ? 'Current: ' : 'Later: '}</span>
                {RAIL[s].label}
              </span>
            </li>
          ))}
        </ol>
        <div className="ob-meter" aria-hidden>
          <span style={{ width: `${((idx + (done ? 1 : 0)) / (STEPS.length - 1)) * 100}%` }} />
        </div>
        <h2 id="ob-title" className="ob-step" tabIndex={-1} ref={headRef}>
          SUMMONING RITUAL {idx + 1}/{STEPS.length}: {TITLES[step].toUpperCase()}
        </h2>
        <p className="ob-intro">{done ? `${state.pet.name} is awake and watching your ledger. Say hello on the console.` : hatching ? 'Do not look away. The egg is listening to your ledger.' : INTROS[step]}</p>
        <div className={`ob-body ob-slide-${dir}`} key={step}>
          {step === 'name' && (
            <div className="ob-name">
              <ul className="ob-concept" aria-label="How it works">
                <li>
                  <Icon name="feed" size={20} />
                  <span>
                    <strong>It feeds on spending.</strong> Every purchase changes its mood and stage.
                  </span>
                </li>
                <li>
                  <Icon name="eye" size={20} />
                  <span>
                    <strong>Mutations come with receipts.</strong> Tap a body part to see the transactions behind it.
                  </span>
                </li>
                <li>
                  <Icon name="ritual" size={20} />
                  <span>
                    <strong>Rituals calm it.</strong> Pledge a real recovery action and it settles down.
                  </span>
                </li>
              </ul>
              <div className="demo-cta">
                <div>
                  <p className="demo-cta-k">No bank needed</p>
                  <p className="small">Hatches a creature fed with an invented ledger and skips the setup. Nothing is uploaded.</p>
                </div>
                <button type="button" className="btn" onClick={quickDemo}>
                  Quick demo: fictional data, no upload
                </button>
              </div>
              <p className="ob-or" aria-hidden>
                <span>or summon your own</span>
              </p>
              <div className="field">
                <label htmlFor="ob-name">Creature name</label>
                <input id="ob-name" value={name} maxLength={16} onChange={(e) => setName(e.target.value)} placeholder="Gremlin" autoFocus aria-describedby="ob-name-help" aria-invalid={nameBad || undefined} />
                <p id="ob-name-help" className={nameBad ? 'error' : 'help'} role={nameBad ? 'alert' : undefined}>
                  {nameBad ? 'Use at least one letter or number, for example Mortimer.' : `Up to 16 characters (${trimmed.length}/16). Leave it empty and it is called Gremlin.`}
                </p>
              </div>
              <fieldset className="personas">
                <legend>Personality</legend>
                <p className="help">How it talks to you. You can change it later in Settings.</p>
                <div className="persona-grid">
                  {PERSONALITY_IDS.map((p) => (
                    <label key={p} className={`persona-card voice-${p} ${personality === p ? 'on' : ''}`}>
                      <input type="radio" name="personality" checked={personality === p} onChange={() => setPersonality(p)} />
                      <span className="persona-name">{PERSONALITIES[p].name}</span>
                      <span className="persona-flavour">{FLAVOUR[p]}</span>
                      <q className="persona-quote">{LINES.POKE[p][0]}</q>
                    </label>
                  ))}
                </div>
              </fieldset>
              <p className="small">Fictional dread, real arithmetic. This is a game, not financial advice.</p>
            </div>
          )}
          {step === 'vessel' && (
            <div className="vessels" role="radiogroup" aria-label="Vessel">
              {VESSELS.map((v) => (
                <button key={v.id} type="button" role="radio" aria-checked={state.vessel === v.id} className={`vessel ${state.vessel === v.id ? 'on' : ''}`} onClick={() => setState((s) => ({ ...s, vessel: v.id as VesselId }))}>
                  <span className="vessel-egg">
                    <EggCanvas vessel={v.id} cracks={0} wobble={false} size={6} />
                  </span>
                  <strong>{v.name}</strong>
                  <span className="small">{v.blurb}</span>
                  <span className="vessel-pick" aria-hidden>
                    {state.vessel === v.id ? 'Chosen' : 'Choose'}
                  </span>
                </button>
              ))}
            </div>
          )}
          {step === 'data' && (
            <div className="ob-data">
              <div className={`cauldron ${state.transactions.length > 0 ? 'full' : ''}`}>
                <span className="cauldron-pot" aria-hidden>
                  <i />
                  <i />
                  <i />
                </span>
                <p>
                  <strong className="num">{state.transactions.length}</strong> transactions in the cauldron.
                </p>
              </div>
              <DataImporter existing={state.transactions} config={state.config} onImport={(merged) => setState((s) => ({ ...s, transactions: merged }))} />
              <details className="ob-manual">
                <summary>Add a transaction by hand</summary>
                <AddExpenseForm
                  state={state}
                  defaultDate={today}
                  submitLabel="Add to the cauldron"
                  onAdd={(tx) => {
                    setState((s) => addTransaction(s, tx, Date.now()).state);
                    setNote(`Added ${tx.description}.`);
                  }}
                />
              </details>
              {note && (
                <p className="note" role="status">
                  {note}
                </p>
              )}
              <section className="privacy-card" aria-labelledby="ob-privacy">
                <h3 id="ob-privacy">
                  <Icon name="lock" size={16} /> Where your data goes
                </h3>
                <ul>
                  <li>
                    <strong>Your ledger stays in this browser.</strong> Transactions, budgets and categories are saved here only. No account, no server, no bank connection.
                  </li>
                  <li>
                    <strong>CSV files are read on this device.</strong> The file itself is never uploaded.
                  </li>
                  <li>
                    <strong>Optional extras only when you use them.</strong> The camera gesture downloads a hand model (about 8 MB) from storage.googleapis.com, without any ledger data. Voice input may be processed by your browser vendor's speech service. Both need your consent first.
                  </li>
                </ul>
              </section>
            </div>
          )}
          {step === 'budget' && (
            <div className="ob-budget">
              <BudgetEditor state={state} onChange={(b) => setState((s) => ({ ...s, budget: b }))} />
            </div>
          )}
          {step === 'hatch' && <Hatch state={state} today={today} hatching={hatching} hatchLine={hatchLine} done={done} reduced={reduced} />}
        </div>
        <div className="ob-nav">
          {idx > 0 && !hatching ? (
            <button type="button" className="btn alt" onClick={back}>
              <Icon name="back" size={14} />
              Back
            </button>
          ) : (
            <span />
          )}
          {step === 'data' && state.transactions.length === 0 && <p className="ob-nav-hint">No transactions yet. You can skip and add them later.</p>}
          {step !== 'hatch' && (
            <button type="button" className="btn" onClick={next} disabled={step === 'name' && nameBad}>
              {step === 'data' && state.transactions.length === 0 ? 'Skip for now' : 'Next'}
            </button>
          )}
          {step === 'hatch' && !hatching && (
            <button type="button" className="btn btn-big" onClick={startHatch}>
              Begin the hatching
            </button>
          )}
          {done && (
            <button
              type="button"
              className="btn btn-big"
              onClick={() => {
                setMuted(state.settings.muted);
                onFinish();
              }}
            >
              Meet {state.pet.name}
            </button>
          )}
        </div>
      </div>
    </main>
  );
}

/** The egg cracks line by line, then the creature appears as your ledger made it. Display only: the real sync happens on finish. */
function Hatch({ state, today, hatching, hatchLine, done, reduced }: { state: GameState; today: string; hatching: boolean; hatchLine: number; done: boolean; reduced: boolean }) {
  const preview = useMemo(() => {
    if (!done) return null;
    const d = derive(state, today);
    return { d, stage: stageFor(d.ctx.health, d.ctx.utilization), layers: d.mutations.flatMap((m) => m.layers) };
  }, [done, state, today]);
  return (
    <div className={`hatch ${hatching ? 'hatching' : ''} ${done ? 'hatched' : ''}`}>
      <div className="hatch-stage">
        <span className="hatch-circle" aria-hidden />
        {!done && (
          <span className="hatch-egg">
            <EggCanvas vessel={state.vessel} cracks={hatching ? hatchLine * 2 + 1 : 0} wobble={hatching && !reduced && hatchLine % 2 === 0} size={8} />
          </span>
        )}
        {preview && (
          <span className="hatch-reveal">
            <PetCanvas stage={preview.stage} vessel={state.vessel} layers={preview.layers} sleeping={false} mood={state.pet.mood} corruption={preview.d.ctx.health.corruption} reducedMotion horror={0} label={`${state.pet.name} has hatched, a ${STAGE_LABEL[preview.stage].toLowerCase()} creature`} still />
          </span>
        )}
      </div>
      {!hatching && (
        <ul className="hatch-summary" aria-label="Ready to hatch">
          <li>
            <span>Name</span> <strong>{state.pet.name}</strong>
          </li>
          <li>
            <span>Personality</span> <strong>{PERSONALITIES[state.pet.personality].name}</strong>
          </li>
          <li>
            <span>Ledger</span> <strong className="num">{state.transactions.length} transactions</strong>
          </li>
          <li>
            <span>Monthly ward</span> <strong className="num">{formatMoney(state.budget.monthlyCents)}</strong>
          </li>
        </ul>
      )}
      {!hatching && <p className="small">The egg is ready. Your ledger stays in this browser.</p>}
      <ul className="hatch-lines" aria-live="polite">
        {hatching && HATCH_LINES.slice(0, hatchLine + 1).map((l) => <li key={l}>{l}</li>)}
      </ul>
      {preview && (
        <p className="hatch-first">
          It hatched as a <strong className={`stage-word-${preview.stage}`}>{STAGE_LABEL[preview.stage].toLowerCase()}</strong> creature with {preview.d.mutations.length} mutation{preview.d.mutations.length === 1 ? '' : 's'}.
        </p>
      )}
    </div>
  );
}
