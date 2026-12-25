#!/usr/bin/env node
// Turns Playwright's list of the browser specs a pull request changed into the
// work for playwright.yml's `e2e-changed-shard`: which files, on how many
// machines, and whether any of them needs the production build first.
import { appendFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const TESTS_PER_MACHINE = 250;
export const MOST_MACHINES = 4;

const countTests = suite =>
  (suite.specs ?? []).reduce((n, spec) => n + spec.tests.length, 0)
  + (suite.suites ?? []).reduce((n, inner) => n + countTests(inner), 0);

/**
 * @param report   Playwright's JSON reporter output for `--list`
 * @param readSpec reads a spec, by its path from the repository root
 */
export function planChangedSpecs(report, readSpec) {
  if (report.errors?.length) throw new Error(`Playwright could not list the specs: ${report.errors[0].message}`);
  const total = report.suites.reduce((n, suite) => n + countTests(suite), 0);
  const specs = [...new Set(report.suites.map(suite => `tests/${suite.file}`))].sort();
  const machines = Math.min(MOST_MACHINES, Math.max(1, Math.ceil(total / TESTS_PER_MACHINE)));
  return {
    total,
    specs,
    shards: Array.from({ length: machines }, (_, i) => `${i + 1}/${machines}`),
    // A spec that reads the built site says `dist` somewhere in its text.
    build: specs.some(spec => /\bdist\b/.test(readSpec(spec))),
  };
}

function main() {
  const plan = planChangedSpecs(JSON.parse(readFileSync(process.argv[2], 'utf8')), spec => readFileSync(join(process.cwd(), spec), 'utf8'));
  for (const [name, value] of Object.entries(plan)) {
    appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${typeof value === 'object' ? JSON.stringify(value) : value}\n`);
  }
  console.log(`${plan.total} tests in ${plan.specs.length} files on ${plan.total ? plan.shards.length : 0} machines${plan.build ? ', built first' : ''}`);
  for (const spec of plan.specs) console.log(`  ${spec}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
