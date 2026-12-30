import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts', 'test/**/*.test.ts'],
    environment: 'node',
    testTimeout: process.env.CI ? 90000 : 60000,
    // Cap parallel worker pool so 9+ Playwright Chromium suites don't contend for CPU simultaneously
    poolOptions: {
      forks: { minForks: 1, maxForks: process.env.CI ? 2 : 3 },
      threads: { minThreads: 1, maxThreads: process.env.CI ? 2 : 3 },
    },
  },
});
