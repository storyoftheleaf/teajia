/**
 * The Tea Wisdom Base for agents, read from wisdomRecords.json, which
 * scripts/export-wisdom-dataset.mjs builds from data/tea-wisdom-source. The
 * records ship inside the worker and are never served as a file: the research
 * is Teajia's own and is read on its pages, not taken as data (Adrian,
 * 2026-12-30).
 *
 * - `search_wisdom` finds an entry by name and answers with its page. mcp.ts
 *   also offers it on the public connector, where shoppers' assistants ask.
 * - `get_wisdom_entry` (the platform owner only) reads one record in full.
 *   Anyone else, signed up or not, could copy the base by walking every id.
 * - `wisdom_records_for_tea` (owner) says which of a Stock tea's place,
 *   cultivar and producer already have a Wisdom record and which do not, the
 *   first question before composing its entry. The full list of what an entry
 *   needs is still `node scripts/tea-wisdom-compose/needs.mjs`, which reads the
 *   drafts in the repository too.
 */
import type { ToolAuth, ToolDefinition, ToolEnv, ToolModule } from './registry';
import { isPlatformOwner } from '../platformOwner';
import records from '../wisdomRecords.json';

interface Holding { name: string; folder: string; page: boolean; records: Array<{ id: string }> }
const HOLDINGS = records as unknown as Holding[];
const holdingNamed = (name: string) => HOLDINGS.find(h => h.name === name);
const has = (holding: string, id: string) => Boolean(holdingNamed(holding)?.records.some(r => r.id === id));

function wisdomBase(env: { APP_URL?: string }): string {
  const raw = (env.APP_URL || 'https://www.teajia.com').replace(/\/+$/, '');
  return /^https:\/\//.test(raw) ? raw : 'https://www.teajia.com';
}

const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const linkFor = (base: string, h: Holding, id: string) => (h.page ? `${base}/wisdom/${h.folder}/${id}` : `${base}/wisdom`);

/**
 * The site path of a tea's own Wisdom page (a named tea), or null. Used where a
 * tea shows by name only, so a guest can still read about it.
 */
export async function namedTeaPath(names: readonly (string | null | undefined)[]): Promise<string | null> {
  const wanted = names.flatMap(name => {
    const id = slug(String(name ?? ''));
    return id ? [id, id.replace(/^(19|20)\d\d-/, '')] : [];
  });
  const hit = wanted.find(id => has('namedTeas', id));
  return hit ? `/wisdom/named/${hit}` : null;
}

export async function searchWisdom(env: { APP_URL?: string }, args: any) {
  const query = typeof args?.query === 'string' ? slug(args.query) : '';
  if (!query) return { error: 'query_required' };
  const limit = Math.min(Math.max(Number(args?.limit) || 10, 1), 30);
  const base = wisdomBase(env);
  const words = query.split('-').filter(Boolean);
  const hits: Array<{ holding: string; id: string; page: string; score: number }> = [];
  for (const h of HOLDINGS) {
    for (const { id } of h.records) {
      const exact = id === query ? 3 : id.startsWith(query) ? 2 : words.every(w => id.includes(w)) ? 1 : 0;
      if (exact) hits.push({ holding: h.name, id, page: linkFor(base, h, id), score: exact });
    }
  }
  hits.sort((a, b) => b.score - a.score || a.id.length - b.id.length);
  return {
    matches: hits.slice(0, limit).map(({ score: _s, ...m }) => m),
    note: 'Each match is a page on teajia.com. Link to the page when you use it.',
  };
}

async function getWisdomEntry(env: ToolEnv, auth: ToolAuth, args: any) {
  if (!await isPlatformOwner(env.DB, auth.userId)) return { error: 'platform_owner_only', message: 'Find the entry with search_wisdom and read it on its page.' };
  const holdingName = typeof args?.holding === 'string' ? args.holding.trim() : '';
  const id = typeof args?.id === 'string' ? args.id.trim() : '';
  if (!holdingName || !/^[a-z0-9-]{1,120}$/.test(id)) return { error: 'holding_and_id_required' };
  const h = holdingNamed(holdingName);
  const record = h?.records.find(r => r.id === id);
  if (!h || !record) return { error: 'not_found', message: 'No Wisdom record with that holding and id. Use search_wisdom.' };
  return { holding: h.name, id, page: linkFor(wisdomBase(env), h, id), record };
}

async function wisdomRecordsForTea(env: ToolEnv, auth: ToolAuth, args: any) {
  const productId = typeof args?.product_id === 'string' ? args.product_id.trim() : '';
  if (!productId) return { error: 'product_id_required' };
  const p = await env.DB.prepare(
    'SELECT id, product_name, given_name, type, origin_country, origin_region, cultivar, vendor FROM products WHERE id = ? AND account_id = ?',
  ).bind(productId, auth.accountId).first<Record<string, any>>();
  if (!p) return { error: 'not_found', message: 'No tea with that id in this shop.' };
  const base = wisdomBase(env);
  const check = (holdingName: string, value: unknown) => {
    const text = typeof value === 'string' ? value.trim() : '';
    if (!text) return { holding: holdingName, value: null, status: 'not_stated_on_the_tea' };
    const parts = text.split(/[,/(]/).map(s => slug(s)).filter(Boolean);
    const hit = parts.find(part => has(holdingName, part));
    return hit
      ? { holding: holdingName, value: text, status: 'in_wisdom_base', id: hit, page: linkFor(base, holdingNamed(holdingName)!, hit) }
      : { holding: holdingName, value: text, status: 'missing', suggested_id: parts[0] ?? null };
  };
  const checks = [
    check('regions', p.origin_region),
    check('regions', p.origin_country),
    check('cultivars', p.cultivar),
    check('producers', p.vendor),
  ];
  return {
    tea: { id: p.id, name: p.given_name || p.product_name, type: p.type },
    checks,
    missing: checks.filter(c => c.status === 'missing').map(c => `${c.holding}: ${c.value}`),
    note: 'Write what is missing in the Wisdom Base first (docs/TEA_WISDOM_BASE.md), then compose the entry with /tea-wisdom. The full list, drafts included, is node scripts/tea-wisdom-compose/needs.mjs.',
  };
}

const SEARCH_WISDOM = {
  name: 'search_wisdom',
  description: 'Search the Teajia Tea Wisdom Base (cultivars, growing regions, producers, marks, styles, named teas) by name. Returns the matching pages on teajia.com.',
  inputSchema: {
    type: 'object',
    properties: { query: { type: 'string', description: 'e.g. "da hong pao", "yiwu", "menghai".' }, limit: { type: 'number', default: 10 } },
    required: ['query'],
  },
} as const;

/** The only Wisdom tool strangers get: names and pages, never a record's contents. */
export const WISDOM_PUBLIC_DEFS = [SEARCH_WISDOM] as const;

const defs: ToolDefinition[] = [
  { ...SEARCH_WISDOM, scope: 'inventory:read', inputSchema: SEARCH_WISDOM.inputSchema as unknown as Record<string, unknown> },
  {
    name: 'get_wisdom_entry',
    scope: 'inventory:read',
    description: 'One Tea Wisdom record in full: what is known about a cultivar, region, producer, mark, style or named tea, with its page on teajia.com. For the platform owner only.',
    inputSchema: {
      type: 'object',
      properties: { holding: { type: 'string', description: 'From search_wisdom, e.g. cultivars or regions.' }, id: { type: 'string' } },
      required: ['holding', 'id'],
    },
  },
  {
    name: 'wisdom_records_for_tea',
    scope: 'inventory:read',
    description: 'For a Stock tea: whether its growing region, country, cultivar and producer already have a Tea Wisdom record, and which are missing. Check this before composing its Tea Wisdom entry.',
    inputSchema: { type: 'object', properties: { product_id: { type: 'string' } }, required: ['product_id'], additionalProperties: false },
  },
];

export const wisdomRecordTools: ToolModule = {
  area: 'wisdom-records',
  defs,
  handlers: {
    search_wisdom: (env, _auth, args) => searchWisdom(env, args),
    get_wisdom_entry: getWisdomEntry,
    wisdom_records_for_tea: wisdomRecordsForTea,
  },
};
