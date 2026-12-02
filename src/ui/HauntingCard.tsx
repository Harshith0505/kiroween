import { useEffect, useRef } from 'react';
import type { HauntingReport } from '../grimoire';
import { downloadBlob } from './download';

export const CARD_W = 320;
export const CARD_H = 400;

const STAGE_COLOR: Record<HauntingReport['stage'], string> = { ghost: '#5fe0a0', glitching: '#40e0d0', mutated: '#c79af0', possession: '#e03050' };

/** Paint the share card from the report model only. It cannot see transactions. */
export function drawHauntingCard(ctx: CanvasRenderingContext2D, r: HauntingReport): void {
  const accent = STAGE_COLOR[r.stage];
  ctx.fillStyle = '#0c1210';
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, CARD_W - 12, CARD_H - 12);
  ctx.fillStyle = accent;
  ctx.font = 'bold 22px monospace';
  ctx.textBaseline = 'top';
  ctx.fillText(r.title, 20, 22);
  ctx.fillStyle = '#e8e8e0';
  ctx.font = '14px monospace';
  ctx.fillText(`${r.creature} the ${r.stage} creature`, 20, 54);
  ctx.fillText(`Health ${r.health}/100   Budget used ${r.budgetUsedPercent}%`, 20, 76);
  ctx.fillStyle = accent;
  ctx.fillText('Where the haunting comes from', 20, 108);
  r.categoryShares.forEach((row, i) => {
    const y = 134 + i * 28;
    ctx.fillStyle = '#e8e8e0';
    ctx.fillText(row.name.slice(0, 16), 20, y);
    ctx.fillStyle = '#243430';
    ctx.fillRect(150, y, 110, 14);
    ctx.fillStyle = accent;
    ctx.fillRect(150, y, Math.round((Math.min(100, row.percent) / 100) * 110), 14);
    ctx.fillStyle = '#e8e8e0';
    ctx.fillText(`${row.percent}%`, 268, y);
  });
  ctx.fillStyle = accent;
  ctx.fillText('Mutations', 20, 290);
  ctx.fillStyle = '#e8e8e0';
  const muts = r.mutations.length > 0 ? r.mutations.slice(0, 3).join(', ') : 'None. Suspiciously calm.';
  ctx.fillText(muts.slice(0, 40), 20, 312);
  ctx.fillText(`Visit streak: ${r.visitStreak} day${r.visitStreak === 1 ? '' : 's'}`, 20, 338);
  ctx.fillStyle = '#7a8a82';
  ctx.font = '11px monospace';
  ctx.fillText(r.footer, 20, 372);
}

export function HauntingCard({ report }: { report: HauntingReport }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext?.('2d');
    if (ctx) drawHauntingCard(ctx, report);
  }, [report]);

  const download = () => {
    const c = ref.current;
    if (!c || typeof c.toBlob !== 'function') return;
    c.toBlob((blob) => {
      if (blob) downloadBlob(blob, 'haunting-report.png');
    }, 'image/png');
  };

  const summary = `Haunting report for ${report.creature}. Stage ${report.stage}. Health ${report.health} out of 100. Budget used ${report.budgetUsedPercent} percent. ${report.categoryShares.map((r) => `${r.name} ${r.percent} percent`).join(', ')}.`;
  return (
    <div className="haunting">
      <h4>Preview of your share card</h4>
      <p className="small">The image below is exactly what Download PNG saves. It is made on this device. Nothing is uploaded, and sharing it is up to you.</p>
      <canvas ref={ref} width={CARD_W} height={CARD_H} className="haunting-card" role="img" aria-label={summary} />
      <h5>What the card contains</h5>
      <ul className="preview-list" aria-label="Values included in the share card">
        <li>
          Creature name: <span className="user-named">{report.creature}</span> (a name you chose)
        </li>
        <li>Stage: {report.stage}</li>
        <li>
          Aggregate values: health {report.health}/100, budget used {report.budgetUsedPercent}%, visit streak {report.visitStreak} day{report.visitStreak === 1 ? '' : 's'}
        </li>
        <li>
          Spending shares by category name (rounded percents):{' '}
          {report.categoryShares.length === 0
            ? 'none'
            : report.categoryShares.map((r, i) => (
                <span key={r.name}>
                  {i > 0 && ', '}
                  <span className="user-named">{r.name}</span> {r.percent}%
                </span>
              ))}
          . Category names come from your category settings and may be names you created.
        </li>
        <li>Mutation names: {report.mutations.length === 0 ? 'none' : report.mutations.join(', ')}</li>
        <li>Not included: merchants, dollar amounts, dates, transaction details.</li>
      </ul>
      <div className="row">
        <button type="button" className="btn" onClick={download}>
          Download PNG
        </button>
      </div>
    </div>
  );
}
