import type { ArticleDraftInput as ArticleDraft, ReviewedDbArticle } from '../types';
import type { WisdomClaimUseReview } from '../lib/wisdomClaimUsesApi';
import { remapClaimUses } from '../../shared/articleClaimBlocks';

type ArticleWrites = {
  create: (draft: ArticleDraft) => Promise<ReviewedDbArticle>;
  get: (id: string) => Promise<ReviewedDbArticle>;
  update: (id: string, draft: ArticleDraft, reviewDigest: string) => Promise<ReviewedDbArticle>;
  publish: (id: string, reviewDigest: string) => Promise<ReviewedDbArticle>;
  unpublish: (id: string, reviewDigest: string) => Promise<ReviewedDbArticle>;
};

function isStaleReview(error: unknown) {
  const response = error as { status?: number; data?: { code?: string } } | null;
  return response?.status === 409 && response.data?.code === 'stale_article_review';
}

function matchesSavedDraft(previous: ReviewedDbArticle, draft: ArticleDraft, stored: ReviewedDbArticle) {
  const stagesChanges = previous.status === 'published' || Boolean(previous.published_at);
  if (previous.id !== stored.id || previous.account_id !== stored.account_id || previous.status !== stored.status ||
    previous.published_at !== stored.published_at || !stored.review_digest || previous.review_digest === stored.review_digest || stored.editorial_pilot) return false;
  if (stagesChanges && (!stored.has_pending_revision || previous.slug !== stored.slug)) return false;
  const expectedUses = remapClaimUses(previous.wisdom_claim_uses ?? [], previous.blocks, draft.blocks ?? previous.blocks);
  if (JSON.stringify(expectedUses) !== JSON.stringify(stored.wisdom_claim_uses ?? [])) return false;
  return (Object.keys(draft) as Array<keyof ArticleDraft>).every(field =>
    draft[field] === undefined || (field === 'slug' && stagesChanges) ||
    JSON.stringify(draft[field]) === JSON.stringify(stored[field]));
}

const REVIEWED_CONTENT_FIELDS = [
  'title', 'subtitle', 'author_id', 'slug', 'category', 'tags', 'cover_image_url', 'blocks',
  'layout_template', 'reading_time_mins', 'subject_ids', 'pull_quote', 'pull_quote_subject',
] as const;

function matchesAppliedPublication(reviewed: ReviewedDbArticle, stored: ReviewedDbArticle, publish: boolean) {
  if (!reviewed.account_id || reviewed.id !== stored.id || reviewed.account_id !== stored.account_id ||
    reviewed.created_at !== stored.created_at || reviewed.editorial_pilot || stored.editorial_pilot ||
    !stored.review_digest || stored.review_digest === reviewed.review_digest || stored.has_pending_revision ||
    stored.status !== (publish ? 'published' : 'draft')) return false;
  if (publish) {
    if (!stored.published_at || (reviewed.published_at && reviewed.published_at !== stored.published_at)) return false;
    if (reviewed.status === 'published' && !reviewed.has_pending_revision) return false;
  } else if (reviewed.status !== 'published' || reviewed.published_at !== stored.published_at) {
    return false;
  }
  return REVIEWED_CONTENT_FIELDS.every(field => JSON.stringify(reviewed[field]) === JSON.stringify(stored[field])) &&
    JSON.stringify(reviewed.wisdom_claim_uses ?? []) === JSON.stringify(stored.wisdom_claim_uses ?? []);
}

// Each write consumes the snapshot returned with the last accepted article.
// The server compares it at the write, including across separate editors.
export function createArticlePersistence(initial: ReviewedDbArticle | null, writes: ArticleWrites) {
  let current = initial;
  let recoveredWrites = 0;
  let tail: Promise<unknown> = Promise.resolve();

  const enqueue = <T>(operation: () => Promise<T>): Promise<T> => {
    const result = tail.then(operation);
    tail = result.then(() => undefined, () => undefined);
    return result;
  };

  const reviewDigest = (article: ReviewedDbArticle) => {
    if (!article.review_digest) throw new Error('Reopen this article to review the latest version.');
    return article.review_digest;
  };

  const persist = async (draft: ArticleDraft, recoverLostResponse = false): Promise<ReviewedDbArticle> => {
    const { status: _status, published_at: _publishedAt, ...content } = draft;
    const previous = current;
    try {
      current = previous ? await writes.update(previous.id, content, reviewDigest(previous)) : await writes.create(content);
      if (previous?.status === 'draft' && !previous.published_at && content.blocks) {
        // The draft route remaps stored citation rows after its block UPDATE.
        current = { ...current, wisdom_claim_uses: remapClaimUses(previous.wisdom_claim_uses ?? [], previous.blocks, current.blocks) };
      }
    } catch (error) {
      if (!previous || !recoverLostResponse || !isStaleReview(error)) throw error;
      // The first request may have committed before its response was lost.
      // Confirm only the identical working copy, never absorb another edit.
      const stored = await writes.get(previous.id).catch(() => null);
      if (!stored || !matchesSavedDraft(previous, content, stored)) throw error;
      current = stored;
      recoveredWrites += 1;
    }
    if (!current.id) throw new Error('Article save did not return an ID');
    return current;
  };

  return {
    hasPendingPublication: () => Boolean(current?.has_pending_revision),
    save: (draft: ArticleDraft) => enqueue(async () => (await persist(draft, true)).id),
    saveClaimUses: (
      draft: ArticleDraft | undefined,
      edit: (before: ReviewedDbArticle, article: ReviewedDbArticle, digest: string) => Promise<WisdomClaimUseReview>,
    ) => enqueue(async () => {
      const before = current;
      if (!before) throw new Error('Save the article first.');
      const article = draft ? await persist(draft, true) : before;
      const saved = await edit(before, article, reviewDigest(article));
      current = { ...article, review_digest: saved.review_digest, has_pending_revision: saved.has_pending_revision, wisdom_claim_uses: saved.uses };
      return saved;
    }),
    setPublished: (draft: ArticleDraft, publish: boolean) => {
      const reviewAtClick = recoveredWrites;
      return enqueue(async () => {
        if (reviewAtClick !== recoveredWrites) throw new Error('The interrupted write was confirmed. Review the current draft and try again.');
        const reviewed = publish ? await persist(draft) : current;
        if (!reviewed) throw new Error('Save the article first.');
        try {
          current = publish
            ? await writes.publish(reviewed.id, reviewDigest(reviewed))
            : await writes.unpublish(reviewed.id, reviewDigest(reviewed));
        } catch (error) {
          if (!isStaleReview(error)) throw error;
          // The response to an applied transition can be lost before the
          // transport retries its now-stale digest. Read the current edition.
          // This either confirms the outcome for these reviewed words or
          // preserves the stale refusal. It issues no further write.
          const stored = await writes.get(reviewed.id).catch(() => null);
          if (!stored || !matchesAppliedPublication(reviewed, stored, publish)) throw error;
          current = stored;
          recoveredWrites += 1;
        }
        return current;
      });
    },
  };
}
