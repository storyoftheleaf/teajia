import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bumpPublicEdgeGeneration, publicEdgeRule, servePublicEdge } from '../../shared/publicEdgeCache';

/** A stand-in for caches.default: one location's kept copies, by URL. */
class FakeCache {
  kept = new Map<string, Response>();
  async match(key: Request) { return this.kept.get(key.url)?.clone(); }
  async put(key: Request, response: Response) { this.kept.set(key.url, response.clone()); }
}

const waits: Promise<unknown>[] = [];
const ctx = { waitUntil: (promise: Promise<unknown>) => { waits.push(promise); } };
let cache: FakeCache;
let clock = 0;
const now = () => clock;

function reader(cacheControl = 'public, max-age=120') {
  let reads = 0;
  const read = async () => {
    reads += 1;
    return Response.json({ read: reads }, { headers: { 'Cache-Control': cacheControl } });
  };
  return { read, reads: () => reads };
}

async function visit(path: string, read: () => Promise<Response>, init?: RequestInit) {
  const request = new Request(`https://www.teajia.com${path}`, init);
  const rule = publicEdgeRule(request.method, new URL(request.url), request);
  const response = rule ? await servePublicEdge(request, rule, ctx, read, now) : await read();
  await Promise.all(waits.splice(0));
  return response;
}

beforeEach(() => {
  cache = new FakeCache();
  (globalThis as { caches?: unknown }).caches = { default: cache };
  clock = 1_000_000;
});
afterEach(() => { delete (globalThis as { caches?: unknown }).caches; });

describe('public reads answer from the edge', () => {
  it('answers a second visitor from the kept copy, with the browser caching the handler set', async () => {
    const spaces = reader();
    expect(await (await visit('/api/tea-spaces', spaces.read)).json()).toEqual({ read: 1 });
    clock += 30_000;
    const second = await visit('/api/tea-spaces', spaces.read);
    expect(await second.json()).toEqual({ read: 1 });
    expect(second.headers.get('Cache-Control')).toBe('public, max-age=120');
    expect(second.headers.has('x-teajia-edge-stored')).toBe(false);
    expect(spaces.reads()).toBe(1);
  });

  it('past fresh, answers at once from the copy and reads a new one behind it', async () => {
    const stores = reader();
    await visit('/api/network/stores', stores.read);
    clock += 2 * 60_000;
    expect(await (await visit('/api/network/stores', stores.read)).json()).toEqual({ read: 1 });
    expect(stores.reads()).toBe(2);
    expect(await (await visit('/api/network/stores', stores.read)).json()).toEqual({ read: 2 });
  });

  it('past stale, never longer than the handler lets a cache keep it, reads before answering', async () => {
    const store = reader('public, max-age=300');
    await visit('/api/s/teajia-bali', store.read);
    clock += 301_000;
    expect(await (await visit('/api/s/teajia-bali', store.read)).json()).toEqual({ read: 2 });
  });

  it('keeps each query string apart', async () => {
    const rates = reader();
    await visit('/api/rates?a=1', rates.read);
    expect(await (await visit('/api/rates?a=2', rates.read)).json()).toEqual({ read: 2 });
  });

  it('reads fresh at this location after a signed-in write', async () => {
    const spaces = reader();
    await visit('/api/tea-spaces', spaces.read);
    await bumpPublicEdgeGeneration('https://www.teajia.com');
    expect(await (await visit('/api/tea-spaces', spaces.read)).json()).toEqual({ read: 2 });
  });

  it('never keeps a private answer, a story draft or a signed-in story read', async () => {
    const story = reader('private, no-store');
    await visit('/api/story-content/porcelain-and-tea', story.read);
    await visit('/api/story-content/porcelain-and-tea', story.read);
    expect(story.reads()).toBe(2);
    const home = reader();
    await visit('/api/story-content/home?state=draft', home.read);
    await visit('/api/story-content/home', home.read, { headers: { Authorization: 'Bearer t' } });
    await visit('/api/story-content/home', home.read, { headers: { Authorization: 'Bearer t' } });
    expect(home.reads()).toBe(3);
  });

  it('keeps nothing that is not a plain success and touches no other route, nor any a person can take back', async () => {
    let reads = 0;
    const missing = async () => { reads += 1; return Response.json({ error: 'Not found' }, { status: 404 }); };
    await visit('/api/tea-spaces', missing);
    await visit('/api/tea-spaces', missing);
    expect(reads).toBe(2);
    const other = reader();
    await visit('/api/tea-table/me', other.read);
    await visit('/api/tea-table/me', other.read);
    await visit('/api/s/teajia-bali/products', other.read);
    await visit('/api/tea-spaces', other.read, { method: 'POST' });
    for (const path of ['/api/tea-table', '/api/s/teajia-bali/tasting-excerpts', '/api/tea-houses/work']) {
      await visit(path, other.read);
      await visit(path, other.read);
    }
    expect(other.reads()).toBe(10);
  });
});
