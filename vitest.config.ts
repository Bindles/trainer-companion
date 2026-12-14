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
  coverage: {
    provider: 'v8',
    reporter: ['text-summary', 'text'],
    include: ['packages/*/src/**/*.ts', 'apps/mobile/src/**/*.{ts,tsx}'],
    exclude: [
      '**/*.d.ts',
      '**/test/**',
      '**/fixtures/**',
    ],
    thresholds: {
      // Measured 75.58 / 63.91 / 68.9 / 78.42 on the full suite; the floor
      // keeps a 1.4-1.9 point margin so a refactor does not redden CI by noise.
      statements: 74,
      branches: 62,
      functions: 67,
      lines: 77,
    },
  },
});
