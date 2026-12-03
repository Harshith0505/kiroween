import { useEffect, useMemo, useRef, useState } from 'react';
import { formatMoney } from '../util';
import type { GameState } from '../ui/state';
import type { Resolver } from './aggregate';
import { buildWrapped, MONTH_SHORT, wrappedLine, wrappedYears } from './wrapped';
import type { WrappedYear } from './wrapped';

const PAGES = ['Your year', 'Places', 'Hotspots', 'Categories', 'Month by month', 'The verdict'] as const;

/**
 * Goblin Wrapped: a short year in review as story cards with Previous and Next (also the arrow keys on the card).
 * It describes recorded spending only. Under reduced motion or Calm the cards change without any animation.
 */
export function GoblinWrapped({ state, resolve, catName, still }: { state: GameState; resolve: Resolver; catName: (id: string) => string; still: boolean }) {
  const years = useMemo(() => wrappedYears(state.transactions), [state.transactions]);
  const [year, setYear] = useState<number | null>(years[0] ?? null);
  const [page, setPage] = useState(0);
  const [dir, setDir] = useState<'next' | 'prev'>('next');
  const card = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (moved.current) card.current?.focus();
    moved.current = false;
  }, [page]);
  const w = useMemo(() => (year !== null ? buildWrapped(state.transactions, state.config, year, resolve) : null), [state.transactions, state.config, year, resolve]);
  if (!w || year === null) return <p className="small">Goblin Wrapped needs at least one recorded transaction.</p>;
  const go = (n: number) => {
    const next = Math.max(0, Math.min(PAGES.length - 1, n));
    if (next === page) return;
    setDir(next > page ? 'next' : 'prev');
    moved.current = true;
    setPage(next);
  };
  return (
    <section className={`wrapped ${still ? 'still' : ''}`} aria-label={`Goblin Wrapped ${year}`}>
      <div className="wrapped-top">
        <label className="atlas-period">
          <span>Year</span>
          <select value={year} onChange={(e) => (setYear(Number(e.target.value)), setPage(0))}>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        <p className="wrapped-count" aria-live="polite">
          Card {page + 1} of {PAGES.length}: {PAGES[page]}
        </p>
      </div>
      <div
        ref={card}
        className={`wrapped-card page-${page} dir-${dir}`}
        key={`${year}-${page}`}
        tabIndex={-1}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') go(page + 1);
          else if (e.key === 'ArrowLeft') go(page - 1);
          else return;
          e.preventDefault();
        }}
      >
        <WrappedPage page={page} w={w} state={state} catName={catName} />
      </div>
      <div className="wrapped-nav">
        <button type="button" className="btn alt" onClick={() => go(page - 1)} disabled={page === 0}>
          Previous
        </button>
        <span className="wrapped-dots" aria-hidden>
          {PAGES.map((p, i) => (
            <i key={p} className={i === page ? 'on' : ''} />
          ))}
        </span>
        <button type="button" className="btn" onClick={() => go(page + 1)} disabled={page === PAGES.length - 1}>
          Next
        </button>
      </div>
      <p className="help wrapped-foot">A receipt names a place. It does not show anyone was there. Totals use the same rules as Status: transfers and income are left out. The year total and the place and category totals net each refund against spending in the same year. The month bars count a refund in the month it arrives, so they can add up to more than the year total.</p>
    </section>
  );
}

function WrappedPage({ page, w, state, catName }: { page: number; w: WrappedYear; state: GameState; catName: (id: string) => string }) {
  if (page === 0)
    return (
      <>
        <p className="wk">Goblin Wrapped {w.year}</p>
        <h3 className="wh">Your {w.year} in recorded spending</h3>
        <p className="wbig num" data-cents={w.totalCents}>
          {formatMoney(w.totalCents)}
        </p>
        <p className="wsub">
          across {w.count} receipts · {formatMoney(w.agg.mappedCents)} of it on the map, {formatMoney(w.agg.unmappedCents)} without a location
        </p>
      </>
    );
  if (page === 1)
    return (
      <>
        <p className="wk">Places</p>
        <h3 className="wh">
          {w.cities.length} cit{w.cities.length === 1 ? 'y' : 'ies'} and {w.countries.length} countr{w.countries.length === 1 ? 'y' : 'ies'} appear in your recorded spending
        </h3>
        {w.countries.length === 0 ? (
          <p className="wsub">No receipt this year has a location the bundled map knows. Add places in the Ledger.</p>
        ) : (
          <>
            <ul className="wchips" aria-label="Cities">
              {w.cities.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
            <ul className="wchips countries" aria-label="Countries">
              {w.countries.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </>
        )}
      </>
    );
  if (page === 2) {
    const max = w.top[0]?.netCents ?? 1;
    return (
      <>
        <p className="wk">Hotspots</p>
        <h3 className="wh">The biggest hotspots of {w.year}</h3>
        {w.top.length === 0 ? (
          <p className="wsub">Nothing mapped yet this year.</p>
        ) : (
          <ol className="wrank">
            {w.top.map((p, i) => (
              <li key={p.key}>
                <span className="wr-n">{i + 1}</span>
                <span className="wr-name">{p.label}</span>
                <span className="wr-bar" aria-hidden>
                  <i style={{ width: `${Math.max(6, (p.netCents / max) * 100)}%` }} />
                </span>
                <span className="wr-amt num">{formatMoney(p.netCents)}</span>
              </li>
            ))}
          </ol>
        )}
      </>
    );
  }
  if (page === 3) {
    const max = w.categories[0]?.[1] ?? 1;
    return (
      <>
        <p className="wk">Categories</p>
        <h3 className="wh">Most expensive categories</h3>
        <ol className="wrank">
          {w.categories.map(([c, v], i) => (
            <li key={c}>
              <span className="wr-n">{i + 1}</span>
              <span className="wr-name">{catName(c)}</span>
              <span className="wr-bar cat" aria-hidden>
                <i style={{ width: `${Math.max(6, (v / max) * 100)}%` }} />
              </span>
              <span className="wr-amt num">{formatMoney(v)}</span>
            </li>
          ))}
        </ol>
      </>
    );
  }
  if (page === 4) {
    const max = Math.max(1, ...w.months.map((m) => m.cents));
    return (
      <>
        <p className="wk">Month by month</p>
        <h3 className="wh">{w.busiestMonth !== null ? `${MONTH_SHORT[w.busiestMonth]} had the most recorded spending` : 'No spending recorded this year'}</h3>
        <svg className="wchart" viewBox="0 0 360 150" role="img" aria-label={`Monthly recorded spending in ${w.year}: ${w.months.map((m) => `${MONTH_SHORT[m.month]} ${formatMoney(m.cents)}`).join(', ')}`}>
          {w.months.map((m, i) => {
            const h = Math.round((m.cents / max) * 110);
            const x = 6 + i * 29.5;
            return (
              <g key={m.month}>
                <rect x={x} y={124 - h} width={22} height={Math.max(h, m.cents > 0 ? 2 : 0)} rx={3} className={m.month === w.busiestMonth ? 'peak' : ''} />
                <rect x={x} y={124} width={22} height={1.5} className="base" />
                <text x={x + 11} y={140} textAnchor="middle">
                  {MONTH_SHORT[m.month][0]}
                </text>
              </g>
            );
          })}
        </svg>
        <ul className="wmonths">
          {w.months
            .filter((m) => m.cents > 0)
            .map((m) => (
              <li key={m.month}>
                <span>{MONTH_SHORT[m.month]}</span> <span className="num">{formatMoney(m.cents)}</span>
              </li>
            ))}
        </ul>
        <p className="help wmonths-note">
          Refunds are counted in the month they are received. A month can show less than that month's purchases, or even zero, if it holds a refund for an earlier purchase. The year total nets everything, so the monthly bars can add up to more than the year total.
        </p>
      </>
    );
  }
  return (
    <>
      <p className="wk">The verdict</p>
      <h3 className="wh">{state.pet.name} reviews {w.year}</h3>
      <p className="wquote">
        <span aria-hidden>“</span>
        {wrappedLine(state.pet.personality, w, catName, state.pet.name)}
        <span aria-hidden>”</span>
      </p>
      <p className="wsub">Just a game. Not financial advice.</p>
    </>
  );
}
