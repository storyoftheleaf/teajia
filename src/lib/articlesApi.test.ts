import { afterEach, describe, expect, it, vi } from 'vitest';
import { createArticleApi, editorialRequestUrl } from './articlesApi';

const origin = 'https://editorial-fixture.invalid';

afterEach(() => vi.unstubAllGlobals());

describe('editorial request keys for a retired service worker', () => {
  function browser(controlled: boolean) {
    const randomUUID = vi.fn().mockReturnValueOnce('request-one').mockReturnValueOnce('request-two');
    vi.stubGlobal('window', {
      location: { href: origin + '/read' },
      navigator: { serviceWorker: { controller: controlled ? {} : null } },
      crypto: { randomUUID },
    });
    return randomUUID;
  }

  it('keeps ordinary request URLs when the browser is uncontrolled', () => {
    const randomUUID = browser(false);
    const path = origin + '/api/articles?limit=6&offset=7';
    expect(editorialRequestUrl(path)).toBe(path);
    expect(randomUUID).not.toHaveBeenCalled();
  });

  it('can request the current linked teas through a public cache without a service worker', () => {
    browser(false);
    const path = '/api/public/xref/articles/example/products';
    expect(editorialRequestUrl(path, true)).toBe(origin + path + '?_editorial_check=request-one');
    expect(editorialRequestUrl(path, true)).toBe(origin + path + '?_editorial_check=request-two');
  });

  it('never reuses the cache key for a current editorial decision', () => {
    browser(true);
    const path = '/api/articles?limit=6&offset=7';
    expect(editorialRequestUrl(path)).toBe(origin + path + '&_editorial_check=request-one');
    expect(editorialRequestUrl(path)).toBe(origin + path + '&_editorial_check=request-two');
  });

  it('uses fresh keys and no-store for scoped draft detail and public edition reads', async () => {
    browser(true);
    const authedFetch = vi.fn().mockResolvedValue({});
    const fetchWithTimeout = vi.fn().mockResolvedValue(new Response());
    const api = createArticleApi({ apiUrl: origin, authedFetch, fetchWithTimeout, handleResponse: vi.fn() });
    const expectedAuth = { accountId: 'fictional-store', userId: 'fictional-owner' };
    await api.get('an-example', expectedAuth);
    await api.getBySlug('an-example');
    expect(authedFetch).toHaveBeenCalledWith(origin + '/api/admin/articles/an-example?_editorial_check=request-one', {
      cache: 'no-store', expectedAuth, headers: { 'X-Teajia-Account': 'fictional-store' },
    });
    expect(fetchWithTimeout).toHaveBeenCalledWith(origin + '/api/articles/an-example?_editorial_check=request-two', { cache: 'no-store' });
  });
});


it('keeps metadata and ordered blocks from an older stored article', async () => {
  const record = { id: 'legacy', title: 'Synthetic saved edition', cover_image_url: '/fixture.svg', author_name: 'Synthetic author' };
  const paragraph = { type: 'paragraph', text: 'Synthetic preserved words.' };
  const cover = { type: 'cover', title: record.title };
  const raw = vi.fn().mockResolvedValueOnce({ ...record, blocks: null })
    .mockResolvedValueOnce({ ...record, blocks: {} })
    .mockResolvedValueOnce({ ...record, blocks: [cover, null, paragraph] });
  const article = createArticleApi({ apiUrl: origin, authedFetch: vi.fn(), fetchWithTimeout: vi.fn(), handleResponse: raw });
  await expect(article.getBySlug('legacy')).resolves.toEqual({ ...record, blocks: [] });
  await expect(article.getBySlug('legacy')).resolves.toEqual({ ...record, blocks: [] });
  await expect(article.getBySlug('legacy')).resolves.toEqual({ ...record, blocks: [cover, paragraph] });
});
