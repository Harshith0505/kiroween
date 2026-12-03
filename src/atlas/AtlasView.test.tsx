// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultCategoryConfig, demoTransactions, summarize } from '../finance';
import { defaultState, derive } from '../ui/state';
import AtlasView from './AtlasView';
import { GlobeGL } from './GlobeGL';
import { LiteGlobe } from './LiteGlobe';

// A stand-in for globe.gl that records what the Atlas asks of it. jsdom has no WebGL.
const calls: string[] = [];
const removed: string[] = [];
vi.mock('globe.gl', () => {
  class FakeGlobe {
    canvas = document.createElement('canvas');
    constructor(el: HTMLElement) {
      el.appendChild(this.canvas);
      calls.push('new');
      const proxy: unknown = new Proxy(this, {
        get(t, k: string) {
          if (k in t) return (t as Record<string, unknown>)[k];
          return (..._a: unknown[]) => {
            calls.push(k);
            return k === 'pointOfView' && _a.length === 0 ? { lat: 0, lng: 0, altitude: 2 } : proxy;
          };
        },
      });
      return proxy as FakeGlobe;
    }
    globeMaterial() {
      return { color: { set: () => calls.push('material') } };
    }
    controls() {
      return {};
    }
    renderer() {
      return { forceContextLoss: () => calls.push('forceContextLoss'), domElement: this.canvas };
    }
    scene() {
      return {};
    }
    _destructor() {
      calls.push('_destructor');
    }
  }
  return { default: FakeGlobe };
});

const config = defaultCategoryConfig();
const state = { ...defaultState(0), onboarded: true, transactions: demoTransactions(), settings: { ...defaultState(0).settings, reducedMotion: true } };
const d = derive(state, '2025-03-30');
const cents = (el: Element | null) => Number(el?.getAttribute('data-cents'));

beforeEach(() => {
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
  calls.length = 0;
  removed.length = 0;
});
afterEach(cleanup);

describe('Haunted Atlas view', () => {
  it('shows totals that add up, a place list, receipts that match, and period switching', async () => {
    const { container } = render(<AtlasView state={state} d={d} onNav={() => {}} />);
    await screen.findByText('Total spending');
    // No WebGL in jsdom: the Lite map is used and says so.
    expect(screen.getByText('WebGL is not available, so the Lite map is shown.')).toBeTruthy();
    const totals = () => [...container.querySelectorAll('.atlas-totals dd')].map(cents);
    const [total, mapped, unmapped] = totals();
    expect(total).toBe(summarize(state.transactions, config, d.ctx.period).netSpendCents);
    expect(mapped + unmapped).toBe(total);
    // Still mode reveals the top place at once and selects it.
    expect(await screen.findByRole('status')).toBeTruthy();
    expect(container.querySelector('.reveal-place')?.textContent).toBe('Lisbon, Portugal');
    const places = within(screen.getByRole('region', { name: 'Places' }));
    fireEvent.click(places.getByRole('button', { name: /^Lyon, France/ }));
    const detail = within(screen.getByRole('region', { name: 'Selected place' }));
    expect(detail.getByText('Lyon, France')).toBeTruthy();
    const net = cents(screen.getByRole('region', { name: 'Selected place' }).querySelector('.ad-amt .num'));
    const show = detail.queryByText(/^Show all/);
    if (show) fireEvent.click(show);
    const amounts = [...screen.getByRole('region', { name: 'Selected place' }).querySelectorAll('.slip-amt')].map((e) => Number(e.textContent!.replace(/[$,]/g, '')) * 100);
    expect(Math.round(-amounts.reduce((a, b) => a + b, 0))).toBe(net);
    // Every period keeps mapped + unmapped = total and changes the numbers.
    const select = screen.getByLabelText('Period') as HTMLSelectElement;
    const seen = new Set<number>();
    for (const o of [...select.options]) {
      fireEvent.change(select, { target: { value: o.value } });
      const [t, m, u] = totals();
      expect(m + u).toBe(t);
      seen.add(t);
    }
    expect([...select.options].map((o) => o.textContent)).toEqual(['This month (March 2025)', 'This year (2025)', 'All time']);
    expect(seen.size).toBe(2); // this year equals all time for the single-year demo
    // A country-level place and the country itself are different selections.
    fireEvent.change(select, { target: { value: 'month' } });
    fireEvent.click(within(screen.getByRole('region', { name: 'Places' })).getByRole('button', { name: /^Portugal \(country level\)/ }));
    const regionNet = cents(screen.getByRole('region', { name: 'Selected place' }).querySelector('.ad-amt .num'));
    fireEvent.click(within(screen.getByRole('region', { name: 'Countries' })).getByRole('button', { name: /^Portugal/ }));
    const countryNet = cents(screen.getByRole('region', { name: 'Selected place' }).querySelector('.ad-amt .num'));
    expect(regionNet).toBe(1840);
    expect(countryNet).toBeGreaterThan(regionNet);
    // Not on the map lists the unrecognized texts.
    expect(container.querySelector('.atlas-unmapped')?.textContent).toContain('Valencia');
  });

  it('keyboard: arrows turn the globe, Enter selects the hotspot nearest the centre', async () => {
    render(<AtlasView state={state} d={d} onNav={() => {}} />);
    await screen.findByText('Total spending');
    await screen.findByRole('status');
    const stage = screen.getByRole('group', { name: /Globe of recorded spending/ });
    fireEvent.click(within(screen.getByRole('region', { name: 'Places' })).getByRole('button', { name: /^Madrid, Spain/ }));
    fireEvent.keyDown(stage, { key: 'ArrowLeft' });
    fireEvent.keyDown(stage, { key: 'ArrowRight' });
    fireEvent.keyDown(stage, { key: '+' });
    fireEvent.keyDown(stage, { key: '-' });
    fireEvent.keyDown(stage, { key: 'Enter' });
    expect(within(screen.getByRole('region', { name: 'Selected place' })).getByText('Madrid, Spain')).toBeTruthy();
  });

  it('Goblin Wrapped pages forward and back with buttons and arrow keys', async () => {
    render(<AtlasView state={state} d={d} onNav={() => {}} />);
    await screen.findByText('Total spending');
    fireEvent.click(screen.getByRole('button', { name: 'Goblin Wrapped' }));
    expect(await screen.findByText('Card 1 of 7: Your year')).toBeTruthy();
    expect(screen.getByText(/opens your 2025/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Previous' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Your 2025 in recorded spending')).toBeTruthy();
    expect(cents(document.querySelector('.wbig'))).toBe(summarize(state.transactions, config, { start: '2025-01-01', end: '2025-12-31' }).netSpendCents);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText(/appear in your recorded spending/)).toBeTruthy();
    expect(screen.getByText('The biggest hotspots of 2025')).toBeTruthy();
    fireEvent.keyDown(document.querySelector('.wrapped-card')!, { key: 'ArrowRight' });
    expect(screen.getByText('Most expensive categories')).toBeTruthy();
    fireEvent.keyDown(document.querySelector('.wrapped-card')!, { key: 'ArrowLeft' });
    expect(screen.getByText('Card 3 of 7: Places')).toBeTruthy();
    for (let i = 0; i < 7; i++) fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Card 7 of 7: The summary')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Next' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('horror 0 draws no fog or creatures; horror 2 draws one creature per top hotspot (at most 3)', async () => {
    const calm = { ...state, settings: { ...state.settings, horror: 0 as const } };
    const a = render(<AtlasView state={calm} d={d} onNav={() => {}} />);
    await screen.findByText('Total spending');
    expect(a.container.querySelector('.atlas-fog')).toBeNull();
    expect(a.container.querySelectorAll('.critter')).toHaveLength(0);
    a.unmount();
    const b = render(<AtlasView state={state} d={d} onNav={() => {}} />);
    await screen.findByText('Total spending');
    expect(b.container.querySelector('.atlas-fog')).not.toBeNull();
    expect(b.container.querySelectorAll('.critter')).toHaveLength(3);
    expect(b.container.querySelector('.atlas.still')).not.toBeNull();
    expect((screen.getByRole('button', { name: 'Spin' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('an empty ledger offers Add expense instead of numbers', async () => {
    const empty = { ...state, transactions: [] };
    const onNav = vi.fn();
    render(<AtlasView state={empty} d={derive(empty, '2025-03-30')} onNav={onNav} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Add expense' }));
    expect(onNav).toHaveBeenCalledWith('add');
  });
});

const props = () => ({ features: [], hotspots: [], countryShare: new Map(), countryKeyByShape: new Map(), selected: null, onSelect: () => {}, still: true, spin: false, paused: false });

describe('globe cleanup (no leaks when leaving and reopening the Atlas)', () => {
  it('the WebGL globe is created once, paused while hidden, and fully disposed on unmount', async () => {
    const add = vi.spyOn(document, 'addEventListener');
    const rem = vi.spyOn(document, 'removeEventListener');
    for (let round = 0; round < 3; round++) {
      calls.length = 0;
      const r = render(<GlobeGL {...props()} />);
      await waitFor(() => expect(calls).toContain('new'));
      expect(calls).not.toContain('globeImageUrl');
      expect(calls).not.toContain('bumpImageUrl');
      expect(calls).toContain('polygonsData');
      r.rerender(<GlobeGL {...props()} paused />);
      expect(calls).toContain('pauseAnimation');
      const host = r.container.querySelector('.globe-gl')!;
      expect(host.querySelector('canvas')).not.toBeNull();
      r.unmount();
      expect(calls.filter((c) => c === '_destructor')).toHaveLength(1);
      expect(calls).toContain('forceContextLoss');
      expect(host.childElementCount).toBe(0);
    }
    const vis = (s: typeof add) => s.mock.calls.filter(([t]) => t === 'visibilitychange').map(([, f]) => f);
    const added = vis(add);
    expect(added.length).toBe(3);
    expect(added.every((f) => vis(rem).includes(f))).toBe(true);
    add.mockRestore();
    rem.mockRestore();
  });

  it('the Lite map removes every listener and stops its loop on unmount', () => {
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 7);
    const caf = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    const r = render(<LiteGlobe {...props()} still={false} spin />);
    const cv = r.container.querySelector('canvas')!;
    const rem = vi.spyOn(cv, 'removeEventListener');
    const docRem = vi.spyOn(document, 'removeEventListener');
    act(() => r.unmount());
    expect(rem.mock.calls.map(([t]) => t).sort()).toEqual(['pointercancel', 'pointerdown', 'pointermove', 'pointerup', 'wheel']);
    expect(docRem.mock.calls.some(([t]) => t === 'visibilitychange')).toBe(true);
    expect(caf).toHaveBeenCalledWith(7);
    raf.mockRestore();
    caf.mockRestore();
    docRem.mockRestore();
  });
});

