/**
 * Original pixel art, authored as character grids. Each char maps to a palette key.
 * '.' is transparent. Nothing here is copied from any existing game.
 */
import type { Stage } from '../pet';

export interface Layer {
  id: string;
  x: number;
  y: number;
  rows: string[];
}

export const GRID_W = 20;
export const GRID_H = 22;

/** Body shape per stage, placed at BODY_X, BODY_Y. o outline, b base, l light, d dark. */
export const BODY_X = 2;
export const BODY_Y = 3;

export const BODIES: Record<Stage, string[]> = {
  ghost: [
    '.....oooooo.....',
    '...ooblllllboo..',
    '..oblllllllllbo.',
    '.oblllllllllllbo',
    '.oblllbbbbblllbo',
    'oblllbbbbbbbllbo',
    'obllbbbbbbbbbllb',
    'obbbbbbbbbbbbbbb',
    'obbbbbbbbbbbbbbo',
    'obbbbbbbbbbbbbbo',
    'obbbbbbbbbbbbbbo',
    'obbbbbbbbbbbbbbo',
    'obbbbbbbbbbbbbdo',
    'obbbbbbbbbbbbddo',
    'obbbooobbbooobdo',
    '.ooo..ooooo..ooo',
  ],
  glitching: [
    '..o.ooooooo.o...',
    '..oooblllllbooo.',
    '..oblllllllllbo.',
    '.oblllllllllllbo',
    '.obllllbbbblllbo',
    'oblllbbbbbbbllbo',
    'obllbbbbbbbbbllb',
    'obbbbbbbbbbbbbbb',
    'obbbbbbbbbbbbbbo',
    'obbbbbbbbbbbbbbo',
    'obbbbbbbbbbbbbbo',
    'obbbbbbbbbbbbbdo',
    'obbbbbbbbbbbbddo',
    'obbbbbbbbbbbbddo',
    'obbooobbooobbbdo',
    '.oo..ooooo..oooo',
  ],
  mutated: [
    'oo....oooooo...oo',
    'obo..obllllbo.obo',
    '.obooblllllllboo.',
    '..oblllllllllllbo',
    '.obllllllllllllbo',
    '.oblllbbbbbblllbo',
    'oblllbbbbbbbbllbo',
    'obllbbbbbbbbbbllb',
    'obbbbbbbbbbbbbbbb',
    'obbbbbbbbbbbbbbbo',
    'obbbbbbbbbbbbbbbo',
    'obbbbbbbbbbbbbbdo',
    'obbbbbbbbbbbbbddo',
    'obbbboobbbbooddbo',
    'obbbo.obbbbo.obbo',
    '.oo....ooo....oo.',
  ],
  possession: [
    '..o..o.ooo..o..o',
    '..oo.oobbboo.oo.',
    '..obooblllbooboo',
    '.obbllllllllllbo',
    '.obllllllllllllb',
    'oblllbbbbbbblllb',
    'obllbbbbbbbbblbo',
    'obbbbbbbbbbbbbbo',
    'obbbbbbbbbbbbbbo',
    'obbbbbbbbbbbbbbo',
    'obbbbbbbbbbbbbdo',
    'obbbbbbbbbbbbddo',
    'obbbbbbbbbbbbddo',
    'obbooobbbooobbdo',
    'obo..obbbo..obdo',
    'oo....obo....oo.',
  ],
};

/** Horn, halo, wing and similar overlays. Coordinates are in grid space. */
export const LAYERS: Record<string, Layer> = {
  'head.horns': {
    id: 'head.horns',
    x: 4,
    y: 0,
    rows: ['rr........rr', 'rrr......rrr', '.rr.....rrr.', '.rrr...rrr..', '..rrrrrrrr..'].map((r) => r.padEnd(12, '.')),
  },
  'head.halo': {
    id: 'head.halo',
    x: 5,
    y: 0,
    rows: ['..yyyyyy..', '.y......y.', '..yyyyyy..'],
  },
  'back.wings': {
    id: 'back.wings',
    x: 0,
    y: 6,
    rows: [
      'uu..................',
      'uuu................u',
      'uPuu..............uu',
      'uPPuu............uPu',
      'uPPPu............uPP',
      '.uPPu............uPP',
      '..uuu..............u',
    ].map((r) => r.slice(0, 20)),
  },
  'body.tentacles': {
    id: 'body.tentacles',
    x: 3,
    y: 16,
    rows: ['gg.gg..gg.gg..gg', '.g.g....g.g....g', 'gg..g..gg..g..gg', 'g..gg..g..gg..g.'].map((r) => r.padEnd(16, '.')),
  },
  'body.treasure': {
    id: 'body.treasure',
    x: 6,
    y: 17,
    rows: ['.yyyyyyyy.', 'yYYYYYYYYy', 'yYyyyyyyYy', 'yYYYccYYYy', '.yyyyyyyy.'],
  },
  'arms.claws': {
    id: 'arms.claws',
    x: 0,
    y: 13,
    rows: ['wk..............kw', 'wkk............kkw', '.kkk..........kkk.', '..kk..........kk..'].map((r) => r.padEnd(18, '.')),
  },
  'mouth.jaws': {
    id: 'mouth.jaws',
    x: 7,
    y: 17,
    rows: ['wkwkwkwkw', 'kkkkkkkkk', '.wkwkwkw.'],
  },
};

LAYERS['side.imp'] = {
  id: 'side.imp',
  x: 16,
  y: 15,
  rows: ['r..r', 'rrrr', 'rkkr', '.rr.'],
};
LAYERS['body.wisp'] = {
  id: 'body.wisp',
  x: 0,
  y: 15,
  rows: ['..P..P...', '.PP.PP.P.', 'P..P..PP.', '...P...P.'],
};
LAYERS['hand.controller'] = {
  id: 'hand.controller',
  x: 6,
  y: 19,
  rows: ['.kkkkkkkk.', 'kk.wk.rwkk', 'kkkkkkkkkk'],
};
LAYERS['head.toque'] = {
  id: 'head.toque',
  x: 6,
  y: 0,
  rows: ['.wwww.', 'wwwwww', 'wwwwww', '.wwww.'],
};

/** Where each mutation layer can be clicked, as grid rects for inspect hit testing. */
export const PART_RECTS: Record<string, { x: number; y: number; w: number; h: number }> = {
  'head.horns': { x: 4, y: 0, w: 12, h: 5 },
  'head.halo': { x: 5, y: 0, w: 10, h: 3 },
  'eyes.caffeine': { x: 5, y: 8, w: 10, h: 5 },
  'eyes.hypnotic': { x: 5, y: 8, w: 10, h: 5 },
  'mouth.jaws': { x: 6, y: 15, w: 11, h: 5 },
  'arms.claws': { x: 0, y: 12, w: 20, h: 5 },
  'back.wings': { x: 0, y: 5, w: 20, h: 8 },
  'body.tentacles': { x: 3, y: 16, w: 16, h: 6 },
  'body.treasure': { x: 6, y: 17, w: 10, h: 5 },
  'side.imp': { x: 16, y: 15, w: 4, h: 4 },
  'body.wisp': { x: 0, y: 15, w: 9, h: 4 },
  'hand.controller': { x: 6, y: 19, w: 10, h: 3 },
  'head.toque': { x: 6, y: 0, w: 6, h: 4 },
};

export const EYE_BOXES = { left: { x: 6, y: 9 }, right: { x: 11, y: 9 }, size: 3 };
export const MOUTH_POS = { x: 8, y: 14 };

export type VesselId = 'ember' | 'moon' | 'bone';
export const VESSELS: { id: VesselId; name: string; blurb: string }[] = [
  { id: 'ember', name: 'Ember Egg', blurb: 'Warm, speckled, faintly ticking.' },
  { id: 'moon', name: 'Moon Egg', blurb: 'Cold, pale, hums at night.' },
  { id: 'bone', name: 'Bone Egg', blurb: 'Cracked, dry, smells of old paper.' },
];

export interface Palette {
  o: string;
  b: string;
  l: string;
  d: string;
}

const VESSEL_BASE: Record<VesselId, Palette> = {
  ember: { o: '#2a1020', b: '#9a5fd0', l: '#c79af0', d: '#5e3a8a' },
  moon: { o: '#0b1a24', b: '#5fb0a0', l: '#a8f0d8', d: '#336e66' },
  bone: { o: '#201a10', b: '#c8b88a', l: '#efe3b8', d: '#8a7a52' },
};

const POSSESSED: Palette = { o: '#14040a', b: '#7a1020', l: '#b02a3a', d: '#3e0810' };

function mix(hex: string, to: string, t: number): string {
  const a = parseInt(hex.slice(1), 16);
  const b = parseInt(to.slice(1), 16);
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return `#${[16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('')}`;
}

export function paletteFor(vessel: VesselId, stage: Stage): Palette {
  const base = VESSEL_BASE[vessel];
  switch (stage) {
    case 'ghost':
      return base;
    case 'glitching':
      return { o: base.o, b: mix(base.b, '#20e0a0', 0.2), l: mix(base.l, '#ffffff', 0.15), d: base.d };
    case 'mutated':
      return { o: base.o, b: mix(base.b, '#3a2a10', 0.35), l: mix(base.l, '#d0a040', 0.25), d: mix(base.d, '#000000', 0.3) };
    case 'possession':
      return POSSESSED;
  }
}

export const EXTRA_COLORS: Record<string, string> = {
  r: '#c8203a',
  y: '#f0c030',
  Y: '#a87810',
  c: '#40e0d0',
  u: '#4a2a7a',
  P: '#8a58c8',
  g: '#40c060',
  w: '#e8e8e0',
  k: '#10080c',
};

/** Small 3x5 pixel glyphs for Zzz and sparkle marks drawn on the canvas. */
export const ZEE = ['xxx', '..x', '.x.', 'x..', 'xxx'];

export function egg(vessel: VesselId): string[] {
  const base = ['....oooo....', '..ooLLLLoo..', '.oLLLLLLLLo.', '.oLLLbbLLLo.', 'oLLLbbbbLLLo', 'oLLbbbbbbLLo', 'obbbbbbbbbbo', 'obbbbddbbbbo', 'obbbddddbbbo', '.obbbddbbbo.', '..oobbbboo..', '....oooo....'];
  const speck: Record<VesselId, string> = { ember: 'r', moon: 'c', bone: 'k' };
  const s = speck[vessel];
  return base.map((r, y) => r.split('').map((ch, x) => ((x * 7 + y * 3) % 11 === 0 && ch === 'b' ? s : ch)).join(''));
}

export function eggPalette(vessel: VesselId): Record<string, string> {
  const p = VESSEL_BASE[vessel];
  return { o: p.o, L: p.l, b: p.b, d: p.d, r: '#c8203a', c: '#40e0d0', k: '#10080c' };
}
