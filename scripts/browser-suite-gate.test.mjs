import assert from 'node:assert/strict';
import test from 'node:test';
import { decide, newestMark } from './browser-suite-gate.mjs';

const now = Date.parse('2026-12-25T12:00:00Z');
const began = minutes => ({ startedAt: new Date(now - minutes * 60_000).toISOString() });
const run = input => decide({ event: 'push', now, ...input }).run;

test('a merge waits its turn, then one run covers everything since the last', () => {
  assert.equal(run({ last: began(30), changed: ['src/App.tsx'] }), false);
  assert.equal(run({ last: began(121), changed: ['src/App.tsx'] }), true);
  assert.equal(run({ event: 'schedule', last: began(121), changed: ['src/App.tsx', 'docs/a.md'] }), true);
});

test('the schedule stops when nothing a browser sees has landed', () => {
  assert.equal(run({ event: 'schedule', last: began(600), changed: [] }), false);
  assert.equal(run({ event: 'schedule', last: began(600), changed: ['README.md', 'docs/a.md', 'todo/b.md'] }), false);
  assert.equal(run({ event: 'schedule', last: began(600), changed: ['products/a-tea.md'] }), true);
});

test('any doubt runs the suite, and so does a hand', () => {
  assert.equal(run({ last: null, changed: null }), true);
  assert.equal(run({ last: began(121), changed: null }), true);
  assert.equal(run({ event: 'workflow_dispatch', last: began(1), changed: [] }), true);
});

test('only a mark this workflow left on main counts', () => {
  const mark = (id, branch, at) => ({ created_at: at, workflow_run: { id, head_branch: branch, head_sha: `sha-${id}` } });
  const artifacts = [
    mark(1, 'main', '2026-12-25T08:00:00Z'),
    mark(2, 'main', '2026-12-25T09:00:00Z'),
    mark(3, 'someone', '2026-12-25T10:00:00Z'),
    mark(4, 'main', '2026-12-25T11:00:00Z'),
  ];
  const path = id => (id === 4 ? '.github/workflows/playwright.yml' : '.github/workflows/browser-suite.yml');
  assert.deepEqual(newestMark(artifacts, path), { startedAt: '2026-12-25T09:00:00Z', sha: 'sha-2' });
  assert.equal(newestMark([], path), null);
});
