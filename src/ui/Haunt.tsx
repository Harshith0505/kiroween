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
  skull: {
    rows: ['.ssss.', 'ssssss', 's.ss.s', 'ssssss', '.s.s.s', '.ssss.'],
    pal: { s: '#e8e2d0' },
  },
  spider: {
    rows: ['k..k.k..k', '.k.bbb.k.', '..bbbbb..', 'kkbebebkk', '..bbbbb..', '.k.bbb.k.', 'k.......k'],
    pal: { k: '#5a4a6c', b: '#3a2c48', e: '#e2394f' },
  },
  bat: {
    rows: ['w.........w', 'ww...b...ww', 'wwwbebebwww', '.wwwbbbwww.', '..w..b..w..'],
    pal: { w: '#2c2338', b: '#1a1422', e: '#ecd95c' },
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

/** Hiding places for eyes in the dark cubbies of the toy shelves (in the right-hand shelf's 420x1000 drawing). */
const EYE_SPOTS = [
  { x: 352, y: 622 },
  { x: 96, y: 446 },
  { x: 250, y: 806 },
];

/** How many pairs of eyes watch from the shelves: none at horror 0, at most three, more as the creature corrupts. */
export function eyeCount(stage: Stage, horror: number): number {
  if (horror <= 0) return 0;
  const base = { ghost: 1, glitching: 1, mutated: 2, possession: 3 }[stage] ?? 1;
  return Math.min(horror === 1 ? 1 : base, EYE_SPOTS.length);
}

/** A shelf of cursed toys, drawn as silhouettes with a rim of light from the window side. */
function ToyShelf({ side, creepy, eyes }: { side: 'left' | 'right'; creepy: boolean; eyes: number }) {
  const boards = [190, 380, 570, 760];
  return (
    <svg className={`bd-shelf ${side}`} viewBox="0 0 420 1000" preserveAspectRatio="xMaxYMax meet" focusable="false">
      <rect className="case" x="0" y="40" width="420" height="960" />
      <rect className="case-edge" x="0" y="40" width="14" height="960" />
      {boards.map((y) => (
        <g key={y}>
          <rect className="cubby" x="14" y={y - 170} width="406" height="170" />
          <rect className="board" x="0" y={y} width="420" height="14" />
          <rect className="board-lit" x="0" y={y} width="420" height="2" />
        </g>
      ))}
      <g className="toys">
        {/* Top shelf: jars and a jack-in-the-box. */}
        <path d="M40 190v-62h8v-8h28v8h8v62z M110 190v-44h6v-6h22v6h6v44z" />
        <path d="M300 190v-60h70v60z M318 130v-26h4v-6h-6v-6h6v-6h-6v-6h6v-6h22v6h-6v6h6v6h-6v6h6v6h-4v26z M326 66a12 12 0 1 1 0.1 0z" />
        {/* Second shelf: a robot, a spinning top and the plush that turns its head. */}
        <path d="M60 380v-40h-8v-30h8v-10h36v10h8v30h-8v40h-8v-26h-20v26z M66 300v-18h24v18z M76 282v-12h4v12z" />
        <path d="M180 380l-24-30 24-30 24 30z M178 320v-14h4v14z" />
        <path d="M320 380c-24 0-34-14-34-34 0-16 12-26 34-26s34 10 34 26c0 20-10 34-34 34z" />
        <g className={`toy-head ${creepy && side === 'right' ? 'hx turns' : ''}`}>
          <path d="M296 322c0-20 10-32 24-32s24 12 24 32z M300 296l-6-38 12 30z M340 296l6-38-12 30z" />
          <path className="toy-eyes" d="M308 306h5v5h-5z M327 306h5v5h-5z" />
        </g>
        {/* Third shelf: a stack of cartridges and a music box. */}
        <path d="M40 570v-20h70v20z M46 550v-18h58v18z M52 532v-16h46v16z M170 570v-50h60v50z M196 520v-24h8v24z" />
        {/* Bottom shelf: a porcelain doll and boxes. */}
        <path d="M60 760v-36l12-40h20l12 40v36z M70 684a12 12 0 1 1 24 0 12 12 0 1 1 -24 0z M300 760v-70h90v70z M310 690v-30h60v30z" />
      </g>
      {EYE_SPOTS.slice(0, side === 'right' ? eyes : 0).map((p, i) => (
        <g key={i} className="shelf-eyes hx" style={{ animationDelay: `${-i * 5}s`, animationDuration: `${17 + i * 6}s` }}>
          <ellipse cx={p.x - 9} cy={p.y} rx="6" ry="3.5" />
          <ellipse cx={p.x + 9} cy={p.y} rx="6" ry="3.5" />
        </g>
      ))}
    </svg>
  );
}

/**
 * The scene behind every screen: a cursed toy shop at night. One arched shop window frames the device with
 * moonlight and a distant dead-carnival skyline; shelves of toy silhouettes stand in the dark at the sides,
 * a lamp hangs on the right, the device stands on the counter in a pool of light. Stage changes the light,
 * not the amount of stuff: cool moonlight, sickly green, amber, crimson.
 * Fixed, aria-hidden, pointer-events none (except the moon and the DEBT-MAN cabinet, which squeak when clicked
 * if onPoke is given), below all content. Static when `still` (reduced motion or Calm). Horror 0 has no eyes,
 * no turning toy, no ghost in the window and no cracks.
 */
export function Backdrop({ stage, horror, still, onPoke }: { stage: Stage; horror: number; still: boolean; onPoke?: (what: HauntPoke) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const creepy = horror > 0;
  const eyes = eyeCount(stage, horror);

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
      <div className="bd-wall" />
      <ToyShelf side="left" creepy={creepy} eyes={0} />
      <ToyShelf side="right" creepy={creepy} eyes={eyes} />
      <div className="bd-window">
        <div className="bd-glass">
          <div className="bd-moonglow hx" />
          <svg className="bd-far" viewBox="0 0 1600 300" preserveAspectRatio="xMidYMax slice" focusable="false">
            <g className="wheel">
              <circle cx="1010" cy="150" r="92" />
              <circle cx="1010" cy="150" r="70" />
              {Array.from({ length: 10 }, (_, i) => {
                const a = (i / 10) * Math.PI * 2;
                return <line key={i} x1="1010" y1="150" x2={1010 + Math.cos(a) * 92} y2={150 + Math.sin(a) * 92} />;
              })}
              <path d="M1010 150 L960 300 M1010 150 L1060 300" />
            </g>
            <path className="tent" d="M460 300 L530 196 L600 300 Z M530 196 L530 180" />
            {SKYLINE.map((s, i) => (
              <g key={i}>
                <path className="bld" d={s.d} />
                {s.windows
                  .filter((_, j) => j % 3 === 0)
                  .map((w, j) => (
                    <rect key={j} className={`win ${w.lit === 2 ? 'win-hot' : ''}`} x={w.x} y={w.y} width="7" height="9" />
                  ))}
              </g>
            ))}
          </svg>
          <div className="bd-mist hx" />
          {creepy && !still && (
            <div className="bd-ghost hx">
              <span className="hx">
                <Sprite name="ghost" px={3} />
              </span>
            </div>
          )}
          {creepy && stage === 'possession' && (
            <svg className="bd-cracks" viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">
              <path d="M18 0 L22 9 L19 17 L26 24 M22 9 L31 12 M100 30 L91 34 L88 44 L80 47 M91 34 L94 46" />
            </svg>
          )}
        </div>
        <div className="bd-frame" />
      </div>
      <div className={`bd-moon ${onPoke ? 'pokeable' : ''}`} onClick={onPoke ? () => onPoke('moon') : undefined}>
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" focusable="false">
          <path className="moon-disc" d="M5 0h6v1h2v1h1v2h1v2h1v4h-1v2h-1v2h-1v1h-2v1H5v-1H3v-1H2v-2H1v-2H0V6h1V4h1V2h1V1h2z" />
          <path className="moon-crater" d="M4 4h2v2H4zM10 3h1v1h-1zM9 9h3v2H9zM3 10h1v1H3zM12 6h1v1h-1z" />
          {creepy && <path className="moon-face" d="M5 6h2v2H5zM10 6h2v2h-2zM5 11h1v1h1v-1h1v1h1v-1h1v1h1v-1h1v1h-1v1H6v-1H5z" />}
        </svg>
      </div>
      <div className="bd-pool hx" />
      <div className="bd-lamp hx">
        <i className="cord" />
        <svg className="shade" viewBox="0 0 40 26" shapeRendering="crispEdges" focusable="false">
          <path d="M14 0h12v4h6l8 16H0l8-16h6z" />
          <rect className="bulb" x="15" y="20" width="10" height="6" />
        </svg>
        <i className="cone hx" />
        {!still && <i className="moth hx" />}
      </div>
      <RightScene stage={stage} horror={horror} still={still} />
      <div className="bd-cabs">
        <Cabinet className="c1" title="DEBT-MAN" screen="INSERT DEBT" onClick={onPoke ? () => onPoke('cabinet') : undefined} />
      </div>
      <div className="bd-counter">
        <i className="reflect hx" />
      </div>
      <div className="bd-fog hx" />
      <div className="bd-vignette" />
    </div>
  );
}

/** How many pairs of eyes watch from the shadows in the gap beside the panels: one when the creature has mutated or is possessed at horror 2+. */
export function shadowEyes(stage: Stage, horror: number): number {
  return horror >= 2 && (stage === 'mutated' || stage === 'possession') ? 1 : 0;
}

/**
 * The scene around the right-hand panel column (desktop): the wallpaper and the moving pool of lamp light behind
 * the panels, a spider on a thread in the right margin, receipt scraps fluttering down the gaps, bats crossing the
 * top band, a goblin peeking from behind the panels' right edge, a haunted sign on the counter and a second fog band.
 * A tasteful subset per setting: horror 0 keeps only the light, the fog, the scraps and a steady OPEN LATE sign.
 * Still (reduced motion or Calm) keeps the composition but nothing flies: no scraps, bats or peeker, the spider hangs.
 */
function RightScene({ stage, horror, still }: { stage: Stage; horror: number; still: boolean }) {
  const creepy = horror > 0;
  return (
    <div className="bd-right">
      <div className="bd-rwall" />
      <div className="bd-rlight hx" />
      <div className={`bd-sign ${creepy ? 'cursed' : ''}`}>
        {creepy ? (
          <>
            NO REF<span className="sign-flick hx">U</span>NDS
          </>
        ) : (
          'OPEN LATE'
        )}
      </div>
      {creepy && (
        <div className="bd-spider hx">
          <Sprite name="spider" px={2} />
        </div>
      )}
      {shadowEyes(stage, horror) > 0 && (
        <svg className={`bd-geyes hx ${stage === 'possession' ? 'red' : 'green'}`} viewBox="0 0 30 8" focusable="false">
          <ellipse cx="7" cy="4" rx="5" ry="3" />
          <ellipse cx="23" cy="4" rx="5" ry="3" />
        </svg>
      )}
      {!still && (
        <div className="bd-scraps">
          {[0, 1, 2].map((i) => (
            <span key={i} className={`scrap s${i} hx`}>
              <i className="hx" />
            </span>
          ))}
        </div>
      )}
      {creepy && !still && (
        <div className="bd-bats">
          {[0, 1].map((i) => (
            <span key={i} className={`bat b${i} hx`}>
              <span className="hx">
                <Sprite name="bat" px={2} />
              </span>
            </span>
          ))}
        </div>
      )}
      {creepy && !still && (
        <div className="bd-rpeek">
          <span className="hx">
            <Sprite name="goblin" px={3} />
          </span>
        </div>
      )}
      {creepy && !still && (
        <div className="bd-rghost hx">
          <span className="hx">
            <Sprite name="ghost" px={3} />
          </span>
        </div>
      )}
      <svg className="bd-register" viewBox="0 0 120 70" focusable="false">
        <path className="reg-body" d="M10 70 L16 34 L104 34 L110 70 Z" />
        <path className="reg-top" d="M28 34 L32 8 L88 8 L92 34 Z" />
        <rect className="reg-screen" x="40" y="14" width="40" height="12" rx="1" />
        <text className="reg-text" x="60" y="24" textAnchor="middle">
          {creepy ? '-$$$' : '$0.00'}
        </text>
        <path className="reg-keys" d="M26 42h10v6H26zM40 42h10v6H40zM54 42h10v6H54zM68 42h10v6H68zM82 42h10v6H82zM26 52h10v6H26zM40 52h10v6H40zM54 52h10v6H54zM68 52h24v6H68z" />
        <path className="reg-roll" d="M94 8 L104 8 L102 -40 L96 -40 Z" />
      </svg>
      <div className="bd-fog2 hx" />
    </div>
  );
}

/** One sticker, faint scratches and a dangling charm on the device shell. Purely decorative. */
/** The panel cobweb's threads (the same drawing as the `.panel` corner web in haunt.css), anchored at the top-right. */
const WEB_PATH = 'M64 0L0 10M64 0L14 40M64 0L36 64M64 0L60 64M46 3Q48 12 54 16Q60 19 63 18M28 6Q32 24 42 32Q54 40 63 38M12 8Q18 36 34 50Q50 60 63 58';

/**
 * A small corner cobweb for a card. Decorative only: aria-hidden, no pointer events, and it sits behind the card's
 * content (haunt.css gives the host an isolated stacking context and the web z-index -1), so it never covers text or
 * controls. At most one per card. Horror 0 keeps it, fainter.
 */
export function CornerWeb({ corner = 'tr', size = 48, className }: { corner?: 'tl' | 'tr' | 'bl' | 'br'; size?: number; className?: string }) {
  return (
    <svg className={`corner-web cw-${corner} ${className ?? ''}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <path d={WEB_PATH} />
    </svg>
  );
}

/**
 * A tiny spider that now and then drops on its thread from the panel's corner web, in the panel's right gutter so it
 * never sits on a control. Only rendered with horror 1 or more and motion allowed.
 */
export function PanelSpider({ horror, still }: { horror: number; still: boolean }) {
  if (horror < 1 || still) return null;
  return (
    <span className="panel-spider hx" aria-hidden="true">
      <Sprite name="spider" px={1} />
    </span>
  );
}

export function DeviceDeco() {
  return (
    <div className="dev-deco" aria-hidden="true">
      <span className="charm hx">
        <i className="chain" />
        <Sprite name="skull" px={3} />
      </span>
      <span className="sticker s-property">PROPERTY OF ???</span>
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
