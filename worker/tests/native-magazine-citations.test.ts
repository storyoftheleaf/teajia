import { afterEach, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { blockIdOf, withBlockIds } from '../../src/pages/wisdom/blockIds';
import type { ArticleBlock } from '../../src/types';
import { seedIdentity, signedToken, SqliteD1 } from './helpers/sqliteD1';

vi.mock('../src/articleWisdomClaimIndex.json', () => ({
  default: ['synthetic-kiln', 'synthetic-cup'].map(page => ({
    id: page + ':definition', public: true, withdrawn: false,
    revisions: [{ rev: 1, text: 'Synthetic workshop wording.' }],
  })),
}));

const accountId = 'acc-synthetic-citations';
const kiln = 'synthetic-kiln:definition';
const cup = 'synthetic-cup:definition';
const secret = 'synthetic-citations-key';
const cases: SqliteD1[] = [];
afterEach(() => { while (cases.length) cases.pop()!.close(); });

const block = (blockId: string) => ({ type: 'paragraph', blockId, text: 'Synthetic words for ' + blockId + '.' });
const use = (block_index: number, claim_id: string) => ({ block_index, claim_id, rev_used: 1, use_kind: 'prose' });

async function setup() {
  const db = new SqliteD1();
  cases.push(db);
  seedIdentity(db, { userId: 'editor', accountId, role: 'owner' });
  const token = await signedToken(secret, { sub: 'editor', email: 'editor@test.dev', active_account_id: accountId, role: 'owner' });
  const call = async (path: string, method = 'GET', body?: object, isPublic = false) => {
    const headers = isPublic ? undefined : {
      Authorization: 'Bearer ' + token, 'X-Teajia-Account': accountId, 'Content-Type': 'application/json',
    };
    const reply = await worker.fetch(new Request('https://worker.test' + path, {
      method, headers, body: body && JSON.stringify(body),
    }), { DB: db, JWT_SECRET: secret } as any);
    return { status: reply.status, data: await reply.json() as any };
  };
  const slug = 'fixture-citation-edition';
  const created = await call('/api/admin/articles', 'POST', {
    title: 'Synthetic Edition A', slug, blocks: [block('kiln')],
  });
  expect(created.status).toBe(201);
  const edit = '/api/admin/articles/' + created.data.id;
  const citations = edit + '/wisdom-claim-uses';
  const read = () => call('/api/articles/' + slug, 'GET', undefined, true);
  const references = (page: string) => call('/api/wisdom/claim-uses/articles?page_id=' + page, 'GET', undefined, true);
  const replace = (digest: string, uses: ReturnType<typeof use>[]) => call(citations, 'PUT', { review_digest: digest, uses });
  const publish = (digest: string) => call(edit + '/publish', 'POST', { review_digest: digest });

  const seed = await replace(created.data.review_digest, [use(0, kiln)]);
  expect(seed.status).toBe(200);
  expect((await publish(created.data.review_digest)).status).toBe(409);
  const approved = await publish(seed.data.review_digest);
  expect(approved.status).toBe(200);
  return { call, edit, citations, slug, read, references, replace, publish, original: approved.data };
}

it('keeps the approved Wisdom links on A as private B moves, replaces and adds citations', async () => {
  const { call, edit, citations, slug, read, references, replace, publish, original } = await setup();
  const revised = await call(edit, 'PUT', {
    title: 'Synthetic Edition B', review_digest: original.review_digest, blocks: [block('cup'), block('kiln')],
  });
  expect(revised.status).toBe(200);
  expect(revised.data.wisdom_claim_uses).toMatchObject([use(1, kiln)]);
  const before = revised.data.review_digest;

  const contenders = await Promise.all([
    replace(before, [use(0, cup), use(1, kiln)]),
    replace(before, [use(0, cup)]),
  ]);
  expect(contenders.map(reply => reply.status).sort()).toEqual([200, 409]);
  const accepted = contenders.find(reply => reply.status === 200)!.data;
  expect(accepted.review_digest).not.toBe(before);
  expect((await call(citations)).data.uses).toEqual(accepted.uses);

  const a = await read();
  expect(a.data.title).toBe('Synthetic Edition A');
  expect(a.data.wisdom_claim_uses).toMatchObject([use(0, kiln)]);
  expect((await references('synthetic-kiln')).data.articles).toMatchObject([{ slug }]);
  expect((await references('synthetic-cup')).data.articles).toEqual([]);
  const workingIndex = await call('/api/admin/wisdom-claim-uses?page_id=synthetic-cup');
  expect(workingIndex.data.articles).toMatchObject([{ slug }]);
  expect((await publish(before)).status).toBe(409);
  expect((await read()).data.wisdom_claim_uses).toEqual(a.data.wisdom_claim_uses);

  const b = await publish(accepted.review_digest);
  expect(b.status).toBe(200);
  expect((await read()).data).toMatchObject({
    title: 'Synthetic Edition B', wisdom_claim_uses: accepted.uses,
  });
  expect((await references('synthetic-cup')).data.articles).toMatchObject([{ slug }]);
});

it('withdraws public links and keeps the reviewed working citations available offline', async () => {
  const { call, edit, citations, slug, read, references, replace, original } = await setup();
  const pending = await replace(original.review_digest, [use(0, cup)]);
  expect(pending.status).toBe(200);
  const unpublish = (digest: string) => call(edit + '/unpublish', 'POST', { review_digest: digest });
  expect((await unpublish(original.review_digest)).status).toBe(409);
  expect((await references('synthetic-kiln')).data.articles).toMatchObject([{ slug }]);
  const withdrawn = await unpublish(pending.data.review_digest);
  expect(withdrawn.status).toBe(200);
  expect(withdrawn.data).toMatchObject({ status: 'draft', has_pending_revision: false, wisdom_claim_uses: [use(0, cup)] });
  expect((await read()).status).toBe(404);
  expect((await references('synthetic-kiln')).data.articles).toEqual([]);
  expect((await references('synthetic-cup')).data.articles).toEqual([]);
  expect((await call(citations)).data.uses).toMatchObject([use(0, cup)]);
});

it('serializes two citation writes to a first draft and keeps the winning use with its passage', async () => {
  const { call } = await setup();
  const draft = await call('/api/admin/articles', 'POST', {
    title: 'Synthetic Unpublished Draft', slug: 'fixture-never-published', blocks: [block('kiln'), block('cup')],
  });
  expect(draft.status).toBe(201);
  const edit = '/api/admin/articles/' + draft.data.id;
  const citations = edit + '/wisdom-claim-uses';
  const replace = (proposal: ReturnType<typeof use>) => call(citations, 'PUT', {
    uses: [proposal], review_digest: draft.data.review_digest,
  });
  const first = await Promise.all([replace(use(0, kiln)), replace(use(0, cup))]);
  expect(first.map(reply => reply.status).sort()).toEqual([200, 409]);
  const chosen = first.find(reply => reply.status === 200)!.data;
  expect(chosen.review_digest).not.toBe(draft.data.review_digest);
  expect((await call(edit + '/publish', 'POST', { review_digest: draft.data.review_digest })).status).toBe(409);

  const moved = await call(edit, 'PUT', {
    blocks: [block('cup'), block('kiln')], review_digest: chosen.review_digest,
  });
  expect(moved.status).toBe(200);
  const afterMove = (await call(citations)).data;
  expect(afterMove.review_digest).toBe(moved.data.review_digest);
  expect(afterMove.uses).toMatchObject([{ ...chosen.uses[0], block_index: 1 }]);
  const published = await call(edit + '/publish', 'POST', { review_digest: afterMove.review_digest });
  expect(published.status).toBe(200);
  expect(published.data.wisdom_claim_uses).toEqual(afterMove.uses);
});

it('retains a citation across the first edit of an older id-less passage without adopting replacements', async () => {
  const { call } = await setup();
  const oldWords = 'An older fictional line.';
  const created = await call('/api/admin/articles', 'POST', {
    title: 'Older synthetic fixture', slug: 'older-claim-fixture', blocks: [null,
      { type: 'paragraph', text: oldWords }, block('legacy-block-1')],
  });
  expect(created.status).toBe(201);
  const edit = '/api/admin/articles/' + created.data.id;
  const seed = await call(edit + '/wisdom-claim-uses', 'PUT', {
    review_digest: created.data.review_digest, uses: [use(1, kiln)],
  });
  expect(seed.status).toBe(200);
  const published = await call(edit + '/publish', 'POST', { review_digest: seed.data.review_digest });
  expect(published.status).toBe(200);
  const reopenBlocks = (published.data.blocks as Array<ArticleBlock | null>)
    .filter((saved): saved is ArticleBlock => typeof saved?.type === 'string');
  const [cited, other] = withBlockIds(reopenBlocks, true);
  expect([blockIdOf(cited), blockIdOf(other)]).toEqual(['legacy-block-1-2', 'legacy-block-1']);
  const revised = await call(edit, 'PUT', {
    review_digest: published.data.review_digest,
    blocks: [other, { ...cited, text: 'Edited while retaining the original cited passage.' }],
  });
  expect(revised.status).toBe(200);
  expect(revised.data.wisdom_claim_uses).toMatchObject([use(1, kiln)]);
  const removed = await call(edit, 'PUT', {
    review_digest: revised.data.review_digest, blocks: [block('legacy-block-1'), block('unrelated-new-id')],
  });
  expect(removed.status).toBe(200);
  expect(removed.data.wisdom_claim_uses).toEqual([]);
});
