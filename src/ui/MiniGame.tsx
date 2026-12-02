import { useState } from 'react';
import { SHRED_TARGET, canPlayToday, shredBonus } from '../pet';
import type { MiniGameState } from '../pet';

const RECEIPT_NAMES = ['Mystery fee', 'Late fee', 'Extra napkin', 'Foam surcharge', 'Free trial', 'Gift wrap', 'Warranty', 'Rounding up', 'Tiny cable', 'Sticker pack', 'Loyalty card', 'Spare charger'];

export interface MiniGameProps {
  game: MiniGameState;
  today: string;
  reduced: boolean;
  creature: string;
  onClaim: (shredded: number) => void;
}

/**
 * Feed the Goblin. The receipts are made up, never the user's transactions. Each receipt is a real
 * button, so the game works with keyboard and screen readers. Under reduced motion there is no
 * tapping or animation: one button shreds a whole stack.
 */
export function MiniGame({ game, today, reduced, creature, onClaim }: MiniGameProps) {
  const [shredded, setShredded] = useState<number[]>([]);
  const [claimed, setClaimed] = useState<number | null>(null);
  const available = canPlayToday(game, today) && claimed === null;

  if (!available) {
    const n = claimed ?? game.best;
    return (
      <section className="minigame" aria-label="Feed the Goblin">
        <h4>Feed the Goblin</h4>
        <p role="status">{claimed !== null ? `${creature} ate ${claimed} receipts and is pleased.` : `${creature} is full of paper today. Come back tomorrow.`}</p>
        <p className="small">
          Rounds played: {game.plays}. Best: {Math.max(game.best, n)} of {SHRED_TARGET}.
        </p>
      </section>
    );
  }

  const bonus = shredBonus(shredded.length);
  const claim = (n: number) => {
    setClaimed(n);
    onClaim(n);
  };

  return (
    <section className="minigame" aria-label="Feed the Goblin">
      <h4>Feed the Goblin</h4>
      <p className="small">Once a day, feed {creature} some made-up receipts for a small mood boost. These are not your transactions.</p>
      {reduced ? (
        <div className="row">
          <button type="button" className="btn" onClick={() => claim(SHRED_TARGET)}>
            Shred a stack of receipts
          </button>
        </div>
      ) : (
        <>
          <div className="receipts" role="group" aria-label="Receipts to shred">
            {RECEIPT_NAMES.slice(0, SHRED_TARGET).map((name, i) => {
              const gone = shredded.includes(i);
              return (
                <button key={name} type="button" className={`receipt ${gone ? 'shredded' : ''}`} disabled={gone} aria-label={`Shred receipt: ${name}`} onClick={() => setShredded((l) => [...l, i])}>
                  {name}
                </button>
              );
            })}
          </div>
          <p role="status" className="small">
            Shredded {shredded.length} of {SHRED_TARGET}. Mood bonus so far: +{bonus.mood}.
          </p>
          <div className="row">
            <button type="button" className="btn" disabled={shredded.length === 0} onClick={() => claim(shredded.length)}>
              Feed {creature}
            </button>
            <button type="button" className="btn alt" onClick={() => claim(SHRED_TARGET)}>
              Shred all at once
            </button>
          </div>
        </>
      )}
    </section>
  );
}
