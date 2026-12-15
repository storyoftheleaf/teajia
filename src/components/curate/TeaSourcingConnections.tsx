import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCustomers, useProducts, useShopFreightDefault } from '../../admin/hooks/useAdminData';
import { shippingRatesHref, shopDefaultHref } from '../../admin/components/inventory/logisticsLinks';
import { serviceRateLabel } from '../../admin/components/inventory/LogisticsServices';
import { BottomSheet, SheetOption, SheetRow } from '../shared/BottomSheet';
import { useStepParam } from '../../hooks/useStepParam';
import { refreshCommerceQueries } from '../../lib/refreshCommerce';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { usePrivateQueryScope } from '../../admin/hooks/usePrivateQueryScope';
import { useLibraryPurchases } from '../../lib/libraryPurchaseState';
import { teaSourcingConnections } from '../../lib/teaSourcingConnections';
import { api } from '../../lib/api';
import { isoCurrencyCode } from '../../lib/currency';
import type { TeaCompassEntry } from '../TeaCompass/types';
import { Figures, TeaSheetFact } from './TeaSheetCard';
import { MiniEditSheet } from '../../admin/components/inventory/stock/MiniPageSheets';
import { buildProductUpdatePayload } from '../../admin/productUpdatePayload';
import type { Product } from '../../admin/types';

export function useTeaSupplier(entry?: Pick<TeaCompassEntry, 'vendorId' | 'linkedCustomerId' | 'vendorName'>) {
  const scope = usePrivateQueryScope();
  const customers = useCustomers({ enabled: scope.ready });
  const id = entry?.linkedCustomerId ?? entry?.vendorId;
  const supplier = scope.ready ? customers.data?.find(customer => customer.id === id) : undefined;
  return { id, supplier, name: supplier?.name ?? entry?.vendorName, loading: customers.isLoading, failed: customers.isError };
}
const modeName = (mode?: string | null) => (({ air: 'Air', sea: 'Sea', land: 'Land', courier: 'Courier' } as Record<string, string>)[mode ?? ''] ?? mode);

type ConnectedTea = Pick<TeaCompassEntry, 'id'> & Partial<TeaCompassEntry>;
export function useTeaSupplierQuote(entry: ConnectedTea) {
  const scope = usePrivateQueryScope();
  const quote = useQuery({
    queryKey: ['tea-source-quote', ...scope.key, entry.quoteId], enabled: scope.ready && !!entry.quoteId,
    queryFn: () => api.curateWorkspace.quote(entry.quoteId!), staleTime: 30_000,
  });
  const quoteLine = scope.ready && quote.data?.vendor_id === (entry.linkedCustomerId ?? entry.vendorId)
    ? quote.data?.lines?.find((line: { compass_entry_id: string }) => line.compass_entry_id === entry.id) : undefined;
  return { quote, quoteLine };
}

/** The tea's shipping, picked from the shop's logistics services in one tap (Adrian, 2026-12-15: "if I want to change it, make it easy to change"). */
function FreightRow({ productId, facts = false }: { productId?: string | null; facts?: boolean }) {
  const freight = useShopFreightDefault();
  const products = useProducts({ enabled: !!productId });
  const product = productId ? products.data?.find(candidate => candidate.id === productId) : undefined;
  const services = useQuery({ queryKey: ['logistics-tracking'], queryFn: () => api.logistics.tracking(), staleTime: 60_000, enabled: !!productId });
  const queryClient = useQueryClient();
  const [open, setOpen] = useStepParam('freight');
  const close = () => setOpen(null, { refine: true }); // history: refine
  const [busy, setBusy] = useState(false);
  const active = (services.data?.services ?? []).filter(service => service.active);
  const chosen = active.find(service => service.id === product?.freightServiceId) ?? null;
  const shopWords = `${freight.perKg.toLocaleString()} ${isoCurrencyCode(freight.currency)}/kg`;
  const ownRate = product?.shippingRatePerKg != null;
  const value = chosen ? `${chosen.logistics_company_name} · ${chosen.name}` : ownRate ? 'Its own rate' : 'Shop default';
  const hint = chosen ? serviceRateLabel(chosen) : ownRate ? undefined : shopWords;
  // On the Tea details sheet the freight reads as a sentence (Adrian, 2026-12-15).
  const sentence = <>Travels {chosen ? <>by {chosen.logistics_company_name} · {chosen.name}{hint ? <>, <span className="whitespace-nowrap"><Figures>{hint}</Figures></span></> : null}</>
    : ownRate ? 'at its own rate' : <>at the shop default, <span className="whitespace-nowrap"><Figures>{shopWords}</Figures></span></>}.</>;
  // A tea not yet in Stock follows the shop default: the row opens where that is set.
  if (!productId) return facts
    ? <TeaSheetFact label="Freight" to={shopDefaultHref} ariaLabel="Freight: shop default. Open where it is set" testId="tea-freight-row">{sentence}</TeaSheetFact>
    : <SheetRow label="Freight" value="Shop default" hint={shopWords} to={shopDefaultHref} testId="tea-freight-row" />;
  const choose = async (serviceId: string | null) => {
    setBusy(true);
    try {
      await api.products.updateCommercial(productId, { freight_service_id: serviceId });
      await refreshCommerceQueries(queryClient, undefined, { changedProductIds: [productId] });
      close();
    } finally { setBusy(false); }
  };
  return <>
    {facts
      ? <TeaSheetFact label="Freight" onSelect={() => setOpen('open')} ariaLabel={`Freight: ${value}. Change`} testId="tea-freight-row">{sentence}</TeaSheetFact>
      : <SheetRow label="Freight" value={value} hint={hint} onSelect={() => setOpen('open')} ariaLabel={`Freight: ${value}. Change`} testId="tea-freight-row" />}
    <BottomSheet open={open === 'open'} onOpenChange={next => { if (!next) close(); }} title="How this tea travels">
      <div className="space-y-1 pb-2">
        <SheetOption label="Shop default" hint={shopWords} selected={!chosen && !ownRate} onSelect={() => { if (!busy) void choose(null); }} />
        {active.map(service => <SheetOption key={service.id} label={`${service.logistics_company_name} · ${service.name}`} hint={serviceRateLabel(service)}
          selected={chosen?.id === service.id} onSelect={() => { if (!busy) void choose(service.id); }} />)}
        <SheetRow label="Edit rates and services" to={shippingRatesHref} />
      </div>
    </BottomSheet>
  </>;
}

/** What a customer pays, beside the freight (Adrian, 2026-12-15: "a quick adjust
 *  to the end price ... so I can manually adjust"). Opens Stock's own retail
 *  sheet: a typed price wins over cost x3 + freight; clearing returns to it. */
function PriceRow({ productId }: { productId?: string | null }) {
  const products = useProducts({ enabled: !!productId });
  const product = productId ? products.data?.find(candidate => candidate.id === productId) : undefined;
  const queryClient = useQueryClient();
  const [open, setOpen] = useStepParam('price');
  if (!productId || !product) return null;
  const piece = product.type === 'Teaware';
  const fixed = product.fixedRetailPriceUSD;
  const shown = fixed ?? product.pricePerGramUSD;
  const per = piece ? 'piece' : 'g';
  const save = async (field: keyof Product, value: unknown) => {
    const payload = buildProductUpdatePayload(field, value);
    if (!payload) return;
    await api.products.updateByDomain(productId, payload);
    await refreshCommerceQueries(queryClient, undefined, { changedProductIds: [productId] });
  };
  const close = () => setOpen(null, { refine: true }); // history: refine
  return <>
    <TeaSheetFact label="Price" onSelect={() => setOpen('open')} ariaLabel={`Price customers pay${shown != null ? `: ${shown} USD per ${per}` : ''}. Change`} testId="tea-price-row">
      {shown == null ? 'No price yet.' : <>Sells at <span className="whitespace-nowrap"><Figures>{`$${Number(shown).toFixed(2)}/${per}`}</Figures></span>{fixed != null ? ', your price' : ', cost ×3 with freight'}.</>}
    </TeaSheetFact>
    {open === 'open' && <MiniEditSheet product={product} field="fixedRetailPriceUSD" onSave={save} onClose={close} />}
  </>;
}

/** Operational facts come from their shared records, never a second tea form: one row each, all alike, each opening its own record.
 *  `look="facts"`: the rows of the Tea details sheet's cost card, each a sentence; the vendor row above it opens the supplier. */
export function TeaSourcingConnections({ entry, look = 'rows' }: { entry: ConnectedTea; look?: 'rows' | 'facts' }) {
  const vendor = useTeaSupplier(entry);
  const purchases = useLibraryPurchases();
  const linked = teaSourcingConnections(entry, purchases.orders, purchases.receipts);
  const { quote, quoteLine } = useTeaSupplierQuote(entry);
  const supplierHref = vendor.id ? `/admin/vendors/${encodeURIComponent(vendor.id)}` : undefined;
  const place = vendor.supplier ? [vendor.supplier.city, vendor.supplier.country].filter(Boolean).join(', ') : '';
  if (look === 'facts') return <>
    {linked.orders.map(order => <TeaSheetFact key={order.id} label="Order" to={`/admin/purchase-orders?purchaseId=${encodeURIComponent(order.id)}`} ariaLabel={`Open the order from ${order.vendorName}`}>
      {order.vendorName}, {order.status.replace(/_/g, ' ')}. <Figures>{[modeName(order.shipMode) || 'Shipping not set', order.trackingNumber].filter(Boolean).join(' · ')}</Figures>
    </TeaSheetFact>)}
    {linked.receipts.filter(receipt => receipt.transport_mode).map(receipt => <TeaSheetFact key={receipt.id} label="Arriving">
      By {modeName(receipt.transport_mode)?.toLowerCase()}{receipt.eta ? <>, due <Figures>{receipt.eta}</Figures></> : null}.
    </TeaSheetFact>)}
    {purchases.isError && <TeaSheetFact label="Orders">Order details could not refresh.</TeaSheetFact>}
    <FreightRow productId={entry.draftProductId} facts />
    <PriceRow productId={entry.draftProductId} />
    {!quoteLine && (entry.discountPercent != null || (entry.routeQuotes?.length ?? 0) > 0) && <TeaSheetFact label="Quoted">
      {entry.discountPercent != null && <span className="block">Discount <Figures>{`${entry.discountPercent}%`}</Figures></span>}
      {entry.routeQuotes?.map(item => <span key={item.id} className="block">{item.label || item.mode}: <Figures>{`${item.amount} ${item.currency} / ${item.basis_quantity} ${item.basis}`}</Figures></span>)}
    </TeaSheetFact>}
    {quoteLine && <TeaSheetFact label="Quote">
      <span className="block">Supplier quote{quote.data.reference ? <> <Figures>{quote.data.reference}</Figures></> : null}</span>
      {quoteLine.vendor_item_number && <span className="block">Item <Figures>{quoteLine.vendor_item_number}</Figures></span>}
      {(quoteLine.discount_percent ?? quote.data.discount_percent) != null && <span className="block">Discount <Figures>{`${quoteLine.discount_percent ?? quote.data.discount_percent}%`}</Figures></span>}
      {quote.data.payment_terms && <span className="block">{quote.data.payment_terms}</span>}
    </TeaSheetFact>}
  </>;
  return <section className="space-y-3 pt-3" aria-label="Connected sourcing">
    <h3 className={`${TYPOGRAPHY_CLASSES.label} text-tea-text-sec`}>Sourcing</h3>
    <div className="border-t border-tea-border">
      {supplierHref
        ? <SheetRow label="Supplier" value={vendor.name || 'Supplier'} hint={place || undefined} to={supplierHref} />
        : <p className="border-b border-tea-border py-2 text-ui-13 text-tea-text-sec">Choose the supplier above</p>}
      {linked.orders.map(order => <SheetRow key={order.id} label="Order" value={`${order.vendorName} · ${order.status.replace(/_/g, ' ')}`}
        hint={[modeName(order.shipMode) || 'Shipping not set', order.trackingNumber].filter(Boolean).join(' · ')}
        to={`/admin/purchase-orders?purchaseId=${encodeURIComponent(order.id)}`} />)}
      {linked.receipts.filter(receipt => receipt.transport_mode).map(receipt => <p key={receipt.id} className="border-b border-tea-border py-2 text-ui-13 text-tea-text-sec">Arriving · {modeName(receipt.transport_mode)}{receipt.eta ? ` · ETA ${receipt.eta}` : ''}</p>)}
      {purchases.isError && <p className="border-b border-tea-border py-2 text-ui-13 text-tea-text-sec">Order details could not refresh.</p>}
      <FreightRow productId={entry.draftProductId} />
    </div>
    {!quoteLine && (entry.discountPercent != null || (entry.routeQuotes?.length ?? 0) > 0) && <section aria-label="Recorded quote evidence" className="space-y-1 text-ui-12 text-tea-text-sec">
      <h4 className="font-medium">Recorded source quote</h4>
      {entry.discountPercent != null && <p>Quoted discount: {entry.discountPercent}%</p>}
      {entry.routeQuotes?.map(item => <p key={item.id}>{item.label || item.mode}: {item.amount} {item.currency} / {item.basis_quantity} {item.basis}</p>)}
      <p>Source evidence; order shipping and store freight are shown above.</p>
    </section>}
    {quoteLine && <div className="space-y-1 text-ui-13 text-tea-text-sec" aria-label="Linked supplier quote">
      <h4 className="text-ui-11">Supplier quote{quote.data.reference ? ` · ${quote.data.reference}` : ''}</h4>
      {quoteLine.vendor_item_number && <p>Item {quoteLine.vendor_item_number}</p>}
      {(quoteLine.discount_percent ?? quote.data.discount_percent) != null && <p>Quoted discount: {quoteLine.discount_percent ?? quote.data.discount_percent}%</p>}
      {quote.data.payment_terms && <p>{quote.data.payment_terms}</p>}
    </div>}
  </section>;
}
