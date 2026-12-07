/**
 * PROTOTYPE, not for merge: directions for a two-tier phone bar, behind
 * ?nav=1..9 (no param = today's bar; 4, 5 and 6 blend 1 and 3; 7, 8 and 9 are 6's shape in 4's colouring). The choice is kept for the tab so it
 * survives moving between pages.
 */
export type NavProto = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export function navProto(): NavProto {
  if (typeof window === 'undefined') return 0;
  const asked = new URLSearchParams(window.location.search).get('nav');
  let value = asked;
  try {
    if (asked !== null) window.sessionStorage.setItem('nav-proto', asked);
    else value = window.sessionStorage.getItem('nav-proto');
  } catch { /* private mode: the address alone decides */ }
  const asNumber = Number(value);
  const n = (Number.isInteger(asNumber) && asNumber >= 1 && asNumber <= 9 ? asNumber : 0) as NavProto;
  if (n) document.documentElement.dataset.navProto = String(n);
  else delete document.documentElement.dataset.navProto;
  return n;
}
