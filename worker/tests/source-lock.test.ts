import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isSourceKey, lockSource, sourceNeverShown, withoutSource } from '../src/sourceLock';

/**
 * A tea's source is locked to the curator who owns it (Adrian, 2026-12-15:
 * "you never reveal the source ... it's locked into me as the curator").
 * These checks hold every door that could carry it out.
 */

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const root = new URL('../../', import.meta.url);
const fromRoot = (path: string) => readFileSync(new URL(path.split('/').map(encodeURIComponent).join('/'), root), 'utf8');
const filesUnder = (dir: string, keep: RegExp) => readdirSync(new URL(dir, root), { recursive: true }).map(f => dir + String(f)).filter(f => keep.test(f));

describe('the source lock', () => {
  it('takes every vendor and supplier key out, at any depth', () => {
    const row = {
      id: 't1', product_name: 'Dancong', vendor: 'Hazel Wen', vendor_id: 'v1', linked_customer_id: 'c1',
      lines: [{ name: 'Dancong', supplier_name: 'Hazel Wen', vendor_code: 'V1', short_code: 'V1T2', price: 0.82 }],
      seller_name: 'Teajia',
    };
    expect(withoutSource(row)).toEqual({ id: 't1', product_name: 'Dancong', lines: [{ name: 'Dancong', price: 0.82 }], seller_name: 'Teajia' });
  });

  it('takes a renamed source key out too, wherever vendor or supplier sits in it', () => {
    const answer = {
      suggestion: { name: 'Dancong', from_vendor_name: 'Hazel Wen', proposedVendorName: 'Hazel Wen', resolved_vendor_customer_id: 'c1' },
      plan: { current_vendor_id: 'v1', by_vendor: [{ teas: 3 }], lowStockSuppliers: ['Hazel Wen'], is_vendor_tagged: true },
      seller_name: 'Teajia',
    };
    expect(withoutSource(answer)).toEqual({ suggestion: { name: 'Dancong' }, plan: {}, seller_name: 'Teajia' });
    for (const key of ['from_vendor_name', 'proposedVendorName', 'current_vendor_id', 'by_vendor', 'lowStockSuppliers', 'compassVendorId']) expect(isSourceKey(key), key).toBe(true);
    for (const key of ['seller_name', 'product_name', 'curator_display_name', 'source_compass_entry_id']) expect(isSourceKey(key), key).toBe(false);
  });

  it('takes the source out of JSON carried as text, as the connector answers', async () => {
    // mcpContent in mcp.ts: the same payload as pretty JSON in a text part and as structuredContent.
    const payload = { matches: [{ id: 't1', display_name: 'Dancong', vendor: 'Hazel Wen', stock_grams: 120 }] };
    const rpc = { jsonrpc: '2.0', id: 1, result: { content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }], structuredContent: payload, isError: false } };
    const hidden = await lockSource(new Response(JSON.stringify(rpc), { headers: { 'Content-Type': 'application/json' } }), async () => false);
    const text = await hidden.text();
    expect(text).not.toContain('Hazel Wen');
    expect(text).not.toMatch(/vendor/i);
    const safe = { matches: [{ id: 't1', display_name: 'Dancong', stock_grams: 120 }] };
    expect(JSON.parse(text).result.structuredContent).toEqual(safe);
    expect(JSON.parse(text).result.content[0].text).toBe(JSON.stringify(safe, null, 2));
  });

  it('sees a source key that sits only inside text, however deep it is quoted', async () => {
    const column = JSON.stringify({ name: 'Dancong', supplier_name: 'Hazel Wen' });
    const twice = JSON.stringify({ fields_json: column });
    for (const body of [{ row: { fields_json: column } }, { row: { snapshot: twice } }]) {
      const hidden = await lockSource(new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } }), async () => false);
      const text = await hidden.text();
      expect(text).not.toContain('Hazel Wen');
      expect(text).toContain('Dancong');
    }
    // Words that only look like JSON, and plain sentences, come back as they went in.
    expect(withoutSource({ note: '{not json "vendor": ', said: 'The vendor: a friend.' })).toEqual({ note: '{not json "vendor": ', said: 'The vendor: a friend.' });
  });

  it('does not find a tea by its vendor for a connector key that may not see vendors', () => {
    const mcp = read('../src/mcp.ts');
    const search = mcp.slice(mcp.indexOf('async function toolSearchTea('), mcp.indexOf('async function toolGetTea('));
    expect(search.length).toBeGreaterThan(200);
    expect(search).toContain('maySeeSource ? p.vendor : null');
    expect(search.replace('maySeeSource ? p.vendor : null', '')).not.toMatch(/scoreMatch\([^)]*vendor/);
  });

  it('hides a tea code on its own, since its first half is the vendor', async () => {
    const hidden = await lockSource(new Response('[{"name":"Dancong","short_code":"V1T2"}]', { headers: { 'Content-Type': 'application/json' } }), async () => false);
    expect(await hidden.json()).toEqual([{ name: 'Dancong' }]);
  });

  it('answers without the source unless the viewer may see it', async () => {
    const body = () => new Response(JSON.stringify({ tea: { name: 'Dancong', vendor: 'Hazel Wen' } }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public' } });
    const hidden = await lockSource(body(), async () => false);
    expect(await hidden.json()).toEqual({ tea: { name: 'Dancong' } });
    expect(hidden.headers.get('Cache-Control')).toBe('public');
    const shown = await lockSource(body(), async () => true);
    expect(await shown.json()).toEqual({ tea: { name: 'Dancong', vendor: 'Hazel Wen' } });
    const broken = await lockSource(body(), async () => { throw new Error('db down'); });
    expect(await broken.json()).toEqual({ tea: { name: 'Dancong' } });
  });

  it('never asks who is looking when there is nothing to hide', async () => {
    let asked = false;
    const plain = await lockSource(new Response('{"name":"Dancong"}', { headers: { 'Content-Type': 'application/json' } }), async () => { asked = true; return false; });
    expect(asked).toBe(false);
    expect(await plain.json()).toEqual({ name: 'Dancong' });
  });

  it('shows no source on public, shared-link and other-store pages, whoever asks', () => {
    for (const path of [
      '/mcp/public', '/sitemap-products.xml', '/api/products/public', '/api/products/public/t1', '/api/public/c/spring', '/api/public/invoice-links/ab12',
      '/api/s/teajia-bali/products', '/api/shelf/adrian', '/api/events', '/api/events/first-table/tea-menu', '/api/rsvp/tok', '/api/t/tok',
      '/api/people', '/api/people/adrian', '/api/network/catalog', '/api/catalog', '/api/collections/inbound/pub_1', '/api/collections/shop',
    ]) expect(sourceNeverShown(path), path).toBe(true);
    // The shop's own rooms still ask who is looking.
    for (const path of ['/api/products', '/api/products/t1', '/api/compass/entries', '/api/customers/c1/products', '/mcp', '/api/collections', '/api/collections/col_1', '/api/purchase-orders'])
      expect(sourceNeverShown(path), path).toBe(false);
    const index = read('../src/index.ts');
    const viewer = index.slice(index.indexOf('async function mayViewSource('), index.indexOf('const sourceLockedHandler'));
    expect(viewer.indexOf('if (sourceNeverShown(path)) return false;')).toBeGreaterThan(0);
    expect(viewer.indexOf('if (sourceNeverShown(path)) return false;')).toBeLessThan(viewer.indexOf('isAuthed(request)'));
  });

  it('wraps every answer the worker gives', () => {
    const index = read('../src/index.ts');
    const defaultExport = index.slice(index.indexOf('export default {'));
    expect(defaultExport).toContain('sourceLockedHandler.fetch(request, env, ctx)');
    expect(defaultExport).toContain('guardFetch(request, env, ctx, sourceLockedHandler');
    expect(defaultExport).not.toMatch(/\bprotectedHandler\.fetch\(/);
  });

  it('keeps the source out of the public field lists', () => {
    const index = read('../src/index.ts');
    const fields = index.slice(index.indexOf('const PUBLIC_FIELDS = ['), index.indexOf('] as const;', index.indexOf('const PUBLIC_FIELDS = [')));
    const named = [...fields.replace(/\/\/.*$/gm, '').matchAll(/'([a-z_]+)'/g)].map(m => m[1]);
    expect(named.length).toBeGreaterThan(20);
    expect(named.filter(isSourceKey)).toEqual([]);
    const mcp = read('../src/mcp.ts');
    const start = mcp.indexOf('const PUBLIC_PRODUCT_COLS =');
    const cols = mcp.slice(start, mcp.indexOf(';', start)).split(/[\s,`]+/);
    expect(cols.filter(isSourceKey)).toEqual([]);
  });

  it('keeps the vendor and the cost out of the tea write-ups', () => {
    const files = filesUnder('products/', /\.md$/);
    expect(files.length).toBeGreaterThan(300);
    for (const file of files) expect(/^(vendor|supplier|cost)\w*:/m.exec(fromRoot(file))?.[0] ?? null, file).toBeNull();
    const [header] = fromRoot('data/tea-wisdom-source/named-teas.csv').split('\n');
    expect(header).not.toMatch(/vendor|supplier|cost/i);
    // The export that writes those files from the live shop leaves both out too.
    expect(fromRoot('scripts/sync-products.mjs')).not.toMatch(/\b(d1|meta)\.(vendor|cost)/);
  });

  it('names no real vendor anywhere in the repo', () => {
    // Fixtures and comments use invented names. The real ones are held here only
    // as SHA-256 prefixes.
    const hidden = new Set([
      'd208c39090610ce7d758', '418905cbe875ee72dd96', '838392418965396fc634', '326aad66f6244e90659b',
      '8e87c7409fb2ea4f1baf', 'e31bb07ab1997dfca10b', '2081d31fcc95bed3f402', '495804f210ae6d15fa9d',
      '2ed8bee71aa9f075032e', '76e5f2a3392467ce0da9', '476357c911ab853c9592', '2be7b0e1c8c9e9cb9cd5',
      'cb883e3a743057929258', 'ece12e82d0e1453533ba', '62a55e2b8a1788e5d33a', 'deabf1bed534e3bf0a80',
      '8abb07444017a9117fd6', 'a46569295c2eb8afb783', '1552db05a75559105170', '673be34c550a988b15ac',
      '0c198f7e45f73ae62d2d', 'e18eebcf22e54e17fdd7', '57ef3a8360b59267fc89', 'e952889acb8e50ebb085',
      '3dd2c4701b29580d7282', '340cc4a1017beee67a58', 'bca63c5f001826566250', '71a7566bef1480fb162b',
      'e0d1539d99b8d55d4210',
      'f3a7c984d1ef54369e68', '76df082d4ab9e7c18f40', '63bc8b08a3eace7ee544', '32a67a5a456660e600b2',
      'ad7b8e9c0bbe050cb86f', '68b23261832399687f33', '82afb404d44c98088873', 'c935acac1f744076f415',
      'a750de66ce7edf69460e', '49f4fefbe136eb6bdd13', '7c9f2a91dfa556548b34', '448b6a8ff72c751f3e31',
      'c4966860bcb7534c3c80', 'b0f8abb576a9d9e05439', 'd04854e19cae2b9a1048',
      'b99aadf3bcfabbd30d94',
    ]);
    const hash = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 20);
    const seen = new Map<string, boolean>();
    const isHidden = (text: string) => {
      if (text.length < 2 || text.length > 20) return false;
      const known = seen.get(text);
      if (known !== undefined) return known;
      const answer = hidden.has(hash(text));
      seen.set(text, answer);
      return answer;
    };
    // The files every visitor can download, then the working files.
    const files = [
      ...['public/', 'functions/', 'data/', 'docs/', 'todo/', 'products/', 'scripts/', 'src/', 'tests/', 'worker/src/', 'worker/tests/', 'worker/migrations/', '.claude/']
        .flatMap(dir => filesUnder(dir, /\.(ts|tsx|mjs|js|json|csv|txt|xml|html|md|sql|webmanifest)$/)),
      'index.html', 'CLAUDE.md', 'TODO.md',
    ].filter(file => !file.includes('node_modules/'));
    expect(files.length).toBeGreaterThan(1500);
    const found: string[] = [];
    for (const file of files) {
      const text = fromRoot(file);
      // Runs of one to three words, however they are joined, and of two to five
      // Chinese characters. A migration's file name cannot change once it has run.
      const words = text.replace(/0165_huang\w+|%20/g, ' ').toLowerCase().match(/[a-z0-9]+/g) ?? [];
      const named = words.some((word, i) => isHidden(word)
        || (i > 0 && isHidden(`${words[i - 1]} ${word}`))
        || (i > 1 && isHidden(`${words[i - 2]} ${words[i - 1]} ${word}`)))
        || (text.match(/[\u4e00-\u9fff]{2,}/g) ?? []).some(han => [2, 3, 4, 5].some(size =>
          Array.from({ length: Math.max(0, han.length - size + 1) }, (_, i) => han.slice(i, i + size)).some(isHidden)));
      // Only the file: a run's log never prints the name.
      if (named) found.push(file);
    }
    expect(found).toEqual([]);
  }, 60_000);

  it('builds no source maps into the site', () => {
    // A source map carries every comment in src, and comments quote vendors by name.
    expect(read('../../vite.config.ts')).toMatch(/\bsourcemap: false\b/);
  });

  it('keeps the source out of the public Wisdom Base', () => {
    expect(read('../../src/wisdom/generated/namedTeas.ts')).not.toMatch(/"vendor"/);
    expect(read('../../src/wisdom/types.ts')).not.toMatch(/^\s*vendor\??:/m);
    expect(read('../../src/pages/wisdom/NamedTeaPage.tsx')).not.toMatch(/\.vendor\b/);
    expect(read('../../scripts/build-wisdom.mjs')).not.toMatch(/^\s*vendor:/m);
    const dir = new URL('../../public/wisdom/', import.meta.url);
    const files = readdirSync(dir, { recursive: true }).map(String).filter(f => /\.(json|csv)$/.test(f));
    expect(files.length).toBeGreaterThan(5);
    for (const file of files) expect(readFileSync(new URL(file, dir), 'utf8'), file).not.toMatch(/"vendor"\s*:|(^|,)vendor(,|$)/m);
  });
});
