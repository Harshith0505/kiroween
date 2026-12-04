import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { playSfx } from '../interaction';
import { formatMoney } from '../util';
import { CornerWeb } from '../ui/Haunt';
import { PetCanvas } from '../ui/PetCanvas';
import { downloadBlob } from '../ui/download';
import type { GameState } from '../ui/state';
import type { Resolver } from './aggregate';
import { buildWrapped, MONTH_SHORT, wrappedLine, wrappedStory, wrappedYears } from './wrappedCalculations';
import type { WrappedStory, WrappedYear } from './wrappedCalculations';

/** Story cards in order. The theme names the card's palette in atlas.css. */
export const STORY_CARDS = [
  { title: 'Your year', theme: 'moon' },
  { title: 'The total', theme: 'coins' },
  { title: 'Places', theme: 'passport' },
  { title: 'Categories', theme: 'receipts' },
  { title: 'Month by month', theme: 'chart' },
  { title: 'The verdict', theme: 'verdict' },
  { title: 'The summary', theme: 'share' },
] as const;

/** Auto-advance (only after the user presses Play, only when motion is allowed): time per card. */
export const STORY_MS = 7000;
const TICK_MS = 100;
const COUNT_MS = 1100;
const HOLD_MS = 350;

export interface WrappedProps {
  state: GameState;
  resolve: Resolver;
  catName: (id: string) => string;
  /** Reduced motion or Calm: no auto-advance, no count-up, no motion. */
  still: boolean;
  horror?: number;
  /** Mutation layers for drawing the creature as it looks now. */
  layers?: string[];
}

/**
 * Goblin Wrapped: the year in recorded spending as story cards. Segmented progress bars on top, tap the left or right
 * half of a card (or ArrowLeft and ArrowRight, or Previous and Next) to move. Play starts auto-advance, which pauses
 * while the pointer is on the card, while the card has focus or while it is held down. It describes recorded spending
 * only: a receipt names a place, never a visit.
 */
export function GoblinWrapped({ state, resolve, catName, still, horror = state.settings.horror, layers = [] }: WrappedProps) {
  const years = useMemo(() => wrappedYears(state.transactions), [state.transactions]);
  const [year, setYear] = useState<number | null>(years[0] ?? null);
  const [page, setPage] = useState(0);
  const [dir, setDir] = useState<'next' | 'prev'>('next');
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const card = useRef<HTMLElement>(null);
  const moved = useRef(false);
  const hover = useRef(false);
  const focus = useRef(false);
  const held = useRef<number | null>(null);
  const suppressClick = useRef(false);
  const last = STORY_CARDS.length - 1;

  useEffect(() => {
    if (moved.current) card.current?.focus({ preventScroll: true });
    moved.current = false;
  }, [page]);

  const w = useMemo(() => (year !== null ? buildWrapped(state.transactions, state.config, year, resolve) : null), [state.transactions, state.config, year, resolve]);
  const story = useMemo(() => (w ? wrappedStory(w) : null), [w]);

  const go = useCallback(
    (n: number, user = true) => {
      const next = Math.max(0, Math.min(last, n));
      if (next === page) return;
      setDir(next > page ? 'next' : 'prev');
      moved.current = user;
      setPage(next);
      setProgress(0);
      if (user) playSfx('blip');
    },
    [last, page],
  );

  // Auto-advance: never under reduced motion or Calm, and paused on hover, focus or hold.
  const auto = playing && !still;
  useEffect(() => {
    if (!auto) return;
    const t = setInterval(() => {
      const hold = hover.current || focus.current || held.current !== null;
      setPaused(hold);
      if (hold) return;
      setProgress((p) => Math.min(1, p + TICK_MS / STORY_MS));
    }, TICK_MS);
    return () => clearInterval(t);
  }, [auto]);
  useEffect(() => {
    if (!auto || progress < 1) return;
    if (page >= last) {
      setPlaying(false);
      setProgress(0);
    } else go(page + 1, false);
  }, [auto, progress, page, last, go]);
  useEffect(() => {
    if (still) setPlaying(false);
  }, [still]);

  if (!w || !story || year === null) return <p className="small">Goblin Wrapped needs at least one recorded transaction.</p>;
  const label = `Card ${page + 1} of ${STORY_CARDS.length}: ${STORY_CARDS[page].title}`;
  const theme = STORY_CARDS[page].theme;

  const onCardClick = (e: React.MouseEvent<HTMLElement>) => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    if ((e.target as HTMLElement).closest('button, a, select, input, label')) return;
    const r = e.currentTarget.getBoundingClientRect();
    if (r.width === 0) return;
    go(e.clientX - r.left < r.width / 2 ? page - 1 : page + 1);
  };

  return (
    <section className={`wrapped ${still ? 'still' : ''} horror-${horror}`} aria-label={`Goblin Wrapped ${year}`}>
      <div className="wrapped-top">
        <label className="atlas-period">
          <span>Year</span>
          <select value={year} onChange={(e) => (setYear(Number(e.target.value)), setPage(0), setProgress(0), setPlaying(false))}>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        <p className="wrapped-count" aria-live="polite">
          {label}
        </p>
      </div>
      <div className={`story theme-${theme}`}>
        <div className="story-bars" aria-hidden>
          {STORY_CARDS.map((c, i) => (
            <i key={c.title} className={i < page ? 'done' : i === page ? 'here' : ''}>
              <b style={{ width: `${i < page ? 100 : i === page ? (auto ? progress * 100 : 100) : 0}%` }} />
            </i>
          ))}
        </div>
        <section
          ref={card}
          className={`wrapped-card story-card page-${page} theme-${theme} dir-${dir}`}
          key={`${year}-${page}`}
          tabIndex={-1}
          aria-label={label}
          aria-roledescription="story card"
          onClick={onCardClick}
          onPointerEnter={() => (hover.current = true)}
          onPointerLeave={() => {
            hover.current = false;
            held.current = null;
          }}
          onPointerDown={() => (held.current = Date.now())}
          onPointerUp={() => {
            if (held.current !== null && Date.now() - held.current > HOLD_MS) suppressClick.current = true;
            held.current = null;
          }}
          onFocus={() => (focus.current = true)}
          onBlur={() => (focus.current = false)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') go(page + 1);
            else if (e.key === 'ArrowLeft') go(page - 1);
            else return;
            e.preventDefault();
          }}
        >
          <StoryDeco theme={theme} />
          <div className="story-body">
            <StoryPage page={page} w={w} story={story} state={state} catName={catName} still={still} horror={horror} layers={layers} />
          </div>
          <span className="story-tap story-tap-prev" aria-hidden />
          <span className="story-tap story-tap-next" aria-hidden />
        </section>
      </div>
      <div className="wrapped-nav">
        <button type="button" className="btn alt" onClick={() => go(page - 1)} disabled={page === 0}>
          Previous
        </button>
        {!still && (
          <button type="button" className="btn alt story-play" aria-pressed={playing} onClick={() => (setPlaying(!playing), setProgress(0))} title="Move to the next card by itself every few seconds. Pauses while you hover, focus or hold a card.">
            {playing ? (paused ? 'Paused' : 'Pause') : 'Play'}
          </button>
        )}
        <button type="button" className="btn" onClick={() => go(page + 1)} disabled={page === last}>
          Next
        </button>
      </div>
      <p className="help wrapped-foot">A receipt names a place. It does not show anyone was there. Totals use the same rules as Status: transfers and income are left out. The year total and the place and category totals net each refund against spending in the same year. The month bars count a refund in the month it arrives, so they can add up to more than the year total.</p>
    </section>
  );
}

/** Decorative pixel motifs per card. Creepy ones (eyes, drips) are hidden at horror 0 by CSS. */
function StoryDeco({ theme }: { theme: string }) {
  return (
    <div className={`story-deco deco-${theme}`} aria-hidden>
      {theme === 'moon' && (
        <>
          <i className="sd-moon" />
          <i className="sd-star s1" />
          <i className="sd-star s2" />
          <i className="sd-star s3" />
          <i className="sd-eyes creepy" />
        </>
      )}
      {theme === 'coins' && [0, 1, 2, 3, 4, 5].map((i) => <i key={i} className={`sd-coin c${i}`} />)}
      {theme === 'passport' && <i className="sd-stamp-ring" />}
      {theme === 'receipts' && [0, 1, 2].map((i) => <i key={i} className={`sd-receipt r${i}`} />)}
      {theme === 'chart' && <i className="sd-grid" />}
      {theme === 'verdict' && <i className="sd-drip creepy" />}
      {theme === 'share' && (
        <>
          <CornerWeb corner="tl" size={72} />
          <i className="sd-moon small" />
          <i className="sd-coin c1" />
        </>
      )}
    </div>
  );
}

/** The annual total counts up from zero, or sits still under reduced motion or Calm. */
function CountUp({ cents, still }: { cents: number; still: boolean }) {
  const [shown, setShown] = useState(still ? cents : 0);
  useEffect(() => {
    if (still) {
      setShown(cents);
      return;
    }
    const start = Date.now();
    setShown(0);
    const t = setInterval(() => {
      const k = Math.min(1, (Date.now() - start) / COUNT_MS);
      const eased = 1 - (1 - k) ** 3;
      setShown(k >= 1 ? cents : Math.round(cents * eased));
      if (k >= 1) clearInterval(t);
    }, 33);
    return () => clearInterval(t);
  }, [cents, still]);
  return (
    <>
      <p className="wbig num" data-cents={cents} aria-hidden>
        {formatMoney(shown)}
      </p>
      <p className="sr-only">{formatMoney(cents)}</p>
    </>
  );
}

function Creature({ state, layers, horror, big }: { state: GameState; layers: string[]; horror: number; big?: boolean }) {
  return (
    <div className={`story-creature ${big ? 'big' : ''}`} aria-hidden>
      <PetCanvas stage={state.pet.stage} vessel={state.vessel} layers={layers} sleeping={false} mood={state.pet.mood} corruption={state.pet.corruption} reducedMotion horror={horror} label={`${state.pet.name}`} still />
    </div>
  );
}

function StoryPage({ page, w, story, state, catName, still, horror, layers }: { page: number; w: WrappedYear; story: WrappedStory; state: GameState; catName: (id: string) => string; still: boolean; horror: number; layers: string[] }) {
  const name = state.pet.name;
  if (page === 0)
    return (
      <div className="sp-intro">
        <p className="wk">Goblin Wrapped {w.year}</p>
        <h3 className="wh wh-xl">
          {name} opens your {w.year}
        </h3>
        <div className="sp-lid">
          <Creature state={state} layers={layers} horror={horror} />
        </div>
        <p className="wsub">
          {w.count} receipts and {story.placesCounted} place{story.placesCounted === 1 ? '' : 's'} on the map. The goblin kept every single one.
        </p>
        <p className="story-hint">Tap the right side or press Next</p>
      </div>
    );
  if (page === 1)
    return (
      <>
        <p className="wk">The total</p>
        <h3 className="wh">Your {w.year} in recorded spending</h3>
        <CountUp cents={w.totalCents} still={still} />
        <p className="wsub">
          across {w.count} receipts · {formatMoney(w.agg.mappedCents)} of it on the map, {formatMoney(w.agg.unmappedCents)} without a location
        </p>
      </>
    );
  if (page === 2) {
    const [first, second, third] = w.top;
    const podium = [second, first, third].map((p, i) => ({ p, rank: [2, 1, 3][i] })).filter((x) => x.p);
    return (
      <>
        <p className="wk">Haunted passport</p>
        <h3 className="wh">
          {w.cities.length} cit{w.cities.length === 1 ? 'y' : 'ies'} and {w.countries.length} countr{w.countries.length === 1 ? 'y' : 'ies'} appear in your recorded spending
        </h3>
        <p className="wsub">{story.placesCounted} place{story.placesCounted === 1 ? '' : 's'} counted on the map</p>
        <h4 className="wsh">The biggest hotspots of {w.year}</h4>
        {w.top.length === 0 ? (
          <p className="wsub">Nothing mapped yet this year. Add places in the Ledger.</p>
        ) : (
          <ol className="wpodium">
            {podium.map(({ p, rank }) => (
              <li key={p.key} className={`pod pod-${rank}`} value={rank}>
                <span className="pod-name">{p.label}</span>
                <span className="pod-amt num">{formatMoney(p.netCents)}</span>
                <span className="pod-step" aria-hidden>
                  {rank}
                </span>
              </li>
            ))}
          </ol>
        )}
        {w.countries.length > 0 && (
          <div className="wstamps">
            <ul className="wchips stamps" aria-label="Cities">
              {w.cities.map((c, i) => (
                <li key={c} style={{ ['--tilt' as string]: `${((i * 37) % 11) - 5}deg` }}>
                  {c}
                </li>
              ))}
            </ul>
            <ul className="wchips stamps countries" aria-label="Countries">
              {w.countries.map((c, i) => (
                <li key={c} style={{ ['--tilt' as string]: `${((i * 53) % 9) - 4}deg` }}>
                  {c}
                </li>
              ))}
            </ul>
          </div>
        )}
      </>
    );
  }
  if (page === 3) {
    const max = w.categories[0]?.[1] ?? 1;
    return (
      <>
        <p className="wk">Most fed</p>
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
    const max = story.monthMax;
    return (
      <>
        <p className="wk">Month by month</p>
        <h3 className="wh">{w.busiestMonth !== null ? `${MONTH_SHORT[w.busiestMonth]} had the most recorded spending` : 'No spending recorded this year'}</h3>
        <svg className="wchart" viewBox="0 0 360 150" shapeRendering="crispEdges" role="img" aria-label={`Monthly recorded spending in ${w.year}: ${w.months.map((m) => `${MONTH_SHORT[m.month]} ${formatMoney(m.cents)}`).join(', ')}`}>
          {w.months.map((m, i) => {
            // Pixel bars: heights snap to 6 px blocks.
            const h = m.cents > 0 ? Math.max(6, Math.round(((m.cents / max) * 108) / 6) * 6) : 0;
            const x = 6 + i * 29.5;
            const peak = m.month === w.busiestMonth;
            return (
              <g key={m.month}>
                <rect x={x} y={124 - h} width={22} height={h} className={peak ? 'peak' : ''} />
                {h > 6 && <rect x={x} y={124 - h} width={22} height={4} className={peak ? 'cap peak-cap' : 'cap'} />}
                <rect x={x} y={124} width={22} height={2} className="base" />
                <text x={x + 11} y={140} textAnchor="middle" className={peak ? 'peak-t' : ''}>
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
              <li key={m.month} className={m.month === w.busiestMonth ? 'peak' : ''}>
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
  if (page === 5)
    return (
      <div className="sp-verdict">
        <Creature state={state} layers={layers} horror={horror} big />
        <div>
          <p className="wk">The verdict</p>
          <h3 className="wh">
            {name} reviews {w.year}
          </h3>
          <p className="wquote">
            <span aria-hidden>“</span>
            {wrappedLine(state.pet.personality, w, catName, name)}
            <span aria-hidden>”</span>
          </p>
          <p className="wsub">Just a game. Not financial advice.</p>
        </div>
      </div>
    );
  return <ShareCard w={w} story={story} catName={catName} name={name} />;
}

export interface ShareFacts {
  year: number;
  total: string;
  topPlace: string;
  topCategory: string;
}

export const shareFacts = (w: WrappedYear, story: WrappedStory, catName: (id: string) => string): ShareFacts => ({
  year: w.year,
  total: formatMoney(w.totalCents),
  topPlace: story.topPlace?.label ?? 'No mapped place',
  topCategory: story.topCategory ? catName(story.topCategory.id) : 'Nothing in particular',
});

export const SHARE_W = 360;
export const SHARE_H = 480;
const PIXEL = "'Silkscreen', 'Lucida Console', monospace";
const BODY = "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";

/** Paint the Wrapped share card from the four facts the summary card shows. It cannot see transactions or merchants. */
export function drawWrappedCard(ctx: CanvasRenderingContext2D, f: ShareFacts): void {
  const bg = typeof ctx.createLinearGradient === 'function' ? ctx.createLinearGradient(0, 0, 0, SHARE_H) : null;
  if (bg && typeof bg.addColorStop === 'function') {
    bg.addColorStop(0, '#3c1d45');
    bg.addColorStop(0.55, '#18123a');
    bg.addColorStop(1, '#07060b');
    ctx.fillStyle = bg;
  } else ctx.fillStyle = '#18123a';
  ctx.fillRect(0, 0, SHARE_W, SHARE_H);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  for (let y = 0; y < SHARE_H; y += 3) ctx.fillRect(0, y, SHARE_W, 1);
  ctx.fillStyle = '#ecd95c';
  ctx.fillRect(SHARE_W - 92, 34, 52, 52);
  ctx.fillStyle = '#18123a';
  ctx.fillRect(SHARE_W - 76, 34, 36, 36);
  ctx.strokeStyle = '#b6ff3b';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, SHARE_W - 16, SHARE_H - 16);
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#b6ff3b';
  ctx.font = `bold 22px ${PIXEL}`;
  ctx.fillText('GOBLIN WRAPPED', 28, 36);
  ctx.fillStyle = '#ede8f5';
  ctx.font = `bold 40px ${PIXEL}`;
  ctx.fillText(String(f.year), 28, 70);
  const row = (k: string, v: string, y: number, size: number) => {
    ctx.fillStyle = '#b9a3e8';
    ctx.font = `bold 12px ${PIXEL}`;
    ctx.fillText(k.toUpperCase(), 28, y);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${size}px ${BODY}`;
    ctx.fillText(v.slice(0, 26), 28, y + 20);
  };
  row('Recorded spending', f.total, 150, 34);
  row('Top place', f.topPlace, 238, 22);
  row('Most fed', f.topCategory, 312, 22);
  ctx.fillStyle = '#b9b0c9';
  ctx.font = `12px ${BODY}`;
  ctx.fillText('A game. Not financial advice.', 28, SHARE_H - 44);
}

function ShareCard({ w, story, catName, name }: { w: WrappedYear; story: WrappedStory; catName: (id: string) => string; name: string }) {
  const f = shareFacts(w, story, catName);
  const ref = useRef<HTMLCanvasElement | null>(null);
  const download = () => {
    const c = ref.current ?? document.createElement('canvas');
    ref.current = c;
    c.width = SHARE_W;
    c.height = SHARE_H;
    const ctx = c.getContext?.('2d');
    if (!ctx || typeof c.toBlob !== 'function') return;
    drawWrappedCard(ctx, f);
    c.toBlob((blob) => blob && downloadBlob(blob, `goblin-wrapped-${f.year}.png`), 'image/png');
  };
  return (
    <div className="sp-share">
      <p className="wk">The summary</p>
      <h3 className="wh">
        {name}'s {f.year}, in one card
      </h3>
      <dl className="wshare">
        <div className="ws-year">
          <dt>Year</dt>
          <dd className="num">{f.year}</dd>
        </div>
        <div className="ws-total">
          <dt>Recorded spending</dt>
          <dd className="num">{f.total}</dd>
        </div>
        <div>
          <dt>Top place</dt>
          <dd>{f.topPlace}</dd>
        </div>
        <div>
          <dt>Most fed</dt>
          <dd>{f.topCategory}</dd>
        </div>
      </dl>
      <button type="button" className="btn tiny alt story-download" onClick={download} title="Saves these four facts as a PNG made on this device. No merchants or other amounts.">
        Download card
      </button>
    </div>
  );
}
