// A tag of the shop (Liu Bao, Dancong, Dark) has its own address, /liu-bao, that
// opens the shop on just those teas and is what gets shared (Adrian, 2027-01-02:
// "We should have tags, and I can share any"). The tags are the Wisdom Base's tea
// families and styles; which teas carry one is teaTags (shared/teaStyle.ts).
// This half holds only the addresses, so every page can ask for it cheaply.
import { SHOP_TAG_IDS } from './shopTagIds';

const TAGS = new Set(SHOP_TAG_IDS);

/** The family a recorded type sits in, by the type's own words. */
export const FAMILY: Record<string, string> = {
  oolong: 'oolong', dark: 'dark', red: 'red', black: 'red', white: 'white', green: 'green', yellow: 'yellow',
  sheng: 'puer', shou: 'puer', puer: 'puer',
};

export function words(value: string): string {
  return ` ${value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;
}

/** The tag an address opens, or null. Capitals are read as small letters. */
export function shopTagAt(pathname: string): string | null {
  const word = /^\/([^/]+)\/?$/.exec(pathname)?.[1].toLowerCase();
  return word && TAGS.has(word) ? word : null;
}

/** The tag a recorded type is by itself: "Shou Puer" is shou, "Dark" is dark. */
export function shopTagOfType(type: string): string | null {
  const said = words(type).trim().split(' ');
  return said.find(word => word === 'sheng' || word === 'shou') ?? said.map(word => FAMILY[word]).find(Boolean) ?? null;
}

/** The shop and everything in it: its front, a tag, a tea's own page. */
export const isShopPath = (pathname: string): boolean =>
  pathname === '/shop' || pathname.startsWith('/shop/') || shopTagAt(pathname) !== null;

/** What an address says about one visit, and not about the page: how someone got here, and in the shop the owner's own view. */
const OF_THE_VISIT = /^(utm_.+|fbclid|gclid)$/i;
const OF_THE_OWNER = /^(view|visibility|draft)$/;

/**
 * The address a page is shared by, from the root. A phone's own Share sends the
 * page's canonical link, so a shelf narrowed in the shop keeps what narrows it;
 * it used to say /shop for every one of them, and the friend got the whole shop.
 * `store` is another Teajia shop picked in the shop's own menu, which the address
 * bar does not say.
 */
export function pageAddress(pathname: string, search = '', store?: string | null): string {
  const here = shopTagAt(pathname);
  const path = here ? `/${here}` : pathname.replace(/\/+$/, '') || '/';
  const kept = new URLSearchParams(search);
  for (const key of [...kept.keys()]) if (OF_THE_VISIT.test(key) || (OF_THE_OWNER.test(key) && isShopPath(path))) kept.delete(key);
  if (store && isShopPath(path) && !kept.has('store')) kept.set('store', store);
  const type = kept.get('type');
  if (path === '/shop' && type && !type.includes(',') && [...kept.keys()].length === 1) {
    const tag = shopTagOfType(type);
    if (tag) return `/${tag}`;
  }
  const rest = kept.toString();
  return rest ? `${path}?${rest}` : path;
}
