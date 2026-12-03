// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { Backdrop, eyeCount, shadowEyes } from './Haunt';

describe('haunted backdrop', () => {
  afterEach(cleanup);
  it('has no watching eyes at horror 0, and at most three pairs as the stage corrupts', () => {
    expect(eyeCount('possession', 0)).toBe(0);
    expect(eyeCount('ghost', 2)).toBe(1);
    expect(eyeCount('glitching', 2)).toBe(1);
    expect(eyeCount('mutated', 2)).toBe(2);
    expect(eyeCount('possession', 2)).toBe(3);
    expect(eyeCount('possession', 1)).toBe(1);
    expect(eyeCount('possession', 3)).toBe(3);
  });

  it('is one composed scene: window, moon, light pool, shelves, lamp and counter', () => {
    const { container } = render(<Backdrop stage="ghost" horror={2} still={false} />);
    for (const sel of ['.bd-window .bd-glass', '.bd-frame', '.bd-moon', '.bd-pool', '.bd-shelf.left', '.bd-shelf.right', '.bd-lamp', '.bd-counter', '.bd-fog']) expect(container.querySelector(sel), sel).not.toBeNull();
    // The old scattered clutter is gone (the spider came back in refine pass 2 as one right-margin detail).
    expect(container.querySelector('.bd-garland, .bd-motes, .bd-fall, .bd-web, .eye-pair')).toBeNull();
  });

  it('horror 0 stays calm: no eyes, turning toy, window ghost, cracks or moon face', () => {
    const { container } = render(<Backdrop stage="possession" horror={0} still={false} />);
    const bd = container.querySelector('.backdrop')!;
    expect(bd.getAttribute('aria-hidden')).toBe('true');
    expect(bd.querySelector('.bd-moon')).not.toBeNull();
    expect(bd.querySelectorAll('.shelf-eyes')).toHaveLength(0);
    expect(bd.querySelector('.toy-head.turns, .bd-ghost, .bd-cracks, .moon-face')).toBeNull();
  });

  it('is the same scene when still (reduced motion or Calm), without the moving ghost or moth', () => {
    const { container } = render(<Backdrop stage="possession" horror={3} still />);
    expect(container.querySelector('.backdrop.still')).not.toBeNull();
    expect(container.querySelector('.bd-ghost, .moth')).toBeNull();
    expect(container.querySelectorAll('.shelf-eyes')).toHaveLength(3);
    expect(container.querySelector('.bd-cracks')).not.toBeNull();
    expect(container.querySelector('.bd-window .bd-glass')).not.toBeNull();
  });

  it('takes no focus and the moon and cabinet Easter eggs only call back when wired', () => {
    const onPoke = vi.fn();
    const { container, rerender } = render(<Backdrop stage="ghost" horror={2} still={false} onPoke={onPoke} />);
    expect(container.querySelectorAll('button, a, [tabindex]')).toHaveLength(0);
    fireEvent.click(container.querySelector('.bd-moon')!);
    fireEvent.click(container.querySelector('.cab.pokeable')!);
    expect(onPoke.mock.calls).toEqual([['moon'], ['cabinet']]);
    rerender(<Backdrop stage="ghost" horror={2} still={false} />);
    expect(container.querySelector('.pokeable')).toBeNull();
  });

  it('frames the panel column with a living scene, gated by horror', () => {
    const { container, rerender } = render(<Backdrop stage="possession" horror={2} still={false} />);
    for (const sel of ['.bd-right .bd-rwall', '.bd-rlight', '.bd-sign', '.bd-spider', '.bd-geyes.red', '.bd-scraps .scrap', '.bd-bats .bat', '.bd-rpeek', '.bd-rghost', '.bd-register', '.bd-fog2']) expect(container.querySelector(sel), sel).not.toBeNull();
    expect(container.querySelector('.bd-sign')?.textContent).toBe('NO REFUNDS');
    rerender(<Backdrop stage="possession" horror={0} still={false} />);
    // Horror 0: calmer. Light, fog, scraps, the register and a steady OPEN LATE sign; nothing that watches or creeps.
    expect(container.querySelector('.bd-spider, .bd-geyes, .bd-bats, .bd-rpeek, .bd-rghost')).toBeNull();
    expect(container.querySelector('.bd-scraps')).not.toBeNull();
    expect(container.querySelector('.bd-sign')?.textContent).toBe('OPEN LATE');
    expect(shadowEyes('possession', 0)).toBe(0);
    expect(shadowEyes('ghost', 3)).toBe(0);
    expect(shadowEyes('mutated', 2)).toBe(1);
  });

  it('keeps the right-side composition static when still: no scraps, bats, peeker or drifting ghost', () => {
    const { container } = render(<Backdrop stage="possession" horror={3} still />);
    expect(container.querySelector('.bd-scraps, .bd-bats, .bd-rpeek, .bd-rghost')).toBeNull();
    expect(container.querySelector('.bd-spider')).not.toBeNull();
    expect(container.querySelector('.bd-rlight')).not.toBeNull();
  });
});
