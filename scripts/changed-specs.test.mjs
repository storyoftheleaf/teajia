import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { MOST_MACHINES, planChangedSpecs, TESTS_PER_MACHINE } from './changed-specs.mjs';

const spec = tests => ({ tests: Array.from({ length: tests }, () => ({})) });
const report = (...suites) => ({ errors: [], suites });

test('nothing changed is nothing to run', () => {
  assert.equal(planChangedSpecs(report(), () => '').total, 0);
});

test('counts tests in nested describes and names each file once', () => {
  const plan = planChangedSpecs(report(
    { file: 'b.spec.ts', specs: [spec(2)], suites: [{ specs: [spec(2)], suites: [{ specs: [spec(1)] }] }] },
    { file: 'a.spec.ts', specs: [spec(1)] },
    { file: 'b.spec.ts', specs: [spec(1)] },
  ), () => '');
  assert.equal(plan.total, 7);
  assert.deepEqual(plan.specs, ['tests/a.spec.ts', 'tests/b.spec.ts']);
  assert.deepEqual(plan.shards, ['1/1']);
});

test('a big selection gets more machines, up to the most', () => {
  assert.deepEqual(planChangedSpecs(report({ file: 'a.spec.ts', specs: [spec(TESTS_PER_MACHINE + 1)] }), () => '').shards, ['1/2', '2/2']);
  assert.equal(planChangedSpecs(report({ file: 'a.spec.ts', specs: [spec(TESTS_PER_MACHINE * 50)] }), () => '').shards.length, MOST_MACHINES);
});

test('a spec that reads the built site gets a build', () => {
  const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const build = file => planChangedSpecs(report({ file, specs: [spec(1)] }), read).build;
  for (const file of ['china-reachability.spec.ts', 'admin-chunk-failure-production.spec.ts', 'read-delivery-boundary.spec.ts']) assert.equal(build(file), true, file);
  assert.equal(build('bottom-bar-spacing.spec.ts'), false);
});

test('a spec Playwright cannot load is an error, never an empty selection', () => {
  assert.throws(() => planChangedSpecs({ errors: [{ message: 'SyntaxError' }], suites: [] }, () => ''), /SyntaxError/);
});
