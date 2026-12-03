import type { Stage } from '../pet';

/**
 * The incident report as an in-world case file. Every line comes from `buildIncidentReport` and is shown once:
 * the first line is the title, "Label: value" facts become docket fields, mutation lines become suspects with their
 * recovery tag, and the closing disclaimer is the footer. The severity pips, the corruption margin note and the
 * creature's remark are derived from existing values (corruption, health, stage). The redacted investigator line is
 * decoration only and hidden from assistive tech.
 */
const FIELD_KEYS = ['Period', 'Discretionary spend', 'Spend pace', 'Essential spend', 'Over category budget'];

export interface CaseLine {
  kind: 'title' | 'field' | 'suspect' | 'foot' | 'note';
  label?: string;
  text: string;
  recovery?: string;
}

export function parseIncident(lines: string[]): CaseLine[] {
  return lines.map((l, i) => {
    if (i === 0) return { kind: 'title', text: l };
    if (i === lines.length - 1 && /not financial advice/i.test(l)) return { kind: 'foot', text: l };
    const f = FIELD_KEYS.find((k) => l.startsWith(`${k}: `));
    if (f) return { kind: 'field', label: f, text: l.slice(f.length + 2) };
    const m = /^(.+?): (.*?)\.? Recovery: (.*?)\.?$/.exec(l);
    if (m) return { kind: 'suspect', label: m[1], text: m[2], recovery: m[3] };
    return { kind: 'note', text: l };
  });
}

/** 1 to 4, from corruption. */
export const caseSeverity = (corruption: number) => Math.max(1, Math.min(4, Math.ceil(Math.max(0, corruption) / 25)));

const REMARK: Record<Stage, string> = {
  ghost: 'I was barely here. Mostly floating.',
  glitching: 'I only flickered. The receipts did the rest.',
  mutated: 'I did not grow these. Your receipts grew them.',
  possession: 'I did not do this. Your receipts did. I just live here now.',
};

export function IncidentFile({ lines, name, stage, corruption, health }: { lines: string[]; name: string; stage: Stage; corruption: number; health: number }) {
  const parsed = parseIncident(lines);
  const title = parsed.find((p) => p.kind === 'title');
  const fields = parsed.filter((p) => p.kind === 'field');
  const suspects = parsed.filter((p) => p.kind === 'suspect');
  const notes = parsed.filter((p) => p.kind === 'note');
  const foot = parsed.find((p) => p.kind === 'foot');
  const sev = caseSeverity(corruption);
  const period = fields.find((f) => f.label === 'Period')?.text.slice(0, 7).replace('-', '') ?? '0000';
  return (
    <div className={`case-file sev-${sev}`}>
      <i className="cf-clip" aria-hidden />
      <span className="cf-stamp" aria-hidden>
        {stage === 'possession' ? 'Possessed' : 'Open case'}
      </span>
      <header className="cf-head">
        <p className="cf-no">
          Case file DG-{period}-{String(Math.round(corruption)).padStart(3, '0')}
        </p>
        <p className="cf-title">{title?.text}</p>
        <p className="cf-sev">
          Severity{' '}
          <span className="cf-pips" role="img" aria-label={`Severity ${sev} of 4, from corruption ${Math.round(corruption)} of 100`}>
            {[1, 2, 3, 4].map((i) => (
              <i key={i} className={i <= sev ? 'on' : ''} />
            ))}
          </span>
        </p>
      </header>
      <dl className="cf-fields">
        {fields.map((f) => (
          <div key={f.label}>
            <dt>{f.label}</dt>
            <dd>{f.text}</dd>
          </div>
        ))}
      </dl>
      <p className="cf-annot">
        corruption {Math.round(corruption)}/100, health {Math.round(health)}/100
      </p>
      {suspects.length > 0 && (
        <>
          <p className="cf-k">Suspects on file</p>
          <ol className="cf-suspects">
            {suspects.map((s) => (
              <li key={s.label}>
                <strong>{s.label}:</strong> {s.text}.{' '}
                <span className="cf-tag">
                  <span className="sr-only">Recovery: </span>
                  <span aria-hidden>Recovery · </span>
                  {s.recovery}.
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
      {notes.map((n) => (
        <p key={n.text} className="cf-note">
          {n.text}
        </p>
      ))}
      <p className="cf-redact" aria-hidden>
        Investigator: <span className="redact">Goblin Bureau</span>
      </p>
      <blockquote className="cf-remark">
        <p>
          <span className="cf-who">{name}, for the record:</span> “{REMARK[stage]}”
        </p>
      </blockquote>
      {foot && <p className="cf-foot">{foot.text}</p>}
    </div>
  );
}
