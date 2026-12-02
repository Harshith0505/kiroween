// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PART_RECTS } from '../render';
import { PetCanvas } from './PetCanvas';

HTMLCanvasElement.prototype.getContext = (() => null) as never;
afterEach(cleanup);

/** The console now shows the 160x120 canvas CSS-scaled. Clicks must still map to the same sprite cells. */
describe('PetCanvas hit testing at a scaled display size', () => {
  const S = 4;
  const OX = 50; // starting x of the creature before any walk
  const OY = 106 - 22 * S + 10;

  it.each([1, 4.5])('maps a click on the horns to head.horns at %sx display scale', (scale) => {
    const onPart = vi.fn();
    const onBody = vi.fn();
    render(<PetCanvas stage="mutated" vessel="ember" layers={['head.horns']} sleeping={false} mood={50} corruption={40} reducedMotion horror={0} label="pet" onPart={onPart} onBody={onBody} />);
    const c = screen.getByRole('img') as HTMLCanvasElement;
    c.getBoundingClientRect = () => ({ left: 10, top: 20, width: 160 * scale, height: 120 * scale, right: 0, bottom: 0, x: 10, y: 20, toJSON: () => ({}) });
    const r = PART_RECTS['head.horns'];
    const lx = OX + (r.x + 1.5) * S;
    const ly = OY + (r.y + 1.5) * S;
    fireEvent.click(c, { clientX: 10 + lx * scale, clientY: 20 + ly * scale });
    expect(onPart).toHaveBeenCalledWith('head.horns');
    // The plain belly is the body, not a part.
    fireEvent.click(c, { clientX: 10 + (OX + 10 * S) * scale, clientY: 20 + (OY + 12 * S) * scale });
    expect(onBody).toHaveBeenCalledTimes(1);
  });
});

/** A 2D context that accepts every call, so the animated loop runs in jsdom. */
function fakeContext(): CanvasRenderingContext2D {
  const grad = { addColorStop: () => {} };
  return new Proxy({} as Record<string | symbol, unknown>, {
    get: (t, k) => (k in t ? t[k] : k === 'createRadialGradient' || k === 'createLinearGradient' ? () => grad : () => {}),
    set: (t, k, v) => ((t[k] = v), true),
  }) as unknown as CanvasRenderingContext2D;
}

describe('PetCanvas motion keeps clicks on the drawn creature', () => {
  const S = 4;
  type El = HTMLCanvasElement & { __pose?: { x: number; y: number; sx: number; sy: number; lean: number; facingLeft: boolean } };
  let queue: FrameRequestCallback[] = [];
  let now = 0;
  const realGet = HTMLCanvasElement.prototype.getContext;
  const setup = () => {
    queue = [];
    now = 0;
    HTMLCanvasElement.prototype.getContext = (() => fakeContext()) as never;
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => (queue.push(cb), queue.length));
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
  };
  const advance = (ms: number) => {
    for (let t = 0; t < ms; t += 34) {
      now += 34;
      const q = queue;
      queue = [];
      q.forEach((cb) => cb(now));
    }
  };
  afterEach(() => {
    HTMLCanvasElement.prototype.getContext = realGet;
    vi.restoreAllMocks();
  });

  it('moves the creature over time and a click on the drawn horns still hits them', () => {
    setup();
    const onPart = vi.fn();
    const onBody = vi.fn();
    render(<PetCanvas stage="mutated" vessel="ember" layers={['head.horns']} sleeping={false} mood={80} energy={90} corruption={40} reducedMotion={false} horror={1} label="pet" onPart={onPart} onBody={onBody} />);
    const c = screen.getByRole('img') as El;
    c.getBoundingClientRect = () => ({ left: 0, top: 0, width: 160, height: 120, right: 160, bottom: 120, x: 0, y: 0, toJSON: () => ({}) });
    const xs = new Set<number>();
    // Each click also pokes it (a recoil and a short settle), so leave time between clicks for it to wander.
    for (let i = 0; i < 30; i++) {
      advance(i % 3 === 0 ? 4000 : 170);
      const d = c.__pose!;
      xs.add(d.x);
      // Aim at the middle of the horns as drawn: apply the same squash around the feet and the lean.
      const r = PART_RECTS['head.horns'];
      const gx = r.x + r.w / 2;
      const sxCell = d.facingLeft ? 20 - gx : gx;
      const fx = d.x + 40;
      const fy = d.y + 76;
      const uy = d.y + (r.y + 2.5) * S;
      const y = fy - (fy - uy) * d.sy;
      const up = Math.max(0, Math.min(1, (fy - uy) / 88));
      const x = fx + (d.x + sxCell * S - fx) * d.sx + d.lean * up;
      fireEvent.click(c, { clientX: x, clientY: y });
    }
    expect(xs.size).toBeGreaterThan(1);
    expect(onPart).toHaveBeenCalledTimes(30);
    expect(onPart.mock.calls.every(([id]) => id === 'head.horns')).toBe(true);
    expect(onBody).not.toHaveBeenCalled();
  });

  it('stays put under reduced motion and stops asking for frames', () => {
    setup();
    render(<PetCanvas stage="ghost" vessel="ember" layers={[]} sleeping={false} mood={80} corruption={0} reducedMotion horror={2} label="pet" />);
    const c = screen.getByRole('img') as El;
    advance(34);
    expect(queue).toHaveLength(0);
    expect(c.__pose).toMatchObject({ x: 50, y: 106 - 22 * S + 10, sx: 1, sy: 1, lean: 0, facingLeft: false });
  });
});
