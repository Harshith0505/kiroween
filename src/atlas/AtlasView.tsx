import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Transaction } from '../finance';
import { playSfx } from '../interaction';
import { formatMoney } from '../util';
import { Icon } from '../ui/Icons';
import { ReceiptSlip } from '../ui/Receipts';
import type { Derived, GameState } from '../ui/state';
import { aggregateAtlas, atlasPeriods, memoResolver, topCategories } from './aggregate';
import type { AtlasAggregate, Bucket } from './aggregate';
import { loadAtlasData, lookupPlace } from './gazetteer';
import type { AtlasData } from './gazetteer';
import { GlobeGL, hasWebGL } from './GlobeGL';
import type { GlobeHandle, GlobeProps } from './globeTypes';
import { LiteGlobe } from './LiteGlobe';
import { hotspotsOf, nearestHotspot, PALETTE } from './scene';
import type { Hotspot } from './scene';
import { placeLine } from './wrappedCalculations';
import { GoblinWrapped } from './Wrapped';
import './atlas.css';

export interface AtlasViewProps {
  state: GameState;
  d: Derived;
  onNav: (v: string) => void;
}

type Selection = { kind: 'place' | 'country'; key: string; label: string; bucket: Bucket | null; lat: number; lng: number; level: string };

const SHOWN_RECEIPTS = 6;
const receiptsWord = (n: number) => `${n} receipt${n === 1 ? '' : 's'}`;

/**
 * The Haunted Atlas: an optional geographic view of recorded spending. The globe is drawn from bundled Natural
 * Earth data; locations are free text on transactions, resolved locally. Totals use the finance module's own
 * semantics (see aggregate.ts), so on-the-map plus without-a-location always equals the period's total.
 */
export default function AtlasView({ state, d, onNav }: AtlasViewProps) {
  const [data, setData] = useState<AtlasData | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [mode, setMode] = useState<'atlas' | 'wrapped'>('atlas');
  const [periodId, setPeriodId] = useState('month');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const webgl = useMemo(() => hasWebGL(), []);
  const [lite, setLite] = useState(!webgl);
  const [glFailed, setGlFailed] = useState(false);
  const [spin, setSpin] = useState(true);
  const [ready, setReady] = useState(false);
  const [reveal, setReveal] = useState<{ id: string; label: string; cents: number; period: string } | null>(null);
  const [announce, setAnnounce] = useState('');
  const [allReceipts, setAllReceipts] = useState(false);
  const globe = useRef<GlobeHandle>(null);
  const revealed = useRef('');

  const st = state.settings;
  const still = st.reducedMotion || st.effects === 'calm';
  const horror = st.horror;
  const catName = useCallback((id: string) => state.config.categories.find((c) => c.id === id)?.name ?? id, [state.config]);

  useEffect(() => {
    let live = true;
    loadAtlasData()
      .then((x) => live && setData(x))
      .catch(() => live && setLoadError(true));
    return () => {
      live = false;
    };
  }, []);

  const resolve = useMemo(() => (data ? memoResolver((t) => lookupPlace(data.gazetteer, t)) : null), [data]);
  const periods = useMemo(() => atlasPeriods(state.transactions, d.asOf, d.ctx.period), [state.transactions, d.asOf, d.ctx.period]);
  const period = periods.find((p) => p.id === periodId) ?? periods[0];
  const agg: AtlasAggregate | null = useMemo(() => (resolve ? aggregateAtlas(state.transactions, period.period, resolve) : null), [resolve, state.transactions, period]);
  const hotspots = useMemo(() => (agg ? hotspotsOf(agg) : []), [agg]);
  const { countryShare, countryKeyByShape } = useMemo(() => {
    const share = new Map<string, number>();
    const byShape = new Map<string, string>();
    if (data) for (const c of data.gazetteer.countries.values()) if (c.shapeName) byShape.set(c.shapeName, `country:${c.key}`);
    if (agg) {
      const max = agg.countries.reduce((m, c) => Math.max(m, c.netCents), 0);
      for (const c of agg.countries) if (c.shapeName && max > 0) share.set(c.shapeName, c.netCents / max);
    }
    return { countryShare: share, countryKeyByShape: byShape };
  }, [data, agg]);
  const txById = useMemo(() => new Map(state.transactions.map((t) => [t.id, t])), [state.transactions]);

  const selection: Selection | null = useMemo(() => {
    if (!selectedKey || !agg || !data) return null;
    if (selectedKey.startsWith('country:')) {
      const c = data.gazetteer.countries.get(selectedKey.slice(8));
      if (!c) return null;
      const b = agg.countries.find((x) => x.key === selectedKey) ?? null;
      return { kind: 'country', key: selectedKey, label: c.name, bucket: b, lat: c.lat, lng: c.lon, level: 'Country, all places in it' };
    }
    const p = agg.places.find((x) => x.key === selectedKey);
    if (!p) return null;
    return { kind: 'place', key: p.key, label: p.label, bucket: p, lat: p.lat, lng: p.lon, level: p.level === 'city' ? 'City' : 'Country level (no city given or the city is not in the bundled map)' };
  }, [selectedKey, agg, data]);

  const select = useCallback(
    (key: string, fly = true) => {
      setSelectedKey(key);
      setAllReceipts(false);
      playSfx('blip');
      if (!fly || !data) return;
      const at = key.startsWith('country:') ? data.gazetteer.countries.get(key.slice(8)) : null;
      const h = hotspots.find((x) => x.key === key);
      const lat = h?.lat ?? at?.lat;
      const lng = h?.lng ?? at?.lon;
      if (lat !== undefined && lng !== undefined) globe.current?.flyTo(lat, lng, still ? 0 : 900);
    },
    [data, hotspots, still],
  );

  // Announce the selection for screen readers.
  useEffect(() => {
    if (!selection) return;
    const b = selection.bucket;
    setAnnounce(b ? `${selection.label}: ${formatMoney(b.netCents)} recorded spending, ${receiptsWord(b.count)}, ${period.label}.` : `${selection.label}: no recorded spending in ${period.label}.`);
  }, [selection, period.label]);

  // The dramatic reveal: once per period, turn to the place with the most recorded spending and select it.
  const top = agg?.topPlace ?? null;
  useEffect(() => {
    if (mode !== 'atlas' || !ready || !agg) return;
    const id = `${period.id}|${top?.key ?? ''}|${top?.netCents ?? 0}`;
    if (revealed.current === id) return;
    revealed.current = id;
    if (!top) {
      setReveal(null);
      return;
    }
    setSelectedKey(top.key);
    setAllReceipts(false);
    setReveal({ id, label: top.label, cents: top.netCents, period: period.label });
    globe.current?.flyTo(top.lat, top.lon, still ? 0 : 1800);
    if (!still && horror > 0) playSfx('creak');
  }, [mode, ready, agg, top, period, still, horror]);

  // A globe that was just swapped (Lite map on or off) starts at its home view: turn it back to the selection.
  const useLiteNow = lite || glFailed;
  useEffect(() => {
    if (ready && selection) globe.current?.flyTo(selection.lat, selection.lng, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, useLiteNow]);

  const onKey = (e: React.KeyboardEvent) => {
    const g = globe.current;
    if (!g) return;
    const k = e.key;
    if (k === 'ArrowLeft') g.rotateBy(-12, 0);
    else if (k === 'ArrowRight') g.rotateBy(12, 0);
    else if (k === 'ArrowUp') g.rotateBy(0, 9);
    else if (k === 'ArrowDown') g.rotateBy(0, -9);
    else if (k === '+' || k === '=') g.zoomBy(0.8);
    else if (k === '-' || k === '_') g.zoomBy(1.25);
    else if (k === 'Home') g.reset();
    else if (k === 'Enter' || k === ' ') {
      const c = g.center();
      const h = nearestHotspot(hotspots, c.lat, c.lng);
      if (h) select(h.key, true);
      else setAnnounce('No hotspot near the centre of the globe. Turn it with the arrow keys, or use the list of places.');
    } else return;
    e.preventDefault();
  };

  if (loadError) return <p className="note atlas-error">The bundled map could not be loaded. Reload the page to try again.</p>;

  const useLite = useLiteNow;
  const globeProps: GlobeProps | null = data
    ? { features: data.features, hotspots, countryShare, countryKeyByShape, selected: selectedKey, onSelect: (k) => select(k, false), still, spin, paused: mode !== 'atlas', onReady: () => setReady(true), onError: () => (setGlFailed(true), setReady(false)) }
    : null;
  const critters = horror > 0 ? Math.min(3, hotspots.length) : 0;
  const receipts: Transaction[] = selection?.bucket ? selection.bucket.txIds.map((id) => txById.get(id)!).filter(Boolean).sort((a, b) => b.date.localeCompare(a.date) || (b.time ?? '').localeCompare(a.time ?? '') || b.id.localeCompare(a.id)) : [];
  const shownReceipts = allReceipts ? receipts : receipts.slice(0, SHOWN_RECEIPTS);
  const empty = state.transactions.length === 0;

  return (
    <div className={`atlas mode-${mode} ${still ? 'still' : ''} horror-${horror}`}>
      <div className="atlas-bar">
        <h2 className="atlas-title">{mode === 'atlas' ? 'The Haunted Atlas' : 'Goblin Wrapped'}</h2>
        <div className="atlas-modes" role="group" aria-label="Atlas or Wrapped">
          <button type="button" className="seg" aria-pressed={mode === 'atlas'} onClick={() => setMode('atlas')}>
            Haunted Atlas
          </button>
          <button type="button" className="seg" aria-pressed={mode === 'wrapped'} onClick={() => setMode('wrapped')}>
            Goblin Wrapped
          </button>
        </div>
        {mode === 'atlas' && (
          <label className="atlas-period">
            <span>Period</span>
            <select value={period.id} onChange={(e) => setPeriodId(e.target.value)}>
              {periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {mode === 'wrapped' && data && resolve && <GoblinWrapped state={state} resolve={resolve} catName={catName} still={still} horror={horror} layers={d.mutations.flatMap((m) => m.layers)} />}
      {mode === 'wrapped' && !data && <p className="small">Unrolling the bundled map…</p>}

      <div className="atlas-main" hidden={mode !== 'atlas'}>
        <div className="atlas-stage-wrap">
          <div
            className="atlas-stage"
            tabIndex={0}
            role="group"
            aria-roledescription="interactive globe"
            aria-label={`Globe of recorded spending, ${period.label}`}
            aria-describedby="atlas-keys"
            onKeyDown={onKey}
          >
            {globeProps && (useLite ? <LiteGlobe ref={globe} {...globeProps} /> : <GlobeGL ref={globe} {...globeProps} />)}
            {!data && <p className="atlas-loading">Unrolling the bundled map…</p>}
            {horror > 0 && (
              <div className={`atlas-fog fog-${horror}`} aria-hidden>
                <i />
                <i />
              </div>
            )}
            {critters > 0 && (
              <div className="atlas-critters" aria-hidden>
                {hotspots.slice(0, critters).map((h, i) => (
                  <span key={h.key} className={`critter critter-${i} tier-${h.tier}`} />
                ))}
              </div>
            )}
            {reveal && mode === 'atlas' && (
              <div className="atlas-reveal" key={reveal.id} role="status">
                <span className="reveal-k">Largest hotspot · {reveal.period}</span>
                <strong className="reveal-place">{reveal.label}</strong>
                <span className="reveal-amt num">{formatMoney(reveal.cents)}</span>
                <span className="reveal-note">most recorded spending</span>
                <button type="button" className="reveal-x" aria-label="Hide the reveal" onClick={() => setReveal(null)}>
                  ×
                </button>
              </div>
            )}
          </div>
          <div className="atlas-tools" role="group" aria-label="Globe controls">
            <button type="button" className="gbtn" aria-label="Zoom in" title="Zoom in (+)" onClick={() => globe.current?.zoomBy(0.8)}>
              +
            </button>
            <button type="button" className="gbtn" aria-label="Zoom out" title="Zoom out (−)" onClick={() => globe.current?.zoomBy(1.25)}>
              −
            </button>
            <button type="button" className="gbtn wide" onClick={() => globe.current?.reset()} title="Back to the starting view (Home)">
              Reset
            </button>
            <button type="button" className="gbtn wide" aria-pressed={spin && !still} disabled={still} onClick={() => setSpin(!spin)} title={still ? 'Idle spin is off with reduced motion or Calm effects' : 'Slow idle rotation'}>
              Spin
            </button>
            <button type="button" className="gbtn wide" aria-pressed={useLite} disabled={!webgl || glFailed} onClick={() => (setLite(!lite), setReady(false))} title={webgl && !glFailed ? 'A lighter map without WebGL' : 'WebGL is not available here, so the Lite map is shown'}>
              Lite map
            </button>
          </div>
          <div className="atlas-legend" aria-label="Legend">
            <span className="lg-row">
              <i style={{ background: PALETTE.low }} /> smaller
            </span>
            <span className="lg-row">
              <i style={{ background: PALETTE.mid }} /> middle
            </span>
            <span className="lg-row">
              <i style={{ background: PALETTE.high }} /> largest
            </span>
            <span className="lg-note">Colour and ring size show the amount compared with the largest place in this period. Nothing else.</span>
          </div>
          <p id="atlas-keys" className="sr-only">
            Arrow keys turn the globe, plus and minus zoom, Home resets, Enter selects the hotspot nearest the centre. Every hotspot is also in the list of places.
          </p>
          {(!webgl || glFailed) && <p className="small atlas-lite-note">WebGL is not available, so the Lite map is shown.</p>}
        </div>

        <aside className="atlas-side" aria-label="Spending by place">
          {empty ? (
            <div className="atlas-empty">
              <p>No recorded spending to map yet.</p>
              <button type="button" className="btn" onClick={() => onNav('add')}>
                Add expense
              </button>
            </div>
          ) : (
            agg && (
              <>
                <dl className="atlas-totals" aria-label={`Totals, ${period.label}`}>
                  <div className="tot tot-all">
                    <dt>Total spending</dt>
                    <dd className="num" data-cents={agg.totalCents}>
                      <span className="tot-amt">{formatMoney(agg.totalCents)}</span>
                      <span className="tot-n">{receiptsWord(agg.spendingCount)}</span>
                    </dd>
                  </div>
                  <div className="tot tot-mapped">
                    <dt>On the map</dt>
                    <dd className="num" data-cents={agg.mappedCents}>
                      <span className="tot-amt">{formatMoney(agg.mappedCents)}</span>
                      <span className="tot-n">{receiptsWord(agg.mappedCount)}</span>
                    </dd>
                  </div>
                  <div className="tot tot-unmapped">
                    <dt>Without a location</dt>
                    <dd className="num" data-cents={agg.unmappedCents}>
                      <span className="tot-amt">{formatMoney(agg.unmappedCents)}</span>
                      <span className="tot-n">{receiptsWord(agg.unmapped.count)}</span>
                    </dd>
                  </div>
                </dl>
                <p className="atlas-tops small">
                  {agg.topPlace ? (
                    <>
                      Most recorded spending: <b>{agg.topPlace.label}</b>
                      {agg.topCountry && (
                        <>
                          {' '}
                          · top country <b>{agg.topCountry.name}</b>
                        </>
                      )}
                    </>
                  ) : (
                    'No receipt in this period has a location the bundled map knows.'
                  )}
                </p>

                {selection ? (
                  <PlaceDetail selection={selection} periodLabel={period.label} catName={catName} state={state} receipts={shownReceipts} total={receipts.length} onAll={() => setAllReceipts(true)} rank={agg.places.findIndex((p) => p.key === selection.key)} />
                ) : (
                  <p className="small atlas-hint">Choose a hotspot on the globe or a place below.</p>
                )}

                <PlaceList title="Places" items={hotspots} selected={selectedKey} onPick={(k) => select(k)} />
                {agg.countries.length > 0 && (
                  <PlaceList
                    title="Countries"
                    items={agg.countries.filter((c) => c.netCents > 0).map((c) => ({ key: c.key, label: c.name, netCents: c.netCents, count: c.count }))}
                    selected={selectedKey}
                    onPick={(k) => select(k)}
                  />
                )}
                {agg.unmapped.count > 0 && (
                  <details className="atlas-unmapped">
                    <summary>
                      Not on the map: {receiptsWord(agg.unmapped.count)}, {formatMoney(agg.unmappedCents)}
                    </summary>
                    <ul className="small">
                      {agg.unmapped.noLocation > 0 && <li>{agg.unmapped.noLocation} with no location (online services and the like).</li>}
                      {agg.unmapped.unrecognized.map((u) => (
                        <li key={u.text}>
                          “{u.text}” ({u.count}): not in the bundled map, or ambiguous. It stays as text.
                        </li>
                      ))}
                    </ul>
                    <button type="button" className="btn tiny alt" onClick={() => onNav('ledger')}>
                      Set locations in the Ledger
                    </button>
                  </details>
                )}
                <p className="help atlas-privacy">
                  <Icon name="lock" size={12} /> Locations stay in this browser. The map is drawn from data bundled with the app. A receipt names a place; it does not show anyone was there.
                </p>
              </>
            )
          )}
        </aside>
      </div>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
    </div>
  );
}

function PlaceList({ title, items, selected, onPick }: { title: string; items: Pick<Hotspot, 'key' | 'label' | 'netCents' | 'count'>[]; selected: string | null; onPick: (key: string) => void }) {
  if (items.length === 0) return null;
  return (
    <section className="atlas-list" aria-label={title}>
      <h3>
        {title} <span className="num">({items.length})</span>
      </h3>
      <ul>
        {items.map((h) => (
          <li key={h.key}>
            <button type="button" className="place-btn" aria-pressed={selected === h.key} onClick={() => onPick(h.key)}>
              <span className="pb-name">{h.label}</span>
              <span className="pb-amt num">{formatMoney(h.netCents)}</span>
              <span className="pb-n">{receiptsWord(h.count)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PlaceDetail({ selection, periodLabel, catName, state, receipts, total, onAll, rank }: { selection: Selection; periodLabel: string; catName: (id: string) => string; state: GameState; receipts: Transaction[]; total: number; onAll: () => void; rank: number }) {
  const b = selection.bucket;
  const cats = b ? topCategories(b, 4) : [];
  const maxCat = cats[0]?.[1] ?? 1;
  return (
    <section className="atlas-detail" aria-label="Selected place">
      <p className="ad-k">{selection.level}</p>
      <h3 className="ad-name">{selection.label}</h3>
      {!b || b.count === 0 ? (
        <p className="small">No recorded spending here in {periodLabel}.</p>
      ) : (
        <>
          <p className="ad-amt">
            <span className="num" data-cents={b.netCents}>
              {formatMoney(b.netCents)}
            </span>
            <span className="ad-sub">
              {' '}
              recorded spending · {b.purchaseCount} purchase{b.purchaseCount === 1 ? '' : 's'}
              {b.refundCount ? `, ${b.refundCount} refund${b.refundCount === 1 ? '' : 's'}` : ''}
            </span>
          </p>
          {b.ownNetCents !== b.netCents && (
            <p className="help ad-adjust">
              The receipts here add up to {formatMoney(b.ownNetCents)}. The amount above also nets refunds recorded at other places in the same category, the same way the Status totals do.
            </p>
          )}
          {cats.length > 0 && (
            <ul className="ad-cats" aria-label="Categories">
              {cats.map(([c, v]) => (
                <li key={c}>
                  <span className="ac-name">{catName(c)}</span>
                  <span className="ac-bar" aria-hidden>
                    <i style={{ width: `${Math.max(4, (v / maxCat) * 100)}%` }} />
                  </span>
                  <span className="ac-amt num">{formatMoney(v)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="ad-goblin">
            <span aria-hidden>“</span>
            {placeLine(state.pet.personality, { ...b, label: selection.label }, catName, Math.max(0, rank))}
            <span aria-hidden>”</span> <span className="ad-who">— {state.pet.name}</span>
          </p>
          <h4>
            Receipts <span className="num">({total})</span>
          </h4>
          <ol className="slips atlas-slips" aria-label={`Receipts for ${selection.label}, newest first`}>
            {receipts.map((t) => (
              <ReceiptSlip key={t.id} t={t} category={catName(t.category)} place={selection.kind === 'country' ? t.location : undefined} />
            ))}
          </ol>
          {total > receipts.length && (
            <button type="button" className="btn tiny alt" onClick={onAll}>
              Show all {total} receipts
            </button>
          )}
        </>
      )}
    </section>
  );
}
