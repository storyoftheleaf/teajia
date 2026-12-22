import { siteUrl } from '../../../components/shared/CardShare';
import { productShareCard } from '../../../components/shop/productDetailFields';
import { buildPublicProductHref, DEFAULT_PUBLIC_STORE_SLUG } from '../../../lib/publicProductNavigation';
import { useAppStore } from '../../../lib/store';
import { productToInventoryItem } from '../../utils';
import { useToast } from '../Toast';
import type { Product } from '../../types';

/** Said wherever a tea has no public page to link to. */
export const NO_TEA_LINK = 'Not in the shop yet, so it has no link to send';

/** A tea's own shop page as something to send: its address and its picture card.
 *  Null while the tea is not in the shop, when that page would not open. */
export function teaShareTarget(tea: Product) {
  if (!tea.isPublic || !tea.shownInShop) return null;
  const item = productToInventoryItem(tea);
  // Another seller's tea opens in their own shop; Teajia's is the one an address means without saying.
  const { activeAccountId, activeAccount, memberships } = useAppStore.getState();
  const shop = activeAccount?.slug ?? memberships.find(row => row.account_id === activeAccountId)?.slug;
  return { card: productShareCard(item), url: siteUrl(buildPublicProductHref(item, shop === DEFAULT_PUBLIC_STORE_SLUG ? null : shop)) };
}

/** Copy link on a tea's right-click menu (Adrian, 2026-12-22). */
export function useCopyTeaLink() {
  const { showToast } = useToast();
  return async (tea: Product) => {
    const url = teaShareTarget(tea)?.url;
    if (!url) { showToast(NO_TEA_LINK, 'info'); return; }
    try { await navigator.clipboard.writeText(url); showToast('Link copied', 'success'); }
    catch { showToast(`Could not copy. The link is ${url}`, 'error', { duration: 15000 }); }
  };
}
