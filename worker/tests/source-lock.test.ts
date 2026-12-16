import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isSourceKey, lockSource, sourceNeverShown, withoutSource } from '../src/sourceLock';

/**
 * A tea's source is locked to the curator who owns it (Adrian, 2026-12-15:
 * "you never reveal the source ... it's locked into me as the curator").
 * These checks hold every door that could carry it out.
 */

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('the source lock', () => {
  it('takes every vendor and supplier key out, at any depth', () => {
    const row = {
      id: 't1', product_name: 'Dancong', vendor: 'Huang Wei', vendor_id: 'v1', linked_customer_id: 'c1',
      lines: [{ name: 'Dancong', supplier_name: 'Huang Wei', vendor_code: 'V1', price: 0.82 }],
      seller_name: 'Teajia',
    };
    expect(withoutSource(row)).toEqual({ id: 't1', product_name: 'Dancong', lines: [{ name: 'Dancong', price: 0.82 }], seller_name: 'Teajia' });
  });

  it('takes a renamed source key out too, wherever vendor or supplier sits in it', () => {
    const answer = {
      suggestion: { name: 'Dancong', from_vendor_name: 'Huang Wei', proposedVendorName: 'Huang Wei', resolved_vendor_customer_id: 'c1' },
      plan: { current_vendor_id: 'v1', by_vendor: [{ teas: 3 }], lowStockSuppliers: ['Huang Wei'], is_vendor_tagged: true },
      seller_name: 'Teajia',
    };
    expect(withoutSource(answer)).toEqual({ suggestion: { name: 'Dancong' }, plan: {}, seller_name: 'Teajia' });
    for (const key of ['from_vendor_name', 'proposedVendorName', 'current_vendor_id', 'by_vendor', 'lowStockSuppliers', 'compassVendorId']) expect(isSourceKey(key), key).toBe(true);
    for (const key of ['seller_name', 'product_name', 'curator_display_name', 'source_compass_entry_id']) expect(isSourceKey(key), key).toBe(false);
  });

  it('takes who a sample came from off a sample and its set', async () => {
    const body = { set: { id: 's1', name: 'Spring samples', source_name: 'Huang Wei' }, samples: [{ id: 'a', name: 'Dancong', source_name: 'Huang Wei', source_contact: { wechat: 'hw' }, tasting_source: 'owner' }] };
    const hidden = await lockSource(new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } }), async () => false);
    expect(await hidden.json()).toEqual({ set: { id: 's1', name: 'Spring samples' }, samples: [{ id: 'a', name: 'Dancong', tasting_source: 'owner' }] });
  });

  it('takes the source out of JSON carried as text, as the connector answers', async () => {
    // mcpContent in mcp.ts: the same payload as pretty JSON in a text part and as structuredContent.
    const payload = { matches: [{ id: 't1', display_name: 'Dancong', vendor: 'Huang Wei', stock_grams: 120 }] };
    const rpc = { jsonrpc: '2.0', id: 1, result: { content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }], structuredContent: payload, isError: false } };
    const hidden = await lockSource(new Response(JSON.stringify(rpc), { headers: { 'Content-Type': 'application/json' } }), async () => false);
    const text = await hidden.text();
    expect(text).not.toContain('Huang Wei');
    expect(text).not.toMatch(/vendor/i);
    const safe = { matches: [{ id: 't1', display_name: 'Dancong', stock_grams: 120 }] };
    expect(JSON.parse(text).result.structuredContent).toEqual(safe);
    expect(JSON.parse(text).result.content[0].text).toBe(JSON.stringify(safe, null, 2));
  });

  it('sees a source key that sits only inside text, however deep it is quoted', async () => {
    const column = JSON.stringify({ name: 'Dancong', supplier_name: 'Huang Wei' });
    const twice = JSON.stringify({ fields_json: column });
    for (const body of [{ row: { fields_json: column } }, { row: { snapshot: twice } }]) {
      const hidden = await lockSource(new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } }), async () => false);
      const text = await hidden.text();
      expect(text).not.toContain('Huang Wei');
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

  it('answers without the source unless the viewer may see it', async () => {
    const body = () => new Response(JSON.stringify({ tea: { name: 'Dancong', vendor: 'Huang Wei' } }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public' } });
    const hidden = await lockSource(body(), async () => false);
    expect(await hidden.json()).toEqual({ tea: { name: 'Dancong' } });
    expect(hidden.headers.get('Cache-Control')).toBe('public');
    const shown = await lockSource(body(), async () => true);
    expect(await shown.json()).toEqual({ tea: { name: 'Dancong', vendor: 'Huang Wei' } });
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

  it('ships no real vendor name in the files every visitor can download', () => {
    // The names: every `vendor:` on the private write-ups in products/ and the
    // vendor column of the Wisdom source sheet (neither is shipped).
    const root = new URL('../../', import.meta.url);
    const walk = (dir: string, keep: RegExp) => readdirSync(new URL(dir, root), { recursive: true }).map(f => dir + String(f)).filter(f => keep.test(f));
    const names = new Set<string>();
    for (const file of walk('products/', /\.md$/)) {
      const named = /^vendor:\s*"?([^"\n]+?)"?\s*$/m.exec(readFileSync(new URL(file, root), 'utf8'));
      if (named) names.add(named[1].trim());
    }
    for (const line of readFileSync(new URL('data/tea-wisdom-source/named-teas.csv', root), 'utf8').split('\n').slice(1)) {
      const cells = line.split('","');
      if (cells[9]) names.add(cells[9].trim());
    }
    // Not sources: freight forwarders typed into the vendor box (the logistics
    // map draws them as carriers), a brand that is the tea's own name, and
    // words too plain to tell from ordinary writing.
    const notSources = new Set(['Bali Cargo', 'HK Platform', 'Lao Tong Zhi', 'Unknown', 'Direct', 'White', 'Lucky', 'Rong', 'Ivan', 'Stop By']);
    const hidden = [...names].filter(name => name.length >= 4 && !notSources.has(name))
      // "静趣礼承 Jingqu Licheng (D & T Collectors)" is three names for one seller.
      .flatMap(name => [name, ...name.split(/[()]/).map(part => part.trim()).filter(part => part.length >= 6)]);
    expect(hidden.length).toBeGreaterThan(15);
    const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const anyName = new RegExp(hidden.map(name => /^[\x20-\x7e]+$/.test(name) ? `(?<![A-Za-z])${escape(name)}(?![A-Za-z])` : escape(name)).join('|'));
    const shipped = [
      ...walk('public/', /\.(json|csv|txt|xml|html|md|svg|webmanifest)$/),
      ...walk('data/logistics/', /\.md$/),
      ...walk('data/tea-reference/pages/', /\.(json|md)$/),
      ...walk('data/tea-reference/entries/', /\.json$/),
      ...walk('src/wisdom/generated/', /\.(ts|json)$/),
      ...walk('src/wisdom/reference/', /\.(ts|json)$/).filter(f => !/\.test\.ts$/.test(f)),
      ...walk('functions/', /\.json$/),
      'index.html',
    ];
    expect(shipped.length).toBeGreaterThan(50);
    for (const file of shipped) {
      const found = anyName.exec(readFileSync(new URL(file, root), 'utf8'));
      expect(found?.[0] ?? null, file).toBeNull();
    }
  });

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
