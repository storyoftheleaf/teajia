import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * One folder per vitest run for the worker suite's database templates
 * (worker/tests/helpers/databaseTemplate.ts), shared by every test process and
 * removed when the run ends.
 */
export default function databaseTemplateRun() {
  const folder = mkdtempSync(join(tmpdir(), 'teajia-db-run-'));
  process.env.TEAJIA_DATABASE_TEMPLATES = folder;
  return () => rmSync(folder, { recursive: true, force: true });
}
