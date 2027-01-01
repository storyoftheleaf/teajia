#!/usr/bin/env node
// The sellers' own addresses for a Worker deploy, one host to a line. Reads
// what `wrangler d1 execute --json` answered and writes the hosts to a file,
// printing only that file's name: the addresses are private until a seller
// opens, and a deploy log in a public repository is not.
import { readFileSync, writeFileSync } from 'node:fs';

export function sellerHosts(answer) {
  const rows = answer?.[0]?.results;
  // No answer is not "no sellers": deploying without them would take their addresses down.
  if (!Array.isArray(rows)) throw new Error('The database did not say which addresses sellers have.');
  return rows.map(({ word }) => {
    if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(word) || ['www', 'api', 'au', 'media', 'mail'].includes(word)) throw new Error('A seller has an address Teajia cannot give.');
    return `${word}.teajia.com`;
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [, , from, to] = process.argv;
  writeFileSync(to, sellerHosts(JSON.parse(readFileSync(from, 'utf8'))).map(host => `${host}\n`).join(''));
  console.log(to);
}
