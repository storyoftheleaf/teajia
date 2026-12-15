import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useAppStore } from '../../lib/store';
import { rateToUsd } from '../../lib/currency';
import { useCustomers, useProducts } from '../hooks/useAdminData';
import { useRates } from '../hooks/useRates';
import { useToast } from '../components/Toast';
import { useShopDefaultAccount, SHOP_DEFAULT_KEY } from '../components/inventory/ShopFreightDefault';
import { mountLogisticsMap, applyFill, type MapFills, type MapHandle } from '../logisticsMap/engine';
import { buildMapData, placeSave, sellerLabel, type MapVendor } from '../logisticsMap/mapData';

// Purchases > Map (Adrian, 2026-12-15): how the tea travels, as a globe that
// zooms into a sea chart, with the route log, a parcel to weigh and every gap
// to fill. Figures that belong to the shop save to the shop: a service's rate,
// the shop freight rate, where a seller is. The rest of what he fills in (days,
// paperwork, hubs) stays on this device until the shop has a place for it.

const EMPTY: MapFills = { v: {}, bills: {}, sellers: {}, via: null, paper: {} };
const storeKey = (accountId: string | null) => `teajia-logistics-map-v1:${accountId ?? 'none'}`;

function readFills(key: string): MapFills {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    return saved && typeof saved === 'object' && saved.v ? { ...EMPTY, ...saved } : EMPTY;
  } catch { return EMPTY; }
}
function writeFills(key: string, fills: MapFills) {
  try { localStorage.setItem(key, JSON.stringify(fills)); } catch { /* private mode: the map still works for this visit */ }
}

export const LogisticsMapPage: React.FC = () => {
  const accountId = useAppStore(s => s.activeAccountId);
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const tracking = useQuery({ queryKey: ['logistics-tracking'], queryFn: () => api.logistics.tracking(), staleTime: 60_000 });
  const bills = useQuery({ queryKey: ['freight-bills', accountId], queryFn: () => api.shippingRoutes.bills(), staleTime: 60_000 });
  const shop = useShopDefaultAccount(accountId, true);
  const { data: customers = [] } = useCustomers();
  const { data: products = [] } = useProducts();
  const { data: rates = [] } = useRates();
  const [counts, setCounts] = useState<{ known: number; gaps: number } | null>(null);

  const vendors: MapVendor[] = useMemo(() => customers.filter(c => c.tags?.includes('vendor')).map(c => ({
    id: c.id, name: c.name, city: c.city ?? null, country: c.country ?? null, code: c.vendorShortCode ?? c.vendorCode ?? null,
  })), [customers]);

  const data = useMemo(() => {
    const shelfVendorCounts: Record<string, number> = {};
    for (const p of products) if (p.vendor) shelfVendorCounts[p.vendor] = (shelfVendorCounts[p.vendor] ?? 0) + 1;
    const usdPer: Record<string, number> = {};
    for (const cur of ['Yuan', 'USD', 'IDR', 'HKD', 'NT', 'AUD']) {
      const perUsd = rateToUsd(rates, cur);
      if (perUsd) usdPer[cur] = 1 / perUsd;
    }
    return buildMapData({
      tracking: tracking.data, vendors, bills: bills.data ?? [], shelfVendorCounts, usdPer,
      shopRate: shop.data ? { rate: shop.data.default_shipping_rate_per_kg ?? null, currency: shop.data.default_shipping_rate_currency ?? null } : null,
    });
  }, [tracking.data, bills.data, shop.data, vendors, products, rates]);

  const key = storeKey(accountId);
  const fills = useRef<MapFills>(readFills(key));
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MapHandle | null>(null);
  const latest = useRef({ data, vendors, services: tracking.data?.services ?? [] });
  latest.current = { data, vendors, services: tracking.data?.services ?? [] };

  const ready = Boolean(tracking.data);
  useEffect(() => {
    if (!ready || !el.current) return;
    const keepHere = (id: string, field: string, value: unknown) => {
      fills.current = applyFill(fills.current, id, field, value);
      writeFills(key, fills.current);
    };
    const toShop = async (id: string, field: string, value: unknown): Promise<boolean> => {
      const { services, vendors: sellers } = latest.current;
      const rate = value as { n: number; cur: string; basis?: 'kg' | 'm3' } | null;
      if (id.startsWith('svc:') && field === 'rate' && rate) {
        const s = services.find(x => `svc:${x.id}` === id);
        if (!s) return false;
        await api.logistics.saveService(s.id, { logistics_company_id: s.logistics_company_id, logistics_company_name: s.logistics_company_name, name: s.name, mode: s.mode, basis: rate.basis ?? s.basis, rate: rate.n, currency: rate.cur });
        await queryClient.invalidateQueries({ queryKey: ['logistics-tracking'] });
        return true;
      }
      if (id === 'cn-air' && field === 'rate' && rate && (rate.basis ?? 'kg') === 'kg' && accountId) {
        await api.accounts.update(accountId, { default_shipping_rate_per_kg: rate.n, default_shipping_rate_currency: rate.cur });
        await Promise.all([[SHOP_DEFAULT_KEY], ['shop-freight-default'], ['products']].map(queryKey => queryClient.invalidateQueries({ queryKey })));
        return true;
      }
      if (id.startsWith('seller:') && field === 'place' && typeof value === 'string') {
        const seller = sellers.find(v => sellerLabel(v) === id.slice(7));
        const where = placeSave(value);
        if (!seller || !where) return false;
        await api.customers.update(seller.id, where);
        await queryClient.invalidateQueries({ queryKey: ['customers'] });
        return true;
      }
      return false;
    };
    map.current = mountLogisticsMap(el.current, { ...latest.current.data, fills: fills.current }, {
      onFill(id, field, value) {
        keepHere(id, field, value);
        void toShop(id, field, value).then(saved => {
          if (!saved) return;
          // The shop holds it now: its record, not this device, is the answer from here on.
          fills.current = applyFill(fills.current, id, field, null);
          writeFills(key, fills.current);
          showToast('Saved to the shop', 'success');
        }).catch((cause: unknown) => showToast(cause instanceof Error ? cause.message : 'Could not save to the shop. Kept on this device.', 'error'));
      },
      onCounts: setCounts,
    });
    return () => { map.current?.destroy(); map.current = null; };
    // Mounted once the logistics read lands; later reads go through update().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, key]);

  useEffect(() => { map.current?.update({ ...data, fills: fills.current }); }, [data]);

  return (
    <div className="logistics-map-page h-full overflow-y-auto pb-nav">
      <header className="logistics-map-head">
        <h1 className="logistics-map-title">How the tea travels</h1>
        {counts && <p className="logistics-map-count"><b>{counts.known}</b> known · <b className="logistics-map-gap">{counts.gaps}</b> to fill</p>}
      </header>
      {!ready && <p className="logistics-map-wait">{tracking.isError ? 'The logistics records did not load. Try again in a moment.' : 'Opening the map…'}</p>}
      <div ref={el} />
    </div>
  );
};
