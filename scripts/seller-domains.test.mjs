import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { sellerHosts } from './seller-domains.mjs';

test('gives every seller their address before teajia.com', () => {
  assert.deepEqual(sellerHosts([{ results: [{ word: 'hillside' }, { word: 'leafroom' }] }]), ['hillside.teajia.com', 'leafroom.teajia.com']);
  assert.deepEqual(sellerHosts([{ results: [] }]), []);
});

test('stops a deploy that cannot tell, or that would take over an address of Teajia\'s', () => {
  assert.throws(() => sellerHosts({ error: 'down' }));
  assert.throws(() => sellerHosts([{ results: [{ word: 'www' }] }]));
  assert.throws(() => sellerHosts([{ results: [{ word: 'x --domain y' }] }]));
});

test('leaves out a seller who was only invited, since an address is public the moment it exists', () => {
  const workflow = readFileSync(new URL('../.github/workflows/deploy-worker.yml', import.meta.url), 'utf8');
  assert.match(workflow, /SELECT w\.word FROM seller_addresses w [^"]*\(a\.public_enabled = 1 OR s\.rate_offered IS NOT NULL\)/);
});
