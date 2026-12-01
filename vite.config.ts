/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: { environment: 'node', testTimeout: 20000, hookTimeout: 20000, include: ['src/**/*.test.ts', 'src/**/*.test.tsx'] },
});
