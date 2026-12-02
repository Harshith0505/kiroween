// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { defaultCategoryConfig, demoTransactions } from '../finance';
import { buildHauntingReport } from '../grimoire';
import { buildContext, detectMutations } from '../mutation';
import { drawHauntingCard, HauntingCard } from './HauntingCard';

afterEach(cleanup);
const txs = demoTransactions();
const ctx = buildContext(txs, defaultCategoryConfig(), { monthlyCents: 40000 }, '2025-03-31');
const report = buildHauntingReport(ctx, detectMutations(ctx), 'mutated', 'Mortimer', 3);

describe('Haunting Report card', () => {
  it('draws only text from the report model: no merchants or amounts', () => {
    const drawn: string[] = [];
    const ctx2d = new Proxy({}, { get: (_t, k) => (k === 'fillText' ? (t: string) => drawn.push(t) : () => {}), set: () => true }) as CanvasRenderingContext2D;
    drawHauntingCard(ctx2d, report);
    const text = drawn.join('\n').toLowerCase();
    expect(text).toContain('haunting report');
    expect(text).toContain('not financial advice');
    for (const t of txs) expect(text).not.toContain(t.description.toLowerCase());
    expect(text).not.toContain('$');
  });

  it('renders an accessible canvas and a download button without crashing when canvas is missing', () => {
    HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as never;
    render(<HauntingCard report={report} />);
    expect(screen.getByRole('img').getAttribute('aria-label')).toContain('Mortimer');
    expect(screen.getByText('Download PNG')).toBeTruthy();
    screen.getByText('Download PNG').click();
    expect(screen.getByText(/Nothing is uploaded/)).toBeTruthy();
  });

  it('shows a preview and lists aggregate values and user-entered names before export', () => {
    HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as never;
    render(<HauntingCard report={report} />);
    const list = screen.getByLabelText('Values included in the share card');
    expect(list.textContent).toContain('Mortimer');
    expect(list.textContent).toContain(`health ${report.health}/100`);
    for (const r of report.categoryShares) expect(list.textContent).toContain(`${r.name} ${r.percent}%`);
    expect(list.textContent).toContain('Not included: merchants, dollar amounts, dates');
    expect(screen.getByText('Preview of your share card')).toBeTruthy();
    // The preview precedes the export button in reading order.
    const order = screen.getByText('Preview of your share card').compareDocumentPosition(screen.getByText('Download PNG'));
    expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
