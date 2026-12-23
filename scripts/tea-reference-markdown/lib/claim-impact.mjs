import path from 'node:path';

import { compileGraph } from '../../wisdom-graph/lib/atelier-graph.mjs';

import { readEntries } from '../../tea-wisdom-compose/lib/entries.mjs';

const revisionId = (claimId, rev) => `teajia:claim:${claimId}:${rev === null ? 'unpinned' : `rev-${rev}`}`;

export async function claimImpact(claims, entriesDirectory, articles = []) {
  const byClaim = new Map(claims.map(claim => [claim.claim_id, new Map()]));
  if (!byClaim.size) return byClaim;
  const revisions = new Map(claims.flatMap(claim => [...claim.revisions.map(item => item.rev), null]
    .map(rev => [revisionId(claim.claim_id, rev), { claimId: claim.claim_id, rev }])));
  const documents = new Map();
  for (const { name, file } of await readEntries(entriesDirectory)) {
    if (file.status !== 'approved') continue;
    const dependencies = [...new Set((file.claimUses ?? []).filter(use => byClaim.has(use.claimId))
      .map(use => revisionId(use.claimId, use.rev)))];
    if (dependencies.length) {
      documents.set(`teajia:entry:${path.basename(name, '.json')}`, { name, title: file.record.name, kind: 'tea', dependencies });
    }
  }
  for (const article of articles) {
    const dependencies = new Set();
    for (const use of article.claim_uses) {
      if (!byClaim.has(use.claim_id)) continue;
      const id = revisionId(use.claim_id, use.rev_used);
      dependencies.add(id);
      // The deployed ledger may have a later citation revision than this checkout.
      if (!revisions.has(id)) revisions.set(id, { claimId: use.claim_id, rev: use.rev_used });
    }
    if (dependencies.size) documents.set(`teajia:article:${article.id}`, {
      name: article.id, title: article.title, kind: 'article', status: article.status, dependencies: [...dependencies],
    });
  }
  const edges = documents.size ? await dependencyGraph(revisions.keys(), documents) : [];
  for (const { source, target } of edges) {
    const { claimId, rev } = revisions.get(target);
    const dependents = byClaim.get(claimId);
    let dependent = dependents.get(source);
    if (!dependent) {
      const { dependencies, ...document } = documents.get(source);
      dependent = { ...document, revisions: [] };
      dependents.set(source, dependent);
    }
    dependent.revisions.push(rev);
  }
  return new Map([...byClaim].map(([id, dependents]) => [
    id, [...dependents.values()].sort((a, b) => a.title.localeCompare(b.title)),
  ]));
}

async function dependencyGraph(revisionIds, documents) {
  // Identifiers and relations only. The source records stay in Teajia.
  const graph = await compileGraph([
    ...[...revisionIds].map(id => ({ id })),
    ...[...documents].map(([id, { dependencies }]) => ({ id, relations: { depends_on: dependencies } })),
  ]);
  if (graph.errors.length) throw new Error(`Claim impact graph failed: ${JSON.stringify(graph.errors)}`);
  return graph.edges;
}

export async function reportClaimImpact({ ledger, claimId, entriesDirectory, articles }) {
  const claim = ledger.claims.find(candidate => candidate.claim_id === claimId);
  if (!claim) throw new Error(`${claimId} has no claims.json entry`);
  const impact = await claimImpact([claim], entriesDirectory, articles);
  const entries = impact.get(claimId).filter(entry => entry.kind === 'tea');
  const editorial = impact.get(claimId).filter(entry => entry.kind === 'article');
  const heading = `Claim impact for ${claimId} (${claim.status}${claim.current_rev === null ? '' : `, current rev ${claim.current_rev}`})`;
  const showUse = (entry, status = '') => {
    const pins = entry.revisions.map(rev => rev === null ? 'unpinned' : `rev ${rev}`).join(', ');
    return `- ${entry.title}${status} (${pins}) [${entry.name}]`;
  };
  const lines = [heading, `${entries.length} approved tea ${entries.length === 1 ? 'entry uses' : 'entries use'} this claim.`, ...entries.map(entry => showUse(entry))];
  if (articles) {
    lines.push(`${editorial.length} journal ${editorial.length === 1 ? 'article uses' : 'articles use'} this claim.`,
      ...editorial.map(entry => showUse(entry, ` [${entry.status}]`)));
  }
  return lines.join('\n');
}
