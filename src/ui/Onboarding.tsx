import { useEffect, useState } from 'react';
import { PERSONALITIES } from '../dialogue';
import { PERSONALITY_IDS } from '../pet';
import type { PersonalityId } from '../pet';
import { demoTransactions, mergeImport } from '../finance';
import { VESSELS } from '../render';
import type { VesselId } from '../render';
import { playSfx, setMuted } from '../interaction';
import { EggCanvas } from './PetCanvas';
import { AddExpenseForm, BudgetEditor, DataImporter } from './forms';
import { HATCH_LINES } from './lines';
import { addTransaction } from './state';
import type { GameState } from './state';

type Step = 'name' | 'vessel' | 'data' | 'budget' | 'hatch';
const STEPS: Step[] = ['name', 'vessel', 'data', 'budget', 'hatch'];
const TITLES: Record<Step, string> = { name: 'Name the specimen', vessel: 'Choose a vessel', data: 'Feed it your ledger', budget: 'Set the wards', hatch: 'The hatching' };

export function Onboarding({ state, setState, onFinish, today }: { state: GameState; setState: (f: (s: GameState) => GameState) => void; onFinish: () => void; today: string }) {
  const [step, setStep] = useState<Step>('name');
  const [name, setName] = useState(state.pet.name === 'Gremlin' ? '' : state.pet.name);
  const [personality, setPersonality] = useState<PersonalityId>(state.pet.personality);
  const [note, setNote] = useState('');
  const [hatchLine, setHatchLine] = useState(0);
  const [hatching, setHatching] = useState(false);
  const idx = STEPS.indexOf(step);
  const reduced = state.settings.reducedMotion;

  const next = () => {
    playSfx('blip');
    if (step === 'name') setState((s) => ({ ...s, pet: { ...s.pet, name: name.trim() || 'Gremlin', personality } }));
    setStep(STEPS[idx + 1]);
  };
  const back = () => setStep(STEPS[idx - 1]);
  /** One click for judges and curious visitors: fictional ledger, default wards, straight to the hatching. */
  const quickDemo = () => {
    playSfx('blip');
    setState((s) => ({
      ...s,
      pet: { ...s.pet, name: name.trim() || 'Gremlin', personality },
      transactions: mergeImport(s.transactions, demoTransactions()).merged,
    }));
    setStep('hatch');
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
    <main className="onboarding" aria-labelledby="ob-title">
      <div className="ob-card">
        <h1 className="logo">DEBT GOBLIN</h1>
        <p className="tagline">Your spending habits have come back to haunt you.</p>
        <h2 id="ob-title" className="ob-step">
          SUMMONING RITUAL {idx + 1}/{STEPS.length}: {TITLES[step].toUpperCase()}
        </h2>
        <div className="ob-body">
          {step === 'name' && (
            <div className="form">
              <div className="demo-cta">
                <button type="button" className="btn" onClick={quickDemo}>
                  Quick demo: fictional data, no upload
                </button>
                <p className="small">Skips setup and hatches a creature fed with an invented ledger. No bank file needed.</p>
              </div>
              <label>
                Creature name
                <input value={name} maxLength={16} onChange={(e) => setName(e.target.value)} placeholder="Gremlin" autoFocus />
              </label>
              <fieldset>
                <legend>Personality</legend>
                {PERSONALITY_IDS.map((p) => (
                  <label key={p} className="check">
                    <input type="radio" name="personality" checked={personality === p} onChange={() => setPersonality(p)} /> {PERSONALITIES[p].name}
                  </label>
                ))}
              </fieldset>
              <p className="small">Fictional dread, real arithmetic. This is a game, not financial advice.</p>
            </div>
          )}
          {step === 'vessel' && (
            <div className="vessels" role="radiogroup" aria-label="Vessel">
              {VESSELS.map((v) => (
                <button key={v.id} type="button" role="radio" aria-checked={state.vessel === v.id} className={`vessel ${state.vessel === v.id ? 'on' : ''}`} onClick={() => setState((s) => ({ ...s, vessel: v.id as VesselId }))}>
                  <EggCanvas vessel={v.id} cracks={0} wobble={false} size={5} />
                  <strong>{v.name}</strong>
                  <span>{v.blurb}</span>
                </button>
              ))}
            </div>
          )}
          {step === 'data' && (
            <div>
              <p>{state.transactions.length} transactions in the cauldron. Import a bank CSV, load the fictional demo, or add some by hand. You can also skip and add them later.</p>
              <DataImporter existing={state.transactions} config={state.config} onImport={(merged) => setState((s) => ({ ...s, transactions: merged }))} />
              <details>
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
            </div>
          )}
          {step === 'budget' && <BudgetEditor state={state} onChange={(b) => setState((s) => ({ ...s, budget: b }))} />}
          {step === 'hatch' && (
            <div className="hatch">
              <EggCanvas vessel={state.vessel} cracks={hatching ? hatchLine * 2 + 1 : 0} wobble={hatching && !reduced && hatchLine % 2 === 0} size={8} />
              {!hatching && <p>The egg is ready. Your ledger stays in this browser.</p>}
              <ul className="hatch-lines" aria-live="polite">
                {hatching && HATCH_LINES.slice(0, hatchLine + 1).map((l) => <li key={l}>{l}</li>)}
              </ul>
            </div>
          )}
        </div>
        <div className="ob-nav">
          {idx > 0 && !hatching && (
            <button type="button" className="btn alt" onClick={back}>
              Back
            </button>
          )}
          {step !== 'hatch' && (
            <button type="button" className="btn" onClick={next}>
              {step === 'data' && state.transactions.length === 0 ? 'Skip for now' : 'Next'}
            </button>
          )}
          {step === 'hatch' && !hatching && (
            <button type="button" className="btn" onClick={startHatch}>
              Begin the hatching
            </button>
          )}
          {done && (
            <button
              type="button"
              className="btn"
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
