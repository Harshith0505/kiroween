// Browser smoke test. Usage: npm run build, then npm run smoke [url]. Without a url it serves dist/ itself.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';

const server = process.argv[2] ? null : await preview({ preview: { strictPort: true } });
const url = process.argv[2] ?? 'http://localhost:4173/';
const out = 'docs/screenshots';
mkdirSync(out, { recursive: true });

const errors = [];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()}`));

await page.goto(url);
await page.getByLabel('Creature name').waitFor();
await page.screenshot({ path: `${out}/onboarding.png` });
await page.getByLabel('Creature name').fill('Mortimer');
await page.getByText('Next', { exact: true }).click();
await page.getByText('Next', { exact: true }).click();
await page.getByText('Load demo data').click();
await page.getByText(/Loaded the fictional demo/).waitFor();
await page.getByText('Next', { exact: true }).click();
await page.getByText('Next', { exact: true }).click();
await page.getByText('Begin the hatching').click();
await page.getByText('Meet Mortimer').waitFor({ timeout: 15000 });
await page.waitForTimeout(900);
await page.screenshot({ path: `${out}/hatching.png` });
await page.getByText('Meet Mortimer').click({ timeout: 15000 });
await page.getByText('Ledger status').waitFor();

const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
await shot('console');
const visit = async (name, locator) => {
  await locator.click();
  await page.waitForTimeout(500);
  await shot(name);
};
await visit('ritual', page.getByRole('button', { name: 'Ritual', exact: true }));
await visit('grimoire', page.getByRole('button', { name: 'Grimoire', exact: true }));
await visit('parallel', page.locator('.tab', { hasText: 'Parallel Universe' }));
await visit('settings', page.locator('.tab', { hasText: 'Settings' }));
await visit('interact', page.getByRole('button', { name: 'Interact', exact: true }));
await visit('add-expense', page.locator('.tab', { hasText: 'Add expense' }));
await visit('ledger', page.locator('.tab', { hasText: 'Ledger' }));
await visit('atlas', page.locator('.tab', { hasText: 'Haunted Atlas' }));

await browser.close();
await server?.close();
if (errors.length) {
  console.error('Smoke test FAILED:\n' + errors.join('\n'));
  process.exit(1);
}
console.log(`Smoke test passed. Screenshots in ${out}/`);
