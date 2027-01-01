/**
 * Whether the person stands in the back: a Manage room, or Your Table itself
 * for anyone who has a Manage room. Read from the address and nothing else,
 * never a remembered mode. The phone bar's words are the site's everywhere
 * (Adrian, 2027-01-01: "Keep bottom static"; the work words it showed here
 * since 2026-12-02 are the brown row on Your Table now); this only lights the
 * person glyph and leaves the site's words unlit.
 */
export function standsInBack(pathname: string, hasManageRoom: boolean): boolean {
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return true;
  return hasManageRoom && (pathname === '/account' || pathname === '/account/');
}
