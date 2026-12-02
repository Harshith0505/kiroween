import { PERSONALITIES } from '../dialogue';
import type { Mutation } from '../mutation';
import type { PetState, Stage } from '../pet';
import { formatMoney } from '../util';
import { titleOf } from './lines';
import type { Derived } from './state';

export const STAGE_LABEL: Record<Stage, string> = { ghost: 'Calm ghost', glitching: 'Glitching', mutated: 'Mutated', possession: 'Possessed' };

/** A word for the mood number. Display only, the number itself is unchanged. */
export function moodWord(p: PetState): string {
  if (p.sleeping) return 'Asleep';
  if (p.mood >= 65) return 'Content';
  if (p.mood >= 30) return 'Restless';
  return 'Furious';
}

/** The mutation that best explains the mood: the most severe non-benign one, else null (all calm). */
export function topCause(mutations: Mutation[]): Mutation | null {
  const bad = mutations.filter((m) => !m.benign);
  if (bad.length === 0) return null;
  return [...bad].sort((a, b) => b.severity - a.severity || b.evidence.count - a.evidence.count || a.id.localeCompare(b.id))[0];
}

/**
 * The four answers the console must give at a glance: what state the creature is in, how the month is going,
 * why it feels this way, and what you can do. Every number is an existing value; "left" is budget minus spend.
 */
export function Vitals({ pet, d }: { pet: PetState; d: Derived }) {
  const { ctx } = d;
  const spent = ctx.summary.discretionaryCents;
  const budget = ctx.budget.monthlyCents;
  const left = budget - spent;
  const pct = Math.round(ctx.utilization * 100);
  const pace = Math.round(ctx.health.pace * 100);
  const cause = topCause(d.mutations);
  const tone = pct > 100 ? 'over' : pct >= 80 ? 'warn' : 'ok';
  return (
    <div className="vitals" role="group" aria-label="Creature status at a glance">
      <div className="vital">
        <span className="vital-k">State</span>
        <span className={`vital-v stage-word stage-word-${pet.stage}`}>{STAGE_LABEL[pet.stage]}</span>
        <span className="vital-s">
          {moodWord(pet)} · {PERSONALITIES[pet.personality]?.name ?? pet.personality}
        </span>
      </div>
      <div className={`vital vital-money tone-${tone}`}>
        <span className="vital-k">This month</span>
        <span className="vital-v money">
          {formatMoney(spent)} <span className="of">of {formatMoney(budget)}</span>
        </span>
        <span className="meter" aria-hidden="true">
          <span style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
        </span>
        <span className="vital-s">
          {left >= 0 ? `${formatMoney(left)} left` : `${formatMoney(-left)} over budget`} · {pct}% used · pace {pace}% of expected
        </span>
      </div>
      <div className="vital vital-cause">
        <span className="vital-k">Why it feels this way</span>
        {cause ? (
          <>
            <span className="vital-v cause">{titleOf(cause)}</span>
            <span className="vital-s">{cause.evidence.summary}</span>
          </>
        ) : (
          <>
            <span className="vital-v cause calm">All calm</span>
            <span className="vital-s">No harmful mutation matches your spending.</span>
          </>
        )}
      </div>
      <p className="vital-hint">
        <strong>Try:</strong> tap the creature to poke it, tap a glowing body part to see why it grew, or use the buttons below.
      </p>
    </div>
  );
}
