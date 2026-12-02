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
