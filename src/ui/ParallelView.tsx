import { useMemo, useState } from 'react';
import { defaultScenarios, HYPOTHETICAL_LABEL, whatIfMany } from '../parallel';
import { buildContext, detectMutations } from '../mutation';
import { stageFor } from '../pet';
import { formatMoney } from '../util';
import { Icon } from './Icons';
import { PetCanvas } from './PetCanvas';
import { STAGE_LABEL } from './Vitals';
import type { ViewProps } from './Views';

/**
 * Two timelines side by side: the real creature and a hypothetical one. The levers recompute the hypothetical
 * world in real time and never touch real data. Every number here comes from whatIfMany and buildContext.
 */
export function ParallelView({ state, d }: ViewProps) {
  const scenarios = useMemo(() => defaultScenarios(state.transactions, state.config, d.ctx.recurring), [state.transactions, state.config, d.ctx.recurring]);
  const [fractions, setFractions] = useState<Record<string, number>>({});
  const result = useMemo(() => {
    const active = scenarios.map((sc) => ({ ...sc, fraction: fractions[sc.id] ?? 0 })).filter((sc) => sc.fraction > 0);
    // One combined what-if: overlapping sliders multiply and cents are summed before projecting.
    const r = whatIfMany(state.transactions, state.config, state.budget, d.asOf, d.ctx.period, active);
    const { weeklyCents: weekly, monthlyCents: monthly, annualCents: annual } = r;
    const ctx = buildContext(r.transactions, state.config, state.budget, d.asOf, d.ctx.period);
    return { ctx, weekly, monthly, annual, mutations: detectMutations(ctx) };
  }, [fractions, scenarios, state.transactions, state.config, state.budget, d.asOf, d.ctx.period]);

  const hStage = stageFor(result.ctx.health, result.ctx.utilization);
  const layersOf = (ms: { layers: string[] }[]) => ms.flatMap((m) => m.layers);
  const hLayers = layersOf(result.mutations);
  const anyLever = Object.values(fractions).some((f) => f > 0);
  const dHealth = result.ctx.health.health - d.ctx.health.health;
  const gone = d.mutations.filter((m) => !result.mutations.some((x) => x.id === m.id));
  const realPct = Math.round(d.ctx.utilization * 100);
  const hypoPct = Math.round(result.ctx.utilization * 100);

  return (
    <div className="parallel-view">
      <h3>Parallel Universe</h3>
      <p className="hypo" role="note">
        {HYPOTHETICAL_LABEL}
      </p>
      <p className="small">Pull the timeline levers below. The creature on the right lives in a timeline where you spent less. Yours, on the left, stays exactly as it is.</p>
      <div className={`parallel ${anyLever ? 'diverged' : ''}`}>
        <figure className="world real-world">
          <figcaption>
            <span className="tag real-tag">REAL</span> {state.pet.name} now
          </figcaption>
          <div className="world-frame">
            <PetCanvas stage={state.pet.stage} vessel={state.vessel} layers={layersOf(d.mutations)} sleeping={false} mood={state.pet.mood} corruption={state.pet.corruption} reducedMotion horror={0} label="Your real creature" still />
          </div>
          <p>
            Health {d.ctx.health.health}, spend {formatMoney(d.ctx.summary.discretionaryCents)}
          </p>
          <p className="world-stage">
            <span className={`stage-word-${state.pet.stage}`}>{STAGE_LABEL[state.pet.stage]}</span> · {realPct}% of budget
          </p>
        </figure>
        <figure className="world hypothetical focus">
          <figcaption>
            <span className="tag hypo-tag">HYPOTHETICAL</span> {state.pet.name} if...
          </figcaption>
          <div className="world-frame portal" key={`${hStage}-${hLayers.length}`}>
            <span className="portal-ring" aria-hidden />
            <PetCanvas stage={hStage} vessel={state.vessel} layers={hLayers} sleeping={false} mood={Math.min(100, state.pet.mood + 20)} corruption={result.ctx.health.corruption} reducedMotion horror={0} label="Hypothetical creature, not real" still />
          </div>
          <p>
            Health {result.ctx.health.health}, spend {formatMoney(result.ctx.summary.discretionaryCents)}
          </p>
          <p className="world-stage">
            <span className={`stage-word-${hStage}`}>{STAGE_LABEL[hStage]}</span> · {hypoPct}% of budget
          </p>
        </figure>
      </div>
      <ul className="divergence" aria-live="polite" aria-label="How the hypothetical timeline differs">
        {!anyLever ? (
          <li>Both timelines are identical. Move a lever to split them.</li>
        ) : (
          <>
            <li className={dHealth > 0 ? 'good' : ''}>
              Health {dHealth >= 0 ? '+' : ''}
              {dHealth} in the hypothetical timeline
            </li>
            <li>{hStage === state.pet.stage ? `Stage unchanged: ${STAGE_LABEL[hStage]}` : `Stage would be ${STAGE_LABEL[hStage]} instead of ${STAGE_LABEL[state.pet.stage]}`}</li>
            {gone.length > 0 && <li className="good">Would lose: {gone.map((m) => m.name).join(', ')}</li>}
          </>
        )}
      </ul>
      <p className="hypo-box-k">
        <Icon name="parallel" size={14} /> Hypothetical savings, projected from this period
      </p>
      <dl className="facts hypo-box" aria-label="Hypothetical savings">
        <div className="save-tile">
          <dt>Hypothetical savings per week</dt>
          <dd className="num">{formatMoney(result.weekly)}</dd>
        </div>
        <div className="save-tile main">
          <dt>per month</dt>
          <dd className="num">{formatMoney(result.monthly)}</dd>
        </div>
        <div className="save-tile">
          <dt>per year</dt>
          <dd className="num">{formatMoney(result.annual)}</dd>
        </div>
      </dl>
      <div className="parallel-controls">
        <h4>Timeline levers</h4>
        {scenarios.length === 0 && <p className="small">No levers yet. They appear once your ledger has discretionary spending to reduce.</p>}
        {scenarios.map((sc) => {
          const v = Math.round((fractions[sc.id] ?? 0) * 100);
          return (
            <label key={sc.id} className={`slider ${v > 0 ? 'pulled' : ''}`} style={{ ['--v' as string]: `${v}%` }}>
              {sc.label}: {v}%
              <input type="range" min={0} max={100} step={5} value={v} onChange={(e) => setFractions({ ...fractions, [sc.id]: Number(e.target.value) / 100 })} />
            </label>
          );
        })}
        <div>
          <button type="button" className="btn alt" onClick={() => setFractions({})} disabled={!anyLever}>
            Reset sliders
          </button>
        </div>
      </div>
      <p className="small">Estimates are projected from this period's spending. They are not promises and not financial advice. Real recovery is shown separately, on each mutation and in the Grimoire pacts.</p>
    </div>
  );
}
