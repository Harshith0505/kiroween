// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { createStore, memoryKv, memoryLock } from '../storage';
import type { DataStore } from '../storage';
import { App } from './App';
import { CornerWeb, PanelSpider } from './Haunt';

HTMLCanvasElement.prototype.getContext = (() => null) as never;
afterEach(cleanup);

async function hatch(store: DataStore) {
  render(<App store={store} />);
  fireEvent.click(screen.getByText(/Quick demo: fictional data/));
  fireEvent.click(screen.getByText('Begin the hatching'));
  fireEvent.click(await screen.findByText(/^Meet /, {}, { timeout: 9000 }));
  await screen.findByText('Ledger status');
}

function setSettings(store: DataStore, patch: Record<string, unknown>) {
  const data = store.load();
  const game = data.extras.game as { settings: Record<string, unknown> };
  store.save({ ...data, extras: { ...data.extras, game: { ...game, settings: { ...game.settings, ...patch } } } });
}

describe('corner webs and the dropping spider', () => {
  it('CornerWeb is decorative: aria-hidden, not focusable', () => {
    const { container } = render(<CornerWeb corner="bl" />);
    const svg = container.querySelector('svg.corner-web.cw-bl')!;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('focusable')).toBe('false');
  });

  it('the spider exists only with horror 1+ and motion allowed', () => {
    expect(render(<PanelSpider horror={0} still={false} />).container.querySelector('.panel-spider')).toBeNull();
    expect(render(<PanelSpider horror={2} still />).container.querySelector('.panel-spider')).toBeNull();
    const s = render(<PanelSpider horror={1} still={false} />).container.querySelector('.panel-spider')!;
    expect(s.getAttribute('aria-hidden')).toBe('true');
  });

  it('webs sit behind content with no pointer events, and the spider is hidden under reduced motion, Calm and horror 0', () => {
    const css = readFileSync('src/ui/haunt.css', 'utf8');
    expect(css).toMatch(/\.web-host \{[^}]*isolation: isolate/);
    expect(css).toMatch(/\.corner-web \{[^}]*z-index: -1;[^}]*pointer-events: none/);
    expect(css).toMatch(/\.panel-spider \{[^}]*pointer-events: none/);
    expect(css).toMatch(/\.app\.reduced \.panel-spider, \.app\.fx-calm \.panel-spider, \.app\.horror-0 \.panel-spider \{ display: none; \}/);
    expect(css).toMatch(/prefers-reduced-motion[\s\S]*\.panel-spider \{ display: none; \}/);
  });

  it('one web per selected panel (Settings groups, Grimoire book, Ledger header, Wrapped summary) and a spider on the details panel', async () => {
    const store = createStore(memoryKv(), undefined, memoryLock());
    await hatch(store);
    const panel = document.querySelector('section.panel')!;
    expect(panel.querySelectorAll('.panel-spider')).toHaveLength(1);
    fireEvent.click(screen.getByText('Settings', { selector: '.tab' }));
    const groups = [...document.querySelectorAll('.sgroup')];
    expect(groups.length).toBeGreaterThan(3);
    for (const g of groups) {
      expect(g.classList.contains('web-host')).toBe(true);
      expect(g.querySelectorAll('.corner-web')).toHaveLength(1);
    }
    fireEvent.click(screen.getByText('Ledger', { selector: '.tab' }));
    expect(document.querySelectorAll('.ledger-head.web-host > .corner-web')).toHaveLength(1);
    fireEvent.click(screen.getByText('Grimoire', { selector: '.cbtn' }));
    expect(document.querySelectorAll('.book.web-host > .corner-web')).toHaveLength(1);
    fireEvent.click(screen.getByText('Haunted Atlas', { selector: '.tab' }));
    await screen.findByText('Total spending', {}, { timeout: 9000 });
    fireEvent.click(screen.getByRole('button', { name: 'Goblin Wrapped' }));
    await screen.findByText(/^Card 1 of/);
    for (let i = 0; i < 6; i++) fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Card 7 of 7: The summary')).toBeTruthy();
    expect(document.querySelectorAll('.wrapped-card .corner-web')).toHaveLength(1);
    for (const w of document.querySelectorAll('.corner-web')) expect(w.closest('[aria-hidden="true"]')).not.toBeNull();
  }, 30000);

  it('horror 0 keeps the webs but has no spider; reduced motion has no spider either', async () => {
    const store = createStore(memoryKv(), undefined, memoryLock());
    await hatch(store);
    cleanup();
    setSettings(store, { horror: 0 });
    render(<App store={store} />);
    await screen.findByText('Ledger status');
    expect(document.querySelector('.panel-spider')).toBeNull();
    fireEvent.click(screen.getByText('Settings', { selector: '.tab' }));
    expect(document.querySelectorAll('.sgroup .corner-web').length).toBeGreaterThan(0);
    cleanup();
    setSettings(store, { horror: 2, reducedMotion: true });
    render(<App store={store} />);
    await screen.findByText('Ledger status');
    expect(document.querySelector('.panel-spider')).toBeNull();
    cleanup();
    setSettings(store, { horror: 2, reducedMotion: false, effects: 'calm' });
    render(<App store={store} />);
    await screen.findByText('Ledger status');
    expect(document.querySelector('.panel-spider')).toBeNull();
  }, 30000);
});
