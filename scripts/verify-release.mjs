// Browser regression: cross-tab deletion safety, simultaneous edits, Parallel Universe layout at three viewports,
// camera cleanup during a delayed hand-model download and after an injected detector failure (fake camera device, simulated: no real
// camera or microphone), and Delete All confirmation plus simultaneous Delete All across two tabs using the browser's real Web Locks.
// Usage: npm run build, then node scripts/verify-release.mjs [url]. Without a url it serves dist/ on a free port.
// NOTE: the two-tab scenarios run steps in a fixed sequence (A, then B, then A). They check the write boundary and merge for
// those orderings. They do NOT prove arbitrary concurrent interleavings; the paused-write race is covered deterministically in
// src/storage/storage.test.ts with an injected shared KeyValueStore.
// Both pages share one browser context, so they share localStorage like two tabs of one browser. Fictional data only.
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { readVercelCsp } from './sync-csp.mjs';

const freePort = () =>
  new Promise((resolve, reject) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
    s.on('error', reject);
  });

const port = await freePort();
const server = process.argv[2] ? null : await preview({ preview: { port, strictPort: true, host: '127.0.0.1' } });
const url = process.argv[2] ?? `http://127.0.0.1:${port}/`;
const KEY = 'debt-goblin:v1';
const results = [];
const failures = [];

// Every browser context in this run serves the app document with the deployed CSP from vercel.json, and every CSP violation is
// recorded. One check at the end fails if any scenario (CSV import, camera, speech fallbacks, Atlas) caused one.
const cspViolations = [];
const origLaunch = chromium.launch.bind(chromium);
chromium.launch = async (...args) => {
  const b = await origLaunch(...args);
  const makeContext = b.newContext.bind(b);
  b.newContext = async (opts) => {
    const ctx = await makeContext(opts);
    const origin = new URL(url).origin;
    const csp = readVercelCsp();
    await ctx.exposeBinding('__cspReport', (_src, msg) => cspViolations.push(msg));
    await ctx.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => window.__cspReport(`${e.violatedDirective} ${e.blockedURI}`)));
    await ctx.route(`${origin}/`, async (route) => {
      const res = await route.fetch();
      await route.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': csp } });
    });
    return ctx;
  };
  return b;
};

const check = (name, ok, detail = '') => {
  results.push(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
  if (!ok) failures.push(name);
};

const appears = (locator, timeout = 5000) => locator.waitFor({ timeout }).then(() => true, () => false);
const storageKeys = (page) => page.evaluate(() => Object.keys(localStorage).sort());
const readJson = (page, key = KEY) => page.evaluate((k) => localStorage.getItem(k), key).then((v) => (v ? JSON.parse(v) : null));

/** Blocks storage events in this page so only the write boundary can protect it. */
const blockStorageEvents = (page) =>
  page.addInitScript(() => {
    window.addEventListener('storage', (e) => e.stopImmediatePropagation(), true);
    window.addEventListener('focus', (e) => e.stopImmediatePropagation(), true);
    document.addEventListener('visibilitychange', (e) => e.stopImmediatePropagation(), true);
  });

async function onboard(page) {
  await page.goto(url);
  await page.getByLabel('Creature name').fill('Mortimer');
  await page.getByText('Next', { exact: true }).click();
  await page.getByText('Next', { exact: true }).click();
  await page.getByText('Load demo data').click();
  await page.getByText(/Loaded the fictional demo/).waitFor();
  await page.getByText('Next', { exact: true }).click();
  await page.getByText('Next', { exact: true }).click();
  await page.getByText('Begin the hatching').click();
  await page.getByText('Meet Mortimer').click({ timeout: 15000 });
  await page.getByText('Ledger status').waitFor();
}

async function deleteAll(page) {
  await page.locator('.tab', { hasText: 'Settings' }).click();
  await page.getByRole('button', { name: 'Delete all data' }).click();
  await page.getByRole('button', { name: 'Yes, delete' }).click();
  await page.getByLabel('Creature name').waitFor();
}

async function addExpense(page, description, amount) {
  await page.locator('.tab', { hasText: 'Add expense' }).click();
  const form = page.locator('form[aria-label="Add transaction"]');
  await form.getByLabel('Description').fill(description);
  await form.getByLabel('Amount').fill(amount);
  await form.locator('button[type=submit]').click();
}

const browser = await chromium.launch();
const pageErrors = [];
const watch = (page, name) => page.on('pageerror', (e) => pageErrors.push(`${name}: ${e.message}`));

/** Page A sits in a ritual, page B deletes everything, page A then acts. */
async function staleTabScenario(label, suppressEventsInA) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  const a = await ctx.newPage();
  if (suppressEventsInA) await blockStorageEvents(a);
  const b = await ctx.newPage();
  watch(a, `${label} A`);
  watch(b, `${label} B`);
  await onboard(a);
  await a.getByRole('button', { name: 'Ritual', exact: true }).click();
  await a.getByText('Exorcism ritual').waitFor();
  const before = await readJson(a);
  check(`${label}: ledger and game state exist before deletion`, (before?.transactions?.length ?? 0) > 0 && !!before?.extras?.game);

  await b.goto(url);
  await b.getByText('Ledger status').waitFor();
  await deleteAll(b);
  const afterDelete = await storageKeys(b);
  check(`${label}: page B deletion returned to onboarding with no ledger`, (await b.getByLabel('Creature name').count()) === 1 && !afterDelete.includes(KEY), afterDelete.join(','));

  if (suppressEventsInA) {
    check(`${label}: page A still shows the ritual (never told)`, (await a.getByText('Exorcism ritual').count()) === 1);
  } else {
    check(`${label}: page A was returned to onboarding by the cross-tab event`, await appears(a.getByLabel('Creature name')));
    check(`${label}: page A explains the deletion`, (await a.getByText(/deleted in another tab/).count()) >= 1);
  }

  // The action in page A. In the suppressed case it is a real write attempt through the write boundary.
  if (suppressEventsInA) {
    await a.getByRole('button', { name: 'Sleep', exact: true }).click();
    check(`${label}: stale page A write was rejected and A returned to onboarding`, await appears(a.getByLabel('Creature name')));
  }
  await a.waitForTimeout(500);
  const keys = await storageKeys(a);
  const leftovers = keys.filter((k) => k.startsWith('debt-goblin') && !k.endsWith(':gen'));
  check(`${label}: no ledger, game state or backups recreated`, leftovers.length === 0, `keys: ${keys.join(',')}`);
  check(`${label}: generation advanced`, (await a.evaluate((k) => localStorage.getItem(`${k}:gen`), KEY)) === '1');
  await a.reload();
  check(`${label}: reload of page A shows onboarding`, await appears(a.getByLabel('Creature name')));
  await ctx.close();
}

/** Both pages add an expense without refreshing in between. Both must persist. */
async function simultaneousScenario(label, suppressEvents) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  const a = await ctx.newPage();
  const b = await ctx.newPage();
  if (suppressEvents) {
    await blockStorageEvents(a);
    await blockStorageEvents(b);
  }
  watch(a, `${label} A`);
  watch(b, `${label} B`);
  await onboard(a);
  await b.goto(url);
  await b.getByText('Ledger status').waitFor();
  const count = (await readJson(a)).transactions.length;
  // Neither page has seen the other's write when it adds its own.
  await addExpense(a, 'Fictional Moth Cafe', '4.50');
  await addExpense(b, 'Fictional Bat Diner', '6.25');
  await a.waitForTimeout(800);
  const stored = await readJson(a);
  const descs = stored.transactions.map((t) => t.description);
  check(`${label}: both edits persisted`, descs.includes('Fictional Moth Cafe') && descs.includes('Fictional Bat Diner') && stored.transactions.length === count + 2, `${stored.transactions.length} rows, expected ${count + 2}`);
  // The pages must settle instead of rewriting each other forever.
  const revA = (await readJson(a)).rev;
  await a.waitForTimeout(1500);
  const revB = (await readJson(a)).rev;
  check(`${label}: pages settle without a write loop`, revB - revA <= 2, `rev ${revA} -> ${revB}`);
  // A third page loads exactly what is stored.
  const c = await ctx.newPage();
  await c.goto(url);
  await c.getByText('Ledger status').waitFor();
  await c.locator('.tab', { hasText: 'Ledger' }).click();
  check(`${label}: fresh page shows both rows`, (await c.getByLabel('Delete Fictional Moth Cafe').count()) === 1 && (await c.getByLabel('Delete Fictional Bat Diner').count()) === 1);
  if (!suppressEvents) {
    await a.locator('.tab', { hasText: 'Ledger' }).click();
    await b.locator('.tab', { hasText: 'Ledger' }).click();
    check(`${label}: live page A shows both rows`, (await a.getByLabel('Delete Fictional Bat Diner').count()) === 1);
    check(`${label}: live page B shows both rows`, (await b.getByLabel('Delete Fictional Moth Cafe').count()) === 1);
  }
  await ctx.close();
}


const VIEWPORTS = [
  [1440, 900],
  [1280, 800],
  [390, 844],
  [360, 800],
];
const overlap = (a, b) => a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;

async function quickDemo(page) {
  await page.goto(url);
  await page.getByText(/Quick demo: fictional data/).click();
  await page.getByText('Begin the hatching').click();
  await page.getByText(/^Meet /).click({ timeout: 15000 });
  await page.getByText('Ledger status').waitFor();
}

/** Caption, canvases, readouts and slider controls in the Parallel view must not overlap, and the goblin must be large. */
async function layoutScenario([w, h]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  watch(page, `layout ${w}`);
  await quickDemo(page);
  await page.locator('.tab', { hasText: 'Parallel Universe' }).click();
  await page.locator('.parallel').waitFor();
  const boxes = await page.evaluate(() => {
    const rect = (el, name) => {
      const r = el.getBoundingClientRect();
      return { name, x: r.x, y: r.y + window.scrollY, width: r.width, height: r.height };
    };
    const out = [];
    document.querySelectorAll('.parallel figcaption').forEach((e, i) => out.push(rect(e, `caption ${i}`)));
    document.querySelectorAll('.parallel canvas').forEach((e, i) => out.push(rect(e, `creature ${i}`)));
    document.querySelectorAll('.parallel figure > p').forEach((e, i) => out.push(rect(e, `readout ${i}`)));
    const box = document.querySelector('.hypo-box');
    if (box) out.push(rect(box, 'savings'));
    document.querySelectorAll('.parallel-controls label.slider').forEach((e, i) => out.push(rect(e, `slider ${i}`)));
    document.querySelectorAll('.escape canvas, .escape .claw, .escape .eyes-out').forEach((e, i) => out.push(rect(e, `decor ${i}`)));
    const panel = document.querySelector('.panel-body');
    return { out, scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth, panelW: panel?.scrollWidth ?? 0, panelClient: panel?.clientWidth ?? 0 };
  });
  const clashes = [];
  const content = boxes.out.filter((b) => !b.name.startsWith('decor'));
  for (let i = 0; i < content.length; i++) for (let j = i + 1; j < content.length; j++) if (overlap(content[i], content[j])) clashes.push(`${content[i].name} x ${content[j].name}`);
  const decorHits = [];
  for (const d of boxes.out.filter((b) => b.name.startsWith('decor'))) for (const c of content.filter((b) => b.name.startsWith('caption') || b.name.startsWith('slider') || b.name.startsWith('readout'))) if (overlap(d, c)) decorHits.push(`${d.name} x ${c.name}`);
  check(`parallel ${w}x${h}: no caption/readout/control overlap`, clashes.length === 0, clashes.join('; '));
  check(`parallel ${w}x${h}: decorations do not cover captions or controls`, decorHits.length === 0, decorHits.join('; '));
  check(`parallel ${w}x${h}: no horizontal overflow`, boxes.scrollW <= boxes.innerW && boxes.panelW <= boxes.panelClient + 1, `page ${boxes.scrollW}/${boxes.innerW}, panel ${boxes.panelW}/${boxes.panelClient}`);
  const creature = boxes.out.filter((b) => b.name.startsWith('creature'));
  const minW = w < 520 ? Math.min(300, w * 0.8) : 200;
  check(`parallel ${w}x${h}: goblin is the focus (canvas wide enough)`, creature.length === 2 && creature.every((c) => c.width >= minW), creature.map((c) => Math.round(c.width)).join(', '));
  await ctx.close();
}

/** Console creature is large and the Inspect card shows body part, transactions and reason. */
async function inspectScenario() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  watch(page, 'inspect');
  await quickDemo(page);
  const canvas = await page.locator('.screen .pet-canvas').boundingBox();
  check('console creature canvas is at least 560px wide at 1280', canvas.width >= 560, `${Math.round(canvas.width)}px`);
  await page.getByRole('button', { name: 'Inspect', exact: true }).click();
  const card = page.locator('.mutation-card');
  check('inspect card shows body part, reason and responsible transactions', (await appears(card.getByText('Body part:'))) && (await appears(card.getByText('Why it grew:'))) && (await card.locator('table.tx tbody tr').count()) > 0);
  check('real recovery is labeled separately from hypothetical savings', (await card.getByText('REAL RECOVERY', { exact: true }).count()) === 1);
  await ctx.close();
}

/** Exactly one main landmark per screen, the first heading is the h1, and heading levels never skip going down. */
const structureOf = (page) =>
  page.evaluate(() => {
    const levels = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')].map((h) => Number(h.tagName[1]));
    const skips = levels.flatMap((l, i) => (l > (i ? levels[i - 1] : 0) + 1 ? [`h${i ? levels[i - 1] : 0}->h${l}`] : []));
    return { mains: document.querySelectorAll('main, [role="main"]').length, first: levels[0], skips };
  });
async function landmarkScenario() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  watch(page, 'landmarks');
  const bad = [];
  const screens = [];
  const record = async (name) => {
    const s = await structureOf(page);
    screens.push(name);
    if (s.mains !== 1 || s.first !== 1 || s.skips.length) bad.push(`${name}: ${s.mains} main, first h${s.first}, ${s.skips.join(' ')}`);
  };
  await page.goto(url);
  await page.getByLabel('Creature name').waitFor();
  await record('onboarding');
  await page.getByText(/Quick demo: fictional data/).click();
  await page.getByText('Begin the hatching').waitFor();
  await record('onboarding hatch');
  await page.getByText('Begin the hatching').click();
  await page.getByText(/^Meet /).click({ timeout: 15000 });
  await page.getByText('Ledger status').waitFor();
  await record('console status');
  for (const b of ['Interact', 'Inspect', 'Grimoire', 'Ritual']) {
    await page.getByRole('button', { name: b, exact: true }).click();
    await record(`console ${b}`);
  }
  for (const t of ['Add expense', 'Ledger', 'Parallel Universe', 'Settings']) {
    await page.locator('.tab', { hasText: t }).click();
    await page.waitForTimeout(100);
    await record(t);
  }
  await openAtlas(page);
  await record('Haunted Atlas');
  await page.getByRole('button', { name: 'Goblin Wrapped' }).click();
  await page.getByText(/^Card 1 of/).waitFor();
  for (let i = 0; (await page.getByRole('button', { name: 'Next', exact: true }).isEnabled()) && i < 12; i++) {
    await record(`Goblin Wrapped card ${i + 1}`);
    await page.getByRole('button', { name: 'Next', exact: true }).click();
  }
  await record('Goblin Wrapped last card');
  check(`a11y: exactly one main landmark and no skipped heading level on ${screens.length} screens (onboarding, console views, Atlas, every Wrapped card)`, bad.length === 0 && screens.length >= 15, bad.slice(0, 4).join(' | '));
  const skip = await page.evaluate(() => {
    const a = document.querySelector('a.skip-link');
    return a ? { href: a.getAttribute('href'), hidden: a.getBoundingClientRect().bottom <= 0 } : null;
  });
  await page.reload();
  await page.getByText('Ledger status').waitFor();
  await page.keyboard.press('Tab');
  const focused = await page.evaluate(() => {
    const a = document.activeElement;
    return a?.classList.contains('skip-link') ? a.getBoundingClientRect().top >= 0 : null;
  });
  check('a11y: the "Skip to main content" link targets #main, is off screen until focused and visible when focused', skip?.href === '#main' && skip.hidden && focused === true, JSON.stringify({ skip, focused }));
  // Corner webs and the dropping spider never cover a control: webs sit behind content with no pointer events, and the
  // spider at the bottom of its drop overlaps no button. Checked on Status (spider), Settings and Ledger (webs).
  const webs = [];
  for (const t of ['Status', 'Settings', 'Ledger']) {
    await page.locator('.tab', { hasText: t }).click();
    await page.waitForTimeout(150);
    webs.push(
      await page.evaluate((tab) => {
        const out = { tab, webs: 0, bad: [] };
        const controls = [...document.querySelectorAll('.panel button, .panel select, .panel input, .panel a, .panel summary')].filter((c) => c.getBoundingClientRect().width > 0);
        const hit = (r, c) => {
          const b = c.getBoundingClientRect();
          return r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top;
        };
        for (const w of document.querySelectorAll('.corner-web')) {
          out.webs++;
          const cs = getComputedStyle(w);
          if (cs.pointerEvents !== 'none' || cs.zIndex !== '-1') out.bad.push(`web ${cs.pointerEvents} z${cs.zIndex}`);
          const r = w.getBoundingClientRect();
          for (const c of controls) {
            if (!hit(r, c)) continue;
            const b = c.getBoundingClientRect();
            const el = document.elementFromPoint(Math.min(Math.max(b.left + 2, r.left + 2), b.right - 2), Math.min(Math.max(b.top + 2, r.top + 2), b.bottom - 2));
            if (el && el.closest('.corner-web')) out.bad.push(`web covers ${c.textContent.trim().slice(0, 20)}`);
          }
        }
        const sp = document.querySelector('.panel-spider');
        if (sp) {
          for (const a of sp.getAnimations({ subtree: true })) {
            a.pause();
            a.currentTime = 12060;
          }
          const r = sp.getBoundingClientRect();
          out.spider = Math.round(r.top);
          for (const c of controls) if (hit(r, c)) out.bad.push(`spider over ${c.textContent.trim().slice(0, 20)}`);
          if (getComputedStyle(sp).pointerEvents !== 'none') out.bad.push('spider takes pointer events');
        }
        return out;
      }, t),
    );
  }
  const webBad = webs.flatMap((x) => x.bad);
  check('theme: corner webs and the dropping spider never cover a control, and take no pointer events', webBad.length === 0 && webs[0].spider !== undefined && webs[1].webs >= 4 && webs[2].webs >= 1, `${JSON.stringify(webs.map(({ tab, webs: n, spider }) => ({ tab, n, spider })))} ${webBad.slice(0, 4).join('; ')}`);
  await ctx.close();
}

/** Fake camera (Chromium flags). The hand model request is held open, so the tracker is still loading when the user leaves. */
async function cameraScenario() {
  const camBrowser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const ctx = await camBrowser.newContext({ viewport: { width: 1280, height: 800 }, permissions: ['camera'] });
  await ctx.addInitScript(() => {
    window.__streams = [];
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => {
      const s = await real(c);
      window.__streams.push(s);
      return s;
    };
  });
  let release = null;
  let modelRequested = false;
  await ctx.route('**/hand_landmarker.task', (route) => {
    modelRequested = true;
    new Promise((r) => (release = r)).then(() => route.abort());
  });
  const page = await ctx.newPage();
  watch(page, 'camera');
  await quickDemo(page);
  await page.getByRole('button', { name: 'Ritual', exact: true }).click();
  await page.locator('.chip').first().click();
  await page.getByText('I have seen the evidence').click();
  await page.getByText('Choose a recovery action to pledge.').waitFor();
  await page.locator('.panel-body button.btn').filter({ hasNotText: /Start over|Leave/ }).first().click();
  await page.getByLabel('Incantation').fill('Begone spending demon');
  await page.getByRole('button', { name: 'Speak', exact: true }).click();
  await page.getByText('Hold to raise palm').waitFor();
  const live = () => page.evaluate(() => window.__streams.flatMap((s) => s.getTracks()).filter((t) => t.readyState === 'live').length);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Use camera' }).click();
  for (let i = 0; i < 50 && !modelRequested; i++) await page.waitForTimeout(100);
  check('camera: model request is pending and a live track exists (simulated fake device)', modelRequested && (await live()) > 0, `live tracks ${await live()}`);
  await page.getByRole('button', { name: 'Start over' }).click();
  await page.waitForTimeout(100);
  check('camera: leaving the ritual during model load ends every track immediately', (await live()) === 0, `live tracks ${await live()}`);
  check('camera: typed incantation path still reachable after leaving', await appears(page.getByText('Choose what to exorcise')));
  release?.();
  await page.waitForTimeout(300);
  check('camera: no track revives after the delayed model finishes', (await live()) === 0);
  await camBrowser.close();
}


/** Delete All wording and cancel, a stale tab whose confirmed Delete All removes the newer data too, and two tabs deleting at the same moment (real Web Locks). */
async function deleteAllScenarios() {
  const WARNING = 'This will delete all Debt Goblin data across every open tab, including transactions and changes saved since this tab last synced. This cannot be undone.';
  const gen = (page) => page.evaluate((k) => localStorage.getItem(`${k}:gen`), KEY);
  const openDialog = async (page) => {
    await page.locator('.tab', { hasText: 'Settings' }).click();
    await page.getByRole('button', { name: 'Delete all data' }).click();
    return page.getByRole('alertdialog');
  };
  // 1. Wording, cancel deletes nothing.
  {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
    const page = await ctx.newPage();
    watch(page, 'delete wording');
    await quickDemo(page);
    const rows = (await readJson(page)).transactions.length;
    const dlg = await openDialog(page);
    check('delete all: confirmation shows the exact cross-tab warning', (await dlg.innerText()).includes(WARNING));
    check('delete all: opening the confirmation deletes nothing', (await gen(page)) === null && (await readJson(page)).transactions.length === rows);
    await dlg.getByRole('button', { name: 'Cancel' }).click();
    check('delete all: Cancel leaves every row and the generation untouched', (await page.getByRole('alertdialog').count()) === 0 && (await gen(page)) === null && (await readJson(page)).transactions.length === rows);
    // Focus trap: Tab stays inside, Escape closes from any focus, focus returns to the opener.
    const dlg2 = await openDialog(page);
    check('dialog: aria-modal and a labelled title', (await dlg2.getAttribute('aria-modal')) === 'true' && (await dlg2.getAttribute('aria-labelledby')) !== null);
    check('dialog: Cancel has initial focus', await page.evaluate(() => document.activeElement?.textContent === 'Cancel'));
    let escaped = false;
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press(i % 2 ? 'Shift+Tab' : 'Tab');
      if (!(await page.evaluate(() => !!document.activeElement?.closest('[role="alertdialog"]')))) escaped = true;
    }
    check('dialog: Tab and Shift+Tab stay inside the dialog', !escaped);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Escape');
    check('dialog: Escape closes from any focus', (await page.getByRole('alertdialog').count()) === 0);
    check('dialog: focus returns to the Delete all data button and nothing was deleted', (await page.evaluate(() => document.activeElement?.textContent === 'Delete all data')) && (await gen(page)) === null && (await readJson(page)).transactions.length === rows);
    await ctx.close();
  }
  // 2. Stale tab A (never told, events blocked): cancelling leaves the newer generation B created, confirming deletes it, as the warning says.
  {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
    const a = await ctx.newPage();
    await blockStorageEvents(a);
    const b = await ctx.newPage();
    watch(a, 'delete stale A');
    watch(b, 'delete stale B');
    await onboard(a);
    await b.goto(url);
    await b.getByText('Ledger status').waitFor();
    await deleteAll(b);
    await onboard(b);
    const newer = (await readJson(b, `${KEY}:g1`))?.transactions?.length ?? 0;
    check('delete all (stale tab): tab B deleted and saved new data in generation 1', (await gen(b)) === '1' && newer > 0, `${newer} rows`);
    const dlg = await openDialog(a);
    check('delete all (stale tab): stale tab A shows the same warning', (await dlg.innerText()).includes(WARNING));
    await dlg.getByRole('button', { name: 'Cancel' }).click();
    check('delete all (stale tab): without confirming, newer data is untouched', (await gen(b)) === '1' && ((await readJson(b, `${KEY}:g1`))?.transactions?.length ?? 0) === newer);
    await dlg.waitFor({ state: 'detached' });
    const dlg2 = await openDialog(a);
    await dlg2.getByRole('button', { name: 'Yes, delete' }).click();
    await a.getByLabel('Creature name').waitFor({ timeout: 10000 });
    const left = (await storageKeys(a)).filter((k) => k.startsWith('debt-goblin') && !k.endsWith(':gen'));
    check('delete all (stale tab): one confirmed click deletes the newer data and advances to generation 2', (await gen(a)) === '2' && left.length === 0, `gen ${await gen(a)} keys ${left.join(',')}`);
    await ctx.close();
  }
  // 3. Two tabs confirm Delete All at the same moment. Real Web Locks: one generation bump, and nothing newer is lost.
  {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
    const a = await ctx.newPage();
    const b = await ctx.newPage();
    await blockStorageEvents(a);
    await blockStorageEvents(b);
    watch(a, 'concurrent A');
    watch(b, 'concurrent B');
    await onboard(a);
    await b.goto(url);
    await b.getByText('Ledger status').waitFor();
    check('concurrent delete: the browser provides Web Locks', await a.evaluate(() => !!navigator.locks));
    const da = await openDialog(a);
    const db = await openDialog(b);
    await Promise.all([da.getByRole('button', { name: 'Yes, delete' }).click(), db.getByRole('button', { name: 'Yes, delete' }).click()]);
    await a.getByLabel('Creature name').waitFor({ timeout: 10000 });
    await b.getByLabel('Creature name').waitFor({ timeout: 10000 });
    check('concurrent delete: two simultaneous Delete All requests advance the generation exactly once', (await gen(a)) === '1', `generation ${await gen(a)}`);
    const keys = (await storageKeys(a)).filter((k) => k.startsWith('debt-goblin') && !k.endsWith(':gen'));
    check('concurrent delete: no ledger or old-generation key remains', keys.length === 0, keys.join(','));
    check('concurrent delete: both tabs are back at onboarding', (await a.getByLabel('Creature name').count()) === 1 && (await b.getByLabel('Creature name').count()) === 1);
    // A later, deliberate Delete All after saving again bumps once more.
    await onboard(a);
    await deleteAll(a);
    check('concurrent delete: a later deliberate Delete All still works (generation 2)', (await gen(a)) === '2');
    await ctx.close();
  }
}

/** Fake camera, and a stub hand-model module whose detector throws on its first frame. Camera is simulated, not real hardware. */
/** Injected getUserMedia that rejects with NotAllowedError: the permission-denied message and the hold fallback appear. */
async function cameraDeniedScenario() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(() => {
    window.__gumCalls = 0;
    if (!navigator.mediaDevices) Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: {} });
    navigator.mediaDevices.getUserMedia = async () => {
      window.__gumCalls += 1;
      throw new DOMException('Permission denied', 'NotAllowedError');
    };
  });
  const page = await ctx.newPage();
  watch(page, 'camera denied');
  await quickDemo(page);
  await page.getByRole('button', { name: 'Ritual', exact: true }).click();
  await page.locator('.chip').first().click();
  await page.getByText('I have seen the evidence').click();
  await page.getByText('Choose a recovery action to pledge.').waitFor();
  await page.locator('.panel-body button.btn').filter({ hasNotText: /Start over|Leave/ }).first().click();
  await page.getByLabel('Incantation').fill('Begone spending demon');
  await page.getByRole('button', { name: 'Speak', exact: true }).click();
  await page.getByText('Hold to raise palm').waitFor();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Use camera' }).click();
  const denied = await appears(page.getByText("Camera permission was denied. You can allow it in the browser's site settings, or use the hold button below."), 5000);
  check(
    'camera denied (injected NotAllowedError): the permission message appears, the camera controls reset and the hold button remains',
    denied && (await page.evaluate(() => window.__gumCalls)) === 1 && (await page.getByRole('button', { name: 'Stop camera' }).count()) === 0 && (await page.getByText('Hold to raise palm').isVisible()),
  );
  await ctx.close();
}

async function cameraDetectorFailureScenario() {
  const camBrowser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const ctx = await camBrowser.newContext({ viewport: { width: 1280, height: 800 }, permissions: ['camera'] });
  await ctx.addInitScript(() => {
    window.__streams = [];
    window.__closed = 0;
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => {
      const s = await real(c);
      window.__streams.push(s);
      return s;
    };
  });
  // Replaces the lazily loaded MediaPipe chunk with an injected detector that fails after the camera is live.
  await ctx.route('**/assets/vision_bundle-*.js', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `export const FilesetResolver = { forVisionTasks: async () => ({}) };
export const HandLandmarker = { createFromOptions: async () => ({ detectForVideo() { throw new Error('injected detector failure'); }, close() { window.__closed += 1; } }) };`,
    }),
  );
  const page = await ctx.newPage();
  watch(page, 'camera detector failure');
  await quickDemo(page);
  await page.getByRole('button', { name: 'Ritual', exact: true }).click();
  await page.locator('.chip').first().click();
  await page.getByText('I have seen the evidence').click();
  await page.getByText('Choose a recovery action to pledge.').waitFor();
  await page.locator('.panel-body button.btn').filter({ hasNotText: /Start over|Leave/ }).first().click();
  await page.getByLabel('Incantation').fill('Begone spending demon');
  await page.getByRole('button', { name: 'Speak', exact: true }).click();
  await page.getByText('Hold to raise palm').waitFor();
  const live = () => page.evaluate(() => window.__streams.flatMap((s) => s.getTracks()).filter((t) => t.readyState === 'live').length);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Use camera' }).click();
  const fallback = await appears(page.getByText(/camera or tracker stopped working/), 10000);
  check('camera detector failure (simulated media device, injected detector): typed fallback message appears', fallback);
  await page.waitForTimeout(200);
  check('camera detector failure: every media track ended', (await page.evaluate(() => window.__streams.length)) > 0 && (await live()) === 0, `live tracks ${await live()}`);
  check('camera detector failure: the landmarker was closed once', (await page.evaluate(() => window.__closed)) === 1);
  check('camera detector failure: preview detached and camera controls reset', (await page.evaluate(() => document.querySelector('video.cam')?.srcObject === null)) && (await page.getByRole('button', { name: 'Stop camera' }).count()) === 0 && (await page.getByRole('button', { name: 'Use camera' }).count()) === 1);
  await page.getByRole('button', { name: /Hold to raise palm/ }).focus();
  await page.keyboard.down('Space');
  await page.waitForTimeout(2600);
  await page.keyboard.up('Space');
  check('camera detector failure: the hold button still completes the ritual step', await appears(page.getByText('The air goes still.'), 15000));
  await camBrowser.close();
}

// ---------------------------------------------------------------------------------------------
// Release checklist scenarios. Real Chromium via Playwright. Camera, microphone and audio are NOT real here.
// ---------------------------------------------------------------------------------------------
// Screenshots go to a fresh temp directory by default so verification never modifies tracked files.
// Set RELEASE_SHOTS_DIR=docs/screenshots to regenerate the committed set on purpose.
const SHOTS = process.env.RELEASE_SHOTS_DIR ?? mkdtempSync(join(tmpdir(), 'debt-goblin-shots-'));
mkdirSync(SHOTS, { recursive: true });
console.log(`Screenshots: ${SHOTS}`);
const FILL = async (page, csv) => {
  await page.getByLabel('Or paste CSV text').fill(csv);
  await page.getByRole('button', { name: 'Import pasted text' }).click();
};
/** Onboard through the real wizard with a pasted CSV instead of the demo. Returns the import status line. */
async function onboardWithCsv(page, csv, name = 'Mortimer') {
  await page.goto(url);
  await page.getByLabel('Creature name').fill(name);
  await page.getByText('Next', { exact: true }).click();
  await page.getByText('Next', { exact: true }).click();
  await FILL(page, csv);
  const status = page.locator('.importer [role=status]');
  await status.waitFor();
  const note = await status.innerText();
  const problems = await page.locator('.import-problems li').allInnerTexts();
  await page.getByText('Next', { exact: true }).click();
  await page.getByText('Next', { exact: true }).click();
  await page.getByText('Begin the hatching').click();
  await page.getByText(`Meet ${name}`).click({ timeout: 15000 });
  await page.getByText('Ledger status').waitFor();
  return { note, problems };
}

async function newPage(w = 1280, h = 800) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, acceptDownloads: true });
  const page = await ctx.newPage();
  return { ctx, page };
}

/** 1, 2, 3. Fictional onboarding and hatching, CSV with valid and malformed values, separate Debit/Credit. */
async function csvScenarios() {
  let { ctx, page } = await newPage();
  watch(page, 'csv');
  await page.goto(url);
  check('onboarding: starts at the name step with fictional-data notice', (await page.getByLabel('Creature name').count()) === 1);
  await ctx.close();

  ({ ctx, page } = await newPage());
  watch(page, 'csv-malformed');
  const csv = ['Date,Description,Amount', '2025-03-01,Fictional Cafe Cobweb,-4.50', '2025-03-02,Fictional Cafe Cobweb,1O0.00', '2025-03-03,Fictional Greenleaf Grocers,-12.00', 'not-a-date,Fictional Bat Diner,-3.00'].join('\n');
  const r = await onboardWithCsv(page, csv);
  const stored = await readJson(page);
  const descs = stored.transactions.map((t) => `${t.description}|${t.amountCents}`).sort();
  check('hatching: wizard finished, creature hatched and console shown', (await page.getByText('Ledger status').count()) === 1 && stored.extras?.game?.onboarded === true);
  check('csv: only the two valid rows were imported', stored.transactions.length === 2 && descs.includes('Fictional Cafe Cobweb|-450') && descs.includes('Fictional Greenleaf Grocers|-1200'), descs.join(','));
  check('csv: malformed amount and date rows were rejected, not guessed', !descs.some((d) => d.includes('Bat Diner')) && !descs.some((d) => d.endsWith('|10000') || d.endsWith('|-10000')));
  check('csv: the user saw a visible reason for each rejected row', r.problems.filter((p) => /^Row \d+:/.test(p)).length >= 2, r.problems.join(' / '));
  await ctx.close();

  ({ ctx, page } = await newPage());
  watch(page, 'csv-spacing');
  const spacing = ['Date,Description,Amount', '2025-03-01,Fictional Spaced One,1 2.34', "2025-03-02,Fictional Spaced Two,1'2.34", '2025-03-03,Fictional Spaced Three,1.2 3', '2025-03-04,Fictional Spaced Four,-1 234.50', '2025-03-05,Fictional Spaced Five,-4.00'].join('\n');
  const sp = await onboardWithCsv(page, spacing);
  const spStored = (await readJson(page)).transactions.map((t) => `${t.description}|${t.amountCents}`).sort();
  check('csv spacing: 1 2.34, 1\'2.34 and 1.2 3 are not imported as 1234, 1234 or 123 cents', spStored.length === 2 && spStored.includes('Fictional Spaced Four|-123450') && spStored.includes('Fictional Spaced Five|-400'), spStored.join(','));
  check('csv spacing: each malformed row shows a visible row-level error naming the value', ['Row 1:', 'Row 2:', 'Row 3:'].every((r, i) => sp.problems.some((p) => p.startsWith(r) && p.includes(['1 2.34', "1'2.34", '1.2 3'][i]))), sp.problems.join(' / '));
  check('csv spacing: valid space-grouped amount (1 234.50) is kept', spStored.includes('Fictional Spaced Four|-123450'));
  await ctx.close();

  ({ ctx, page } = await newPage());
  watch(page, 'csv-debit-credit');
  const dc = ['Date,Description,Debit,Credit', '2025-03-01,Fictional Moth Cafe,5.00,', '2025-03-02,Fictional Payroll Parlor,,200.00', '2025-03-03,Fictional Greenleaf Grocers,12.34,'].join('\n');
  await onboardWithCsv(page, dc);
  const t = (await readJson(page)).transactions.map((x) => `${x.description}|${x.amountCents}`).sort();
  check('debit/credit: separate columns map debit to spending and credit to income in integer cents', t.join(',') === 'Fictional Greenleaf Grocers|-1234,Fictional Moth Cafe|-500,Fictional Payroll Parlor|20000', t.join(','));
  await ctx.close();
}

const fmt = (c) => `$${(c / 100).toFixed(2)}`;
// The totals list lives in the Status "Details" disclosure. Open it like a user would, then read the rendered text.
const statusFacts = async (page) => {
  const more = page.locator('details.status-more');
  if ((await more.count()) > 0 && !(await more.evaluate((d) => d.open))) await more.locator('summary').click();
  return page.locator('dl.facts').first().innerText();
};

/** 4 and 5. Refund matching on the Status view and refund-aware Parallel Universe savings (full and partial). */
async function refundScenarios() {
  const run = async (label, rows, expectNet, expectRefunds, expectMonthly) => {
    const { ctx, page } = await newPage();
    watch(page, label);
    await onboardWithCsv(page, ['Date,Time,Description,Amount', ...rows].join('\n'));
    const facts = await statusFacts(page);
    check(`${label}: Status shows net discretionary ${fmt(expectNet)} and refund total ${fmt(expectRefunds)}`, facts.includes(`${fmt(expectNet)} of $400.00`) && facts.replace(/\n+/g, ' | ').includes(`Refunds netted | ${fmt(expectRefunds)}`), facts.replace(/\n/g, ' | '));
    const ledgerBefore = JSON.stringify((await readJson(page)).transactions);
    await page.locator('.tab', { hasText: 'Parallel Universe' }).click();
    const slider = page.locator('.parallel-controls label.slider', { hasText: 'Halve shopping' }).locator('input');
    await slider.fill('100');
    const box = await page.locator('.hypo-box').innerText();
    check(`${label}: Parallel "Halve shopping" at 100% shows monthly savings ${expectMonthly}`, box.replace(/\n/g, ' ').includes(`per month ${expectMonthly}`), box.replace(/\n/g, ' '));
    await page.waitForTimeout(300);
    check(`${label}: Parallel moved no real data (stored ledger identical)`, JSON.stringify((await readJson(page)).transactions) === ledgerBefore);
    await ctx.close();
  };
  // Purchases are shopping ("boutique"). asOf is the newest row, so 6 days into March: monthly = removed / 6 * 30.
  await run('full refund', ['2025-03-05,10:00,Fictional Hex Boutique,-30.00', '2025-03-06,10:00,Fictional Hex Boutique refund,30.00'], 0, 3000, '$0.00');
  await run('partial refund', ['2025-03-05,10:00,Fictional Hex Boutique,-30.00', '2025-03-06,10:00,Fictional Hex Boutique refund,10.00'], 2000, 1000, '$100.00');
  // A same-day refund timed BEFORE the purchase cannot be its original: it stays unmatched and the purchase is not netted.
  await run('refund timed before purchase (unmatched, purchase not netted)', ['2025-03-06,09:00,Fictional Hex Boutique refund,30.00', '2025-03-06,15:00,Fictional Hex Boutique,-30.00'], 3000, 3000, '$150.00');
}

/** 6. Mutation explanations are backed by real transactions that exist in the stored ledger. */
async function evidenceScenario() {
  const { ctx, page } = await newPage();
  watch(page, 'evidence');
  await quickDemo(page);
  await page.getByRole('button', { name: 'Inspect', exact: true }).click();
  const card = page.locator('.mutation-card');
  await card.waitFor();
  const rows = await card.locator('table.tx tbody tr').evaluateAll((trs) => trs.map((tr) => [...tr.children].map((c) => c.textContent)));
  const ledger = (await readJson(page)).transactions;
  const backed = rows.length > 0 && rows.every(([date, desc]) => ledger.some((t) => t.date === date && t.description === desc));
  check('evidence: every row in the mutation card matches a real stored transaction (date and description)', backed, `${rows.length} rows`);
  check('evidence: each row states why it counts', rows.every((r) => (r[3] ?? '').trim().length > 0));
  await page.screenshot({ path: `${SHOTS}/inspect-1280x800.png` });
  await ctx.close();
}

/** 7 and the demo flow. Typed exorcism by mouse, and a exorcism driven by keyboard events (programmatic focus, then Enter/Space). The real ledger must stay identical. */
async function exorcismScenarios() {
  for (const mode of ['typed', 'keyboard']) {
    const { ctx, page } = await newPage();
    watch(page, `exorcism ${mode}`);
    await quickDemo(page);
    const before = JSON.stringify((await readJson(page)).transactions);
    await page.getByRole('button', { name: 'Ritual', exact: true }).click();
    await page.getByText('Choose what to exorcise').waitFor();
    const press = async (locator) => {
      await locator.focus();
      await page.keyboard.press('Enter');
    };
    const click = async (locator) => (mode === 'keyboard' ? press(locator) : locator.click());
    await click(page.locator('.chip').first());
    await click(page.getByRole('button', { name: 'I have seen the evidence' }));
    await page.getByText('Choose a recovery action to pledge.').waitFor();
    await click(page.locator('.panel-body button.btn').filter({ hasNotText: /Start over|Leave/ }).first());
    const input = page.getByLabel('Incantation');
    if (mode === 'keyboard') {
      await input.focus();
      await page.keyboard.type('Begone spending demon');
      await press(page.getByRole('button', { name: 'Speak', exact: true }));
    } else {
      await input.fill('Begone spending demon');
      await page.getByRole('button', { name: 'Speak', exact: true }).click();
    }
    await page.getByText('Hold to raise palm').waitFor();
    if (mode === 'keyboard') {
      // Hold the real button with Space for just over its 2 second threshold. No camera is involved.
      await page.getByRole('button', { name: /Hold to raise palm/ }).focus();
      await page.keyboard.down('Space');
      await page.waitForTimeout(2600);
      await page.keyboard.up('Space');
    } else {
      await page.getByRole('button', { name: 'Skip gesture' }).click();
    }
    const cont = page.getByRole('button', { name: 'Continue', exact: true });
    await page.getByText('The air goes still.').waitFor({ timeout: 15000 });
    await click(cont);
    const seal = page.getByRole('button', { name: 'Seal the pact' });
    const reached = await appears(seal, 15000);
    check(`exorcism (${mode === 'keyboard' ? 'keyboard events, programmatic focus' : mode}): reached the pact step`, reached, reached ? '' : await page.locator('.panel-body').innerText());
    if (!reached) { await ctx.close(); continue; }
    await click(seal);
    await page.waitForTimeout(500);
    const after = await readJson(page);
    check(`exorcism (${mode}): pact sealed and recorded`, (after.extras?.game?.pacts?.length ?? 0) === 1 && after.extras.game.ritualsCompleted === 1);
    check(`exorcism (${mode}): the real ledger is byte-identical afterwards`, JSON.stringify(after.transactions) === before);
    if (mode === 'typed') await page.screenshot({ path: `${SHOTS}/exorcism-1280x800.png` });
    await ctx.close();
  }
}

/** 9, 11, 12. Damaged saved data, reload persistence, JSON export and share card privacy. */
async function dataScenarios() {
  let { ctx, page } = await newPage();
  watch(page, 'persist');
  await quickDemo(page);
  await addExpense(page, 'Fictional Persist Pie', '7.77');
  await page.waitForTimeout(400);
  await page.reload();
  await page.getByText('Ledger status').waitFor();
  await page.locator('.tab', { hasText: 'Ledger' }).click();
  check('reload: added expense and creature survive a reload', (await page.getByLabel('Delete Fictional Persist Pie').count()) === 1);

  // Damaged data: break a transaction and add junk to the stored payload.
  const good = await readJson(page);
  const broken = { ...good, transactions: [{ ...good.transactions[0], amountCents: 'lots' }, ...good.transactions.slice(1)] };
  const originalRaw = JSON.stringify(broken);
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, originalRaw]);
  await page.reload();
  const notice = page.getByRole('alert', { name: 'Saved data recovery' });
  check('damaged data: a visible recovery notice appears', await appears(notice));
  await page.getByText('Ledger status').waitFor();
  const rec = await readJson(page);
  check('damaged data: valid rows kept, the unreadable one skipped', rec.transactions.length === good.transactions.length - 1, `${rec.transactions.length} of ${good.transactions.length}`);
  const keys = await storageKeys(page);
  const backups = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('debt-goblin') && /backup|corrupt/.test(k)));
  check('damaged data: the original payload is preserved in a backup key', backups.length >= 1, backups.join(','));
  const backupValues = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('debt-goblin') && /backup|corrupt/.test(k)).map((k) => localStorage.getItem(k)));
  check('damaged data: a backup holds the original damaged payload byte for byte', backupValues.includes(originalRaw), `${originalRaw.length} bytes expected, backups: ${backupValues.map((v) => v?.length).join(',')}`);
  check('damaged data: recovery notice offers Download original data', (await notice.getByRole('button', { name: 'Download original data' }).count()) === 1);
  await page.screenshot({ path: `${SHOTS}/recovery-1280x800.png` });

  // Export.
  await notice.getByRole('button', { name: 'Dismiss' }).click();
  await page.locator('.tab', { hasText: 'Settings' }).click();
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export my data (JSON)' }).click();
  const file = await dl;
  const text = await (await import('node:fs/promises')).readFile(await file.path(), 'utf8');
  let parsed = null;
  try { parsed = JSON.parse(text); } catch { /* reported below */ }
  check('export: downloads debt-goblin-export.json that parses as JSON with transactions', file.suggestedFilename() === 'debt-goblin-export.json' && Array.isArray(parsed?.transactions) && parsed.transactions.length > 0, file.suggestedFilename());
  check('export: the export is the full local ledger (so it is private, not a share artifact)', parsed.transactions.some((t) => t.description === 'Fictional Persist Pie'));

  // Share card.
  await page.getByRole('button', { name: 'Grimoire', exact: true }).click();
  await page.getByRole('tab', { name: 'Haunting Report' }).click();
  const hauntBox = page.locator('.haunting');
  await hauntBox.waitFor();
  const listText = await hauntBox.locator('ul.preview-list').innerText();
  const alt = (await hauntBox.locator('canvas').getAttribute('aria-label')) ?? '';
  const merchants = rec.transactions.map((t) => t.description);
  const leaked = merchants.filter((m) => listText.includes(m) || alt.includes(m));
  check('share card: preview lists contents and says merchants, amounts, dates are not included', /Not included: merchants, dollar amounts, dates/.test(listText));
  check('share card: preview text and image description contain no merchant name', leaked.length === 0, leaked.slice(0, 3).join(','));
  check('share card: preview text and image description contain no dollar amount', !/\$\s?\d/.test(listText + alt), `${listText}${alt}`.match(/\$\s?\d[^ ]*/)?.[0] ?? '');
  const png = page.waitForEvent('download');
  await hauntBox.getByRole('button', { name: 'Download PNG' }).click();
  const pf = await png;
  check('share card: Download PNG saves haunting-report.png', pf.suggestedFilename() === 'haunting-report.png');
  await page.screenshot({ path: `${SHOTS}/share-card-1280x800.png` });
  await ctx.close();
}

/** Real Tab key traversal: focus order reaches each console button, shows a focus ring, and Enter activates it. */
async function tabNavigationScenario() {
  const { ctx, page } = await newPage();
  watch(page, 'tab-nav');
  await quickDemo(page);
  await page.evaluate(() => document.activeElement?.blur());
  const seen = [];
  const ring = {};
  let focusedInspect = false;
  for (let i = 0; i < 80 && !focusedInspect; i++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const e = document.activeElement;
      const cs = e ? getComputedStyle(e) : null;
      return { name: (e?.getAttribute('aria-label') || e?.textContent || e?.tagName || '').trim().slice(0, 40), visible: !!e && e.matches(':focus-visible'), outline: cs ? `${cs.outlineStyle} ${cs.outlineWidth}` : '' };
    });
    seen.push(info.name);
    ring[info.name] = info.visible && !/^none/.test(info.outline);
    if (info.name === 'Inspect') focusedInspect = true;
  }
  check('keyboard Tab: pressing Tab alone reaches Interact then Inspect in focus order', focusedInspect && seen.indexOf('Interact') !== -1 && seen.indexOf('Interact') < seen.indexOf('Inspect'), seen.join(' > '));
  check('keyboard Tab: the focused control shows a visible focus ring', ring.Inspect === true, JSON.stringify(ring.Inspect));
  await page.keyboard.press('Enter');
  check('keyboard Tab: Enter on the Tab-focused Inspect button opens the mutation card', await appears(page.locator('.mutation-card')));
  await page.keyboard.press('Shift+Tab');
  const back = await page.evaluate(() => (document.activeElement?.textContent ?? '').trim().slice(0, 40));
  check('keyboard Tab: Shift+Tab moves focus backwards to a different control', back !== 'Inspect', back);
  await ctx.close();
}

/** At 390x844 the persistent notices (gremlin evolved, badge earned) are on screen and their Dismiss buttons are at least 24px. */
async function mobileNoticeScenario() {
  const { ctx, page } = await newPage(390, 844);
  watch(page, 'mobile-notices');
  await quickDemo(page);
  await page.getByRole('button', { name: 'Ritual', exact: true }).click();
  await page.getByText('Choose what to exorcise').waitFor();
  await page.locator('.chip').first().click();
  await page.getByRole('button', { name: 'I have seen the evidence' }).click();
  await page.getByText('Choose a recovery action to pledge.').waitFor();
  await page.locator('.panel-body button.btn').filter({ hasNotText: /Start over|Leave/ }).first().click();
  await page.getByLabel('Incantation').fill('Begone spending demon');
  await page.getByRole('button', { name: 'Speak', exact: true }).click();
  await page.getByText('Hold to raise palm').waitFor();
  await page.getByRole('button', { name: 'Skip gesture' }).click();
  await page.getByText('The air goes still.').waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('button', { name: 'Seal the pact' }).click({ timeout: 15000 });
  await page.waitForTimeout(600);
  // Older notices live in the notice tray. Open it with the bell, as a user would, so every notice is on screen to measure.
  const bell = page.locator('.dock-bell');
  check('mobile 390x844: the notice bell is reachable and at least 24px tall', (await bell.count()) === 1 && ((await bell.boundingBox())?.height ?? 0) >= 24);
  if ((await bell.getAttribute('aria-expanded')) !== 'true') await bell.click();
  await page.getByRole('region', { name: 'Haunted notices' }).waitFor();
  await page.waitForTimeout(600); // let the tray's short entrance finish before measuring and the screenshot
  const notices = await page.evaluate(() => [...document.querySelectorAll('.notice')].map((n) => ({ text: n.querySelector('strong')?.textContent ?? n.textContent ?? '', h: n.querySelector('button')?.getBoundingClientRect().height ?? 0 })));
  const titles = notices.map((n) => n.text).join(' | ');
  check('mobile 390x844: persistent notices (gremlin evolved, badge earned) are present to measure', notices.some((n) => /Gremlin evolved/i.test(n.text)) && notices.some((n) => /Badge earned: Cold Stove Cleansed/.test(n.text)), titles);
  check('mobile 390x844: every persistent notice Dismiss button is at least 24px tall', notices.length > 0 && notices.every((n) => n.h >= 24), notices.map((n) => n.h).join(','));
  const small = await page.evaluate(() => [...document.querySelectorAll('button, .tab, input, select, textarea')].filter((e) => e.offsetParent && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().height < 24 && e.type !== 'checkbox' && e.type !== 'range').length);
  check('mobile 390x844: with notices showing, all interactive controls are at least 24px tall', small === 0, `${small} smaller`);
  await page.screenshot({ path: `${SHOTS}/notices-390x844.png` });
  await ctx.close();
}

/** 13 (calculation half) and 14. Mobile responsiveness plus screenshots at all three viewports. */
async function viewportScenarios() {
  for (const [w, h] of VIEWPORTS) {
    const { ctx, page } = await newPage(w, h);
    watch(page, `viewport ${w}`);
    await quickDemo(page);
    const overflow = async () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const shots = [];
    const snap = async (name) => {
      await page.waitForTimeout(300);
      shots.push(`${name}-${w}x${h}`);
      await page.screenshot({ path: `${SHOTS}/${name}-${w}x${h}.png`, fullPage: false });
    };
    await snap('console');
    check(`viewport ${w}x${h}: console has no horizontal overflow`, (await overflow()) <= 0, `${await overflow()}px`);
    // The creature is the star: on load of the possessed demo, notices and the possession panel must not push it below the fold.
    const pet = await page.evaluate(() => {
      const r = document.querySelector('.screen .pet-canvas')?.getBoundingClientRect();
      const possessed = !!document.querySelector('section[aria-label="Possession"]');
      const btns = [...document.querySelectorAll('.buttons .cbtn')].map((e) => e.getBoundingClientRect());
      const row = btns.length ? { n: btns.length, top: Math.round(Math.min(...btns.map((b) => b.top))), bottom: Math.round(Math.max(...btns.map((b) => b.bottom))), right: Math.round(Math.max(...btns.map((b) => b.right))) } : null;
      return r ? { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), vh: window.innerHeight, vw: window.innerWidth, possessed, row } : null;
    });
    const petDetail = pet ? `canvas ${pet.left},${pet.top} to ${pet.right},${pet.bottom} in ${pet.vw}x${pet.vh}, possession panel ${pet.possessed ? 'shown' : 'absent'}` : 'no canvas';
    if (w < 520) check(`viewport ${w}x${h}: the device screen starts within the first viewport (canvas top < viewport height)`, !!pet && pet.possessed && pet.top >= 0 && pet.top < pet.vh, petDetail);
    else check(`viewport ${w}x${h}: the whole creature canvas is in the first viewport with the possession panel showing (canvas bottom <= viewport height)`, !!pet && pet.possessed && pet.top >= 0 && pet.bottom <= pet.vh && pet.right <= pet.vw, petDetail);
    // Desktop: the six device buttons sit in the same first viewport as the whole canvas.
    if (w >= 520) check(`viewport ${w}x${h}: all six device buttons are in the first viewport with the canvas (button row bottom <= viewport height)`, !!pet?.row && pet.row.n === 6 && pet.row.top >= 0 && pet.row.bottom <= pet.vh && pet.row.right <= pet.vw, pet?.row ? `${pet.row.n} buttons, ${pet.row.top} to ${pet.row.bottom} in ${pet.vw}x${pet.vh}` : 'no buttons');
    const consoleButtons = ['Interact', 'Inspect', 'Grimoire', 'Ritual'];
    const reachable = [];
    for (const b of consoleButtons) reachable.push(await page.getByRole('button', { name: b, exact: true }).isVisible());
    check(`viewport ${w}x${h}: console buttons are visible`, reachable.every(Boolean));
    await page.getByRole('button', { name: 'Ritual', exact: true }).click();
    await snap('ritual');
    check(`viewport ${w}x${h}: ritual has no horizontal overflow`, (await overflow()) <= 0);
    await page.getByRole('button', { name: 'Grimoire', exact: true }).click();
    await snap('grimoire');
    check(`viewport ${w}x${h}: grimoire has no horizontal overflow`, (await overflow()) <= 0);
    await page.locator('.tab', { hasText: 'Parallel Universe' }).click();
    const sliders = page.locator('.parallel-controls label.slider input');
    await sliders.first().fill('100');
    const before = await page.locator('.hypo-box').innerText();
    await snap('parallel');
    check(`viewport ${w}x${h}: parallel has no horizontal overflow`, (await overflow()) <= 0);
    check(`viewport ${w}x${h}: slider at 100% produces a non-zero hypothetical monthly saving`, /per month\s+\$(?!0\.00)/.test(before.replace(/\n/g, ' ')), before.replace(/\n/g, ' '));
    await page.locator('.tab', { hasText: 'Settings' }).click();
    await snap('settings');
    check(`viewport ${w}x${h}: settings has no horizontal overflow`, (await overflow()) <= 0);
    if (w < 520) {
      const small = await page.evaluate(() => [...document.querySelectorAll('button, .tab, input, select, textarea')].filter((e) => e.offsetParent && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().height < 24 && e.type !== 'checkbox' && e.type !== 'range').length);
      check(`mobile ${w}x${h}: interactive controls are at least 24px tall`, small === 0, `${small} smaller`);
    }
    await ctx.close();
  }
}

/** Possession Lunge at two viewports and mocked speech engines. SIMULATED: no audio is produced or heard. */
async function lungeAndVoiceScenarios() {
  const setSettings = async (page, patch) => {
    await page.evaluate(([k, p]) => {
      const s = JSON.parse(localStorage.getItem(k));
      s.extras.game.settings = { ...s.extras.game.settings, ...p };
      localStorage.setItem(k, JSON.stringify(s));
    }, [KEY, patch]);
    await page.reload();
    await page.getByText('Ledger status').waitFor();
  };
  for (const [w, h] of [[1280, 800], [360, 800]]) {
    const { ctx, page } = await newPage(w, h);
    watch(page, `lunge ${w}`);
    await quickDemo(page);
    await setSettings(page, { horror: 2, reducedMotion: false, effects: 'full' });
    await addExpense(page, 'Fictional Lunge Latte', '12.00');
    check(`lunge ${w}x${h}: feeding a possessed creature triggers a full lunge`, await appears(page.locator('.lunge.lunge-full')));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    check(`lunge ${w}x${h}: Escape dismisses it`, (await page.locator('.lunge').count()) === 0);
    await addExpense(page, 'Fictional Lunge Tea', '3.00');
    await page.waitForTimeout(400);
    check(`lunge ${w}x${h}: the 90 s cooldown stops a second lunge`, (await page.locator('.lunge').count()) === 0);
    await page.waitForTimeout(700);
    const state = await page.evaluate(() => {
      const c = document.querySelector('.screen canvas');
      c.scrollIntoView({ block: 'center' });
      const r = c.getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { overlay: !!document.querySelector('.lunge, .screen.lunging'), top: top?.tagName, pe: getComputedStyle(c).pointerEvents, op: getComputedStyle(c).opacity };
    });
    check(`lunge ${w}x${h}: no stuck overlay, canvas on top, pointer events and opacity restored`, !state.overlay && state.top === 'CANVAS' && state.pe !== 'none' && state.op === '1', JSON.stringify(state));
    const box = await page.locator('.screen canvas').first().boundingBox();
    let inspected = false;
    for (let fy = 0.1; fy < 0.95 && !inspected; fy += 0.08) for (let fx = 0.1; fx < 0.95 && !inspected; fx += 0.08) {
      await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
      inspected = (await page.locator('.cbtn.active', { hasText: 'Inspect' }).count()) > 0;
    }
    check(`lunge ${w}x${h}: after the lunge a click on a body part still opens its mutation card`, inspected);
    await ctx.close();
  }
  for (const [name, patch, cls] of [['horror 0', { horror: 0 }, null], ['horror 1', { horror: 1 }, 'lunge-full'], ['reduced motion setting', { reducedMotion: true }, 'lunge-still'], ['calm effects', { effects: 'calm' }, 'lunge-still']]) {
    const { ctx, page } = await newPage();
    watch(page, `lunge ${name}`);
    await quickDemo(page);
    await setSettings(page, { horror: 2, reducedMotion: false, effects: 'full', ...patch });
    await addExpense(page, 'Fictional Lunge Latte', '12.00');
    await page.waitForTimeout(500);
    // One atomic read: the still card closes after 2.4 s, so a second round trip could find it gone and crash the run.
    const seen = await page.evaluate(() => {
      const l = document.querySelector('.lunge');
      const b = l?.querySelector('.lunge-body');
      return { got: l ? l.getAttribute('class') : null, anim: b ? getComputedStyle(b).animationName : null };
    });
    const got = seen.got;
    check(`lunge setting (${name}): ${cls ?? 'no lunge'}`, cls ? !!got && got.includes(cls) : got === null, String(got));
    if (cls === 'lunge-still') check(`lunge setting (${name}): nothing animates`, seen.anim === 'none', String(seen.anim));
    await ctx.close();
  }
  // Mocked speechSynthesis: the engine never ends an utterance, throws, or does not exist.
  const mock = (mode) => `(() => {
    const mode = ${JSON.stringify(mode)};
    window.__spoken = []; window.__cancels = 0;
    if (mode === 'missing') { delete window.speechSynthesis; delete window.SpeechSynthesisUtterance; delete window.SpeechRecognition; delete window.webkitSpeechRecognition; delete window.AudioContext; delete window.webkitAudioContext; return; }
    const voices = [{ voiceURI: 'v-a', name: 'Alpha', lang: 'en-US', localService: true, default: true }, { voiceURI: 'v-b', name: 'Beta', lang: 'en-GB', localService: true, default: false }];
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => voices, cancel() { window.__cancels++; }, addEventListener() {}, removeEventListener() {},
      speak(u) {
        if (mode === 'throws') throw new Error('speak boom');
        window.__spoken.push({ text: u.text, voice: u.voice && u.voice.voiceURI });
        setTimeout(() => u.onstart && u.onstart(), 10);
        if (mode === 'normal') setTimeout(() => u.onend && u.onend(), 400);
      } } });
  })()`;
  for (const mode of ['normal', 'never-ends', 'throws', 'missing']) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript(mock(mode === 'never-ends' ? 'noend' : mode));
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    watch(page, `voice ${mode}`);
    await quickDemo(page);
    // A saved "speaks aloud" setting from a browser that had speech must not light the indicator in one that has none.
    if (mode === 'missing') await setSettings(page, { voice: true });
    await page.locator('.tab', { hasText: 'Settings' }).click();
    const speakToggle = page.getByLabel(/Creature speaks aloud/);
    check(`voice (${mode}, simulated): the app boots and Settings shows the speech toggle`, (await speakToggle.count()) === 1);
    if (mode === 'missing') {
      const voiceUi = await page.evaluate(() => ({
        toggle: document.querySelector('#set-voice-help')?.closest('.setting')?.querySelector('input')?.disabled ?? null,
        picker: [...document.querySelectorAll('label')].find((l) => l.textContent.includes('Automatic'))?.querySelector('select')?.disabled ?? null,
        test: [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Test voice')?.disabled ?? null,
      }));
      check(
        'voice (missing APIs, simulated): Settings says speech is unsupported, and the speech toggle, voice picker and Test voice are all disabled',
        (await page.getByText('This browser does not support speech synthesis, so the goblin stays silent. Text bubbles still work.').count()) === 1 && voiceUi.toggle === true && voiceUi.picker === true && voiceUi.test === true && (await speakToggle.isDisabled()),
        JSON.stringify(voiceUi),
      );
      await page.getByRole('button', { name: 'Interact', exact: true }).click();
      await page.getByRole('button', { name: /Ask it to talk/ }).click();
      await page.getByRole('button', { name: /^Sound: on/ }).click();
      await page.getByRole('button', { name: /^Sound: off/ }).click();
      await addExpense(page, 'Fictional Missing Api', '4.00');
      check('voice (missing APIs, simulated): talk, mute toggle and add expense work without speechSynthesis, SpeechRecognition or AudioContext', errs.length === 0, errs.join(' | '));
      check('voice (missing APIs, simulated): the speaking indicator never shows, even with the saved setting on', (await page.locator('.speaking-ind').count()) === 0);
      await ctx.close();
      continue;
    }
    await speakToggle.check();
    if (mode === 'normal') {
      const sel = page.locator('label', { hasText: 'Automatic' }).locator('select');
      await sel.selectOption('v-b');
      await page.reload();
      await page.getByText('Ledger status').waitFor();
      await page.locator('.tab', { hasText: 'Settings' }).click();
      check('voice (simulated): the chosen voice persists across a reload', (await page.locator('label', { hasText: 'Automatic' }).locator('select').inputValue()) === 'v-b');
      await page.getByRole('button', { name: 'Test voice' }).click();
      await page.waitForTimeout(150);
      const spoken = await page.evaluate(() => window.__spoken);
      check('voice (simulated): Test voice hands the chosen voice to the engine', spoken.length > 0 && spoken.every((x) => x.voice === 'v-b'), JSON.stringify(spoken.slice(0, 1)));
      const before = await page.evaluate(() => window.__cancels);
      await page.getByRole('button', { name: /^Sound: on/ }).click();
      await page.waitForTimeout(100);
      check('voice (simulated): muting cancels speech and clears the speaking indicator', (await page.evaluate(() => window.__cancels)) > before && !/^speaking/i.test(await page.locator('.speaking-ind').innerText().catch(() => '')));
    } else {
      await page.getByRole('button', { name: 'Test voice' }).click();
      await page.waitForTimeout(100);
      if (mode === 'never-ends') {
        check('voice (never-ends engine, simulated): the speaking indicator comes on', /^speaking/i.test(await page.locator('.speaking-ind').innerText()));
        // Idle chatter may start a new line later, so look for any moment with the indicator off within the stall window.
        let off = false;
        for (let i = 0; i < 20 && !off; i++) {
          await page.waitForTimeout(1000);
          off = !/^speaking/i.test(await page.locator('.speaking-ind').innerText());
        }
        check('voice (never-ends engine, simulated): the indicator clears by itself', off);
      } else {
        check('voice (speak throws, simulated): no uncaught error and the indicator never sticks', errs.length === 0 && !/^speaking/i.test(await page.locator('.speaking-ind').innerText()), errs.join(' | '));
      }
    }
    await page.getByRole('button', { name: 'Interact', exact: true }).click();
    await page.getByRole('button', { name: /Ask it to talk/ }).click();
    await page.waitForTimeout(300);
    check(`voice (${mode}, simulated): Talk still works and raised no uncaught error`, (await page.locator('.bubble').count()) === 1 && errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
}

// ---------------------------------------------------------------------------------------------
// The Haunted Atlas and Goblin Wrapped. WebGL here is Chromium's software renderer (SwiftShader) in headless mode:
// real GPUs and phones are NOT exercised. The deployed CSP, read from the Content-Security-Policy header in vercel.json, is applied to the page so a CSP
// violation by globe.gl or three.js would show up as a failure.
// ---------------------------------------------------------------------------------------------
const CSP = readVercelCsp();
if (!CSP) throw new Error('vercel.json has no Content-Security-Policy header');
const centsOf = (s) => Math.round(Number(String(s).replace(/[$,\s]/g, '')) * 100);

/** A page with the production CSP, a record of every request to another origin, CSP violations and console errors. */
async function atlasPage(b, w, h, { reduced = false, horror = null, touch = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, ...(touch ? { hasTouch: true, isMobile: true } : {}) });
  const origin = new URL(url).origin;
  await ctx.route(`${origin}/`, async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } });
  });
  await ctx.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  const page = await ctx.newPage();
  const foreign = [];
  const errors = [];
  page.on('request', (r) => {
    const u = r.url();
    if (!u.startsWith('data:') && !u.startsWith('blob:') && new URL(u).origin !== origin) foreign.push(u);
  });
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  watch(page, `atlas ${w}`);
  await quickDemo(page);
  if (reduced || horror !== null) {
    await page.evaluate(([k, p]) => {
      const s = JSON.parse(localStorage.getItem(k));
      s.extras.game.settings = { ...s.extras.game.settings, ...p };
      localStorage.setItem(k, JSON.stringify(s));
    }, [KEY, { ...(reduced ? { reducedMotion: true } : {}), ...(horror !== null ? { horror } : {}) }]);
    await page.reload();
    await page.getByText('Ledger status').waitFor();
  }
  return { ctx, page, foreign, errors, csp: () => page.evaluate(() => window.__csp) };
}

const openAtlas = async (page) => {
  await page.locator('.tab', { hasText: 'Haunted Atlas' }).click();
  await page.locator('.atlas-totals').waitFor({ timeout: 20000 });
};
const atlasTotals = (page) => page.locator('.atlas-totals dd').evaluateAll((dds) => dds.map((d) => Number(d.getAttribute('data-cents'))));

/** Selected place: its net (data-cents) and the sum of every receipt shown for it, in cents (money out is negative). */
async function detailAndReceipts(page) {
  const detail = page.getByRole('region', { name: 'Selected place' });
  const all = detail.getByRole('button', { name: /^Show all/ });
  if (await all.count()) await all.click();
  const net = Number(await detail.locator('.ad-amt .num').getAttribute('data-cents'));
  const own = await detail.locator('.ad-adjust').count();
  const amounts = (await detail.locator('.slip-amt').allInnerTexts()).map(centsOf);
  return { net, own, receipts: -amounts.reduce((a, b) => a + b, 0), n: amounts.length, name: await detail.locator('.ad-name').innerText() };
}

async function atlasScenarios() {
  // 1. WebGL globe at 1440x900 (software rendered), with the deployed CSP.
  {
    const { ctx, page, foreign, errors, csp } = await atlasPage(browser, 1440, 900);
    const before = foreign.length;
    await openAtlas(page);
    const gl = await appears(page.locator('.atlas-stage .globe-gl canvas'), 20000);
    const kind = await page.evaluate(() => {
      const c = document.querySelector('.atlas-stage .globe-gl canvas');
      return c ? { w: c.width, h: c.height } : null;
    });
    check('atlas: the Atlas opens with demo data and the WebGL globe renders a canvas (software-rendered WebGL in headless Chromium)', gl && !!kind && kind.w > 300 && kind.h > 300, JSON.stringify(kind));
    const reveal = await appears(page.locator('.atlas-reveal'), 15000);
    const revealPlace = reveal ? await page.locator('.reveal-place').innerText() : '';
    const topText = await page.locator('.atlas-tops b').first().innerText();
    check('atlas: the reveal targets the place with the most recorded spending in the selected period', reveal && revealPlace === topText, `${revealPlace} vs ${topText}`);
    const [t, m, u] = await atlasTotals(page);
    check('atlas: on the map plus without a location equals the total shown', m + u === t && t > 0, `${m} + ${u} = ${t}`);
    // Rotate by drag and by keyboard, zoom with the buttons.
    const box = await page.locator('.atlas-stage').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 160, box.y + box.height / 2 + 30, { steps: 8 });
    await page.mouse.up();
    await page.locator('.atlas-stage').focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('+');
    await page.getByRole('button', { name: 'Zoom out' }).click();
    // A hotspot from the accessible list shows that place's receipts, and their amounts match the aggregate.
    const places = page.getByRole('region', { name: 'Places' }).locator('button.place-btn');
    const placeCount = await places.count();
    let matched = 0;
    const details = [];
    for (let i = 0; i < placeCount; i++) {
      const btn = places.nth(i);
      const listAmt = centsOf(await btn.locator('.pb-amt').innerText());
      await btn.click();
      const d = await detailAndReceipts(page);
      const pressed = (await btn.getAttribute('aria-pressed')) === 'true';
      details.push(`${d.name} ${d.net}/${d.receipts} list ${listAmt} (${d.n})${pressed ? '' : ' not pressed'}`);
      if (d.net === listAmt && (d.own ? true : d.receipts === d.net) && pressed) matched++;
    }
    check('atlas: each hotspot in the accessible list selects its place, and its receipts add up to the amount shown', placeCount >= 4 && matched === placeCount, details.join('; '));
    await page.screenshot({ path: `${SHOTS}/atlas-detail-1440x900.png` });
    // Period switches: totals change, and mapped + unmapped = total in every period.
    const select = page.getByLabel('Period');
    const options = await select.locator('option').evaluateAll((os) => os.map((o) => o.value));
    const per = [];
    let ok = true;
    for (const o of options) {
      await select.selectOption(o);
      await page.waitForTimeout(150);
      const [pt, pm, pu] = await atlasTotals(page);
      per.push(`${o}: ${pm}+${pu}=${pt}`);
      if (pm + pu !== pt) ok = false;
    }
    check('atlas: every period switch updates the totals and mapped + unmapped = total in each', ok && new Set(per.map((p) => p.split('=')[1])).size >= 2, per.join(' | '));
    // Goblin Wrapped pages.
    await page.getByRole('button', { name: 'Goblin Wrapped' }).click();
    await page.getByText('Card 1 of 7: Your year').waitFor();
    const titles = [];
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    titles.push((await page.locator('.wrapped-count').innerText()).trim());
    // The hero number counts up (motion allowed here), then shows exactly the annual total it carries.
    await page.waitForTimeout(1600);
    const big = centsOf(await page.locator('.wbig').innerText());
    const bigCents = Number(await page.locator('.wbig').getAttribute('data-cents'));
    for (let i = 0; i < 5; i++) {
      await page.getByRole('button', { name: 'Next', exact: true }).click();
      titles.push((await page.locator('.wrapped-count').innerText()).trim());
    }
    await page.locator('.wrapped-card').press('ArrowLeft');
    const backTo = (await page.locator('.wrapped-count').innerText()).trim();
    await page.getByRole('button', { name: 'Previous', exact: true }).click();
    check('wrapped: story cards page forward with Next and back with the arrow key and Previous', titles[0] === 'Card 2 of 7: The total' && titles.at(-1) === 'Card 7 of 7: The summary' && backTo === 'Card 6 of 7: The verdict' && big > 0 && big === bigCents, `${titles.join(' > ')} | back: ${backTo} | hero ${big}/${bigCents}`);
    // No request to any other origin while opening the Atlas, rotating, selecting and opening Wrapped.
    check('atlas privacy: opening the Atlas, rotating, selecting hotspots and opening Wrapped made zero requests to other origins', foreign.length - before === 0 && foreign.length === 0, foreign.slice(0, 5).join(', '));
    check('atlas: no Content-Security-Policy violation with the deployed CSP (globe.gl, three.js, bundled data)', (await csp()).length === 0, (await csp()).join(' | '));
    // Leave and reopen the Atlas: one globe canvas each time, no console errors.
    const counts = [];
    for (let i = 0; i < 3; i++) {
      await page.locator('.tab', { hasText: 'Status' }).click();
      await page.getByText('Ledger status').waitFor();
      counts.push(await page.locator('canvas').count());
      await openAtlas(page);
      await page.locator('.atlas-stage .globe-gl canvas').waitFor({ timeout: 20000 });
      counts.push(await page.locator('.atlas-stage canvas').count());
    }
    const off = counts.filter((_, i) => i % 2 === 0);
    const on = counts.filter((_, i) => i % 2 === 1);
    check('atlas: leaving and reopening three times leaves no extra canvas behind and one globe each time', new Set(off).size === 1 && on.every((n) => n === 1), counts.join(','));
    // The Lite map toggle replaces the WebGL globe with the canvas 2D fallback.
    await page.getByRole('button', { name: 'Lite map' }).click();
    const lite = await appears(page.locator('.atlas-stage canvas.globe-lite'));
    check('atlas: the Lite map toggle shows the canvas 2D fallback and removes the WebGL globe', lite && (await page.locator('.atlas-stage .globe-gl').count()) === 0);
    await page.getByRole('region', { name: 'Places' }).locator('button.place-btn').first().click();
    const dl = await detailAndReceipts(page);
    check('atlas (Lite map): selecting a place still shows its matching receipts', dl.own ? true : dl.receipts === dl.net, `${dl.name} ${dl.net}/${dl.receipts}`);
    check('atlas: no console errors while using, leaving and reopening the Atlas', errors.length === 0, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
  // 2. WebGL disabled: the fallback is used automatically.
  {
    const noGl = await chromium.launch({ args: ['--disable-webgl', '--disable-webgl2', '--disable-3d-apis'] });
    const { ctx, page, foreign, errors } = await atlasPage(noGl, 1280, 800);
    await openAtlas(page);
    const lite = await appears(page.locator('.atlas-stage canvas.globe-lite'));
    check('atlas (WebGL disabled): the canvas 2D Lite map renders and says why', lite && (await page.getByText('WebGL is not available, so the Lite map is shown.').count()) === 1 && (await page.locator('.globe-gl').count()) === 0);
    const box = await page.locator('.atlas-stage').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 - 120, box.y + box.height / 2, { steps: 6 });
    await page.mouse.up();
    await page.getByRole('region', { name: 'Places' }).locator('button.place-btn').nth(1).click();
    const d = await detailAndReceipts(page);
    check('atlas (WebGL disabled): drag works and a listed place shows its matching receipts', d.own ? true : d.receipts === d.net && d.n > 0, `${d.name} ${d.net}/${d.receipts}`);
    check('atlas (WebGL disabled): no other-origin requests and no console errors', foreign.length === 0 && errors.length === 0, [...foreign, ...errors].slice(0, 3).join(' | '));
    await ctx.close();
    await noGl.close();
  }
  // 3. Reduced motion and horror 0.
  {
    const { ctx, page } = await atlasPage(browser, 1280, 800, { reduced: true });
    await openAtlas(page);
    await page.locator('.atlas-reveal').waitFor({ timeout: 15000 });
    const anim = await page.evaluate(() => ({ reveal: getComputedStyle(document.querySelector('.atlas-reveal')).animationName, fog: getComputedStyle(document.querySelector('.atlas-fog i')).animationName, critter: getComputedStyle(document.querySelector('.critter')).animationName, still: !!document.querySelector('.atlas.still') }));
    check('atlas (reduced motion): no reveal, fog or creature animation, and idle spin is off', anim.still && anim.reveal === 'none' && anim.fog === 'none' && anim.critter === 'none' && (await page.getByRole('button', { name: 'Spin' }).isDisabled()), JSON.stringify(anim));
    await ctx.close();
  }
  {
    const { ctx, page } = await atlasPage(browser, 1280, 800, { horror: 0 });
    await openAtlas(page);
    check('atlas (horror 0): no fog and no creature silhouettes, just the globe', (await page.locator('.atlas-fog, .critter').count()) === 0 && (await appears(page.locator('.atlas-stage canvas'), 20000)));
    await ctx.close();
  }
  // 4. Viewports: no horizontal overflow, tab bar fits with targets of at least 24 px, screenshots.
  for (const [w, h] of VIEWPORTS) {
    const { ctx, page } = await atlasPage(browser, w, h);
    await openAtlas(page);
    await page.locator('.atlas-stage canvas').waitFor({ timeout: 20000 });
    await page.waitForTimeout(2600);
    const m = await page.evaluate(() => {
      const nav = document.querySelector('nav.tabs');
      const tabs = [...document.querySelectorAll('nav.tabs .tab')].map((t) => t.getBoundingClientRect());
      return { over: document.documentElement.scrollWidth - window.innerWidth, nav: nav.scrollWidth - nav.clientWidth, n: tabs.length, minH: Math.min(...tabs.map((r) => r.height)), minW: Math.min(...tabs.map((r) => r.width)), right: Math.max(...tabs.map((r) => r.right)), vw: window.innerWidth };
    });
    check(`atlas ${w}x${h}: six section tabs fit without horizontal overflow, each at least 24 px`, m.n === 6 && m.nav <= 0 && m.right <= m.vw && m.minH >= 24 && m.minW >= 24, JSON.stringify(m));
    check(`atlas ${w}x${h}: the Atlas has no horizontal overflow`, m.over <= 0, `${m.over}px`);
    if (w !== 360) await page.screenshot({ path: `${SHOTS}/atlas-${w}x${h}.png` });
    if (w < 520) {
      const small = await page.evaluate(() => [...document.querySelectorAll('.atlas button, .atlas select, .atlas input, nav.tabs .tab')].filter((e) => e.offsetParent && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().height < 24).length);
      check(`atlas ${w}x${h}: Atlas controls are at least 24 px tall`, small === 0, `${small} smaller`);
    }
    await page.getByRole('button', { name: 'Goblin Wrapped' }).click();
    await page.getByText('Card 1 of 7: Your year').waitFor();
    await page.waitForTimeout(1200);
    check(`wrapped ${w}x${h}: no horizontal overflow`, (await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0);
    if (w !== 360) await page.screenshot({ path: `${SHOTS}/wrapped-${w}x${h}.png` });
    if (w === 1440 && h === 900) {
      // Navigation must be fully visible and hit-testable on every card without scrolling the panel (all four inner corners of each button).
      const bad = [];
      for (let card = 1; card <= 7; card++) {
        await page.getByText(new RegExp(`Card ${card} of 7`)).waitFor();
        await page.waitForTimeout(550);
        const r = await page.evaluate(() => {
          const pb = document.querySelector('.panel-body');
          const out = { st: pb.scrollTop, miss: [], n: 0 };
          for (const b of document.querySelectorAll('.wrapped-nav button')) {
            out.n++;
            const q = b.getBoundingClientRect();
            for (const [x, y] of [[q.left + 3, q.top + 3], [q.right - 3, q.top + 3], [q.left + 3, q.bottom - 3], [q.right - 3, q.bottom - 3]]) {
              const el = document.elementFromPoint(x, y);
              if (!el || !(el === b || b.contains(el))) out.miss.push(b.textContent.trim());
            }
          }
          return out;
        });
        if (r.st !== 0 || r.n !== 3 || r.miss.length) bad.push(`card ${card}: scrollTop ${r.st}, ${r.n} buttons, clipped ${[...new Set(r.miss)].join('/')}`);
        if (card < 7) await page.evaluate(() => [...document.querySelectorAll('.wrapped-nav button')].find((b) => b.textContent.trim() === 'Next')?.click());
      }
      check('wrapped 1440x900: Previous, Play and Next are fully visible on all seven cards without scrolling the panel', bad.length === 0, bad.join('; '));
      for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Previous', exact: true }).click();
      await page.getByText('Card 1 of 7: Your year').waitFor();
      await page.waitForTimeout(500);
    }
    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.waitForTimeout(500);
    check(`wrapped ${w}x${h}: the refund note is visible beside the monthly chart`, await page.getByText(/Refunds are counted in the month they are received/).isVisible());
    check(`wrapped ${w}x${h}: the monthly chart card has no horizontal overflow`, (await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0 && (await page.locator('svg.wchart').count()) === 1);
    if (w === 1440 || w === 390) await page.screenshot({ path: `${SHOTS}/wrapped-months-${w}x${h}.png` });
    await ctx.close();
  }
  // 5. Touch hit targets below 600 px: the legend must not sit on top of the globe controls.
  for (const [w, h] of [[360, 800], [390, 844], [480, 900]]) {
    const { ctx, page } = await atlasPage(browser, w, h, { touch: true });
    await openAtlas(page);
    // The reveal animates in: its close control must stay at least 28x28 at every sampled frame, not only once it settles.
    const frames = [];
    for (let i = 0; i < 20; i++) {
      frames.push(await page.evaluate(() => { const b = document.querySelector('.reveal-x')?.getBoundingClientRect(); return b ? [b.width, b.height] : null; }));
      await page.waitForTimeout(100);
    }
    const seen = frames.filter(Boolean);
    check(`atlas ${w}x${h} touch: 'Hide the reveal' stays at least 28x28 during the reveal animation (${seen.length} frames sampled)`, seen.length > 0 && seen.every((f) => f[0] >= 28 && f[1] >= 28), `min ${seen.length ? Math.min(...seen.map((f) => Math.min(f[0], f[1]))).toFixed(2) : 'none'}px`);
    await page.locator('.atlas-stage canvas').waitFor({ timeout: 20000 });
    await page.waitForTimeout(2600);
    for (const mode of ['globe', 'lite']) {
      if (mode === 'lite' && (await page.locator('.atlas-tools .gbtn[aria-pressed="false"]', { hasText: 'Lite map' }).count())) {
        await page.getByRole('button', { name: 'Lite map' }).click();
        await page.locator('.atlas-stage canvas.globe-lite').waitFor({ timeout: 10000 });
      }
      const r = await page.evaluate(() => {
        const out = { bad: [], small: [], overlap: [], n: 0, reveal: null };
        const legend = document.querySelector('.atlas-legend').getBoundingClientRect();
        for (const b of document.querySelectorAll('.atlas-tools .gbtn')) {
          out.n++;
          b.scrollIntoView({ block: 'center' });
          const r = b.getBoundingClientRect();
          const name = b.getAttribute('aria-label') || b.textContent.trim();
          if (r.width < 24 || r.height < 24) out.small.push(`${name} ${r.width}x${r.height}`);
          if (r.left < legend.right && r.right > legend.left && r.top < legend.bottom && r.bottom > legend.top) out.overlap.push(name);
          const pts = [[r.left + r.width / 2, r.top + r.height / 2], [r.left + 3, r.top + 3], [r.right - 3, r.top + 3], [r.left + 3, r.bottom - 3], [r.right - 3, r.bottom - 3]];
          for (const [x, y] of pts) {
            const el = document.elementFromPoint(x, y);
            if (!el || !(el === b || b.contains(el))) out.bad.push(`${name}@${Math.round(x)},${Math.round(y)} -> ${el ? el.tagName.toLowerCase() + '.' + el.className : 'none'}`);
          }
        }
        const x = document.querySelector('.reveal-x');
        if (x) out.reveal = [x.getBoundingClientRect().width, x.getBoundingClientRect().height];
        return out;
      });
      check(`atlas ${w}x${h} touch (${mode}): Lite map/Globe, Zoom in, Zoom out, Reset and Spin are hit at the centre and all four inner corners`, r.n === 5 && r.bad.length === 0, r.bad.slice(0, 4).join('; '));
      check(`atlas ${w}x${h} touch (${mode}): the legend does not overlap any globe control, and each control is at least 24x24`, r.overlap.length === 0 && r.small.length === 0, [...r.overlap, ...r.small].join('; '));
      if (r.reveal) check(`atlas ${w}x${h} touch (${mode}): 'Hide the reveal' is at least 28x28`, r.reveal[0] >= 28 && r.reveal[1] >= 28, r.reveal.join('x'));
    }
    await ctx.close();
  }
}

// VERIFY_ONLY=atlas runs just the Atlas scenarios (for iterating on them). The release run uses everything.
const only = process.env.VERIFY_ONLY;
try {
  if (only !== 'atlas') await runAll();
  await atlasScenarios();
} finally {
  await browser.close();
  await server?.close();
}

async function runAll() {
  await staleTabScenario('sequential stale-tab write (A -> B deletes -> A writes; storage events blocked in A)', true);
  await staleTabScenario('sequential stale-tab deletion (cross-tab events on)', false);
  await simultaneousScenario('sequential unsynced edits (A adds, then B adds, events blocked)', true);
  await simultaneousScenario('sequential unsynced edits (A adds, then B adds, events on)', false);
  for (const vp of VIEWPORTS) await layoutScenario(vp);
  await inspectScenario();
  await landmarkScenario();
  await cameraScenario();
  await cameraDetectorFailureScenario();
  await cameraDeniedScenario();
  await deleteAllScenarios();
  await csvScenarios();
  await refundScenarios();
  await evidenceScenario();
  await exorcismScenarios();
  await dataScenarios();
  await tabNavigationScenario();
  await mobileNoticeScenario();
  await viewportScenarios();
  await lungeAndVoiceScenarios();
}

check('no CSP violations in any scenario under the deployed vercel.json CSP', cspViolations.length === 0, cspViolations.slice(0, 5).join(' | '));
check('no uncaught page errors', pageErrors.length === 0, pageErrors.join(' | '));
console.log(results.join('\n'));
if (failures.length) {
  console.error(`\nverify-release FAILED: ${failures.length} check(s)`);
  process.exit(1);
}
console.log('\nverify-release passed.');
