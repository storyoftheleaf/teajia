import { useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getTokenClaims } from '../../lib/api';
import { useAppStore } from '../../lib/store';
import { Customer } from '../types';
import { shopFreightDefaultFrom, type ShopFreightDefault } from '../../lib/shippingRate';
import { rateToUsd } from '../../lib/currency';
import { useLogisticsServices } from '../../components/shared/useLogisticsServices';
import { freightFor, serviceRatesFromRows, type ServiceRow } from '../../lib/freightSource';
import { mapAdminProduct } from '../productAdapter';
import { createProductReconciler } from '../productQueries';
import { paintShelfSnapshot, shelfSnapshotKey, writeShelfSnapshot } from '../shelfSnapshot';
import { registerShelfReconciler } from '../../lib/refreshCommerce';
import { useAccountQueryScope, useRates } from './useRates';

export { useRates };
export { normalizeAdminProductTastingSource } from '../productAdapter';

// Fetch Products
export const useProducts = (options?: { enabled?: boolean }) => {
  const { accountScope, userScope } = useAccountQueryScope();
  const client = useQueryClient();
  const queryOptions = {
    queryKey: ['products', accountScope, userScope],
    staleTime: 1000 * 60 * 5,
    refetchOnWindowFocus: false,
    queryFn: async () => (await api.products.list() || []).map(mapAdminProduct),
  };
  const enabled = options?.enabled ?? true;
  const query = useQuery({ ...queryOptions, enabled });
  const scopeIsCurrent = useMemo(() => () => (useAppStore.getState().activeAccountId ?? 'no-account') === accountScope
    && (getTokenClaims()?.sub ?? 'anonymous') === userScope, [accountScope, userScope]);
  const reconciler = useMemo(() => createProductReconciler(
    client, ['products', accountScope, userScope],
    async id => mapAdminProduct(await api.products.get(id)),
    scopeIsCurrent,
  ), [client, accountScope, userScope, scopeIsCurrent]);
  // Stock paints this browser's last list while the full read runs (src/admin/shelfSnapshot.ts).
  const snapshotKey = userScope === 'anonymous' ? null : shelfSnapshotKey(accountScope, userScope);
  useEffect(() => {
    if (enabled && snapshotKey) void paintShelfSnapshot(client, ['products', accountScope, userScope], snapshotKey, scopeIsCurrent);
  }, [enabled, snapshotKey, client, accountScope, userScope, scopeIsCurrent]);
  useEffect(() => {
    if (snapshotKey && query.isSuccess && query.data && !query.isPlaceholderData && scopeIsCurrent()) writeShelfSnapshot(snapshotKey, query.data, query.dataUpdatedAt);
  }, [snapshotKey, query.isSuccess, query.data, query.dataUpdatedAt, query.isPlaceholderData, scopeIsCurrent]);
  // A write that names its teas refreshes just those rows of this shelf.
  useEffect(() => registerShelfReconciler(['products', accountScope, userScope], reconciler.refresh), [reconciler, accountScope, userScope]);
  return { ...query,
    ensureProducts: () => client.fetchQuery(queryOptions),
    refreshProducts: reconciler.refresh,
    removeProduct: reconciler.remove,
  };
};

/**
 * The shop's exchange rates. One table, one refresh, one number.
 *
 * `/api/rates` serves the `exchange_rates` rows in D1, which the worker
 * refreshes daily from a single feed and which every price it computes goes
 * through: the cost basis, the freight rate, the x3. The browser converts an
 * already-computed USD figure for display, so it has to read the same rate the
 * shelf was priced at. That is the one read; there is no second feed in front
 * of it and no invented table behind it.
 *
 * What is behind it is the last successful read of this same table, kept in the
 * browser. Adrian's rule: if the rates cannot be read today, yesterday's rate is
 * better than the whole system going down. So a failed request changes nothing
 * on screen, and a cold boot renders immediately from what the shop last said
 * rather than waiting on the network.
 *
 * The difference from what this used to do matters. It used to fall back to
 * hardcoded 2024 figures, which is not yesterday's rate, it is a guess wearing
 * the same clothes: IDR sat at 16210 against a market of 17.5k and nothing
 * distinguished it from a live number. A cached rate is a real rate that was
 * true recently and carries the date it was read. Only a browser that has never
 * once reached the API has nothing, and then the shop quotes its own USD.
 *
 * The key and the staleTime are a contract with the twelve components that read
 * this through `useShopPrice`. See the note in src/components/shop/shopPrice.ts
 * before changing either.
 */

/**
 * The shop's freight rate, resolved to USD against live rates.
 *
 * Every admin surface that shows or edits a per-tea shipping rate needs this,
 * because a tea with nothing entered is charged the shop rate and must display
 * it rather than a blank. It is one row and it changes rarely, so it is cached
 * for the session and refetched on the same terms as the rates it converts
 * through.
 *
 * `initialData` is the fallback rather than undefined, so no surface ever
 * renders a dash where a live charge belongs. That reads as free freight, which
 * is the exact misreading this whole area exists to prevent.
 */
export const useShopFreightDefault = (): ShopFreightDefault => {
  const { accountScope, userScope } = useAccountQueryScope();
  const activeAccountId = useAppStore((state) => state.activeAccountId);
  const { data: rates } = useRates();
  // Canonicalised, so a shop quoting its freight in 'CNY' resolves to the
  // 'Yuan' rate directly instead of falling through to the fallback currency's.
  const lookup = (currency: string) => rateToUsd(rates, currency);

  const { data: account } = useQuery({
    queryKey: ['shop-freight-default', accountScope, userScope],
    enabled: Boolean(activeAccountId),
    staleTime: 1000 * 60 * 30,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      if (!activeAccountId) return null;
      try {
        return await api.accounts.get(activeAccountId);
      } catch {
        // A shop that cannot read its own settings still charges freight.
        return null;
      }
    },
  });

  return { ...shopFreightDefaultFrom(account, lookup), defaultServiceId: (account as { default_freight_service_id?: string | null } | null)?.default_freight_service_id ?? null };
};

/**
 * The freight a new tea will be priced with, USD a kilo, before it has a Stock
 * record: the shop's default service when one is named (Adrian, 2026-12-15:
 * the boat unless he quotes air), else the shop rate. The same rule the shelf
 * prices by (src/lib/freightSource.ts), so Curate's preview at the stand and
 * the shop's price agree.
 */
export const useNewTeaFreight = (form?: string | null): ShopFreightDefault => {
  const shop = useShopFreightDefault();
  const { data: rates } = useRates();
  const { data } = useLogisticsServices();
  if (!shop.defaultServiceId || !data) return shop;
  const services = serviceRatesFromRows((data.services ?? []) as ServiceRow[], currency => rateToUsd(rates, currency));
  const answer = freightFor({ form }, { shopPerKgUsd: shop.perKgUsd, services, shipments: {}, defaultServiceId: shop.defaultServiceId });
  return answer.source === 'service' ? { ...shop, perKgUsd: answer.perKgUsd } : shop;
};

/**
 * The freight a tea takes when it has no rate of its own, USD a kilo: what the
 * server priced it at (its logistics service's shipments or quote, else the
 * shop rate), or the shop rate before the server has said.
 */
export const teaFallbackFreightUsd = (product: { freightFallbackPerKgUsd?: number | null }, shopPerKgUsd: number | null): number | null =>
  product.freightFallbackPerKgUsd !== undefined ? product.freightFallbackPerKgUsd : shopPerKgUsd;

export const customersQueryOptions = (accountScope: string, userScope: string) => ({
    queryKey: ['customers', accountScope, userScope],
    staleTime: 1000 * 60 * 5,   // 5 min, same as products
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const data = await api.customers.list();
      return (data || []).map((c: any) => ({
        id: c.id,
        name: c.name,
        company: c.company || undefined,
        email: c.email || undefined,
        phone: c.phone || undefined,
        whatsapp: c.whatsapp || undefined,
        address: c.address || undefined,
        city: c.city || undefined,
        country: c.country || undefined,
        preferredCurrency: c.preferred_currency || 'USD',
        tags: typeof c.tags === 'string' ? JSON.parse(c.tags || '[]') : (c.tags || []),
        contacts: typeof c.contacts === 'string' ? JSON.parse(c.contacts || '[]') : (c.contacts || []),
        contact_tags: Array.isArray(c.contact_tags) ? c.contact_tags : [],
        notes: c.notes || undefined,
        source: c.source || undefined,
        // Vendor photos: the faces in the vendor gallery and pickers.
        face_photo: c.face_photo || undefined,
        // Short code shown by the vendor's name: V1, or one typed on the vendor page.
        vendorCode: c.vendor_code || c.vendor_short_code || undefined,
        vendorShortCode: c.vendor_short_code || undefined,
        chinese_name: c.chinese_name || undefined,
        face_photo_original: c.face_photo_original || undefined,
        storefront_photo: c.storefront_photo || undefined,
        business_card_photo: c.business_card_photo || undefined,
        type: c.type || 'customer',
        userId: c.user_id || undefined,
        userLinkedAt: c.user_linked_at || undefined,
        createdAt: c.created_at,
        updatedAt: c.updated_at,
        orderCount: Number(c.order_count) || 0,
        totalSpentUSD: Number(c.total_spent_usd) || 0,
        lastOrderDate: c.last_order_date || undefined,
        eventCount: Number(c.event_count) || 0,
        relationshipKinds: Array.isArray(c.relationship_kinds) ? c.relationship_kinds : [],
      })) as Customer[];
    }
});

export const useCustomers = (options?: { enabled?: boolean }) => {
  const { accountScope, userScope } = useAccountQueryScope();
  return useQuery({
    ...customersQueryOptions(accountScope, userScope),
    enabled: options?.enabled ?? true,
  });
};

// Fetch Activity Logs (with pagination & filtering)
export const useActivityLogs = (params?: { limit?: number; offset?: number; action?: string; search?: string; entity_id?: string }) => {
  const { accountScope, userScope } = useAccountQueryScope();
  return useQuery({
    queryKey: ['activity_logs', accountScope, userScope, params],
    queryFn: async () => {
      try {
        return await api.activityLogs.list(params);
      } catch {
        return { logs: [], total: 0 };
      }
    }
  });
};

// Fetch Stock Ledger, global or per-product
export const useStockLedger = (productId: string | null | undefined, limit = 50, offset = 0) => {
  const { accountScope, userScope } = useAccountQueryScope();
  return useQuery({
    queryKey: ['stock_ledger', accountScope, userScope, productId ?? 'all', limit, offset],
    queryFn: async () => {
      return await api.stockLedger.list(productId || undefined, limit, offset);
    }
  });
};
