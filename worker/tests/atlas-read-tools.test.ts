import { describe, expect, it } from 'vitest';
import { atlasReadTools } from '../src/mcpTools/atlasRead';
import { encodePostings } from '../../src/atlas/searchText';

// The Tea Atlas for agents (Adrian, 2026-12-15): search and read, behind the
// reader's own door, so a key without the Tea Atlas sees nothing at all.
const auth = (userId: string) => ({ accountId: 'a', userId, userEmail: 'x@test.dev', tokenId: 't', creatorTier: 'account_owner' } as any);

function db(owner: string) {
  return {
    prepare: (sql: string) => ({
      bind: (id: string) => ({
        first: async () => (sql.includes('FROM users') ? { platform_role: id === owner ? 'platform_owner' : 'member' } : null),
        all: async () => ({ results: [] }),
      }),
    }),
  } as any;
}

function bucket(files: Record<string, unknown>) {
  return { get: async (key: string) => (key in files ? { json: async () => files[key] } : null) } as any;
}

const files = {
  'index/v1/search/catalog.json': { fields: [], rows: [
    ['gth-1', 'The Nanyang Trade', 'Wu De', 'i1', 'Issue 1', ['liu-bao'], '4-9'],
    ['gth-2', 'Water and Fire', 'Shen Su', 'i2', 'Issue 2', [], '10-12'],
  ] },
  'index/v1/search/text/mi.json': { miners: encodePostings([0, 1]) },
  'articles/gth-1.json': { id: 'gth-1', source: 'gth', issue: 'i1', title: 'The Nanyang Trade', author: 'Wu De', pages: '4-9', order: 1, topics: ['liu-bao'], words: 9, cover: null,
    blocks: [{ t: 'h', v: 'Mines' }, { t: 'p', v: 'Miners drank it.' }, { t: 'img', src: 'i1/a.jpg' }, { t: 'page', n: 5 }] },
};

const env = (owner = 'owner') => ({ DB: db(owner), ATLAS_BUCKET: bucket(files) } as any);

describe('atlas_search and atlas_read', () => {
  it('finds articles by title and by the words in their text', async () => {
    const byTitle = await atlasReadTools.handlers.atlas_search(env(), auth('owner'), { query: 'nanyang' }) as any;
    expect(byTitle.by_title_author_or_topic.map((r: any) => r.id)).toEqual(['gth-1']);
    const byText = await atlasReadTools.handlers.atlas_search(env(), auth('owner'), { query: 'miners' }) as any;
    expect(byText.in_the_text.map((r: any) => r.id)).toEqual(['gth-1', 'gth-2']);
  });

  it('reads an article as text, without its pictures, with the credit', async () => {
    const read = await atlasReadTools.handlers.atlas_read(env(), auth('owner'), { id: 'gth-1' }) as any;
    expect(read.text).toBe('## Mines\n\nMiners drank it.\n\n[page 5]');
    expect(read.text).not.toContain('a.jpg');
    expect(read.credit).toContain('Global Tea Hut');
  });

  it('answers Not found to anyone without the Tea Atlas, before touching the library', async () => {
    let touched = false;
    const shut = { DB: db('owner'), ATLAS_BUCKET: { get: async () => { touched = true; return null; } } } as any;
    expect(await atlasReadTools.handlers.atlas_search(shut, auth('stranger'), { query: 'liu bao' })).toEqual({ error: 'Not found' });
    expect(await atlasReadTools.handlers.atlas_read(shut, auth('stranger'), { id: 'gth-1' })).toEqual({ error: 'Not found' });
    expect(touched).toBe(false);
  });
});
