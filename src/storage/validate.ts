import { PERSONALITY_IDS, STAGES } from '../pet';
import { VESSELS } from '../render/sprites';
import type { Budget, CategoryConfig, CategoryDef, Transaction } from '../finance/types';

/**
 * Schema validation for saved data. Every check is independent: an invalid part is dropped (and reported)
 * while every other valid part is kept. Missing fields are not errors (older saves lack them).
 * Nothing here throws, whatever the input.
 */

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => !!v && typeof v === 'object' && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isNonNegInt = (v: unknown): v is number => isInt(v) && v >= 0;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isTransaction(t: unknown): t is Transaction {
  if (!isRec(t)) return false;
  return (
    isStr(t.id) &&
    isStr(t.date) &&
    ISO_DATE.test(t.date) &&
    isStr(t.description) &&
    isInt(t.amountCents) &&
    isStr(t.category) &&
    (t.time === undefined || isStr(t.time)) &&
    (t.originalAmountCents === undefined || isInt(t.originalAmountCents))
  );
}

/** Collects what was dropped so the UI can say so. */
export class Issues {
  list: string[] = [];
  add(msg: string) {
    this.list.push(msg);
  }
}

function filterArray<T>(v: unknown, ok: (x: unknown) => x is T, label: string, issues: Issues): T[] | undefined {
  if (v === undefined) return undefined;
  if (!Array.isArray(v)) {
    issues.add(`${label} is not a list and was dropped`);
    return undefined;
  }
  const kept = v.filter(ok);
  if (kept.length !== v.length) issues.add(`${v.length - kept.length} invalid entr${v.length - kept.length === 1 ? 'y' : 'ies'} dropped from ${label}`);
  return kept;
}

function isCategoryDef(c: unknown): c is CategoryDef {
  return isRec(c) && isStr(c.id) && c.id !== '' && isStr(c.name) && typeof c.essential === 'boolean' && Array.isArray(c.keywords) && c.keywords.every(isStr);
}

/** Category configuration: keeps valid categories and valid merchant overrides. Null when nothing usable is left. */
export function sanitizeCategoryConfig(v: unknown, issues: Issues): CategoryConfig | null {
  if (v === null || v === undefined) return null;
  if (!isRec(v)) {
    issues.add('categoryConfig is not an object and was dropped');
    return null;
  }
  const categories = filterArray(v.categories, isCategoryDef, 'categoryConfig.categories', issues) ?? [];
  const seen = new Set<string>();
  const unique = categories.filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)));
  if (unique.length !== categories.length) issues.add('duplicate category ids dropped');
  const merchantOverrides: Record<string, string> = {};
  if (v.merchantOverrides !== undefined) {
    if (!isRec(v.merchantOverrides)) issues.add('categoryConfig.merchantOverrides is not an object and was dropped');
    else {
      let bad = 0;
      for (const [k, cat] of Object.entries(v.merchantOverrides)) {
        if (isStr(cat)) merchantOverrides[k] = cat;
        else bad++;
      }
      if (bad) issues.add(`${bad} invalid merchant override${bad === 1 ? '' : 's'} dropped`);
    }
  }
  if (unique.length === 0) {
    issues.add('categoryConfig had no valid categories, defaults are used');
    return null;
  }
  return { categories: unique, merchantOverrides };
}

/** Monthly and per-category budgets, integer cents only. */
export function sanitizeBudget(v: unknown, issues: Issues): Budget | null {
  if (v === null || v === undefined) return null;
  if (!isRec(v)) {
    issues.add('budget is not an object and was dropped');
    return null;
  }
  if (!isNonNegInt(v.monthlyCents)) {
    issues.add('budget.monthlyCents is not a non-negative whole number of cents, budget dropped');
    return null;
  }
  const out: Budget = { monthlyCents: v.monthlyCents };
  if (v.perCategory !== undefined) {
    if (!isRec(v.perCategory)) issues.add('budget.perCategory is not an object and was dropped');
    else {
      const per: Record<string, number> = {};
      let bad = 0;
      for (const [k, cents] of Object.entries(v.perCategory)) {
        if (isNonNegInt(cents)) per[k] = cents;
        else bad++;
      }
      if (bad) issues.add(`${bad} invalid category budget${bad === 1 ? '' : 's'} dropped`);
      out.perCategory = per;
    }
  }
  return out;
}

export function sanitizePeriod(v: unknown, issues: Issues): { start: string; end: string } | null {
  if (v === null || v === undefined) return null;
  if (isRec(v) && isStr(v.start) && isStr(v.end) && ISO_DATE.test(v.start) && ISO_DATE.test(v.end)) return { start: v.start, end: v.end };
  issues.add('period is invalid and was dropped');
  return null;
}

/** Keep each field of an object that passes its own check. Unknown fields pass through untouched. */
function pickValid(obj: Rec, checks: Record<string, (v: unknown) => boolean>, label: string, issues: Issues): Rec {
  const out: Rec = {};
  for (const [k, v] of Object.entries(obj)) {
    const check = checks[k];
    if (!check || check(v)) out[k] = v;
    else issues.add(`${label}.${k} is invalid and was dropped`);
  }
  return out;
}

const isStrArray = (v: unknown) => Array.isArray(v) && v.every(isStr);
const isBool = (v: unknown) => typeof v === 'boolean';
const isStrOrNull = (v: unknown) => v === null || isStr(v);

function sanitizePet(v: unknown, issues: Issues): Rec | undefined {
  if (v === undefined) return undefined;
  if (!isRec(v)) {
    issues.add('game.pet is not an object and was dropped');
    return undefined;
  }
  return pickValid(
    v,
    {
      name: (x) => isStr(x) && x.trim() !== '',
      personality: (x) => PERSONALITY_IDS.includes(x as never),
      health: isNum,
      corruption: isNum,
      stage: (x) => STAGES.includes(x as never),
      mood: isNum,
      energy: isNum,
      trust: isNum,
      sleeping: isBool,
      mutationIds: isStrArray,
      trinkets: isStrArray,
      pokes: isNum,
      lastUpdated: isNum,
      calmUntil: isNum,
    },
    'game.pet',
    issues,
  );
}

const isDated = (x: unknown): x is Rec => isRec(x) && isStr(x.date);

function sanitizeGrimoire(v: unknown, issues: Issues): Rec | undefined {
  if (v === undefined) return undefined;
  if (!isRec(v)) {
    issues.add('game.grimoire is not an object and was dropped');
    return undefined;
  }
  const out: Rec = { ...v };
  const idDate = (x: unknown): x is Rec => isDated(x) && isStr(x.id);
  const lists: [string, (x: unknown) => x is Rec][] = [
    ['artifacts', idDate],
    ['badges', idDate],
    ['diary', (x): x is Rec => isDated(x) && isStr(x.text)],
    ['evolutions', (x): x is Rec => isDated(x) && STAGES.includes(x.from as never) && STAGES.includes(x.to as never) && isStrArray(x.mutationIds)],
  ];
  for (const [k, ok] of lists) {
    const kept = filterArray(v[k], ok, `game.grimoire.${k}`, issues);
    if (kept === undefined) delete out[k];
    else out[k] = kept;
  }
  if (v.visits !== undefined) {
    if (!isRec(v.visits)) {
      issues.add('game.grimoire.visits is invalid and was dropped');
      delete out.visits;
    } else out.visits = pickValid(v.visits, { last: isStrOrNull, streak: isNonNegInt, best: isNonNegInt }, 'game.grimoire.visits', issues);
  }
  return out;
}

function sanitizeGame(v: unknown, issues: Issues): Rec | undefined {
  if (v === undefined) return undefined;
  if (!isRec(v)) {
    issues.add('extras.game is not an object and was dropped');
    return undefined;
  }
  const out: Rec = pickValid(
    v,
    {
      onboarded: isBool,
      vessel: (x) => VESSELS.some((s) => s.id === x),
      ritualsCompleted: isNonNegInt,
      lastFired: (x) => isRec(x) && Object.values(x).every(isNum),
      recentLines: isStrArray,
      dialogueLog: isStrArray,
    },
    'game',
    issues,
  );
  for (const k of ['pet', 'grimoire', 'settings', 'minigame', 'pacts']) delete out[k];
  const pet = sanitizePet(v.pet, issues);
  if (pet) out.pet = pet;
  const grimoire = sanitizeGrimoire(v.grimoire, issues);
  if (grimoire) out.grimoire = grimoire;
  if (v.settings !== undefined) {
    if (!isRec(v.settings)) issues.add('game.settings is not an object and was dropped');
    else out.settings = pickValid(v.settings, { muted: isBool, reducedMotion: isBool, voice: isBool, horror: (x) => isInt(x) && x >= 0 && x <= 3 }, 'game.settings', issues);
  }
  if (v.minigame !== undefined) {
    if (!isRec(v.minigame)) issues.add('game.minigame is not an object and was dropped');
    else out.minigame = pickValid(v.minigame, { lastPlayed: isStrOrNull, plays: isNonNegInt, best: isNonNegInt }, 'game.minigame', issues);
  }
  const pacts = filterArray(
    v.pacts,
    (x): x is Rec => isRec(x) && isStr(x.mutationId) && isStr(x.actionId) && isStr(x.label) && isStr(x.description) && isStr(x.sworn),
    'game.pacts',
    issues,
  );
  if (pacts) out.pacts = pacts;
  return out;
}

/** Validate and clean the extras object. Only `game` has a known schema; other keys pass through. */
export function sanitizeExtras(v: unknown, issues: Issues): Record<string, unknown> {
  if (v === undefined || v === null) return {};
  if (!isRec(v)) {
    issues.add('extras is not an object and was dropped');
    return {};
  }
  const out: Record<string, unknown> = { ...v };
  if ('game' in v) {
    const g = sanitizeGame(v.game, issues);
    if (g) out.game = g;
    else delete out.game;
  }
  return out;
}

export const MAX_LOCATION_LENGTH = 120;

/** A present `location` that is not a string of at most 120 characters is removed. The row itself is always kept. */
function stripBadLocations(rows: Transaction[], issues: Issues): Transaction[] {
  let bad = 0;
  const out = rows.map((t) => {
    const loc = (t as unknown as Rec).location;
    if (loc === undefined || (isStr(loc) && loc.length <= MAX_LOCATION_LENGTH)) return t;
    bad++;
    const rest: Rec = { ...t };
    delete rest.location;
    return rest as unknown as Transaction;
  });
  if (bad) issues.add(`${bad} invalid transaction location${bad === 1 ? '' : 's'} removed (the transaction${bad === 1 ? ' was' : 's were'} kept)`);
  return out;
}

export function sanitizeTransactions(v: unknown, issues: Issues): Transaction[] {
  const rows = stripBadLocations(filterArray(v, isTransaction, 'transactions', issues) ?? [], issues);
  const seen = new Set<string>();
  const unique = rows.filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)));
  if (unique.length !== rows.length) issues.add(`${rows.length - unique.length} duplicate transaction id${rows.length - unique.length === 1 ? '' : 's'} dropped`);
  return unique;
}

export { isStr, isRec };
