import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'packages/**/test/**/*.test.ts',
      'scripts/**/*.test.ts',
      'apps/mobile/test/**/*.test.ts',
      // Rendered-screen tests are .tsx so they can use JSX; they still run in
      // Node (or happy-dom per file) with no browser.
      'apps/mobile/test/**/*.test.tsx',
    ],
    environment: 'node',
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
