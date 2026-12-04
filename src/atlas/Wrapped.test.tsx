// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { demoTransactions } from '../finance';
import { formatMoney } from '../util';
import { defaultState } from '../ui/state';
import { buildWrapped, wrappedStory } from './wrappedCalculations';
import { drawWrappedCard, GoblinWrapped, shareFacts, STORY_CARDS, STORY_MS } from './Wrapped';

HTMLCanvasElement.prototype.getContext = (() => null) as never;
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const base = defaultState(0);
const state = { ...base, transactions: demoTransactions() };
const resolve = () => null;
const catName = (id: string) => id;
const year = Number(state.transactions.map((t) => t.date).sort().at(-1)!.slice(0, 4));
const w = buildWrapped(state.transactions, state.config, year, resolve);
const count = () => document.querySelector('.wrapped-count')!.textContent;
const card = () => document.querySelector<HTMLElement>('.wrapped-card')!;
const next = () => fireEvent.click(screen.getByRole('button', { name: 'Next' }));

function clickHalf(side: 'left' | 'right') {
  const el = card();
  el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 600, right: 400, bottom: 600, x: 0, y: 0, toJSON: () => ({}) });
  fireEvent.click(el, { clientX: side === 'left' ? 50 : 350, clientY: 300 });
}

describe('Goblin Wrapped story cards', () => {
  it('has seven labelled cards with decorative progress bars and a Card N of M text', () => {
    render(<GoblinWrapped state={state} resolve={resolve} catName={catName} still />);
    expect(STORY_CARDS.map((c) => c.title)).toEqual(['Your year', 'The total', 'Places', 'Categories', 'Month by month', 'The verdict', 'The summary']);
    expect(count()).toBe('Card 1 of 7: Your year');
    expect(document.querySelector('.wrapped-count')!.getAttribute('aria-live')).toBe('polite');
    expect(card().getAttribute('aria-label')).toBe('Card 1 of 7: Your year');
    expect(card().tagName).toBe('SECTION');
    const bars = document.querySelector('.story-bars')!;
    expect(bars.getAttribute('aria-hidden')).toBe('true');
    expect(bars.querySelectorAll('i')).toHaveLength(7);
  });

  it('navigates with Next and Previous, the arrow keys, and taps on the left and right halves', () => {
    render(<GoblinWrapped state={state} resolve={resolve} catName={catName} still />);
    next();
    expect(count()).toBe('Card 2 of 7: The total');
    expect(document.activeElement).toBe(card());
    fireEvent.keyDown(card(), { key: 'ArrowRight' });
    expect(count()).toBe('Card 3 of 7: Places');
    fireEvent.keyDown(card(), { key: 'ArrowLeft' });
    expect(count()).toBe('Card 2 of 7: The total');
    clickHalf('right');
    expect(count()).toBe('Card 3 of 7: Places');
    clickHalf('left');
    clickHalf('left');
    expect(count()).toBe('Card 1 of 7: Your year');
    clickHalf('left');
    expect(count()).toBe('Card 1 of 7: Your year');
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    expect(count()).toBe('Card 1 of 7: Your year');
    for (let i = 0; i < 10; i++) next();
    expect(count()).toBe('Card 7 of 7: The summary');
    expect((screen.getByRole('button', { name: 'Next' }) as HTMLButtonElement).disabled).toBe(true);
    // The download button on the summary card does not count as a tap on the card.
    fireEvent.click(screen.getByRole('button', { name: 'Download card' }));
    expect(count()).toBe('Card 7 of 7: The summary');
  });

  it('the hero number equals the annual total from wrappedCalculations.ts, statically under reduced motion', () => {
    render(<GoblinWrapped state={state} resolve={resolve} catName={catName} still />);
    next();
    const big = document.querySelector('.wbig')!;
    expect(Number(big.getAttribute('data-cents'))).toBe(w.totalCents);
    expect(big.textContent).toBe(formatMoney(w.totalCents));
    expect(screen.getByText(formatMoney(w.totalCents), { selector: '.sr-only' })).toBeTruthy();
  });

  it('with motion the hero number counts up from zero and lands exactly on the annual total', () => {
    vi.useFakeTimers();
    render(<GoblinWrapped state={state} resolve={resolve} catName={catName} still={false} />);
    next();
    const big = document.querySelector('.wbig')!;
    expect(big.textContent).toBe(formatMoney(0));
    act(() => void vi.advanceTimersByTime(2000));
    expect(big.textContent).toBe(formatMoney(w.totalCents));
    expect(Number(big.getAttribute('data-cents'))).toBe(w.totalCents);
  });

  it('reduced motion: no Play control and no auto-advance, however long it waits', () => {
    vi.useFakeTimers();
    render(<GoblinWrapped state={state} resolve={resolve} catName={catName} still />);
    expect(screen.queryByRole('button', { name: /Play|Pause/ })).toBeNull();
    act(() => void vi.advanceTimersByTime(STORY_MS * 5));
    expect(count()).toBe('Card 1 of 7: Your year');
  });

  it('motion allowed: nothing advances until Play, then it advances and pauses while hovered', () => {
    vi.useFakeTimers();
    render(<GoblinWrapped state={state} resolve={resolve} catName={catName} still={false} />);
    act(() => void vi.advanceTimersByTime(STORY_MS * 2));
    expect(count()).toBe('Card 1 of 7: Your year');
    const play = screen.getByRole('button', { name: 'Play' });
    expect(play.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(play);
    act(() => void vi.advanceTimersByTime(STORY_MS + 300));
    expect(count()).toBe('Card 2 of 7: The total');
    fireEvent.pointerEnter(card());
    act(() => void vi.advanceTimersByTime(STORY_MS * 2));
    expect(count()).toBe('Card 2 of 7: The total');
    expect(screen.getByRole('button', { name: 'Paused' })).toBeTruthy();
    fireEvent.pointerLeave(card());
    act(() => void vi.advanceTimersByTime(STORY_MS + 300));
    expect(count()).toBe('Card 3 of 7: Places');
  });

  it('keeps the wording rules: places appear in recorded spending, refund note beside the chart, verdict and netting footer', () => {
    render(<GoblinWrapped state={state} resolve={resolve} catName={catName} still />);
    next();
    next();
    expect(screen.getByText(/appear in your recorded spending/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/you visited|your trips?/i);
    next();
    expect(screen.getByText('Most expensive categories')).toBeTruthy();
    next();
    expect(screen.getByText(/Refunds are counted in the month they are received/)).toBeTruthy();
    expect(document.querySelectorAll('svg.wchart')).toHaveLength(1);
    next();
    expect(screen.getByText(/reviews/)).toBeTruthy();
    expect(screen.getByText(/does not show anyone was there/)).toBeTruthy();
  });

  it('the share card only paints the year, total, top place and top category', () => {
    const story = wrappedStory(w);
    const f = shareFacts(w, story, catName);
    expect(Object.keys(f).sort()).toEqual(['topCategory', 'topPlace', 'total', 'year']);
    const texts: string[] = [];
    const ctx = { fillRect: () => {}, strokeRect: () => {}, fillText: (t: string) => texts.push(t) } as unknown as CanvasRenderingContext2D;
    drawWrappedCard(ctx, f);
    const merchants = new Set(state.transactions.map((t) => t.description));
    expect(texts.some((t) => merchants.has(t))).toBe(false);
    expect(texts).toEqual(expect.arrayContaining([String(w.year), formatMoney(w.totalCents), f.topPlace, f.topCategory]));
    const money = texts.filter((t) => t.includes('$'));
    expect(money).toEqual([formatMoney(w.totalCents)]);
  });
});
