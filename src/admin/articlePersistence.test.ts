import { describe, expect, it, vi } from 'vitest';
import type { ArticleDraftInput, ReviewedDbArticle } from '../types';
import { createArticlePersistence } from './articlePersistence';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

const reviewed = (id: string, review_digest: string) => ({ id, review_digest } as ReviewedDbArticle);

describe('article editor write ordering', () => {
  it('creates once when manual and timed saves overlap, then writes the latest draft', async () => {
    const createResponse = deferred<ReviewedDbArticle>();
    const calls: string[] = [];
    const writes = {
      get: vi.fn(),
      create: vi.fn(async (draft: ArticleDraftInput) => {
        calls.push(`create:${draft.title}`);
        return createResponse.promise;
      }),
      update: vi.fn(async (_id: string, draft: ArticleDraftInput) => {
        calls.push(`update:${draft.title}`);
        return reviewed('article-1', `saved:${draft.title}`);
      }),
      publish: vi.fn(async () => reviewed('article-1', 'published')),
      unpublish: vi.fn(async () => reviewed('article-1', 'published')),
    };
    const editor = createArticlePersistence(null, writes);
    const first = editor.save({ title: 'First draft', status: 'draft' });
    const second = editor.save({ title: 'Latest draft', status: 'draft' });
    await Promise.resolve();
    expect(writes.create).toHaveBeenCalledTimes(1);
    expect(writes.update).not.toHaveBeenCalled();

    createResponse.resolve(reviewed('article-1', 'created'));
    expect(await Promise.all([first, second])).toEqual(['article-1', 'article-1']);
    expect(calls).toEqual(['create:First draft', 'update:Latest draft']);
    expect(writes.update).toHaveBeenCalledWith('article-1', { title: 'Latest draft' }, 'created');
  });

  it('waits for an older save, writes the latest content, then publishes without a status-bearing autosave', async () => {
    const olderSave = deferred<ReviewedDbArticle>();
    const calls: string[] = [];
    const writes = {
      get: vi.fn(),
      create: vi.fn(async () => reviewed('article-1', 'created')),
      update: vi.fn(async (_id: string, draft: ArticleDraftInput) => {
        calls.push(`update:${draft.title}:${String(draft.status)}`);
        if (draft.title === 'Older content') return olderSave.promise;
        return reviewed('article-1', `saved:${draft.title}`);
      }),
      publish: vi.fn(async () => { calls.push('publish'); return reviewed('article-1', 'published'); }),
      unpublish: vi.fn(async () => { calls.push('unpublish'); return reviewed('article-1', 'withdrawn'); }),
    };
    const editor = createArticlePersistence(reviewed('article-1', 'opened'), writes);
    const save = editor.save({ title: 'Older content', status: 'draft' });
    const publish = editor.setPublished({ title: 'Latest content', status: 'draft' }, true);
    await Promise.resolve();
    expect(calls).toEqual(['update:Older content:undefined']);
    expect(writes.publish).not.toHaveBeenCalled();

    olderSave.resolve(reviewed('article-1', 'saved:Older content'));
    await Promise.all([save, publish]);
    expect(calls).toEqual([
      'update:Older content:undefined',
      'update:Latest content:undefined',
      'publish',
    ]);
    expect(writes.publish).toHaveBeenCalledWith('article-1', 'saved:Latest content');
    await editor.save({ title: 'Edit after publish', status: 'published' });
    expect(writes.update).toHaveBeenLastCalledWith('article-1', { title: 'Edit after publish' }, 'published');
    expect(calls.at(-1)).toBe('update:Edit after publish:undefined');
  });
});

it('does not publish a recovered draft using a click made before the save was confirmed', async () => {
  const original = { ...reviewed('article-1', 'opened'), title: 'Original', status: 'draft' as const };
  const stored = { ...original, title: 'Matching draft', review_digest: 'confirmed' };
  const stale = Object.assign(new Error('The earlier review changed'), { status: 409, data: { code: 'stale_article_review' } });
  const writes = {
    get: vi.fn().mockResolvedValue(stored),
    create: vi.fn(),
    update: vi.fn().mockRejectedValueOnce(stale).mockResolvedValueOnce({ ...stored, review_digest: 'fresh' }),
    publish: vi.fn().mockResolvedValue({ ...stored, status: 'published' }),
    unpublish: vi.fn(),
  };
  const editor = createArticlePersistence(original, writes);
  const draft = { title: stored.title };
  const save = editor.save(draft);
  const refused = expect(editor.setPublished(draft, true)).rejects.toThrow('Review the current draft');
  await expect(save).resolves.toBe(original.id);
  await refused;
  expect(writes.publish).not.toHaveBeenCalled();

  await editor.setPublished(draft, true);
  expect(writes.update).toHaveBeenLastCalledWith(original.id, draft, stored.review_digest);
  expect(writes.publish).toHaveBeenCalledWith(original.id, 'fresh');
});

describe('publication response recovery', () => {
  const reviewedDraft = {
    ...reviewed('article-1', 'opened'),
    account_id: 'account-1', created_at: '2026-12-07T00:00:00Z', title: 'The reviewed fixture',
    status: 'draft' as const, slug: 'reviewed-fixture', tags: [], blocks: [{ type: 'paragraph' as const, text: 'Reviewed prose.' }],
  };
  const published = {
    ...reviewedDraft, status: 'published' as const, published_at: '2026-12-08T00:00:00Z', review_digest: 'confirmed',
  };
  const stale = Object.assign(new Error('The review changed'), { status: 409, data: { code: 'stale_article_review' } });

  function writesFor(current: ReviewedDbArticle | null) {
    return {
      get: vi.fn().mockResolvedValue(current),
      create: vi.fn(),
      update: vi.fn().mockResolvedValue(reviewedDraft),
      publish: vi.fn().mockRejectedValue(stale),
      unpublish: vi.fn().mockRejectedValue(stale),
    };
  }

  it('confirms the reviewed edition and requires another deliberate review for a queued publication', async () => {
    const writes = writesFor(published);
    const editor = createArticlePersistence(reviewedDraft, writes);
    const pending = editor.setPublished({ title: reviewedDraft.title }, true);
    const queued = expect(editor.setPublished({ title: reviewedDraft.title }, true)).rejects.toThrow('Review the current draft');
    await expect(pending).resolves.toEqual(published);
    await queued;
    expect(writes.publish).toHaveBeenCalledTimes(1);
    await editor.save({ title: 'A later private revision' });
    expect(writes.update).toHaveBeenLastCalledWith(reviewedDraft.id, { title: 'A later private revision' }, published.review_digest);
  });

  it.each([
    ['unavailable authoring state', null],
    ['another account', { ...published, account_id: 'account-2' }],
    ['unpublished', { ...published, status: 'draft' as const }],
    ['same review', { ...published, review_digest: reviewedDraft.review_digest }],
    ['a later pending candidate', { ...published, has_pending_revision: true }],
    ['changed prose under the same title', { ...published, blocks: [{ type: 'paragraph' as const, text: 'Competing prose.' }] }],
    ['changed cover under the same title', { ...published, cover_image_url: '/fixture-different.png' }],
    ['changed byline under the same title', { ...published, author_id: 'competing-fixture-author' }],
  ])('preserves the stale refusal for %s', async (_, stored) => {
    const writes = writesFor(stored);
    const editor = createArticlePersistence(reviewedDraft, writes);
    await expect(editor.setPublished({ title: reviewedDraft.title }, true)).rejects.toBe(stale);
    expect(writes.publish).toHaveBeenCalledTimes(1);
  });

  it('confirms the retained private copy after withdrawal', async () => {
    const withdrawn = { ...published, status: 'draft' as const, review_digest: 'withdrawn' };
    const writes = writesFor(withdrawn);
    const editor = createArticlePersistence(published, writes);
    await expect(editor.setPublished({ title: published.title }, false)).resolves.toEqual(withdrawn);
    expect(writes.update).not.toHaveBeenCalled();
    expect(writes.unpublish).toHaveBeenCalledTimes(1);
  });
});
