/**
 * The Tea Atlas for agents: search and read, nothing else (Adrian, 2026-12-15,
 * on the overnight Wisdom research: "Global Tea Hut stuff and different books
 * are on my private website... Check there first").
 *
 * The door is the reader's own: `canReadTeaAtlas` on the person the key
 * belongs to, so a key of anyone without the Tea Atlas answers exactly as if
 * the tools did not exist. The search uses the reader's tokenizer
 * (src/atlas/searchText.ts) over the same index files, so an agent finds what
 * the reader finds. Text only: pictures stay behind the reader.
 *
 * The archive is licensed and private. What an agent reads here is for
 * research: a Wisdom page says it in its own words and credits the source
 * (docs/TEA_ATLAS.md), never copies it.
 */
import type { ToolEnv, ToolModule, ToolAuth } from './registry';
import { canReadTeaAtlas } from '../atlas';
import { decodePostings, shardFor, tokenize } from '../../../src/atlas/searchText';
import type { AtlasArticle, AtlasCatalog } from '../../../src/atlas/types';

const NOT_FOUND = { error: 'Not found' };
const MAX_RESULTS = 25;
const MAX_CHARS = 60_000;

async function readJson<T>(env: ToolEnv, key: string): Promise<T | null> {
  const obj = await env.ATLAS_BUCKET?.get(key);
  if (!obj) return null;
  try { return await obj.json<T>(); } catch { return null; }
}

async function mayRead(env: ToolEnv, auth: ToolAuth): Promise<boolean> {
  return Boolean(env.ATLAS_BUCKET) && canReadTeaAtlas({ DB: env.DB, ATLAS_BUCKET: env.ATLAS_BUCKET }, auth.userId);
}

const fold = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Every query word must be in the text; the last may be a prefix, as in the reader. */
export async function atlasSearch(env: ToolEnv, auth: ToolAuth, args: { query?: unknown }) {
  if (!(await mayRead(env, auth))) return NOT_FOUND;
  const query = String(args?.query ?? '').trim();
  if (!query) return { error: 'Give a query.' };
  const catalog = await readJson<AtlasCatalog>(env, 'index/v1/search/catalog.json');
  if (!catalog) return NOT_FOUND;

  const words = fold(query).split(/\s+/).filter(Boolean);
  const named = new Set<number>();
  catalog.rows.forEach((row, i) => {
    const hay = fold(`${row[1]} ${row[2] ?? ''} ${row[5].join(' ')}`);
    if (words.every(word => hay.includes(word))) named.add(i);
  });

  const terms = [...new Set(tokenize(query))];
  let inText = null as Set<number> | null;
  const shards = new Map<string, Record<string, number[]> | null>();
  for (const [index, term] of terms.entries()) {
    const name = shardFor(term);
    if (!shards.has(name)) shards.set(name, await readJson<Record<string, number[]>>(env, `index/v1/search/text/${name}.json`));
    const shard = shards.get(name) ?? {};
    const hits = new Set<number>();
    const add = (gaps: number[]) => decodePostings(gaps).forEach(n => hits.add(n));
    if (shard[term]) add(shard[term]);
    if (index === terms.length - 1) {
      let taken = 0;
      for (const key of Object.keys(shard)) {
        if (key !== term && key.startsWith(term)) { add(shard[key]); if (++taken >= 40) break; }
      }
    }
    const before: Set<number> | null = inText;
    inText = before === null ? hits : new Set([...before].filter(n => hits.has(n)));
  }

  const row = (i: number) => {
    const [id, title, author, , issueLabel, topics, pages] = catalog.rows[i];
    return { id, title, author: author || null, issue: issueLabel, pages, topics };
  };
  const byTitle = [...named].sort((a, b) => a - b);
  const found: Set<number> = inText ?? new Set<number>();
  const byText = [...found].filter(i => !named.has(i) && catalog.rows[i]).sort((a, b) => a - b);
  return {
    query,
    found: byTitle.length + byText.length,
    by_title_author_or_topic: byTitle.slice(0, MAX_RESULTS).map(row),
    in_the_text: byText.slice(0, MAX_RESULTS).map(row),
    next: 'Read one with atlas_read and its id. Say what it teaches in your own words and credit the source; never copy it onto a page.',
  };
}

/** One article's words, headings and asides in order, without its pictures. */
export async function atlasRead(env: ToolEnv, auth: ToolAuth, args: { id?: unknown }) {
  if (!(await mayRead(env, auth))) return NOT_FOUND;
  const id = String(args?.id ?? '').trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,160}$/.test(id)) return NOT_FOUND;
  const article = await readJson<AtlasArticle>(env, `articles/${id}.json`);
  if (!article) return NOT_FOUND;
  let text = '';
  for (const block of article.blocks) {
    if (block.t === 'p') text += `${block.v}\n\n`;
    else if (block.t === 'h') text += `## ${block.v}\n\n`;
    else if (block.t === 'aside') text += `> ${block.v}\n\n`;
    else if (block.t === 'page') text += `[page ${block.n}]\n\n`;
  }
  const cut = text.length > MAX_CHARS;
  return {
    id: article.id, title: article.title, author: article.author || null, source: article.source,
    issue: article.issue, pages: article.pages, topics: article.topics, words: article.words,
    credit: 'Global Tea Hut, globalteahut.org',
    text: cut ? `${text.slice(0, MAX_CHARS)}\n[cut at ${MAX_CHARS} characters]` : text.trim(),
  };
}

/**
 * Left off the public /mcp page on purpose: for anyone without the Tea Atlas
 * the library does not exist (docs/TEA_ATLAS.md), so no public page names it.
 */
export const ATLAS_TOOL_NAMES = ['atlas_search', 'atlas_read'] as const;

const ownerOnly = { readOnlyHint: true, openWorldHint: false };

export const atlasReadTools: ToolModule = {
  area: 'Tea Atlas (private library), read only',
  defs: [
    {
      name: 'atlas_search',
      scope: 'inventory:read',
      description: 'Search the private Tea Atlas library (Global Tea Hut and other sources Adrian added) by words: titles, authors, topics, then the full text. Only for a key whose person may read the Tea Atlas; anyone else gets Not found. Use for research before writing a Wisdom page; never copy text onto the site.',
      inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'Words to find, e.g. "liu bao", "dancong", "普洱".' } }, required: ['query'], additionalProperties: false },
      annotations: ownerOnly,
    },
    {
      name: 'atlas_read',
      scope: 'inventory:read',
      description: 'Read one Tea Atlas article by id (from atlas_search): its text, headings and page marks, without pictures, with the credit line. Research only: say it in our own words and credit the source.',
      inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'], additionalProperties: false },
      annotations: ownerOnly,
    },
  ],
  handlers: { atlas_search: atlasSearch, atlas_read: atlasRead },
};
