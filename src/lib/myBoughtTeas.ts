import { useQuery } from '@tanstack/react-query';
import { API_URL, authedFetch } from './api';
import { REVOCABLE_QUERY } from './revocableQuery';
import { useAppStore } from './store';
import { linkTeaInventoryItem } from '../components/shop/linkTeaItem';
import type { PayLinkTeaLine } from '../components/profile/types';
import type { InventoryItem } from '../types';
import { buildPublicProductHref } from './publicProductNavigation';
import { serverStampDate } from './serverStamp';

/**
 * The teas a signed-in person has bought, for the shop to say so on each one
 * (Adrian, 2026-11-27: the store itself, "it would just say how much she
 * bought"). Read from GET /api/me/bought-teas (worker/src/myBoughtTeas.ts).
 */
export interface BoughtTea {
  product_id: string;
  account_id: string;
  shop_slug?: string | null;
  quantity: number;
  unit: 'g' | 'piece';
  /** How much was on the newest invoice that carried it. */
  last_quantity: number;
  last_bought_at: string | null;
  invoice_numbers: string[];
  tea: Omit<PayLinkTeaLine, 'quantity' | 'unit' | 'line_total_usd'>;
}

export function useMyBoughtTeas(enabled = true) {
  const userId = useAppStore(s => s.activeUserId);
  const accountId = useAppStore(s => s.activeAccountId);
  const query = useQuery({
    queryKey: ['me', 'bought-teas', userId, accountId],
    enabled: enabled && Boolean(userId),
    ...REVOCABLE_QUERY,
    retry: false,
    queryFn: async ({ signal }): Promise<BoughtTea[]> => {
      if (!userId) return [];
      const data = await authedFetch(`${API_URL}/api/me/bought-teas`, {
        expectedAuth: { userId, accountId }, cache: 'no-store', signal,
      });
      return Array.isArray(data?.teas) ? data.teas : [];
    },
  });
  const teas = enabled && userId && !query.isError ? query.data ?? [] : [];
  return { teas, byId: new Map(teas.map(tea => [tea.product_id, tea])), isLoading: query.isLoading };
}

export function boughtTeaHref(tea: BoughtTea): string | null {
  return tea.shop_slug ? buildPublicProductHref({ id: tea.product_id }, tea.shop_slug) : null;
}

/** "You bought 150g", the one line a bought tea's row carries. */
export function boughtAmount(tea: Pick<BoughtTea, 'quantity' | 'unit'>): string {
  const amount = tea.unit === 'g' ? `${tea.quantity}g` : `${tea.quantity} ${tea.quantity === 1 ? 'piece' : 'pieces'}`;
  return `You bought ${amount}`;
}

/** The line on top of a bought tea's own page: how much, when, on which invoice. */
export function boughtTopLine(tea: BoughtTea): string {
  const date = serverStampDate(tea.last_bought_at)?.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) ?? null;
  return [boughtAmount(tea), date, tea.invoice_numbers.join(', ') || null].filter(Boolean).join(' · ');
}

/** A tea she bought that the shop does not list, drawn as the shop draws its own. */
export function boughtTeaItem(tea: BoughtTea): InventoryItem {
  const line = tea.tea;
  return linkTeaInventoryItem({
    ...line, productId: line.product_id,
    originRegion: line.origin_region, originCountry: line.origin_country,
    chineseName: line.chinese_name, year: line.year, image: line.image_url, soldOut: true,
  });
}
