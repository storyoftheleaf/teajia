import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'src/admin/components/OrdersView.behavior.test.ts',
      'src/admin/components/OrderShipping.behavior.test.ts',
      'src/admin/components/QuickInvoiceModal.behavior.test.ts',
      'src/admin/components/SettlementLedger.behavior.test.ts',
      'src/admin/components/OrderAttribution.behavior.test.ts',
      'src/admin/views/IntakeWorkspace.behavior.test.ts',
      'src/admin/components/CsvImportModal.behavior.test.ts',
    ],
    setupFiles: ['./tests/helpers/adminBehaviorIsolation.ts'],
    // Each file owns its server, port and browser, so two run side by side
    // (one at a time took 2.4 minutes, 2026-12-24). Sharing the machine makes
    // each test slower, and at three one crossed vitest's 5 second default;
    // the longer limit still ends a test that hangs.
    maxWorkers: 2,
    testTimeout: 20_000,
  },
});
