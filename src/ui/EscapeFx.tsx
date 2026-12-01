import { useEffect, useRef } from 'react';
import { defaultSprite, drawPet } from '../render';
import type { VesselId } from '../render';

/**
 * Parts of the creature escaping the console: a claw and eyes drawn outside the shell.
 * Decorative only, never intercepts the pointer, never covers controls.
 */
export function EscapeFx({ vessel, reduced }: { vessel: VesselId; reduced: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext?.('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 80, 80);
    const st = { ...defaultSprite(), stage: 'possession' as const, vessel, layers: ['arms.claws', 'head.horns'], mood: 10, reducedMotion: true };
    drawPet(ctx, st, 4, 0, 0);
  }, [vessel]);
  return (
    <div className={`escape ${reduced ? 'still' : ''}`} aria-hidden="true">
      <canvas ref={ref} width={80} height={88} className="peek" />
      <div className="eyes-out">
        <i />
        <i />
      </div>
      <div className="claw" />
    </div>
  );
}
