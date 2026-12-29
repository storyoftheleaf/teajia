import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // By name, not by list: a list left five of these files running nowhere
    // until 2026-12-25, and one of them had gone stale. `test:src` skips them.
    include: ['src/**/*.behavior.test.ts'],
    setupFiles: ['./tests/helpers/adminBehaviorIsolation.ts'],
    // Each file owns its server, port and browser, so two run side by side
    // (one at a time took 2.4 minutes, 2026-12-24). Sharing the machine makes
    // each test slower, and at three one crossed vitest's 5 second default;
    // the longer limit still ends a test that hangs.
    maxWorkers: 2,
    testTimeout: 20_000,
    // Setup starts a server and builds the stylesheet.
    hookTimeout: 30_000,
  },
});
