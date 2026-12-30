#!/usr/bin/env node
// Live check that a real invoice link still opens for the buyer, run after
// every worker deploy and once a day. It walks the same path a buyer's phone
// does: the short link resolves to the pay page, the pay page's data opens on
// the link alone, and every line has a unit and a total. A failure stops the
// deploy run red, so a broken invoice link is seen by the builder the hour it
// breaks, not by a customer.
//
// A working invoice link is private: whoever holds it can open the invoice.
// This repository and its run logs are public, so the links come only from the
// SMOKE_INVOICE_LINKS secret, comma separated codes after /i/, each optionally
// followed by =total. Nothing printed here names an invoice, a line, an amount
// or a link; each is called by its place in the list.
import { pathToFileURL } from 'node:url';

export function readLinks(value) {
  return String(value ?? '').split(',').map(part => part.trim()).filter(Boolean).map((part, index) => {
    const [code, total] = part.split('=').map(piece => piece.trim());
    return {
      label: `invoice link ${index + 1}`,
      code,
      number: code.replace(/-[0-9a-f]{12}$/, ''),
      total: total ? Number(total) : null,
      valid: /^.+-[0-9a-f]{12}$/.test(code) && (!total || Number.isFinite(Number(total))),
    };
  });
}

export async function checkLink(want, json, api) {
  if (!want.valid) return 'is not written as code or code=total';
  const link = await json(`${api}/api/public/invoice-links/${encodeURIComponent(want.code)}`);
  const path = link.body?.path;
  if (link.status !== 200 || typeof path !== 'string') return `short link answered ${link.status}`;
  const url = new URL(path, 'https://www.teajia.com');
  const slug = url.pathname.match(/^\/people\/([^/]+)\/pay$/)?.[1];
  const token = url.searchParams.get('t');
  if (!slug || !token) return 'short link does not lead to a pay page';
  const access = await json(`${api}/api/public/people/${slug}/pay-access?t=${encodeURIComponent(token)}`);
  const invoice = access.body?.invoice;
  if (access.status !== 200 || access.body?.access !== 'open') return `pay page data answered ${access.status} and did not open`;
  if (invoice?.invoice_number !== want.number) return 'pay page shows a different invoice, or none';
  const lines = Array.isArray(invoice.lines) ? invoice.lines : [];
  if (lines.length === 0) return 'pay page shows no lines';
  if (lines.some(line => line.unit !== 'g' && line.unit !== 'piece')) return 'a line has no unit';
  if (lines.some(line => !Number.isFinite(line.line_total_usd))) return 'a line has no total';
  if (want.total != null) {
    const total = Math.round((lines.reduce((sum, line) => sum + line.line_total_usd, 0) - (invoice.discount?.amount_usd ?? 0)) * 100) / 100;
    if (total !== want.total) return 'the total is not the one expected';
  }
  return null;
}

async function readJson(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      const body = await res.json().catch(() => null);
      return { status: res.status, body };
    } catch {
      // The error can carry the address, and the address carries the link.
      if (attempt >= 3) return { status: 'nothing (no connection)', body: null };
      await new Promise(resolve => setTimeout(resolve, 2000 * attempt));
    }
  }
}

async function main() {
  const api = process.env.TEAJIA_API_ORIGIN || 'https://api.teajia.com';
  const links = readLinks(process.env.SMOKE_INVOICE_LINKS);
  if (links.length === 0) {
    console.error('No invoice link to check. Set the SMOKE_INVOICE_LINKS repository secret.');
    process.exit(1);
  }
  let failed = false;
  for (const want of links) {
    // An unexpected error can quote the address it choked on, so its words are
    // never printed.
    const problem = await checkLink(want, readJson, api).catch(() => 'the check itself failed');
    if (problem) { failed = true; console.error(`broken  ${want.label}: ${problem}`); }
    else console.log(`ok      ${want.label} opens`);
  }
  if (failed) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
