import { execFileSync } from 'node:child_process';
import { expect, it } from 'vitest';

// The practice copy (scripts/review-rig.mjs, npm run practice) runs these
// files with plain node, which needs the file ending on every relative import.
// Vitest does not, so a missing one passes the suite and stops the copy.
it('the database helper the practice copy starts from loads in plain node', () => {
  const helper = new URL('./helpers/migratedSqlite.ts', import.meta.url).href;
  const out = execFileSync(process.execPath, [
    '--experimental-sqlite', '--experimental-strip-types', '--no-warnings', '--input-type=module',
    '-e', `const m = await import(${JSON.stringify(helper)}); console.log(typeof m.MIGRATIONS_DIR);`,
  ], { encoding: 'utf8', env: { ...process.env, NODE_OPTIONS: '' } });
  expect(out.trim()).toBe('string');
});
