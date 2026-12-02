// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { Backdrop, eyeCount } from './Haunt';

describe('haunted backdrop', () => {
  afterEach(cleanup);
  it('has no watching eyes at horror 0 and more eyes as the stage corrupts', () => {
    expect(eyeCount('possession', 0)).toBe(0);
    expect(eyeCount('ghost', 2)).toBe(1);
    expect(eyeCount('glitching', 2)).toBe(2);
    expect(eyeCount('mutated', 2)).toBe(4);
    expect(eyeCount('possession', 2)).toBe(6);
    expect(eyeCount('possession', 1)).toBe(2);
    expect(eyeCount('possession', 3)).toBe(7);
  });

  it('horror 0 keeps only the calm scenery: no eyes, cobwebs, falling debris, ghost or cracks', () => {
    const { container } = render(<Backdrop stage="possession" horror={0} still={false} />);
    const bd = container.querySelector('.backdrop')!;
    expect(bd.getAttribute('aria-hidden')).toBe('true');
    expect(bd.querySelector('.bd-moon')).not.toBeNull();
    expect(bd.querySelectorAll('.eye-pair')).toHaveLength(0);
    expect(bd.querySelector('.bd-web, .bd-fall, .bd-ghost, .bd-cracks, .moon-face')).toBeNull();
  });

  it('is static when still (reduced motion or Calm): no rising motes, falling debris or crossing ghost', () => {
    const { container } = render(<Backdrop stage="possession" horror={3} still />);
    expect(container.querySelector('.backdrop.still')).not.toBeNull();
    expect(container.querySelector('.bd-motes, .bd-fall, .bd-ghost')).toBeNull();
    expect(container.querySelectorAll('.eye-pair')).toHaveLength(7);
    expect(container.querySelector('.bd-cracks')).not.toBeNull();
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
});
