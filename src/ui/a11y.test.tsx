// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createStore, memoryKv, memoryLock } from '../storage';
import { App } from './App';

HTMLCanvasElement.prototype.getContext = (() => null) as never;
afterEach(cleanup);

/** Exactly one main landmark, the first heading is the h1, and no heading level is ever skipped going down. */
function structure(where: string) {
  const mains = document.querySelectorAll('main, [role="main"]');
  const levels = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')].map((h) => Number(h.tagName[1]));
  const skips: string[] = [];
  levels.forEach((l, i) => {
    const prev = i === 0 ? 0 : levels[i - 1];
    if (l > prev + 1) skips.push(`h${prev} -> h${l}`);
  });
  expect({ where, mains: mains.length, first: levels[0], skips }).toEqual({ where, mains: 1, first: 1, skips: [] });
}

describe('landmarks and heading order', () => {
  it('every onboarding step and every console view has one main and never skips a heading level', async () => {
    render(<App store={createStore(memoryKv(), undefined, memoryLock())} />);
    structure('onboarding name');
    fireEvent.change(screen.getByLabelText('Creature name'), { target: { value: 'Mortimer' } });
    fireEvent.click(screen.getByText('Next'));
    structure('onboarding vessel');
    fireEvent.click(screen.getByText('Next'));
    structure('onboarding data');
    fireEvent.click(screen.getByText('Load demo data'));
    await screen.findByText(/Loaded the fictional demo/);
    fireEvent.click(screen.getByText('Next'));
    structure('onboarding budget');
    fireEvent.click(screen.getByText('Next'));
    structure('onboarding hatch');
    fireEvent.click(screen.getByText('Begin the hatching'));
    fireEvent.click(await screen.findByText('Meet Mortimer', {}, { timeout: 9000 }));
    await screen.findByText('Ledger status');
    structure('status');
    expect(document.querySelector('main#main')?.contains(document.querySelector('.panel'))).toBe(true);
    expect(screen.getByText('Skip to main content').getAttribute('href')).toBe('#main');
    for (const b of ['Interact', 'Inspect', 'Grimoire', 'Ritual']) {
      fireEvent.click(screen.getByText(b, { selector: '.cbtn' }));
      structure(b);
    }
    for (const t of ['Add expense', 'Ledger', 'Parallel Universe', 'Settings']) {
      fireEvent.click(screen.getByText(t, { selector: '.tab' }));
      structure(t);
    }
    fireEvent.click(screen.getByText('Haunted Atlas', { selector: '.tab' }));
    await screen.findByText('Total spending', {}, { timeout: 9000 });
    structure('Haunted Atlas');
    fireEvent.click(screen.getByRole('button', { name: 'Goblin Wrapped' }));
    await screen.findByText(/^Card 1 of/);
    structure('Goblin Wrapped');
  }, 30000);

  it('the Atlas totals are a valid definition list: only dt and dd inside div groups', async () => {
    render(<App store={createStore(memoryKv(), undefined, memoryLock())} />);
    fireEvent.click(screen.getByText(/Quick demo: fictional data/));
    fireEvent.click(screen.getByText('Begin the hatching'));
    fireEvent.click(await screen.findByText(/^Meet /, {}, { timeout: 9000 }));
    fireEvent.click(screen.getByText('Haunted Atlas', { selector: '.tab' }));
    await screen.findByText('Total spending', {}, { timeout: 9000 });
    for (const dl of document.querySelectorAll('dl')) {
      for (const child of dl.children) {
        if (child.tagName === 'DIV') expect([...child.children].map((c) => c.tagName).every((t) => t === 'DT' || t === 'DD')).toBe(true);
        else expect(['DT', 'DD']).toContain(child.tagName);
      }
    }
    const totals = document.querySelector('dl.atlas-totals')!;
    expect([...totals.querySelectorAll('dt')].map((d) => d.textContent)).toEqual(['Total spending', 'On the map', 'Without a location']);
    expect(totals.querySelectorAll('dd').length).toBe(3);
  }, 30000);
});
