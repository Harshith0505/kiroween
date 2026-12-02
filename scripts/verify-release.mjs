// Browser regression: cross-tab deletion safety, simultaneous edits, Parallel Universe layout at three viewports,
// and camera cleanup during a delayed hand-model download (fake camera device, simulated: no real camera or microphone).
// Usage: npm run build, then node scripts/verify-release.mjs [url]. Without a url it serves dist/ on a free port.
// Both pages share one browser context, so they share localStorage like two tabs of one browser. Fictional data only.
import { createServer } from 'node:net';
import { chromium } from 'playwright';
import { preview } from 'vite';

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
  const minW = w < 520 ? 300 : 200;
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

try {
  await staleTabScenario('stale write boundary (storage events blocked in A)', true);
  await staleTabScenario('stale tab with cross-tab events', false);
  await simultaneousScenario('simultaneous edits (events blocked)', true);
  await simultaneousScenario('simultaneous edits (events on)', false);
  for (const vp of VIEWPORTS) await layoutScenario(vp);
  await inspectScenario();
  await cameraScenario();
} finally {
  await browser.close();
  await server?.close();
}

check('no uncaught page errors', pageErrors.length === 0, pageErrors.join(' | '));
console.log(results.join('\n'));
if (failures.length) {
  console.error(`\nverify-release FAILED: ${failures.length} check(s)`);
  process.exit(1);
}
console.log('\nverify-release passed.');
