import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { reportClaimImpact } from '../lib/claim-impact.mjs';

const cli = new URL('../claims-cli.mjs', import.meta.url);
const ledger = new URL('../../../data/tea-reference/claims.json', import.meta.url);

test('impact previews exact revision use without editing the claim ledger', async () => {
  const before = await fs.readFile(ledger);
  const output = execFileSync(process.execPath, [fileURLToPath(cli), 'impact', 'menghai-county:mengsong-naka'], { encoding: 'utf8' });
  assert.match(output, /menghai-county:mengsong-naka.*current rev 1/);
  assert.match(output, /Naka Gushu.*rev 1/);
  assert.doesNotMatch(output, /Menghai Bullet Tuo/);
  assert.deepEqual(await fs.readFile(ledger), before);
});

test('the Wisdom review includes dependent entry names and their revisions on the claim', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'wisdom-impact-test-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const selected = path.join(directory, 'claims.json');
  const output = path.join(directory, 'review.html');
  const claimId = 'menghai-county:mengsong-naka';
  await fs.writeFile(selected, JSON.stringify([claimId]));
  const generator = new URL('../../tea-wisdom-compose/review-page.mjs', import.meta.url);
  execFileSync(process.execPath, [fileURLToPath(generator), '--items', selected, '--no-entries', '--out', output]);
  const html = await fs.readFile(output, 'utf8');
  const payload = JSON.parse(html.match(/<script id="data" type="application\/json">(.*?)<\/script>/s)[1]);
  assert.deepEqual(payload.items[0].dependentEntries, [{ title: 'Naka Gushu', revisions: [1] }]);
});

test('the private impact report traces journal draft revisions alongside tea entry citations', async () => {
  const database = JSON.parse(await fs.readFile(ledger));
  const claimId = 'menghai-county:mengsong-naka';
  const report = await reportClaimImpact({
    ledger: database,
    claimId,
    entriesDirectory: fileURLToPath(new URL('../../../data/tea-reference/entries', import.meta.url)),
    articles: [{ id: 'article-test', title: 'The Naka Field Notes', status: 'draft',
      claim_uses: [{ claim_id: claimId, rev_used: 1 }, { claim_id: '7572:definition', rev_used: 1 }] }],
  });
  assert.match(report, /Naka Gushu.*rev 1/);
  assert.match(report, /1 journal article uses this claim/);
  assert.match(report, /The Naka Field Notes .*rev 1/);
  assert.doesNotMatch(report, /7572/);
});
