/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// @ts-expect-error plain .mjs script without types
import { copyMediapipe } from './scripts/copy-mediapipe.mjs';

export default defineConfig({
  // Set VITE_BASE when hosting under a sub-path (see deploy/README.md).
  base: process.env.VITE_BASE ?? '/',
  plugins: [
    react(),
    {
      // Self-hosted WASM must exist for build and dev even when install scripts were skipped (npm ci --ignore-scripts).
      name: 'copy-mediapipe-wasm',
      configResolved(config) {
        if (process.env.VITEST) return;
        copyMediapipe({ required: config.command === 'build' });
      },
    },
  ],
  test: { environment: 'node', testTimeout: 20000, hookTimeout: 20000, include: ['src/**/*.test.ts', 'src/**/*.test.tsx'] },
});
