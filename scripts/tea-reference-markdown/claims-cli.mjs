// Claim ledger commands. Use impact to preview dependent tea entries before editing the ledger.
//   node scripts/tea-reference-markdown/claims-cli.mjs impact <claimId> [--include-articles]
//   node scripts/tea-reference-markdown/claims-cli.mjs approve <claimId> --reason "<why>" [--scope "<scope>"] [--evidence EVIDENCE-…,…]
//   node scripts/tea-reference-markdown/claims-cli.mjs withdraw <claimId> --reason "<why>"
//   node scripts/tea-reference-markdown/claims-cli.mjs import-legacy <claimId> --from marks:<id> --scope "<scope>"
// Contract: docs/_notes/tea-wisdom-claims.md
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { applyClaimCommand, parseMarksCsv } from './lib/claim-commands.mjs';
import { reportClaimImpact } from './lib/claim-impact.mjs';
import { loadSourcePages } from './lib/page-builder.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CLAIMS_PATH = path.join(REPO_ROOT, 'data', 'tea-reference', 'claims.json');

const [command, claimId, ...rest] = process.argv.slice(2);
const readLedger = async () => JSON.parse(await fs.readFile(CLAIMS_PATH, 'utf8'));
const impact = async articles => reportClaimImpact({
  ledger: await readLedger(),
  claimId,
  entriesDirectory: path.join(REPO_ROOT, 'data', 'tea-reference', 'entries'),
  articles,
});

if (command === 'impact') {
  if (!claimId || rest.length > 1 || (rest.length === 1 && rest[0] !== '--include-articles')) {
    throw new Error('Usage: claims-cli.mjs impact <claimId> [--include-articles]');
  }
  let articles;
  if (rest.length) {
    const { stdout } = await promisify(execFile)('npm', ['run', '--silent', 'mcp:call', '--',
      'list_wisdom_article_uses', JSON.stringify({ claim_ids: [claimId] })],
    { cwd: REPO_ROOT, timeout: 30000 });
    const answer = JSON.parse(stdout);
    if (!Array.isArray(answer.articles)) throw new Error(answer.message || 'The Teajia connector did not return article claim uses.');
    articles = answer.articles;
  }
  console.log(await impact(articles));
} else {
  const options = {};
  for (let index = 0; index < rest.length; index += 2) {
    const flag = rest[index];
    if (!flag?.startsWith('--') || rest[index + 1] === undefined) throw new Error(`Expected --flag value pairs, got ${flag}`);
    options[flag.slice(2)] = rest[index + 1];
  }
  const { sourcePages, document } = await loadSourcePages({
    pagesDirectory: path.join(REPO_ROOT, 'data', 'tea-reference', 'pages'),
    translationsPath: path.join(REPO_ROOT, 'data', 'tea-reference', 'private', 'translations.json'),
  });
  const legacyMarks = command === 'import-legacy'
    ? parseMarksCsv(await fs.readFile(path.join(REPO_ROOT, 'data', 'tea-wisdom-source', 'marks.csv'), 'utf8'))
    : undefined;
  const report = command === 'approve' || command === 'withdraw' ? await impact() : null;
  const ledger = await readLedger();
  const today = new Date().toISOString().slice(0, 10);
  const next = applyClaimCommand({ ledger, sourcePages, provenance: document, command, claimId, options, today, legacyMarks });
  if (report) console.log(report);
  await fs.writeFile(CLAIMS_PATH, `${JSON.stringify(next, null, 2)}\n`);
  console.log(`${command} ${claimId}: done. Run npm run tea-reference:pages, then commit claims.json with the regenerated files.`);
}
