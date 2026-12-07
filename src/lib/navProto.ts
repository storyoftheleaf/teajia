/**
 * PROTOTYPE, not for merge: three directions for a two-tier phone bar, behind
 * ?nav=1|2|3 (no param = today's bar). The choice is kept for the tab so it
 * survives moving between pages.
 */
export type NavProto = 0 | 1 | 2 | 3;

export function navProto(): NavProto {
  if (typeof window === 'undefined') return 0;
  const asked = new URLSearchParams(window.location.search).get('nav');
  let value = asked;
  try {
    if (asked !== null) window.sessionStorage.setItem('nav-proto', asked);
    else value = window.sessionStorage.getItem('nav-proto');
  } catch { /* private mode: the address alone decides */ }
  const n = value === '1' ? 1 : value === '2' ? 2 : value === '3' ? 3 : 0;
  if (n) document.documentElement.dataset.navProto = String(n);
  else delete document.documentElement.dataset.navProto;
  return n;
}
