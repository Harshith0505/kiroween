// Copies the MediaPipe WASM runtime from node_modules into public/mediapipe so it is self-hosted.
// vite.config.ts calls copyMediapipe() on every dev, build and preview start, so the runtime is present even when
// dependencies were installed with `npm ci --ignore-scripts` and the postinstall hook never ran.
// Paths are resolved from this file, not from the current directory.
import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Returns the number of entries copied. Throws when the runtime is missing and `required` is true. */
export function copyMediapipe({ src = join(root, 'node_modules/@mediapipe/tasks-vision/wasm'), dest = join(root, 'public/mediapipe'), required = false } = {}) {
  if (!existsSync(src)) {
    const msg = `copy-mediapipe: ${src} not found. Run npm ci so node_modules exists.`;
    if (required) throw new Error(msg);
    console.warn(msg);
    return 0;
  }
  mkdirSync(dest, { recursive: true });
  cpSync(src, dest, { recursive: true });
  return readdirSync(src).length;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const n = copyMediapipe();
  if (n) console.log(`copy-mediapipe: copied ${n} files to public/mediapipe`);
}
