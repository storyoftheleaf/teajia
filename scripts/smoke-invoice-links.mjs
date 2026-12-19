#!/usr/bin/env node
// Live check that a real invoice link still opens for the buyer, run after
// every worker deploy and once a day. It walks the same path a buyer's phone
// does: the short link resolves to the pay page, the pay page's data opens on
// the link alone, and every line reads in the unit it was written in, with
// the total intact. A failure stops the deploy run red, so a broken invoice
// link is seen by the builder the hour it breaks, not by a customer.
//
// Max's TJB-00008 is the standing case: it is paid, so its link is a receipt
// and shows no bank details. Add a link with SMOKE_INVOICE_LINKS (comma
// separated codes after /i/) to check more for one run.
const API = process.env.TEAJIA_API_ORIGIN || 'https://api.teajia.com';
const STANDING = [
  { code: 'TJB-00008-c35bbbe05196', number: 'TJB-00008', total: 319.25,
    lines: [['Shuixian Dancong', 100, 'g'], ['Y562', 100, 'g'], ['White Porcelain Cup', 6, 'piece'], ['Heart Sutra Teapot', 1, 'piece']] },
];
const extra = (process.env.SMOKE_INVOICE_LINKS || '').split(',').map(code => code.trim()).filter(Boolean)
  .map(code => ({ code, number: code.replace(/-[0-9a-f]+$/i, '') }));

async function json(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      const body = await res.json().catch(() => null);
      return { status: res.status, body };
    } catch (error) {
      if (attempt >= 3) throw error;
      await new Promise(resolve => setTimeout(resolve, 2000 * attempt));
    }
  }
}

const failures = [];
for (const want of [...STANDING, ...extra]) {
  const fail = message => failures.push(`${want.number}: ${message}`);
  const link = await json(`${API}/api/public/invoice-links/${encodeURIComponent(want.code)}`);
  const path = link.body?.path;
  if (link.status !== 200 || typeof path !== 'string') { fail(`short link answered ${link.status}`); continue; }
  const url = new URL(path, 'https://www.teajia.com');
  const slug = url.pathname.match(/^\/people\/([^/]+)\/pay$/)?.[1];
  const token = url.searchParams.get('t');
  if (!slug || !token) { fail(`short link points at ${path}, not a pay page`); continue; }
  const access = await json(`${API}/api/public/people/${slug}/pay-access?t=${encodeURIComponent(token)}`);
  const invoice = access.body?.invoice;
  if (access.status !== 200 || access.body?.access !== 'open') { fail(`pay page data answered ${access.status}, access ${access.body?.access}`); continue; }
  if (invoice?.invoice_number !== want.number) { fail(`pay page shows ${invoice?.invoice_number ?? 'no invoice'}`); continue; }
  const lines = Array.isArray(invoice.lines) ? invoice.lines : [];
  if (lines.length === 0) { fail('pay page shows no lines'); continue; }
  const read = lines.map(line => [line.name, line.quantity, line.unit]);
  if (want.lines && JSON.stringify(read) !== JSON.stringify(want.lines)) fail(`lines read ${JSON.stringify(read)}, expected ${JSON.stringify(want.lines)}`);
  for (const line of lines) {
    if (line.unit !== 'g' && line.unit !== 'piece') fail(`${line.name} has no unit`);
    if (!Number.isFinite(line.line_total_usd)) fail(`${line.name} has no total`);
  }
  if (want.total != null) {
    const total = Math.round((lines.reduce((sum, line) => sum + line.line_total_usd, 0) - (invoice.discount?.amount_usd ?? 0)) * 100) / 100;
    if (total !== want.total) fail(`total reads ${total}, expected ${want.total}`);
  }
  if (!failures.some(message => message.startsWith(want.number))) console.log(`ok   ${want.number} opens: ${lines.length} lines`);
}
if (failures.length) {
  console.error(`Invoice links broken:\n${failures.map(message => `  ${message}`).join('\n')}`);
  process.exit(1);
}
