/**
 * Which words the phone bar shows, read from the address and nothing else
 * (Adrian, 2026-12-02: the back end folds into Your Table). The back words
 * (adminBarTabs.ts, one set per role) show in the Manage rooms and on Your
 * Table itself for anyone who has a Manage room; the site's words show
 * everywhere else. Never a remembered mode: a shared link or a step back
 * always lands on the words its address implies.
 */
export function barShowsBack(pathname: string, hasManageRoom: boolean): boolean {
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return true;
  return hasManageRoom && (pathname === '/account' || pathname === '/account/');
}
