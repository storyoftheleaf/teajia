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

// Purchases > Map (Adrian, 2026-12-15): how the tea travels, as a globe that
// zooms into a sea chart, with the lanes (data/logistics/lanes: what each can
// carry, duty, papers, notes), a parcel to weigh and the next questions. Where a seller is saves to their contact. A rate typed here is a
// what-if on this device: shelf prices change only in Shipping rates. Days,
// paperwork and hubs stay on this device until the shop has a place for them.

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
  latest.current = { data, vendors };

  const ready = Boolean(tracking.data);
  useEffect(() => {
    if (!ready || !el.current) return;
    const keepHere = (id: string, field: string, value: unknown) => {
      fills.current = applyFill(fills.current, id, field, value);
      writeFills(key, fills.current);
    };
    const toShop = async (id: string, field: string, value: unknown): Promise<boolean> => {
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
      onNote: (slot, laneId) => setNote(slot && laneId ? { slot, laneId } : null),
      onGo: href => navigate(href),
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
