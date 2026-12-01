import { useMemo, useState } from 'react';
import { defaultScenarios, HYPOTHETICAL_LABEL, whatIf } from '../parallel';
import { buildContext, detectMutations } from '../mutation';
import { stageFor } from '../pet';
import { formatMoney } from '../util';
import { PetCanvas } from './PetCanvas';
import type { ViewProps } from './Views';

/** Side by side: the real creature and a hypothetical one. Sliders recompute in real time and never touch real data. */
export function ParallelView({ state, d }: ViewProps) {
  const scenarios = useMemo(() => defaultScenarios(state.transactions, state.config, d.ctx.recurring), [state.transactions, state.config, d.ctx.recurring]);
  const [fractions, setFractions] = useState<Record<string, number>>({});
  const result = useMemo(() => {
    let txs = state.transactions;
    let weekly = 0;
    let monthly = 0;
    let annual = 0;
    for (const sc of scenarios) {
      const f = fractions[sc.id] ?? 0;
      if (f <= 0) continue;
      const r = whatIf(txs, state.config, state.budget, d.asOf, d.ctx.period, { ...sc, fraction: f });
      txs = r.transactions;
      weekly += r.weeklyCents;
      monthly += r.monthlyCents;
      annual += r.annualCents;
    }
    const ctx = buildContext(txs, state.config, state.budget, d.asOf, d.ctx.period);
    return { ctx, weekly, monthly, annual, mutations: detectMutations(ctx) };
  }, [fractions, scenarios, state.transactions, state.config, state.budget, d.asOf, d.ctx.period]);

  const hStage = stageFor(result.ctx.health, result.ctx.utilization);
  const layersOf = (ms: { layers: string[] }[]) => ms.flatMap((m) => m.layers);
  const hLayers = layersOf(result.mutations);

  return (
    <div>
      <h3>Parallel Universe</h3>
      <p className="hypo" role="note">
        {HYPOTHETICAL_LABEL}
      </p>
      <div className="parallel">
        <figure>
          <figcaption>REAL: {state.pet.name} now</figcaption>
          <PetCanvas stage={state.pet.stage} vessel={state.vessel} layers={layersOf(d.mutations)} sleeping={false} mood={state.pet.mood} corruption={state.pet.corruption} reducedMotion horror={0} label="Your real creature" still />
          <p>
            Health {d.ctx.health.health}, spend {formatMoney(d.ctx.summary.discretionaryCents)}
          </p>
        </figure>
        <figure className="hypothetical">
          <figcaption>HYPOTHETICAL: {state.pet.name} if...</figcaption>
          <PetCanvas stage={hStage} vessel={state.vessel} layers={hLayers} sleeping={false} mood={Math.min(100, state.pet.mood + 20)} corruption={result.ctx.health.corruption} reducedMotion horror={0} label="Hypothetical creature, not real" still />
          <p>
            Health {result.ctx.health.health}, spend {formatMoney(result.ctx.summary.discretionaryCents)}
          </p>
        </figure>
      </div>
      {scenarios.map((sc) => (
        <label key={sc.id} className="slider">
          {sc.label}: {Math.round((fractions[sc.id] ?? 0) * 100)}%
          <input type="range" min={0} max={100} step={5} value={Math.round((fractions[sc.id] ?? 0) * 100)} onChange={(e) => setFractions({ ...fractions, [sc.id]: Number(e.target.value) / 100 })} />
        </label>
      ))}
      <dl className="facts">
        <dt>Hypothetical savings per week</dt>
        <dd>{formatMoney(result.weekly)}</dd>
        <dt>per month</dt>
        <dd>{formatMoney(result.monthly)}</dd>
        <dt>per year</dt>
        <dd>{formatMoney(result.annual)}</dd>
      </dl>
      <button type="button" className="btn alt" onClick={() => setFractions({})}>
        Reset sliders
      </button>
      <p className="small">Estimates are projected from this period's spending. They are not promises and not financial advice.</p>
    </div>
  );
}
