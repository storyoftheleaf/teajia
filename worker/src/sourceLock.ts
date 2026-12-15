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

/** A key that names where a tea came from: vendor*, supplier*, the Curate seller link. */
export function isSourceKey(key: string): boolean {
  const k = key.toLowerCase();
  return k.startsWith('vendor') || k.startsWith('supplier') || k === 'linked_customer_id';
}

/** Cheap first look: does this JSON text carry a source key at all? */
const SOURCE_KEY_IN_JSON = /"(?:vendor|supplier|linked_customer_id)[A-Za-z0-9_]*"\s*:/i;
export function jsonMentionsSource(text: string): boolean {
  return SOURCE_KEY_IN_JSON.test(text);
}

/** A copy of the value with every source key removed, at any depth. */
export function withoutSource<T>(value: T): T {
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
 * Lock a response: when it is JSON that names a source and the viewer may not
 * see sources, answer the same JSON without them. `mayViewSource` runs only
 * when there is something to hide, so ordinary answers pay one regex test.
 */
export async function lockSource(response: Response, mayViewSource: () => Promise<boolean>): Promise<Response> {
  const type = response.headers.get('Content-Type') || '';
  if (!type.includes('application/json') || response.status === 204 || response.status === 304) return response;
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
