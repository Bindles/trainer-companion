import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['apps/mobile/integration/**/*.test.ts'],
    setupFiles: ['apps/mobile/integration/setup.ts'],
    environment: 'node',
    testTimeout: 60_000,
    hookTimeout: 60_000,
    fileParallelism: false,
  },
});
