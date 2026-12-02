// deploy/csp.txt is the single source of truth for the Content-Security-Policy.
// Amplify and CloudFormation cannot import a file, so this copies it into amplify.yml and deploy/aws/template.yaml.
// Usage: node scripts/sync-csp.mjs          rewrite the copies
//        node scripts/sync-csp.mjs --check  exit 1 if a copy has drifted
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const CSP_TARGETS = ['amplify.yml', 'deploy/aws/template.yaml'];
export const readCsp = () => readFileSync(join(root, 'deploy/csp.txt'), 'utf8').trim();
const PATTERN = /"default-src[^"]*"/g;

export function syncCsp({ check = false } = {}) {
  const csp = readCsp();
  const drift = [];
  for (const rel of CSP_TARGETS) {
    const path = join(root, rel);
    const text = readFileSync(path, 'utf8');
    const found = text.match(PATTERN) ?? [];
    if (found.length !== 1) throw new Error(`${rel}: expected exactly one CSP string, found ${found.length}`);
    const next = text.replace(PATTERN, () => JSON.stringify(csp));
    if (next !== text) {
      drift.push(rel);
      if (!check) writeFileSync(path, next);
    }
  }
  return drift;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  const drift = syncCsp({ check });
  if (check && drift.length) {
    console.error(`CSP drift in: ${drift.join(', ')}. Run node scripts/sync-csp.mjs`);
    process.exit(1);
  }
  console.log(drift.length ? `sync-csp: updated ${drift.join(', ')}` : 'sync-csp: all copies match deploy/csp.txt');
}
