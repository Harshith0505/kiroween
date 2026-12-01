/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Set VITE_BASE when hosting under a sub-path (see deploy/README.md).
  base: process.env.VITE_BASE ?? '/',
  plugins: [react()],
  test: { environment: 'node', testTimeout: 20000, hookTimeout: 20000, include: ['src/**/*.test.ts', 'src/**/*.test.tsx'] },
});
