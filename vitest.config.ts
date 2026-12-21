import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: {
    alias: { '@ffxiv/core': fileURLToPath(new URL('./packages/core/src/index.ts', import.meta.url)) },
  },
  test: {
    include: ['packages/*/test/**/*.test.ts', 'dps-coach/test/**/*.test.ts', 'gear-quartermaster/test/**/*.test.ts'],
    coverage: { include: ['packages/*/src/**', 'dps-coach/src/**', 'gear-quartermaster/src/**'], reporter: ['text'] },
  },
});
