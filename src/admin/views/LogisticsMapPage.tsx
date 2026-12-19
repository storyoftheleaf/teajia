import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { api } from '../../lib/api';
import { useAppStore } from '../../lib/store';
import { rateToUsd } from '../../lib/currency';
import { useCustomers, useProducts } from '../hooks/useAdminData';
import { useRates } from '../hooks/useRates';
import { useLogisticsServices } from '../../components/shared/useLogisticsServices';
import { useToast } from '../components/Toast';
import { useShopDefaultAccount } from '../components/inventory/ShopFreightDefault';
import { mountLogisticsMap, applyFill, type MapFills, type MapHandle } from '../logisticsMap/engine';
import { buildMapData, placeSave, sellerLabel, type MapVendor } from '../logisticsMap/mapData';
import { LANES } from '../logisticsMap/lanes';
import { MarkdownView } from '../../components/shared/MarkdownView';
import { useStepParam } from '../../hooks/useStepParam';
import { logisticsMapFillsApi } from '../logisticsMap/fillsApi';
import { shopFillKey, splitFillKey } from '../../lib/logisticsMapFills';

// Purchases > Map (Adrian, 2026-12-15): how the tea travels, as a globe that
// zooms into a sea chart, with the lanes (data/logistics/lanes: what each can
// carry, duty, papers, notes), a parcel to weigh and the next questions. Where a seller is saves to their contact. A rate typed here is a
// what-if on this device: shelf prices change only in Shipping rates. Days,
// carriers, hubs, paperwork and answers are kept in the shop (Adrian,
// 2026-12-16), and each sheet the map opens is a step in the address.

const laneCount = {
  running: LANES.filter(l => l.status === 'running').length,
  possible: LANES.filter(l => l.status === 'possible').length,
  unknown: LANES.filter(l => l.status === 'unknown').length,
};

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
/** Every field in these fills that the shop keeps, as [key, value]. */
function shopEntries(fills: MapFills): Array<[string, unknown]> {
  const out: Array<[string, unknown]> = [];
  for (const [k, v] of Object.entries(fills.v)) { const [id, field] = splitFillKey(k); if (shopFillKey(id, field)) out.push([k, v]); }
  for (const [k, v] of Object.entries(fills.paper)) out.push([`border:${k}:paper`, v]);
  if (fills.via) out.push(['parcel:via', fills.via]);
  return out;
}
/** The device's own what-ifs (rates, bill photos) with the shop's fields on top. */
function withShop(device: MapFills, shop: Record<string, unknown>): MapFills {
  let out: MapFills = { ...EMPTY, bills: device.bills, sellers: device.sellers, v: Object.fromEntries(Object.entries(device.v).filter(([k]) => !shopFillKey(...splitFillKey(k)))) };
  for (const [k, v] of Object.entries(shop)) { const [id, field] = splitFillKey(k); out = applyFill(out, id, field, v); }
  return out;
}

export const LogisticsMapPage: React.FC = () => {
  const accountId = useAppStore(s => s.activeAccountId);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const tracking = useLogisticsServices();
  const bills = useQuery({ queryKey: ['freight-bills', accountId], queryFn: () => api.shippingRoutes.bills(), staleTime: 60_000 });
  const shop = useShopDefaultAccount(accountId, true);
  const { data: customers = [] } = useCustomers();
  const { data: products = [] } = useProducts();
  const { data: rates = [] } = useRates();
  const [note, setNote] = useState<{ slot: HTMLElement; laneId: string } | null>(null);
  const [sheet, setSheet] = useStepParam('sheet');
  // Routes as a grid (?routes=grid) or fanned in: a step, so back returns.
  const [routes, setRoutes] = useStepParam('routes');
  const setRoutesRef = useRef(setRoutes);
  setRoutesRef.current = setRoutes;
  const routesRef = useRef(routes);
  routesRef.current = routes;
  const shopFills = useQuery({ queryKey: ['logistics-map-fills', accountId], queryFn: () => logisticsMapFillsApi.list(), staleTime: 60_000 });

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
      lanes: LANES,
      shopRate: shop.data ? { rate: shop.data.default_shipping_rate_per_kg ?? null, currency: shop.data.default_shipping_rate_currency ?? null } : null,
    });
  }, [tracking.data, bills.data, shop.data, vendors, products, rates]);

  const key = storeKey(accountId);
  const fills = useRef<MapFills>(readFills(key));
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MapHandle | null>(null);
  const latest = useRef({ data, vendors });
  const sheetRef = useRef(sheet);
  sheetRef.current = sheet;
  const setSheetRef = useRef(setSheet);
  setSheetRef.current = setSheet;
  latest.current = { data, vendors };

  const ready = Boolean(tracking.data) && Boolean(shopFills.data);
  const moved = useRef(false);
  useEffect(() => {
    if (!ready || !el.current) return;
    const shop = shopFills.data?.fills ?? {};
    // Fields filled on this device before the shop kept them move up once.
    if (!moved.current) {
      moved.current = true;
      const up = shopEntries(fills.current).filter(([k]) => !(k in shop));
      if (up.length) {
        void Promise.all(up.map(([k, v]) => logisticsMapFillsApi.save(k, v)))
          .then(() => { writeFills(key, withShop(fills.current, {})); return queryClient.invalidateQueries({ queryKey: ['logistics-map-fills', accountId] }); })
          .catch(() => { /* still on this device; the next visit tries again */ });
        for (const [k, v] of up) shop[k] = v;
      }
    }
    fills.current = withShop(fills.current, shop);
    // Until the shop has a field, this device keeps it too; a save drops the device copy.
    const keepHere = (id: string, field: string, value: unknown) => {
      fills.current = applyFill(fills.current, id, field, value);
      writeFills(key, fills.current);
    };
    const toShop = async (id: string, field: string, value: unknown): Promise<boolean> => {
      const shopKey = shopFillKey(id, field);
      if (shopKey) {
        await logisticsMapFillsApi.save(shopKey, value);
        await queryClient.invalidateQueries({ queryKey: ['logistics-map-fills', accountId] });
        return true;
      }
      const { vendors: sellers } = latest.current;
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
    const laneParam = new URLSearchParams(window.location.search).get('lane');
    map.current = mountLogisticsMap(el.current, { ...latest.current.data, fills: fills.current }, {
      onFill(id, field, value) {
        keepHere(id, field, value);
        void toShop(id, field, value).then(saved => {
          if (!saved) return;
          // A seller's place lives on their contact now; the map reads it from there.
          if (id.startsWith('seller:')) fills.current = applyFill(fills.current, id, field, null);
          writeFills(key, withShop(fills.current, {}));
          showToast('Saved to the shop', 'success');
        }).catch((cause: unknown) => showToast(cause instanceof Error ? cause.message : 'Could not save to the shop. Kept on this device.', 'error'));
      },
      onNote: (slot, laneId) => setNote(slot && laneId ? { slot, laneId } : null),
      onGo: href => navigate(href),
      onSheet: id => setSheetRef.current(id),
      // A tea's "Where it can go" opens its lane: ?lane=bali-us.
      lane: laneParam,
      grid: routesRef.current === 'grid',
      onGrid: on => setRoutesRef.current(on ? 'grid' : null),
    });
    map.current.show(sheetRef.current || null);
    if (laneParam) requestAnimationFrame(() => el.current?.querySelector('[data-lm=pass]')?.scrollIntoView({ block: 'start' }));
    return () => { map.current?.destroy(); map.current = null; };
    // Mounted once the logistics read lands; later reads go through update().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, key]);

  useEffect(() => { map.current?.update({ ...data, fills: fills.current }); }, [data]);
  // Back and forward open and close the sheet the address names.
  useEffect(() => { map.current?.show(sheet || null); }, [sheet]);
  useEffect(() => { map.current?.grid(routes === 'grid'); }, [routes]);

  return (
    <div className="logistics-map-page h-full overflow-y-auto pb-nav">
      <header className="logistics-map-head">
        <h1 className="logistics-map-title">How the tea travels</h1>
        <p className="logistics-map-count">
          <b>{laneCount.running}</b> running · <b>{laneCount.possible}</b> could open · <b className="logistics-map-gap">{laneCount.unknown}</b> not charted
        </p>
      </header>
      {!ready && <p className="logistics-map-wait">{tracking.isError ? 'The logistics records did not load. Try again in a moment.' : 'Opening the map…'}</p>}
      <div ref={el} />
      {note && createPortal(<MarkdownView source={LANES.find(l => l.id === note.laneId)?.note ?? ''} />, note.slot)}
    </div>
  );
};
