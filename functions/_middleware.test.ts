import { afterEach, describe, expect, it, vi } from 'vitest';
import { absoluteMediaUrl, canonicalUrlFor, collectionMeta, DOOR_META, homeShellBody, eventMeta, sharedLinkMeta, isTeaAtlasPath, isMcpPageRequest, isWorkerProxyPath, MCP_PAGE_META, onRequest, resolveStaticReadMeta, STATIC_META } from './_middleware';
import { ARTICLE_LIVE, isReadPathPublic, isUngatedReadPath } from '../src/pages/read/articleLive';

describe('Pages protocol proxy', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('matches only MCP, OAuth, and the supported discovery endpoints', () => {
    for (const path of ['/mcp', '/mcp/public', '/oauth/token', '/oauth/authorize/request/abc', '/.well-known/oauth-protected-resource/mcp', '/.well-known/oauth-authorization-server', '/.well-known/openid-configuration', '/sitemap-products.xml']) {
      expect(isWorkerProxyPath(path), path).toBe(true);
    }
    for (const path of ['/api/products', '/media/x.jpg', '/oauth', '/.well-known/security.txt', '/read', '/sitemap.xml', '/shop/product/abc']) {
      expect(isWorkerProxyPath(path), path).toBe(false);
    }
  });

  it('preserves target path, query, method, headers, body, and manual redirects', async () => {
    const upstream = vi.fn(async () => Response.json({ ok: true }));
    vi.stubGlobal('fetch', upstream);
    const request = new Request('https://www.teajia.com/oauth/token?client=a', {
      method: 'POST', headers: { authorization: 'Bearer x', 'content-type': 'text/plain', 'x-teajia-public-origin': 'https://attacker.example' }, body: 'grant=code',
    });
    const next = vi.fn();
    const response = await onRequest({ request, env: { WORKER_ORIGIN: 'https://worker.example/base/' }, next } as any);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(next).not.toHaveBeenCalled();
    const [proxied, init] = upstream.mock.calls[0] as unknown as [Request, RequestInit];
    expect(proxied.url).toBe('https://worker.example/oauth/token?client=a');
    expect(proxied.method).toBe('POST');
    expect(proxied.headers.get('authorization')).toBe('Bearer x');
    expect(proxied.headers.get('x-teajia-public-origin')).toBe('https://www.teajia.com');
    expect(await proxied.text()).toBe('grant=code');
    expect(init.redirect).toBe('manual');
  });

  it('fails closed instead of returning SPA HTML', async () => {
    const next = vi.fn(async () => new Response('<html>SPA</html>', { headers: { 'content-type': 'text/html' } }));
    for (const path of ['/mcp', '/oauth/token', '/.well-known/openid-configuration']) {
      const response = await onRequest({ request: new Request(`https://www.teajia.com${path}`), env: {}, next } as any);
      expect(response.status).toBe(503);
      expect(response.headers.get('content-type')).toContain('application/json');
      expect(await response.text()).not.toContain('<html>');
    }
    expect(next).not.toHaveBeenCalled();
  });
});

describe('draft /read/ meta stays out of crawler-facing head', () => {
  // Before resolveStaticReadMeta existed, STATIC_META alone decided what a
  // /read/ path showed a crawler: this middleware injected every draft's
  // real title, description, and og:*/twitter:* tags unconditionally, so a
  // search result or a WhatsApp/iMessage/Slack preview for one of the ten
  // unpublished pieces named and described it, while the SPA itself sent
  // that same visitor to ReadNotFound. JOBC-2, prime-time audit 2026-09.
  //
  // Tests resolveStaticReadMeta directly rather than the full onRequest ->
  // HTMLRewriter path: HTMLRewriter is a Workers-runtime global with no
  // vitest polyfill, and onRequest's own tests above never exercised the
  // rewrite branch for exactly that reason. resolveStaticReadMeta is the
  // whole of the decision this bug lived in; nothing past it depends on
  // ARTICLE_LIVE.

  it('swaps a draft article route\'s meta for the not-found meta', () => {
    const meta = resolveStaticReadMeta('/read/rock-remembers');
    expect(meta?.title).not.toBe(STATIC_META['/read/rock-remembers'].title);
    expect(meta?.title).toBe('Not found · Teajia');
  });

  it('keeps a live article route\'s real meta', () => {
    const meta = resolveStaticReadMeta('/read/porcelain-and-tea');
    expect(meta?.title).toBe(STATIC_META['/read/porcelain-and-tea'].title);
  });

  it('leaves /read/leaf-to-liquor alone: not in ARTICLE_LIVE, never gated', () => {
    const meta = resolveStaticReadMeta('/read/leaf-to-liquor');
    expect(meta?.title).toBe(STATIC_META['/read/leaf-to-liquor'].title);
  });

  it('leaves /read (the index itself) alone: not in ARTICLE_LIVE, not an article', () => {
    const meta = resolveStaticReadMeta('/read');
    expect(meta?.title).toBe(STATIC_META['/read'].title);
  });

  it('agrees with ARTICLE_LIVE about every /read/ path they both carry meta for', () => {
    // The general form of the tests above: if this middleware and
    // publishGate.ts's map ever disagree about any of the fourteen curated
    // pieces, one of them is leaking a draft or hiding a live piece, and
    // this fails on that path by name.
    for (const [routePath, live] of Object.entries(ARTICLE_LIVE)) {
      const meta = resolveStaticReadMeta(routePath);
      const realTitle = STATIC_META[routePath]?.title;
      expect(realTitle, `${routePath} has no STATIC_META entry to compare against`).toBeTruthy();
      if (live) {
        expect(meta?.title, `${routePath} is live but its real title is missing`).toBe(realTitle);
      } else {
        expect(meta?.title, `${routePath} is a draft but its real title leaked into the head`).not.toBe(realTitle);
        expect(meta?.title, `${routePath} is a draft but did not get the not-found meta`).toBe('Not found · Teajia');
      }
    }
  });

  it('carries no /read entry the live map has never heard of', () => {
    // The sweep above walks ARTICLE_LIVE and asks this file about each entry,
    // which is one direction only. A key added HERE with no entry there was
    // invisible to it: adding /read/unlisted-draft to STATIC_META left all 31
    // tests green and that path still handing a crawler its full title,
    // description and og:* tags. This walks the other way.
    const unknown = Object.keys(STATIC_META).filter(
      (p) => p.startsWith('/read') && !isUngatedReadPath(p) && !Object.prototype.hasOwnProperty.call(ARTICLE_LIVE, p),
    );
    expect(
      unknown,
      'these /read paths carry crawler meta but are in neither ARTICLE_LIVE nor the named exceptions',
    ).toEqual([]);
  });

  it('fails closed for a /read path the live map does not know', () => {
    // The guard behind the sweep above. Even if a key slips into STATIC_META
    // without an entry in the live map, it gets not-found meta rather than its
    // own, so the leak needs two mistakes rather than one.
    expect(resolveStaticReadMeta('/read/never-heard-of-it')).toBeNull();
    const smuggled = { ...STATIC_META };
    expect(Object.keys(smuggled).every((p) => !p.startsWith('/read') || isReadPathPublic(p) || !ARTICLE_LIVE[p])).toBe(true);
    // The decision itself, asked directly: an unknown /read path is not public.
    expect(isReadPathPublic('/read/never-heard-of-it')).toBe(false);
  });
});

describe('a draft does not claim its own URL as canonical', () => {
  // Swapping the title and description still left the canonical link and og:url
  // pointing at the draft's own address, which tells a crawler that address is
  // the real, preferred one, and tells a share card what to link back to. So a
  // pasted draft link kept minting a share of itself even after the words on it
  // changed to "Not found". JOBC-2 round three.

  it('points a draft at the Read index instead', () => {
    const meta = resolveStaticReadMeta('/read/rock-remembers');
    expect(meta).toBeTruthy();
    expect(canonicalUrlFor(meta!, '/read/rock-remembers')).toBe('https://www.teajia.com/read');
  });

  it('leaves a live page pointing at itself', () => {
    const meta = resolveStaticReadMeta('/read/porcelain-and-tea');
    expect(canonicalUrlFor(meta!, '/read/porcelain-and-tea')).toBe('https://www.teajia.com/read/porcelain-and-tea');
  });

  it('leaves the homepage as the bare origin', () => {
    expect(canonicalUrlFor({ title: 't', description: 'd' }, '/')).toBe('https://www.teajia.com');
  });

  it('sends every draft to the index, and no live page anywhere but itself', () => {
    for (const [routePath, live] of Object.entries(ARTICLE_LIVE)) {
      const meta = resolveStaticReadMeta(routePath);
      const url = canonicalUrlFor(meta!, routePath);
      if (live) {
        expect(url, `${routePath} is live and should be its own canonical`).toBe(`https://www.teajia.com${routePath}`);
      } else {
        expect(url, `${routePath} is a draft but still claims its own URL as canonical`).toBe('https://www.teajia.com/read');
      }
    }
  });
});

describe('a story published or taken down from its own page', () => {
  // Migration 0030: a stored state overrides ARTICLE_LIVE in both directions,
  // The static metadata resolver uses the build map where no override is given.

  it('gives a draft published from the page its own meta', () => {
    expect(ARTICLE_LIVE['/read/history']).toBe(false);
    expect(resolveStaticReadMeta('/read/history')?.title).toBe('Not found · Teajia');
    const meta = resolveStaticReadMeta('/read/history', { '/read/history': 'live' });
    expect(meta?.title).toBe('Ten Thousand Mornings · Teajia');
    expect(canonicalUrlFor(meta!, '/read/history')).toBe('https://www.teajia.com/read/history');
    // No share card was drawn for it, so no picture is promised that is not there.
    expect(meta?.image).toBeUndefined();
  });

  it('gives a live story taken down from the page not-found meta', () => {
    expect(ARTICLE_LIVE['/read/porcelain-and-tea']).toBe(true);
    const meta = resolveStaticReadMeta('/read/porcelain-and-tea', { '/read/porcelain-and-tea': 'draft' });
    expect(meta?.title).toBe('Not found · Teajia');
    expect(canonicalUrlFor(meta!, '/read/porcelain-and-tea')).toBe('https://www.teajia.com/read');
  });
});

describe('Tea Atlas pages are a 404 at the edge for everyone', () => {
  it('serves the shell with a 404 status and noindex, whoever asks', async () => {
    for (const path of ['/atlas', '/atlas/', '/atlas/read/2012-02-p03-answering-some-puerh-questions', '/atlas/search?q=puerh', '/tea-atlas', '/tea-atlas/', '/tea-atlas/read/2012-02-p03-answering-some-puerh-questions', '/tea-atlas/search?q=puerh']) {
      const next = vi.fn(async () => new Response('<html>SPA</html>', { headers: { 'content-type': 'text/html' } }));
      const response = await onRequest({ request: new Request(`https://www.teajia.com${path}`), env: {}, next } as any);
      expect(response.status, path).toBe(404);
      expect(response.headers.get('x-robots-tag'), path).toContain('noindex');
      expect(await response.text(), path).toBe('<html>SPA</html>');
    }
  });

  it('leaves neighbouring paths alone', async () => {
    expect(isTeaAtlasPath('/tea-atlas-other')).toBe(false);
    expect(isTeaAtlasPath('/read/atlas')).toBe(false);
    expect(isTeaAtlasPath('/atlases')).toBe(false);
  });
});

describe('built scripts and styles', () => {
  const ask = (path: string, answer: Response) =>
    onRequest({ request: new Request(`https://www.teajia.com${path}`), env: {}, next: async () => answer } as any) as Promise<Response>;

  it('a script this deployment does not have is a plain not-found nobody may keep, never the shop page', async () => {
    const shell = new Response('<!doctype html><title>Teajia</title>', { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=31536000, immutable' } });
    const res = await ask('/assets/index-NOTYET.js', shell);
    expect(res.status).toBe(404);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('content-type')).not.toContain('html');
  });

  it('always checks the cleanup script again, including conditional requests', async () => {
    const routes = JSON.parse((await import('node:fs')).readFileSync(new URL('../public/_routes.json', import.meta.url), 'utf8'));
    expect(routes.include).toContain('/sw.js');
    const stale = { 'Content-Type': 'application/javascript', 'Cache-Control': 'max-age=14400' };
    const script = 'self.registration.unregister()';
    for (const status of [200, 304]) {
      const answer = await ask('/sw.js?update=1', new Response(status === 304 ? null : script, { status, headers: stale }));
      expect(answer.status).toBe(status);
      expect(answer.headers.get('cache-control')).toContain('no-store');
      expect(answer.headers.get('content-type')).toBe(stale['Content-Type']);
      expect(await answer.text()).toBe(status === 304 ? '' : script);
    }
    const fallback = await ask('/sw.js', new Response('<html></html>', { headers: { 'Content-Type': 'text/html' } }));
    expect(fallback.status).toBe(404);
    expect(fallback.headers.get('cache-control')).toContain('no-store');
  });

  it('a real script passes with its long caching', async () => {
    const js = new Response('export {}', { status: 200, headers: { 'Content-Type': 'application/javascript' } });
    const res = await ask('/assets/index-B2nVYaFK.js', js);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('export {}');
    expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
  });

  it('a browser revalidating a script it holds keeps its copy', async () => {
    const res = await ask('/assets/index-B2nVYaFK.js', new Response(null, { status: 304 }));
    expect(res.status).toBe(304);
  });

  it('every /assets/ request reaches this guard', async () => {
    const routes = JSON.parse((await import('node:fs')).readFileSync(new URL('../public/_routes.json', import.meta.url), 'utf8'));
    expect(routes.include).toContain('/assets/*');
  });
});


describe('product metadata while ordering is paused', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([true, false])('keeps the tea share metadata and omits the crawler Offer only while paused (%s)', async ordersPaused => {
    const upstream = vi.fn(async () => Response.json({
      product_name: 'Inward',
      type: 'Dark',
      description: 'Public introduction',
      image_url: 'https://example.test/inward.jpg',
      stock_grams: ordersPaused ? null : 100,
      fixed_retail_price_usd: ordersPaused ? null : 2,
      orders_paused: ordersPaused,
    }));
    const append = vi.fn();
    vi.stubGlobal('fetch', upstream);
    vi.stubGlobal('HTMLRewriter', class {
      on(selector: string, handler: { element: (element: { append: typeof append }) => void }) {
        if (selector === 'head') handler.element({ append });
        return this;
      }
      transform(response: Response) { return response; }
    });
    await onRequest({
      request: new Request('https://www.teajia.com/shop/product/inward', { headers: { 'User-Agent': 'Googlebot' } }),
      env: { WORKER_ORIGIN: 'https://worker.example' },
      next: async () => new Response('<head></head>', { headers: { 'Content-Type': 'text/html' } }),
    } as any);

    expect(String((upstream.mock.calls[0] as unknown[])[0])).toBe('https://worker.example/api/products/public/inward');
    expect(append).toHaveBeenCalledTimes(1);
    const [markup] = append.mock.calls[0] as [string];
    const product = JSON.parse(markup.replace(/^.*?>|<\/script>$/g, ''));
    expect(product).toMatchObject({ '@type': 'Product', name: 'Inward', description: 'Public introduction', image: 'https://example.test/inward.jpg' });
    if (ordersPaused) expect(product).not.toHaveProperty('offers');
    else expect(product.offers).toMatchObject({ '@type': 'Offer', price: '2.00', availability: 'https://schema.org/InStock' });
  });
});

describe('teajia.com/mcp is a page for people and an endpoint for clients', () => {
  afterEach(() => vi.unstubAllGlobals());
  const req = (init: RequestInit & { path?: string } = {}) => new Request(`https://www.teajia.com${init.path ?? '/mcp'}`, init);

  it('is routed to a Function at all, so a pasted link gets its own preview', async () => {
    const routes = JSON.parse((await import('node:fs')).readFileSync(new URL('../public/_routes.json', import.meta.url), 'utf8'));
    expect(routes.include).toContain('/mcp');
  });

  it('tells a person or a scraper from an MCP client', () => {
    expect(isMcpPageRequest(req({ headers: { accept: 'text/html,application/xhtml+xml' } }))).toBe(true);
    expect(isMcpPageRequest(req({ headers: { 'user-agent': 'WhatsApp/2.23.20.0' } }))).toBe(true);
    expect(isMcpPageRequest(req({ headers: { 'user-agent': 'Slackbot-LinkExpanding 1.0' } }))).toBe(true);
    // Clients
    expect(isMcpPageRequest(req({ method: 'POST', headers: { accept: 'text/html' }, body: '{}' }))).toBe(false);
    expect(isMcpPageRequest(req({ headers: { accept: 'text/event-stream, text/html' } }))).toBe(false);
    expect(isMcpPageRequest(req({ headers: { accept: 'text/html', authorization: 'Bearer tjmcp_x' } }))).toBe(false);
    expect(isMcpPageRequest(req({ headers: { accept: '*/*', 'user-agent': 'curl/8' } }))).toBe(false);
    // Other paths
    expect(isMcpPageRequest(req({ path: '/mcp/public', headers: { accept: 'text/html' } }))).toBe(false);
  });

  it('gives a scraper the page with its own title, words and picture', async () => {
    const seen: Record<string, string> = {};
    vi.stubGlobal('HTMLRewriter', class {
      private handlers: Array<{ element: (el: unknown) => void }> = [];
      on(_selector: string, handler: { element: (el: unknown) => void }) { this.handlers.push(handler); return this; }
      transform(response: Response) {
        const tags: Array<Record<string, string>> = [{ tagName: 'title' }, { tagName: 'meta', property: 'og:title' }, { tagName: 'meta', property: 'og:image' }, { tagName: 'meta', name: 'description' }];
        for (const tag of tags) {
          const el = {
            tagName: tag.tagName,
            getAttribute: (k: string) => tag[k] ?? null,
            setAttribute: (_k: string, v: string) => { seen[tag.property || tag.name || tag.tagName] = v; },
            setInnerContent: (v: string) => { seen.title = v; },
          };
          for (const h of this.handlers) h.element(el);
        }
        return response;
      }
    });
    const upstream = vi.fn();
    vi.stubGlobal('fetch', upstream);
    const next = vi.fn(async () => new Response('<head></head>', { headers: { 'Content-Type': 'text/html' } }));
    await onRequest({ request: req({ headers: { 'user-agent': 'facebookexternalhit/1.1' } }), env: { WORKER_ORIGIN: 'https://worker.example' }, next } as any);
    expect(upstream).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalled();
    expect(seen.title).toBe(MCP_PAGE_META.title);
    expect(seen['og:title']).toBe(MCP_PAGE_META.title);
    expect(seen['og:image']).toBe('https://www.teajia.com/share/mcp.png');
    expect(seen.description).toBe(MCP_PAGE_META.description);
  });

  it('still hands an MCP client to the worker', async () => {
    const upstream = vi.fn(async () => Response.json({ jsonrpc: '2.0' }));
    vi.stubGlobal('fetch', upstream);
    const next = vi.fn();
    await onRequest({ request: req({ method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }), env: { WORKER_ORIGIN: 'https://worker.example' }, next } as any);
    expect(next).not.toHaveBeenCalled();
    expect((upstream.mock.calls[0] as unknown as [Request])[0].url).toBe('https://worker.example/mcp');
  });
});

describe('links people send one another preview as themselves', () => {
  afterEach(() => vi.unstubAllGlobals());
  const origin = new URL('https://worker.example');

  it('a pay link and a tea sit say what they are, and name nobody', () => {
    expect(sharedLinkMeta('/people/tiya-abc/pay')?.title).toBe('Pay by link');
    expect(sharedLinkMeta('/sit/AB12')?.title).toBe('A tea sit · Teajia');
    expect(sharedLinkMeta('/sits/casual/a-sit')?.title).toBe('A tea sit · Teajia');
    expect(sharedLinkMeta('/thanks/0a1b')?.title).toBe('Thank you for coming to tea');
    for (const path of ['/people/tiya-abc', '/people/tiya-abc/favorites', '/sit', '/']) {
      expect(sharedLinkMeta(path), path).toBeNull();
    }
  });

  it('a collection carries its own title, note and picture', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({
      collection: { title: 'Teas for Tiya', note: 'Three rock teas.', hero_image_url: 'https://media.teajia.co/c/hero.jpg' },
      items: [{ image_url: null }], account: { name: 'Teajia' },
    })));
    expect(await collectionMeta('teas-for-tiya', origin)).toEqual({
      title: 'Teas for Tiya', description: 'Three rock teas.', image: 'https://www.teajia.com/api/media/c/hero.jpg',
    });
  });

  it('a collection with no note says how many teas and who chose them', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({
      collection: { title: 'Spring', curator_display_name: 'Adrian' },
      items: [{ image_url: 'https://example.com/a.jpg' }, {}], account: null,
    })));
    expect(await collectionMeta('spring', origin)).toEqual({
      title: 'Spring', description: '2 teas chosen by Adrian.', image: 'https://example.com/a.jpg',
    });
  });

  it('a session shows its title and flyer, and a missing one falls back to the site', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ title: 'Saturday rock tea', subtitle: 'Four Wuyi teas', flyer_image_url: 'https://example.com/f.jpg', location_name: 'My house' })));
    expect(await eventMeta('sat', origin)).toEqual({ title: 'Saturday rock tea · Teajia', description: 'Four Wuyi teas', image: 'https://example.com/f.jpg' });
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'Event not found' }, { status: 404 })));
    expect(await eventMeta('gone', origin)).toBeNull();
    expect(await collectionMeta('gone', origin)).toBeNull();
  });
});

describe('Home for a crawler that runs no script', () => {
  it('carries the headline, the line under it and the four doors, not "Loading"', () => {
    const html = homeShellBody();
    expect(html).toContain('<h1>Tea deepens with what you bring to the table and what you leave behind.</h1>');
    expect(html).toContain('Tea is a living art.');
    expect([...html.matchAll(/<a href="[^"]+">(\w+)<\/a>/g)].map(m => m[1])).toEqual(['Discover', 'Source', 'Deepen', 'Create']);
    expect(html).not.toContain('Loading');
  });
});

describe('a fresh request after editorial withdrawal', () => {
  afterEach(() => vi.unstubAllGlobals());

  class TestHeadRewriter {
    private title: string | undefined;
    private editorialAddress: string | undefined;
    private taggedFields = 0;

    on(selector: string, handler: { element: (el: unknown) => void }) {
      if (selector === 'title') {
        handler.element({ tagName: 'title', setInnerContent: (title: string) => { this.title = title; } });
      }
      if (selector === 'meta') {
        for (const [attribute, key] of [
          ['property', 'og:title'], ['property', 'og:description'], ['property', 'og:image'], ['property', 'og:url'],
          ['name', 'description'], ['name', 'twitter:title'], ['name', 'twitter:description'], ['name', 'twitter:image'],
        ]) {
          handler.element({
            tagName: 'meta',
            getAttribute: (name: string) => name === attribute ? key : null,
            setAttribute: (name: string, value: string) => {
              if (name === 'data-editorial-head') {
                this.editorialAddress = value;
                this.taggedFields += 1;
              }
            },
          });
        }
      }
      return this;
    }

    transform(response: Response) {
      const headers = new Headers(response.headers);
      if (this.editorialAddress) {
        headers.set('x-editorial-test-address', this.editorialAddress);
        headers.set('x-editorial-test-fields', String(this.taggedFields));
      }
      return new Response(this.title, { status: response.status, headers });
    }
  }

  it('checks the current curated state for a crawler, browser, and direct share image', async () => {
    const path = '/read/porcelain-and-tea';
    let live = true;
    const upstream = vi.fn(async () => new Response(null, { status: live ? 204 : 404 }));
    vi.stubGlobal('fetch', upstream);
    vi.stubGlobal('HTMLRewriter', TestHeadRewriter);

    const visit = (suffix = '', ua = 'Googlebot') => onRequest({
      request: new Request('https://www.teajia.com' + path + suffix, { headers: { 'User-Agent': ua } }),
      env: { WORKER_ORIGIN: 'https://worker.example' },
      next: async () => suffix
        ? new Response('Synthetic share image', { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=60' } })
        : new Response('Generic shell', { headers: { 'Content-Type': 'text/html', 'Cache-Control': 'public, max-age=60' } }),
    } as any);

    const publicPage = await visit();
    expect(await publicPage.text()).toBe(STATIC_META[path].title);
    expect(publicPage.headers.get('x-editorial-test-address')).toBe(path);
    expect(publicPage.headers.get('x-editorial-test-fields')).toBe('7');
    expect((await visit('/share.jpg')).status).toBe(200);
    live = false;
    for (const ua of ['Googlebot', 'Synthetic Browser']) {
      const after = await visit('', ua);
      expect(after.status).toBe(404);
      expect(await after.text()).toBe('Not found · Teajia');
      expect(after.headers.get('cache-control')).toContain('no-store');
      expect(after.headers.get('x-robots-tag')).toContain('noindex');
      expect(after.headers.has('x-editorial-test-address')).toBe(false);
    }
    const card = await visit('/share.jpg');
    expect(card.status).toBe(404);
    expect(await card.text()).toBe('');
    expect(card.headers.get('cache-control')).toContain('no-store');
    expect(publicPage.headers.get('cache-control')).toContain('no-store');

    upstream.mockRejectedValueOnce(new Error('Synthetic authority unavailable'));
    expect(await (await visit()).text()).toBe('Not found · Teajia');
    upstream.mockRejectedValueOnce(new Error('Synthetic authority unavailable'));
    expect((await visit('/share.jpg')).status).toBe(503);
  });

  it('uses the current publication state for an encoded editorial address', async () => {
    let live = true;
    const curated = '/read/porcelain-and-tea';
    const native = '/api/articles/synthetic-edition';
    const upstream = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      const allowed = (url.pathname === '/api/read/access' && url.searchParams.get('path') === curated) || url.pathname === native;
      if (!allowed || !live) return new Response(null, { status: 404 });
      return url.pathname === native ? Response.json({ title: 'Synthetic edition A' }) : new Response(null, { status: 204 });
    });
    vi.stubGlobal('fetch', upstream);
    vi.stubGlobal('HTMLRewriter', TestHeadRewriter);
    const files = (
      ['/article/%73ynthetic-edition/', '/read/%70orcelain-and-tea/'] as const
    ).map(path => () => onRequest({
      request: new Request('https://www.teajia.com' + path, { headers: { 'User-Agent': 'Googlebot' } }),
      env: { WORKER_ORIGIN: 'https://worker.example' },
      next: async () => new Response('Generic shell', { headers: { 'Content-Type': 'text/html', 'Cache-Control': 'public, max-age=60' } }),
    } as any));
    const [article, read] = await Promise.all(files.map(visit => visit()));
    expect.soft(await article.text()).toBe('Synthetic edition A · Teajia');
    expect.soft(await read.text()).toBe(STATIC_META[curated].title);
    expect(article.headers.get('x-editorial-test-address')).toBe('/article/%73ynthetic-edition/');
    expect(read.headers.get('x-editorial-test-address')).toBe('/read/%70orcelain-and-tea/');
    for (const result of [article, read]) {
      expect.soft(result.status).toBe(200);
      expect.soft(result.headers.get('cache-control')).toBe('no-store');
    }
    live = false;
    for (const result of await Promise.all(files.map(visit => visit()))) {
      expect.soft(result.status).toBe(404);
      expect.soft(await result.text()).toBe('Not found · Teajia');
      expect.soft(result.headers.get('cache-control')).toBe('no-store');
      expect.soft(result.headers.get('x-robots-tag')).toContain('noindex');
    }
  });

  it('keeps the current guard on an encoded Read image address', async () => {
    const upstream = vi.fn(async (_url: string) => new Response(null, { status: 404 }));
    const next = vi.fn(async () => new Response('Synthetic withheld image'));
    vi.stubGlobal('fetch', upstream);
    const image = await onRequest({
      request: new Request('https://www.teajia.com/%72ead/%70orcelain-and-tea/share.jpg'),
      env: { WORKER_ORIGIN: 'https://worker.example' }, next,
    } as any);
    expect(image.status).toBe(404);
    expect(image.headers.get('cache-control')).toBe('private, no-store');
    expect(await image.text()).toBe('');
    expect(next).not.toHaveBeenCalled();
    expect(new URL(upstream.mock.calls[0][0]).searchParams.get('path')).toBe('/read/porcelain-and-tea');
  });

  it('returns only the public edition to crawlers until the current public lookup refuses it', async () => {
    const path = '/article/synthetic-edition';
    const upstream = vi.fn()
      .mockResolvedValueOnce(Response.json({ title: 'Published A', subtitle: 'Public edition description' }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }));
    vi.stubGlobal('fetch', upstream);
    vi.stubGlobal('HTMLRewriter', TestHeadRewriter);
    const visit = () => onRequest({
      request: new Request('https://www.teajia.com' + path, { headers: { 'User-Agent': 'Googlebot' } }),
      env: { WORKER_ORIGIN: 'https://worker.example' },
      next: async () => new Response('Generic shell', { headers: { 'Content-Type': 'text/html' } }),
    } as any);
    const edition = await visit();
    expect(await edition.text()).toBe('Published A · Teajia');
    expect(edition.headers.get('cache-control')).toBe('no-store');
    const missing = await visit();
    expect(missing.status).toBe(404);
    expect(await missing.text()).toBe('Not found · Teajia');
    expect(upstream.mock.calls.map(([url, init]) => [new URL(url).pathname, init.cache]))
      .toEqual([['/api/articles/synthetic-edition', 'no-store'], ['/api/articles/synthetic-edition', 'no-store']]);
  });
});

describe('a public door previews as itself, not as Home', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is routed to a Function, or its preview never runs', async () => {
    const routes = JSON.parse((await import('node:fs')).readFileSync(new URL('../public/_routes.json', import.meta.url), 'utf8'));
    const covered = (path: string) => routes.include.some((rule: string) => rule === path || (rule.endsWith('/*') && path.startsWith(rule.slice(0, -1))));
    for (const path of Object.keys(DOOR_META)) expect(covered(path), path).toBe(true);
  });

  it('names its own address, title and line', async () => {
    const seen: Record<string, string> = {};
    vi.stubGlobal('HTMLRewriter', class {
      private handlers: Array<{ element: (el: unknown) => void }> = [];
      on(_selector: string, handler: { element: (el: unknown) => void }) { this.handlers.push(handler); return this; }
      transform(response: Response) {
        const tags: Array<Record<string, string>> = [{ tagName: 'title' }, { tagName: 'link', rel: 'canonical' }, { tagName: 'meta', property: 'og:url' }, { tagName: 'meta', property: 'og:title' }, { tagName: 'meta', name: 'description' }];
        for (const tag of tags) {
          const el = {
            tagName: tag.tagName,
            getAttribute: (k: string) => tag[k] ?? null,
            setAttribute: (_k: string, v: string) => { seen[tag.property || tag.name || tag.rel || tag.tagName] = v; },
            setInnerContent: (v: string) => { seen.title = v; },
          };
          for (const h of this.handlers) h.element(el);
        }
        return response;
      }
    });
    const next = vi.fn(async () => new Response('<head></head>', { headers: { 'Content-Type': 'text/html' } }));
    await onRequest({ request: new Request('https://www.teajia.com/wisdom', { headers: { 'user-agent': 'WhatsApp/2.23' } }), env: { WORKER_ORIGIN: 'https://worker.example' }, next } as any);
    expect(seen.title).toBe('The Tea Wisdom Base · Teajia');
    expect(seen['og:title']).toBe('The Tea Wisdom Base · Teajia');
    expect(seen['og:url']).toBe('https://www.teajia.com/wisdom');
    expect(seen.canonical).toBe('https://www.teajia.com/wisdom');
    expect(seen.description).toBe(DOOR_META['/wisdom'].description);
  });

  it('keeps Lessons out of the draft rule that guards Read pieces', () => {
    // /read/lessons is a shelf, not a piece: it is in no publish map, so the
    // Read lookup alone would answer a crawler with "Not found".
    expect(DOOR_META['/read/lessons'].title).toBe('Lessons · Teajia');
    expect(resolveStaticReadMeta('/read/lessons')).toBeNull();
  });
});

describe('a shelf of the shop is shared as itself', () => {
  afterEach(() => vi.unstubAllGlobals());

  const TEAS = [
    { id: 'a', type: 'Dark', given_name: 'Inward', product_name: 'Liu Bao', image_url: null },
    { id: 'b', type: 'Dark', given_name: null, product_name: 'Aged Liu Bao', image_url: '/photos/b.webp' },
    { id: 'c', type: 'Red', given_name: 'Mahei', product_name: 'Mahei', image_url: '/photos/c.webp' },
  ];

  async function headOf(path: string, headers: Record<string, string> = { 'user-agent': 'WhatsApp/2.23' }) {
    const seen: Record<string, string> = {};
    const asked = vi.fn(async (_url: URL) => Response.json(TEAS));
    vi.stubGlobal('fetch', asked);
    vi.stubGlobal('HTMLRewriter', class {
      private handlers: Array<{ element: (el: unknown) => void }> = [];
      on(_selector: string, handler: { element: (el: unknown) => void }) { this.handlers.push(handler); return this; }
      transform(response: Response) {
        for (const tag of [{ tagName: 'title' }, { tagName: 'link', rel: 'canonical' }, { tagName: 'meta', property: 'og:url' }, { tagName: 'meta', property: 'og:image' }, { tagName: 'meta', name: 'description' }] as Array<Record<string, string>>) {
          const el = {
            tagName: tag.tagName,
            getAttribute: (k: string) => tag[k] ?? null,
            setAttribute: (_k: string, v: string) => { seen[tag.property || tag.name || tag.rel || tag.tagName] = v; },
            setInnerContent: (v: string) => { seen.title = v; },
          };
          for (const h of this.handlers) h.element(el);
        }
        return response;
      }
    });
    const next = vi.fn(async () => new Response('<head></head>', { headers: { 'Content-Type': 'text/html' } }));
    await onRequest({ request: new Request(`https://www.teajia.com${path}`, { headers }), env: { WORKER_ORIGIN: 'https://worker.example' }, next } as any);
    return { seen, asked: asked.mock.calls.map(([url]) => String(url)) };
  }

  it('names a tag, its teas and a picture of one of them', async () => {
    const { seen } = await headOf('/liu-bao');
    expect(seen).toMatchObject({
      title: 'Liu Bao · Teajia',
      description: '2 teas in the shop: Inward, Aged Liu Bao.',
      'og:url': 'https://www.teajia.com/liu-bao',
      canonical: 'https://www.teajia.com/liu-bao',
      'og:image': 'https://www.teajia.com/photos/b.webp',
    });
  });

  it('keeps a narrowed shop in its address, for a person too, and asks for no teas then', async () => {
    const person = { 'user-agent': 'Mozilla/5.0 (iPhone)' };
    const dark = await headOf('/shop?type=Dark', person);
    expect([dark.seen.canonical, dark.seen.title, dark.asked]).toEqual(['https://www.teajia.com/dark', 'Dark tea · Teajia', []]);
    expect((await headOf('/shop?origin=Cangwu', person)).seen.canonical).toBe('https://www.teajia.com/shop?origin=Cangwu');
    expect((await headOf('/shop', person)).seen.canonical).toBe('https://www.teajia.com/shop');
  });

  it('reads a seller\u2019s own teas at their address, never the main shop\u2019s', async () => {
    const { asked } = await headOf('/liu-bao', { 'user-agent': 'WhatsApp/2.23', 'X-Teajia-Store': 'leafroom' });
    expect(asked).toEqual(['https://worker.example/api/s/leafroom/products']);
  });
});

describe('the picture a chat app is pointed at', () => {
  it('is a whole address, even when the tea stores a path on this site', () => {
    expect(absoluteMediaUrl('/photos/shop-teas/wild-bulang-1990-bowl.webp')).toBe('https://www.teajia.com/photos/shop-teas/wild-bulang-1990-bowl.webp');
    expect(absoluteMediaUrl('https://media.teajia.co/a/b.jpg')).toBe('https://www.teajia.com/api/media/a/b.jpg');
    expect(absoluteMediaUrl('https://example.test/x.jpg')).toBe('https://example.test/x.jpg');
    expect(absoluteMediaUrl(undefined)).toBeUndefined();
  });
});

describe("a tea's link preview says what its own page opens on", () => {
  afterEach(() => vi.unstubAllGlobals());

  async function previewOf(product: Record<string, unknown>) {
    const append = vi.fn();
    const setAttribute = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async () => Response.json(product)));
    vi.stubGlobal('HTMLRewriter', class {
      on(selector: string, handler: { element: (element: { append: typeof append; tagName?: string; getAttribute?: (key: string) => string | null; setAttribute?: typeof setAttribute }) => void }) {
        if (selector === 'meta') handler.element({
          append,
          tagName: 'meta',
          getAttribute: key => key === 'property' ? 'og:title' : null,
          setAttribute,
        });
        if (selector === 'head') handler.element({ append });
        return this;
      }
      transform(response: Response) { return response; }
    });
    await onRequest({
      request: new Request('https://www.teajia.com/shop/product/a-tea', { headers: { 'User-Agent': 'WhatsApp/2.23' } }),
      env: { WORKER_ORIGIN: 'https://worker.example' },
      next: async () => new Response('<head></head>', { headers: { 'Content-Type': 'text/html' } }),
    } as any);
    const [markup] = append.mock.calls[0] as [string];
    return { title: setAttribute.mock.calls[0]?.[1], product: JSON.parse(markup.replace(/^.*?>|<\/script>$/g, '')) };
  }

  it.each([
    ['Ginseng Fine Leaf Shou Pu’er', 'Ginseng Fine Leaf Shou Pu’er'],
    [' Unknown ', 'Shēnxiāng Xìyè Pǔ’ěr Shúchá'],
    [undefined, 'Shēnxiāng Xìyè Pǔ’ěr Shúchá'],
  ])('uses the storefront name for share titles (given name: %s)', async (givenName, expected) => {
    const { title, product } = await previewOf({
      given_name: givenName,
      product_name: 'Shēnxiāng Xìyè Pǔ’ěr Shúchá',
      type: 'Shou Puer',
    });
    expect(title).toBe(`${expected} · Teajia`);
    expect(product.name).toBe(expected);
  });

  const WILD_BULANG = 'fc9ec2cd-cb1d-4607-9c8f-12f71752b69f';

  it('uses the first sentence of the tea’s composed entry, not a stock sentence', async () => {
    const { product: { description } } = await previewOf({ id: WILD_BULANG, product_name: 'Wild Bulang Mountain 1990', type: 'Sheng Puer', origin_region: 'Bulang Mountain', origin_country: 'China', description: null });
    expect(description).toBe('This loose raw pu’er was picked in 1990 from wild tea trees on Bulang Mountain.');
    expect(description).not.toContain('curated by Teajia');
  });

  it('gives the tea its age as it is on the day the link is opened', async () => {
    const tea = { id: '163dd7e7-68f8-4440-b9d8-dc0682df2fbf', product_name: 'Aged Oolong', type: 'Oolong', description: null };
    vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2027, 0, 1) });
    try {
      expect((await previewOf(tea)).product.description).toBe('An oolong from China, made in 2012 and now fifteen years old.');
    } finally { vi.useRealTimers(); }
  });

  it('falls back to the shop’s own words, then to a plain line with no dash', async () => {
    expect((await previewOf({ id: 'no-entry', product_name: 'Inward', type: 'Dark', description: 'Public introduction' })).product.description).toBe('Public introduction');
    expect((await previewOf({ id: 'no-entry', product_name: 'Inward', type: 'Dark', origin_country: 'China' })).product.description).toBe('Inward, Dark tea from China.');
    expect((await previewOf({ id: 'no-entry', product_name: 'Old Cup', type: 'Teaware' })).product.description).toBe('Old Cup, teaware from Teajia.');
  });

  it('never says more than the page: every opener is the start of its approved entry, and none says where a tea was bought', async () => {
    const { GENERATED_ENTRY_OPENERS } = await import('../src/wisdom/reference/generatedEntryOpeners');
    const { GENERATED_ENTRIES } = await import('../src/wisdom/reference/generatedEntries');
    const openers = Object.entries(GENERATED_ENTRY_OPENERS);
    expect(openers.length).toBe(Object.keys(GENERATED_ENTRIES).length);
    for (const [id, opener] of openers) {
      const plain = GENERATED_ENTRIES[id].paragraphs[0].text.replace(/\[([^\]]+)\]\([a-z0-9-]+:[a-z0-9-]+\)/g, '$1').replace(/\s+/g, ' ').trim();
      expect(plain.startsWith(opener)).toBe(true);
      expect(opener).toMatch(/[.!?]$/);
      expect(opener).not.toMatch(/—|\b(vendor|supplier|wholesaler|bought from|sourced from)\b/i);
    }
  });
});
