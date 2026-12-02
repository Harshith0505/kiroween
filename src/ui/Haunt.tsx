import { useEffect, useRef } from 'react';
import type { Stage } from '../pet';

/**
 * Decorative haunted scenery: the abandoned arcade behind the app, the device's stickers and charm, the dripping
 * logo and the goblins that peek from behind things. All of it is aria-hidden, never takes keyboard focus and
 * never changes game or ledger state. Motion is CSS only (transform and opacity) and stops under reduced motion
 * and the Calm visual-effects setting. Gating by horror and stage is done here (what exists) and in haunt.css (how it moves).
 */

/** Pixel sprites as character maps. Each letter is a palette colour, '.' is empty. */
const SPRITES = {
  ghost: {
    rows: ['...wwww...', '..wwwwww..', '.wwwwwwww.', 'wweewweeww', 'wweewweeww', 'wwwwwwwwww', 'wwwwmmwwww', 'wwwwwwwwww', 'wwwwwwwwww', 'w.ww..ww.w'],
    pal: { w: '#e6f7ee', e: '#1b1424', m: '#3a2c48' },
  },
  goblin: {
    rows: ['g..........g', 'gg..gggg..gg', '.gggggggggg.', '.ggeeggeegg.', '.ggepggpegg.', '.gggggggggg.', '.ggdtddtdgg.', '..gggggggg..', '...gggggg...'],
    pal: { g: '#7bc043', d: '#2d4a12', e: '#ecd95c', p: '#120a0a', t: '#f4efe0' },
  },
  coin: {
    rows: ['..yyyy..', '.yoooyy.', 'yyoyyyyy', 'yyoyyyyy', 'yyoyyyyy', 'yyoyyyyy', '.yoooyy.', '..yyyy..'],
    pal: { y: '#ecd95c', o: '#9a7a1c' },
  },
  receipt: {
    rows: ['pppppppp', 'pllpllpp', 'pppppppp', 'pllllppp', 'pppppppp', 'pllplllp', 'pppppppp', 'ppllllpp', 'pppppppp', 'p.pp.pp.', '.p..p..p'],
    pal: { p: '#e8e2d0', l: '#8a8270' },
  },
  skull: {
    rows: ['.ssss.', 'ssssss', 's.ss.s', 'ssssss', '.s.s.s', '.ssss.'],
    pal: { s: '#e8e2d0' },
  },
} as const;

type SpriteName = keyof typeof SPRITES;

export function Sprite({ name, px = 2, className }: { name: SpriteName; px?: number; className?: string }) {
  const { rows, pal } = SPRITES[name];
  const paths: Record<string, string> = {};
  rows.forEach((r, y) => {
    for (let x = 0; x < r.length; x++) {
      const c = r[x];
      if (c !== '.') paths[c] = (paths[c] ?? '') + `M${x} ${y}h1v1h-1z`;
    }
  });
  const w = rows[0].length;
  const h = rows.length;
  return (
    <svg className={`sprite ${className ?? ''}`} width={w * px} height={h * px} viewBox={`0 0 ${w} ${h}`} shapeRendering="crispEdges" aria-hidden="true" focusable="false">
      {Object.entries(paths).map(([c, d]) => (
        <path key={c} d={d} fill={(pal as Record<string, string>)[c]} />
      ))}
    </svg>
  );
}

/** Tiny deterministic PRNG so the skyline is the same on every render and in every screenshot. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

const SKYLINE = (() => {
  const r = rng(666);
  const shapes: { d: string; windows: { x: number; y: number; lit: number }[] }[] = [];
  let x = -20;
  while (x < 1640) {
    const w = 46 + Math.floor(r() * 70);
    const h = 70 + Math.floor(r() * 150);
    const lean = Math.round((r() - 0.5) * 14);
    const top = 300 - h;
    // Crooked roofs: a peak, a slant or a broken flat top.
    const kind = r();
    let roof = `L${x + w + lean} ${top}`;
    if (kind < 0.33) roof = `L${x + w / 2 + lean} ${top - 18 - Math.floor(r() * 22)} L${x + w + lean} ${top}`;
    else if (kind < 0.6) roof = `L${x + w + lean} ${top + 14}`;
    const d = `M${x} 300 L${x + lean} ${top} ${roof} L${x + w} 300 Z`;
    const windows: { x: number; y: number; lit: number }[] = [];
    for (let wy = top + 14; wy < 280; wy += 22) {
      for (let wx = x + 8; wx < x + w - 10; wx += 16) {
        const v = r();
        if (v < 0.14) windows.push({ x: wx + Math.round(lean * ((300 - wy) / h)), y: wy, lit: v < 0.03 ? 2 : 1 });
      }
    }
    shapes.push({ d, windows });
    x += w - 4 + Math.floor(r() * 10);
  }
  return shapes;
})();

/** A dead garland of marquee bulbs sagging across the top of the room. */
const BULBS = (() => {
  const out: { x: number; y: number; kind: 'lit' | 'dead' | 'flicker' }[] = [];
  const seg = (p0: number[], p1: number[], p2: number[], n: number) => {
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const x = (1 - t) * (1 - t) * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0];
      const y = (1 - t) * (1 - t) * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1];
      out.push({ x, y, kind: 'lit' });
    }
  };
  seg([0, 6], [400, 70], [800, 14], 11);
  seg([800, 14], [1200, 70], [1600, 6], 11);
  out.forEach((b, i) => (b.kind = i % 7 === 3 ? 'flicker' : i % 5 === 1 ? 'dead' : 'lit'));
  return out;
})();

function Cabinet({ title, screen, className, broken, onClick }: { title: string; screen: string; className: string; broken?: boolean; onClick?: () => void }) {
  return (
    <svg className={`cab ${className} ${onClick ? 'pokeable' : ''}`} viewBox="0 0 120 300" preserveAspectRatio="xMidYMax meet" onClick={onClick} aria-hidden="true" focusable="false">
      <path className="cab-body" d="M14 36 L106 36 L108 300 L12 300 Z" />
      <path className="cab-side" d="M106 36 L114 44 L114 300 L108 300 Z" />
      <rect className="cab-marquee" x="8" y="10" width="104" height="28" rx="2" />
      <rect className="cab-marquee-lit" x="14" y="15" width="92" height="18" />
      <text className="cab-title" x="60" y="28" textAnchor="middle">
        {title}
      </text>
      <rect className="cab-bezel" x="20" y="52" width="80" height="72" rx="4" />
      <rect className={`cab-screen ${broken ? 'dead' : ''}`} x="26" y="58" width="68" height="60" />
      {broken ? (
        <path className="cab-crack" d="M40 58 L52 80 L46 92 L62 118 M52 80 L74 74 L90 90" />
      ) : (
        <text className="cab-text" x="60" y="93" textAnchor="middle">
          {screen}
        </text>
      )}
      <path className="cab-panel" d="M6 140 L114 140 L108 168 L12 168 Z" />
      <circle className="cab-btn" cx="34" cy="152" r="5" />
      <circle className="cab-btn b2" cx="52" cy="154" r="5" />
      <rect className="cab-stick" x="80" y="138" width="4" height="14" />
      <circle className="cab-btn b3" cx="82" cy="138" r="5" />
      <rect className="cab-door" x="42" y="200" width="36" height="52" rx="2" />
      <rect className="cab-slot" x="56" y="214" width="8" height="12" />
    </svg>
  );
}

export type HauntPoke = 'moon' | 'cabinet';

const EYE_SPOTS = [
  { x: 3, y: 14 },
  { x: 95.5, y: 34 },
  { x: 2.5, y: 58 },
  { x: 96, y: 72 },
  { x: 52, y: 95 },
  { x: 18, y: 90 },
  { x: 82, y: 92 },
];

/** How many pairs of eyes watch from the dark: none at horror 0, more as the creature corrupts. */
export function eyeCount(stage: Stage, horror: number): number {
  if (horror <= 0) return 0;
  const base = { ghost: 1, glitching: 2, mutated: 4, possession: 6 }[stage] ?? 1;
  const n = horror === 1 ? Math.min(base, 2) : horror >= 3 ? base + 1 : base;
  return Math.min(n, EYE_SPOTS.length);
}

/**
 * The haunted arcade behind every screen. Fixed, pointer-events none (except the moon and one cabinet, which squeak
 * when clicked if onPoke is given), aria-hidden and below all content. Static when `still` (reduced motion or Calm).
 */
export function Backdrop({ stage, horror, still, onPoke }: { stage: Stage; horror: number; still: boolean; onPoke?: (what: HauntPoke) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const creepy = horror > 0;
  const eyes = eyeCount(stage, horror);

  // Eyes follow the pointer. One passive listener, one rAF per frame at most, writes two CSS variables. Off when still.
  useEffect(() => {
    const el = ref.current;
    if (!el || still || !creepy) return;
    const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    if (mq?.matches) return;
    let raf = 0;
    let mx = 0;
    let my = 0;
    const move = (e: PointerEvent) => {
      mx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      my = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      if (!raf)
        raf = requestAnimationFrame(() => {
          raf = 0;
          el.style.setProperty('--mx', mx.toFixed(3));
          el.style.setProperty('--my', my.toFixed(3));
        });
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => {
      window.removeEventListener('pointermove', move);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [still, creepy]);

  // Pause every backdrop animation while the tab is hidden.
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof document === 'undefined') return;
    const sync = () => el.classList.toggle('paused', document.hidden);
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);

  return (
    <div ref={ref} className={`backdrop ${still ? 'still' : ''} ${creepy ? 'creepy' : 'calm-only'}`} aria-hidden="true">
      <div className="bd-sky" />
      <div className={`bd-moon hx ${onPoke ? 'pokeable' : ''}`} onClick={onPoke ? () => onPoke('moon') : undefined}>
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" focusable="false">
          <path className="moon-disc" d="M5 0h6v1h2v1h1v2h1v2h1v4h-1v2h-1v2h-1v1h-2v1H5v-1H3v-1H2v-2H1v-2H0V6h1V4h1V2h1V1h2z" />
          <path className="moon-crater" d="M4 4h2v2H4zM10 3h1v1h-1zM9 9h3v2H9zM3 10h1v1H3zM12 6h1v1h-1z" />
          {creepy && <path className="moon-face" d="M5 6h2v2H5zM10 6h2v2h-2zM5 11h1v1h1v-1h1v1h1v-1h1v1h1v-1h1v1h-1v1H6v-1H5z" />}
        </svg>
      </div>
      <svg className="bd-far" viewBox="0 0 1600 300" preserveAspectRatio="xMidYMax slice" focusable="false">
        <g className="wheel">
          <circle cx="1210" cy="150" r="92" />
          <circle cx="1210" cy="150" r="70" />
          {Array.from({ length: 10 }, (_, i) => {
            const a = (i / 10) * Math.PI * 2;
            return <line key={i} x1="1210" y1="150" x2={1210 + Math.cos(a) * 92} y2={150 + Math.sin(a) * 92} />;
          })}
          <path d="M1210 150 L1160 300 M1210 150 L1260 300" />
        </g>
        <path className="tent" d="M260 300 L330 196 L400 300 Z M330 196 L330 180" />
        {SKYLINE.map((s, i) => (
          <g key={i}>
            <path className="bld" d={s.d} />
            {s.windows.map((w, j) => (
              <rect key={j} className={`win ${w.lit === 2 ? 'win-hot' : ''} ${j % 4 === 0 ? 'win-flicker' : ''}`} x={w.x} y={w.y} width="7" height="9" />
            ))}
          </g>
        ))}
      </svg>
      <div className="bd-fog back hx" />
      <div className="bd-floor" />
      <div className="bd-cabs left">
        <Cabinet className="c2" title="GHOUL PONG" screen="1UP" broken />
        <Cabinet className="c1" title="DEBT-MAN" screen="INSERT DEBT" onClick={onPoke ? () => onPoke('cabinet') : undefined} />
      </div>
      <div className="bd-cabs right">
        <Cabinet className="c2" title="FRIGHT FIGHTER" screen="K.O." />
        <Cabinet className="c1" title="SPACE INVOICES" screen="GAME OVER" />
      </div>
      <svg className="bd-garland" viewBox="0 0 1600 80" preserveAspectRatio="xMidYMin slice" focusable="false">
        <path className="wire" d="M0 6 Q400 70 800 14 Q1200 70 1600 6" />
        {BULBS.map((b, i) => (
          <rect key={i} className={`bulb ${b.kind} hx`} x={b.x - 4} y={b.y + 2} width="8" height="10" rx="2" style={{ animationDelay: `${-(i * 1.7) % 11}s` }} />
        ))}
      </svg>
      <div className="bd-fog front hx" />
      {!still && (
        <div className="bd-motes">
          {Array.from({ length: 16 }, (_, i) => (
            <i key={i} className="hx" style={{ left: `${(i * 37 + 11) % 100}%`, animationDuration: `${14 + ((i * 7) % 12)}s`, animationDelay: `${-((i * 3.3) % 20)}s` }} />
          ))}
        </div>
      )}
      {creepy && !still && (
        <div className="bd-fall">
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i} className="hx" style={{ left: `${(i * 29 + 6) % 96}%`, animationDuration: `${22 + ((i * 5) % 14)}s`, animationDelay: `${-((i * 6.1) % 30)}s`, ['--sway' as string]: `${i % 2 ? 40 : -50}px`, ['--rot' as string]: `${i % 2 ? 300 : -220}deg` }}>
              <Sprite name={i % 3 === 1 ? 'receipt' : 'coin'} px={i % 3 === 1 ? 3 : 2} />
            </span>
          ))}
        </div>
      )}
      {creepy && (
        <>
          <svg className="bd-web tl" viewBox="0 0 160 160" focusable="false">
            <path d="M0 0 L160 30 M0 0 L120 90 M0 0 L70 140 M0 0 L20 160 M40 8 Q36 26 26 36 Q14 44 6 40 M80 15 Q72 50 52 72 Q30 88 12 80 M120 22 Q104 70 78 104 Q46 124 16 120" />
          </svg>
          <svg className="bd-web tr" viewBox="0 0 160 160" focusable="false">
            <path d="M0 0 L160 30 M0 0 L120 90 M0 0 L70 140 M0 0 L20 160 M40 8 Q36 26 26 36 Q14 44 6 40 M80 15 Q72 50 52 72 Q30 88 12 80 M120 22 Q104 70 78 104 Q46 124 16 120" />
          </svg>
          {horror >= 2 && (
            <div className="bd-spider hx">
              <i className="thread" />
              <i className="body" />
            </div>
          )}
          <div className="bd-eyes">
            {EYE_SPOTS.slice(0, eyes).map((p, i) => (
              <span key={i} className="eye-pair hx" style={{ left: `${p.x}%`, top: `${p.y}%`, animationDuration: `${18 + i * 5}s`, animationDelay: `${-i * 4}s` }}>
                <span className="eye-lids hx" style={{ animationDuration: `${6 + ((i * 3) % 7)}s`, animationDelay: `${-i * 1.3}s` }}>
                  <i>
                    <b />
                  </i>
                  <i>
                    <b />
                  </i>
                </span>
              </span>
            ))}
          </div>
          {!still && (
            <div className="bd-ghost hx">
              <span className="hx">
                <Sprite name="ghost" px={3} />
              </span>
            </div>
          )}
          {stage === 'possession' && (
            <svg className="bd-cracks hx" viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">
              <path d="M0 18 L6 22 L9 30 L15 33 M6 22 L4 34 M100 8 L93 14 L94 24 L88 30 M93 14 L86 12 M100 82 L92 78 L88 86 L80 88 M0 90 L8 86 L12 92" />
            </svg>
          )}
        </>
      )}
      <div className="bd-tint hx" />
      <div className="bd-vignette" />
    </div>
  );
}

/** Stickers, scratches, a bite and a dangling charm on the device shell. Purely decorative. */
export function DeviceDeco() {
  return (
    <div className="dev-deco" aria-hidden="true">
      <span className="charm hx">
        <i className="chain" />
        <Sprite name="skull" px={3} />
      </span>
      <span className="sticker s-property">PROPERTY OF ???</span>
      <span className="sticker s-midnight">DO NOT FEED AFTER MIDNIGHT</span>
      <span className="bite" />
      <span className="scratches" />
    </div>
  );
}

/** Slime that drips over the screen bezel at the mutated and possession stages (CSS decides when it shows). */
export function BezelDrips() {
  return (
    <div className="drips" aria-hidden="true">
      {[12, 27, 51, 68, 86].map((x, i) => (
        <i key={x} className="hx" style={{ left: `${x}%`, animationDelay: `${-i * 1.9}s`, height: `${8 + ((i * 5) % 11)}px` }} />
      ))}
    </div>
  );
}

/** Drips under the logo letters and a goblin that peeks over the end of the logo now and then. */
export function LogoDrips() {
  return (
    <span className="logo-drips" aria-hidden="true">
      {[4, 31, 58, 77, 95].map((x, i) => (
        <i key={x} className="hx" style={{ left: `${x}%`, animationDelay: `${-i * 2.3}s` }} />
      ))}
    </span>
  );
}

export function Peeker({ className }: { className: string }) {
  return (
    <span className={`peeker ${className}`} aria-hidden="true">
      <span className="hx">
        <Sprite name="goblin" px={3} />
      </span>
    </span>
  );
}
