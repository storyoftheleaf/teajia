// Unit tests read the Wisdom data as a screen does once it has arrived
// (src/wisdom/reference/wisdomData.ts), so fill it before any test runs.
// The worker's tests have no screen, and there are hundreds of files of them:
// loading it there took a second per file to fill data nothing read.
import { expect } from 'vitest';

if (!/\/worker\/tests\//.test((expect.getState().testPath ?? '').replaceAll('\\', '/'))) {
  await import('../../src/wisdom/reference/wisdomDataEager');
}
