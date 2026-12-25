// The JSON answer for anything about one person: no browser or edge may keep it.

/** JSON that is never stored by a browser or an edge. */
export function privateJson(value: unknown, status = 200): Response {
  return Response.json(value, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

/** The same, for a page reached by a secret link: the address is never passed on to the next site. */
export function privateLinkJson(value: unknown, status = 200): Response {
  return Response.json(value, { status, headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' } });
}
