import type { ArticleDraftInput, DbArticle, ReadIssueStory, ReviewedDbArticle } from '../types';
import type { ApiRequestInit } from './api';

export type ArticleEditorScope = NonNullable<ApiRequestInit['expectedAuth']>;

/** The retired site's service worker could serve the last GET after a network
 * failure, even for a request marked no-store. Reusing that cached URL cannot
 * verify a current publication decision or a private editor session. */
export function editorialRequestUrl(url: string, alwaysFresh = false): string {
  if (typeof window === 'undefined' || (!alwaysFresh && !window.navigator.serviceWorker?.controller)) return url;
  const fresh = new URL(url, window.location.href);
  fresh.searchParams.set('_editorial_check', window.crypto.randomUUID());
  return fresh.href;
}

export function articleEditorRequest(expectedAuth?: ArticleEditorScope): ApiRequestInit {
  if (!expectedAuth) return {};
  const { accountId } = expectedAuth;
  return { expectedAuth, cache: 'no-store', headers: accountId ? { 'X-Teajia-Account': accountId } : undefined };
}

// Older imports stored non-list values and empty entries in these fields.
// Retain the saved metadata and ordered, identifiable blocks for both readers
// and the native editor.
function readableBlocks(value: unknown): DbArticle['blocks'] {
  return Array.isArray(value) ? value.filter(block => typeof block?.type === 'string') : [];
}

function savedStrings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter(item => typeof item === 'string') : [];
}

interface ArticleApiDependencies {
  apiUrl: string;
  authedFetch: (url: string, init?: ApiRequestInit) => Promise<any>;
  fetchWithTimeout: (url: string, init?: RequestInit) => Promise<Response>;
  handleResponse: (response: Response) => Promise<any>;
}

export function createArticleApi({ apiUrl: API_URL, authedFetch, fetchWithTimeout, handleResponse }: ArticleApiDependencies) {
  return {
    // Admin
    list: async (status?: string, expectedAuth?: ArticleEditorScope): Promise<DbArticle[]> => {
      const url = `${API_URL}/api/admin/articles${status ? `?status=${status}` : ''}`;
      return authedFetch(expectedAuth ? editorialRequestUrl(url) : url, articleEditorRequest(expectedAuth));
    },
    get: async (id: string, expectedAuth?: ArticleEditorScope): Promise<ReviewedDbArticle> => {
      const url = `${API_URL}/api/admin/articles/${id}`;
      const article: ReviewedDbArticle = await authedFetch(expectedAuth ? editorialRequestUrl(url) : url, articleEditorRequest(expectedAuth));
      return {
        ...article,
        blocks: readableBlocks(article.blocks),
        tags: savedStrings(article.tags),
        subject_ids: savedStrings(article.subject_ids),
      };
    },
    create: async (data: ArticleDraftInput, expectedAuth?: ArticleEditorScope): Promise<ReviewedDbArticle> => {
      return authedFetch(`${API_URL}/api/admin/articles`, {
        method: 'POST',
        ...articleEditorRequest(expectedAuth),
        body: JSON.stringify(data),
      });
    },
    update: async (id: string, data: ArticleDraftInput, reviewDigest: string, expectedAuth?: ArticleEditorScope): Promise<ReviewedDbArticle> => {
      return authedFetch(`${API_URL}/api/admin/articles/${id}`, {
        method: 'PUT',
        ...articleEditorRequest(expectedAuth),
        body: JSON.stringify({ ...data, review_digest: reviewDigest }),
      });
    },
    publish: async (id: string, reviewDigest: string, expectedAuth?: ArticleEditorScope): Promise<ReviewedDbArticle> => {
      return authedFetch(`${API_URL}/api/admin/articles/${id}/publish`, {
        method: 'POST',
        ...articleEditorRequest(expectedAuth),
        body: JSON.stringify({ review_digest: reviewDigest }),
      });
    },
    unpublish: async (id: string, reviewDigest: string, expectedAuth?: ArticleEditorScope): Promise<ReviewedDbArticle> => {
      return authedFetch(`${API_URL}/api/admin/articles/${id}/unpublish`, {
        method: 'POST',
        ...articleEditorRequest(expectedAuth),
        body: JSON.stringify({ review_digest: reviewDigest }),
      });
    },
    delete: async (id: string, reviewDigest: string): Promise<{ success: boolean }> => {
      return authedFetch(`${API_URL}/api/admin/articles/${id}`, {
        method: 'DELETE',
        body: JSON.stringify({ review_digest: reviewDigest }),
      });
    },
    approveEdition: (id: string, reviewDigest: string, candidateId: string, place: boolean, expectedAuth?: ArticleEditorScope): Promise<{ placed: boolean }> =>
      authedFetch(`${API_URL}/api/admin/articles/${id}/approve-edition`, {
        method: 'POST',
        ...articleEditorRequest(expectedAuth),
        body: JSON.stringify({ review_digest: reviewDigest, candidate_id: candidateId, place }),
      }),
    readIssue: async (): Promise<{ story: ReadIssueStory | null }> =>
      handleResponse(await fetchWithTimeout(editorialRequestUrl(`${API_URL}/api/read/editorial-issue`), { cache: 'no-store' })),
    // Public
    listPublished: async (limit = 20, offset = 0) => {
      const res = await fetchWithTimeout(
        editorialRequestUrl(`${API_URL}/api/articles?limit=${limit}&offset=${offset}`), { cache: 'no-store' }
      );
      return handleResponse(res);
    },
    getBySlug: async (slug: string): Promise<DbArticle> => {
      const res = await fetchWithTimeout(editorialRequestUrl(`${API_URL}/api/articles/${encodeURIComponent(slug)}`), { cache: 'no-store' });
      const article: DbArticle = await handleResponse(res);
      return { ...article, blocks: readableBlocks(article?.blocks) };
    },
  };
}
