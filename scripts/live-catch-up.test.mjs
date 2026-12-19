import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIdFor, watch } from './live-catch-up.mjs';

const head = '710d884a2997' + '0'.repeat(28);

test('build number matches the one vite stamps', () => {
  assert.equal(buildIdFor(head), '1827za4xp3');
});

test('done when the site serves main', async () => {
  const r = await watch({ site: 's', waitMs: 1000, head: () => head, live: async () => '1827za4xp3', sleep: async () => {} });
  assert.deepEqual([r.behind, r.ref], [false, head]);
});

test('behind after the wait, naming main as it is then', async () => {
  let t = 0;
  const heads = ['a'.repeat(40), head];
  const r = await watch({ site: 's', waitMs: 60_000, everyMs: 30_000, head: () => heads[Math.min(1, Math.floor(t / 30_000))], live: async () => 'old', sleep: async ms => { t += ms; }, now: () => t });
  assert.deepEqual([r.behind, r.ref], [true, head]);
});
