// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { emptyMiniGame } from '../pet';
import { MiniGame } from './MiniGame';

afterEach(cleanup);
const base = { game: emptyMiniGame(), today: '2025-03-01', creature: 'Mortimer' };

describe('Feed the Goblin', () => {
  it('shreds receipts with real buttons and claims once', () => {
    const onClaim = vi.fn();
    render(<MiniGame {...base} reduced={false} onClaim={onClaim} />);
    const first = screen.getByLabelText('Shred receipt: Mystery fee') as HTMLButtonElement;
    expect(first.tagName).toBe('BUTTON');
    fireEvent.click(first);
    fireEvent.click(screen.getByLabelText('Shred receipt: Late fee'));
    fireEvent.click(screen.getByLabelText('Shred receipt: Gift wrap'));
    expect(screen.getByText(/Shredded 3 of 12/)).toBeTruthy();
    expect(first.disabled).toBe(true);
    fireEvent.click(screen.getByText('Feed Mortimer'));
    expect(onClaim).toHaveBeenCalledWith(3);
    expect(screen.getByText(/ate 3 receipts/)).toBeTruthy();
    expect(screen.queryByText('Feed Mortimer')).toBeNull();
  });

  it('cannot feed with nothing shredded', () => {
    render(<MiniGame {...base} reduced={false} onClaim={() => {}} />);
    expect((screen.getByText('Feed Mortimer') as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows no receipts or tap game under reduced motion, only a button', () => {
    const onClaim = vi.fn();
    render(<MiniGame {...base} reduced onClaim={onClaim} />);
    expect(screen.queryAllByLabelText(/Shred receipt/)).toHaveLength(0);
    fireEvent.click(screen.getByText('Shred a stack of receipts'));
    expect(onClaim).toHaveBeenCalledWith(12);
  });

  it('is locked after today is played', () => {
    render(<MiniGame {...base} game={{ lastPlayed: '2025-03-01', plays: 2, best: 9 }} reduced={false} onClaim={() => {}} />);
    expect(screen.getByText(/Come back tomorrow/)).toBeTruthy();
    expect(screen.queryAllByLabelText(/Shred receipt/)).toHaveLength(0);
    cleanup();
    render(<MiniGame {...base} game={{ lastPlayed: '2025-02-28', plays: 2, best: 9 }} reduced={false} onClaim={() => {}} />);
    expect(screen.getAllByLabelText(/Shred receipt/)).toHaveLength(12);
  });
});

describe('motion effects stylesheet', () => {
  // The stylesheet was split into styles.css (tokens), console.css (device, motion) and screens.css; check all of them.
  const css = ['styles.css', 'console.css', 'screens.css', 'haunt.css'].map((f) => readFileSync(`src/ui/${f}`, 'utf8')).join('\n');
  it('gates glitch and shake on reduced motion and horror 0', () => {
    const rule = css.split('\n').find((l) => l.includes('animation: crt-glitch 9s')) ?? '';
    const selectors = rule.split('{')[0].split(',');
    expect(selectors.length).toBeGreaterThan(0);
    for (const sel of selectors) expect(sel).toContain(':not(.reduced)');
    for (const sel of selectors) expect(sel).toMatch(/horror-[23]/);
    expect(css).toMatch(/\.app\.reduced \.console\.shake[^}]*animation: none !important/);
    expect(css).toMatch(/\.app\.horror-0 \.console\.shake[^}]*animation: none !important/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \.console\.shake/);
    expect(css).not.toContain('\u2014');
  });
});
