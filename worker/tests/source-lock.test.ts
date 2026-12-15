import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isSourceKey, lockSource, withoutSource } from '../src/sourceLock';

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
