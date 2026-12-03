import { useEffect, useRef } from 'react';
import type { HauntingReport } from '../grimoire';
import { downloadBlob } from './download';

export const CARD_W = 320;
export const CARD_H = 400;

/** Stage accents from the design tokens (styles.css): ghost green, teal, lavender, crimson. */
const STAGE_COLOR: Record<HauntingReport['stage'], string> = { ghost: '#c9f7d6', glitching: '#48e0c8', mutated: '#b9a3e8', possession: '#e2394f' };
const INK = '#ede8f5';
const DIM = '#b9b0c9';
const LIME = '#b6ff3b';
const PIXEL = "'Silkscreen', 'Lucida Console', monospace";
const BODY = "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";

/** Paint the share card from the report model only. It cannot see transactions. */
export function drawHauntingCard(ctx: CanvasRenderingContext2D, r: HauntingReport): void {
  const accent = STAGE_COLOR[r.stage];
  // Night background with a plum glow at the top, like the app shell.
  const bg = typeof ctx.createLinearGradient === 'function' ? ctx.createLinearGradient(0, 0, 0, CARD_H) : null;
  if (bg && typeof bg.addColorStop === 'function') {
    bg.addColorStop(0, '#2b1431');
    bg.addColorStop(0.45, '#15111d');
    bg.addColorStop(1, '#07060b');
    ctx.fillStyle = bg;
  } else ctx.fillStyle = '#15111d';
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  // Scanlines.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  for (let y = 0; y < CARD_H; y += 3) ctx.fillRect(0, y, CARD_W, 1);
  // Double pixel frame.
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, CARD_W - 12, CARD_H - 12);
  ctx.strokeStyle = 'rgba(185, 163, 232, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(13, 13, CARD_W - 26, CARD_H - 26);
  ctx.textBaseline = 'top';
  ctx.fillStyle = LIME;
  ctx.font = `bold 20px ${PIXEL}`;
  ctx.fillText(r.title, 22, 24);
  ctx.fillStyle = INK;
  ctx.font = `bold 15px ${BODY}`;
  ctx.fillText(`${r.creature} the ${r.stage} creature`, 22, 56);
  ctx.fillStyle = DIM;
  ctx.font = `14px ${BODY}`;
  ctx.fillText(`Health ${r.health}/100   Budget used ${r.budgetUsedPercent}%`, 22, 78);
  ctx.fillStyle = accent;
  ctx.font = `bold 11px ${PIXEL}`;
  ctx.fillText('Where the haunting comes from', 22, 108);
  r.categoryShares.forEach((row, i) => {
    const y = 132 + i * 28;
    ctx.fillStyle = INK;
    ctx.font = `14px ${BODY}`;
    ctx.fillText(row.name.slice(0, 16), 22, y);
    ctx.fillStyle = '#261e33';
    ctx.fillRect(150, y + 1, 110, 12);
    ctx.fillStyle = accent;
    ctx.fillRect(150, y + 1, Math.round((Math.min(100, row.percent) / 100) * 110), 12);
    ctx.fillStyle = INK;
    ctx.fillText(`${row.percent}%`, 268, y);
  });
  ctx.fillStyle = accent;
  ctx.font = `bold 11px ${PIXEL}`;
  ctx.fillText('Mutations', 22, 290);
  ctx.fillStyle = INK;
  ctx.font = `14px ${BODY}`;
  const muts = r.mutations.length > 0 ? r.mutations.slice(0, 3).join(', ') : 'None. Suspiciously calm.';
  ctx.fillText(muts.slice(0, 40), 22, 310);
  ctx.fillStyle = '#ecd95c';
  ctx.fillText(`Visit streak: ${r.visitStreak} day${r.visitStreak === 1 ? '' : 's'}`, 22, 336);
  ctx.fillStyle = '#8d84a0';
  ctx.font = `11px ${BODY}`;
  ctx.fillText(r.footer, 22, 368);
}

export function HauntingCard({ report }: { report: HauntingReport }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext?.('2d');
    if (!ctx) return;
    drawHauntingCard(ctx, report);
    // The pixel title font may still be loading; repaint once it is ready so the PNG matches the app.
    let live = true;
    document.fonts?.ready?.then(() => live && drawHauntingCard(ctx, report));
    return () => {
      live = false;
    };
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
      <div className="haunting-grid">
      <div className="haunting-preview">
      <h3>Preview of your share card</h3>
      <p className="small">The image below is exactly what Download PNG saves. It is made on this device. Nothing is uploaded, and sharing it is up to you.</p>
      <canvas ref={ref} width={CARD_W} height={CARD_H} className="haunting-card" role="img" aria-label={summary} />
      </div>
      <div className="haunting-info">
      <h4>What the card contains</h4>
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
      </div>
    </div>
  );
}
