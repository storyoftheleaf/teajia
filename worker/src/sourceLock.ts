/**
 * A tea's source is locked to the curator who owns it (Adrian, 2026-12-15:
 * "you never reveal the source ... Even if I share this with someone or
 * someone has access to the tea, it doesn't reveal the vendor. There's a
 * block, it's locked into me as the curator. The company that owned it keeps
 * it. And they hide it even if they onboard other stores.").
 *
 * This is the hard block at the edge of the worker: every JSON answer that
 * names a vendor or supplier is stripped of those keys unless the person
 * asking is an owner or curate manager of the shop asked about. A route that
 * forgets to leave the vendor out still cannot hand it over. Public lists
 * (PUBLIC_FIELDS, the public connector's columns, the Wisdom build) leave it
 * out as well; worker/tests/source-lock.test.ts holds every one of them.
 */

/**
 * A key that names where a tea came from: any key with vendor or supplier in
 * it (vendor_name, from_vendor_name, proposedVendorName, by_vendor,
 * current_vendor_id, lowStockSuppliers), the Curate seller link, and a tea's
 * `short_code` ("V1T2"), whose first half is the vendor's own number: with it
 * anyone can group the teas by who they came from. The words
 * are matched anywhere in the key, because a route that renames the column
 * (`from_vendor_name`, `current_vendor_id`) must not walk past the lock.
 */
export function isSourceKey(key: string): boolean {
  const k = key.toLowerCase();
  return k.includes('vendor') || k.includes('supplier') || k === 'linked_customer_id' || k === 'short_code';
}

// A sample's `source_name` and `source_contact` are not locked here: the
// sample routes show them to the sample's own recorded author, in whatever
// shop they sit (worker/tests/a-sample-keeps-its-supplier-private.test.ts).

/**
 * Cheap first look: does this JSON text carry a source key at all? The quotes
 * may be escaped any number of times: the connector puts each answer in a text
 * part as JSON inside a string, and rows keep JSON in text columns.
 */
const SOURCE_KEY_IN_JSON = /\\*"(?:[A-Za-z0-9_]*(?:vendor|supplier)[A-Za-z0-9_]*|linked_customer_id|short_code)\\*"\s*:/i;
export function jsonMentionsSource(text: string): boolean {
  return SOURCE_KEY_IN_JSON.test(text);
}

/**
 * JSON carried as text (the connector's text part, a `fields_json` column):
 * the same JSON without its source keys, keeping its indentation. Text that is
 * not JSON is returned as it came.
 */
function textWithoutSource(text: string): string {
  const trimmed = text.trimStart();
  if ((trimmed[0] !== '{' && trimmed[0] !== '[') || !jsonMentionsSource(text)) return text;
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return text; }
  const indent = /^[[{]\r?\n( +|\t)/.exec(trimmed)?.[1];
  return JSON.stringify(withoutSource(parsed), null, indent);
}

/** A copy of the value with every source key removed, at any depth, JSON kept as text included. */
export function withoutSource<T>(value: T): T {
  if (typeof value === 'string') return textWithoutSource(value) as unknown as T;
  if (Array.isArray(value)) return value.map(item => withoutSource(item)) as unknown as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
      if (isSourceKey(key)) continue;
      out[key] = withoutSource(inner);
    }
    return out as T;
  }
  return value;
}

/**
 * Pages made for the public, a shared link or another store. Nobody reads a
 * source there, whoever they are: the viewer check asks who they are in the
 * shop they name in their own header, and the owner of any other shop (or of
 * their own tea chest) would pass it while reading someone else's tea.
 */
const NEVER_SHOWN = [
  '/mcp/public', '/sitemap', '/api/public/', '/api/products/public', '/api/s/', '/api/shelf/',
  '/api/events', '/api/rsvp/', '/api/guest-invite/', '/api/t/', '/api/thanks/', '/api/pour/', '/api/people', '/api/articles',
  '/api/venues/public', '/api/network/', '/api/catalog', '/api/collections/inbound', '/api/collections/shop',
];
export function sourceNeverShown(path: string): boolean {
  return NEVER_SHOWN.some(prefix => path === prefix.replace(/\/$/, '') || path.startsWith(prefix));
}

/**
 * Lock a response: when it is JSON that names a source and the viewer may not
 * see sources, answer the same JSON without them. `mayViewSource` runs only
 * when there is something to hide, so ordinary answers pay one regex test.
 */
export async function lockSource(response: Response, mayViewSource: () => Promise<boolean>): Promise<Response> {
  const type = response.headers.get('Content-Type') || '';
  if (!/json/i.test(type) || response.status === 204 || response.status === 304) return response;
  const text = await response.clone().text();
  if (!jsonMentionsSource(text)) return response;
  if (await mayViewSource().catch(() => false)) return response;
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return response; }
  const headers = new Headers(response.headers);
  headers.delete('Content-Length');
  headers.delete('ETag');
  return new Response(JSON.stringify(withoutSource(parsed)), { status: response.status, statusText: response.statusText, headers });
}
