// One seller's order in the cart. It is priced by the seller's own shop and
// paid at that shop's checkout, so it asks a buyer for nothing but where to
// send it. The house order keeps its own form (PublicCart.tsx).

import { useEffect, useState, type ReactNode } from 'react';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { theCountry, useShipCountry } from '../../lib/countries';
import { ApiError } from '../../lib/api';
import { mediaUrl } from '../../lib/mediaUrl';
import { buildPublicProductHref } from '../../lib/publicProductNavigation';
import { askSellerShop } from '../../lib/sellerAsks';
import { sellerMoney, sellerShipsTo, type SellerOrderLines } from '../../lib/sellerShop';
import { useAppStore } from '../../lib/store';
import type { SellerCartLine } from '../../types';
import { Icons } from '../Icons';
import { ShippingWords, ShipToPicker } from '../shop/SellerPanel';
import { Button } from './Button';
import { CapsTabs } from './CapsTabs';

/** The shop's own order among the sellers', whose names are their slugs. */
const HOUSE = '';

/** The orders in the cart, to move between. `house` is the shop's own, when it has one. */
export function OrderTabs({ house, fromSellers, active }: { house?: { name: string; count: number }; fromSellers: readonly SellerOrderLines[]; active?: string }) {
  const choose = useAppStore(state => state.setCartSeller);
  return (
    <CapsTabs ariaLabel="Your orders, one for each seller" active={active ?? HOUSE} onChange={choose}
      tabs={[
        ...(house ? [{ id: HOUSE, label: house.name, count: house.count }] : []),
        ...fromSellers.map(({ seller, lines }) => ({ id: seller.slug, label: seller.name, count: lines.length })),
      ]} />
  );
}

function Line({ line, onNavigate, trouble }: { line: SellerCartLine; onNavigate: () => void; trouble?: string }) {
  const setQuantity = useAppStore(state => state.setSellerLineQuantity);
  const photo = mediaUrl(line.image);
  const step = 'w-11 h-11 flex items-center justify-center num text-ui-16 text-tea-text-sec hover:text-tea-text disabled:text-tea-text-dim transition-colors';
  return (
    <article className="flex flex-col gap-3" aria-label={line.name}>
      <div className="flex items-center gap-3.5">
        {photo && <img src={photo} alt="" loading="lazy" decoding="async" className="block h-20 w-20 shrink-0 bg-tea-elevated object-cover" />}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="min-w-0">
              <Link to={buildPublicProductHref({ id: line.productId, slug: line.slug })} onClick={onNavigate}
                className="font-display text-ui-26 leading-[1.1] text-tea-text transition-colors hover:text-tea-gold-lt">{line.name}</Link>
            </h3>
            <span className="num shrink-0 text-ui-20 leading-none text-tea-text">{sellerMoney(line.amount * line.quantity, line.currency)}</span>
          </div>
          <p className="font-body text-ui-13 text-tea-text-sec">{line.label}</p>
        </div>
      </div>
      {trouble && <p role="alert" className="bg-tea-elevated px-3 py-2 font-body text-ui-14 text-tea-text">{trouble}</p>}
      <div className="flex items-center justify-between gap-3">
        <div className="checkout-stepper">
          <Button variant="plain" type="button" className={step} disabled={line.quantity <= 1} aria-label={`One fewer ${line.label} of ${line.name}`} onClick={() => setQuantity(line.packId, line.quantity - 1)}>&minus;</Button>
          <span className="num min-w-16 text-center text-ui-15 text-tea-text" aria-live="polite">{line.quantity}</span>
          <Button variant="plain" type="button" className={step} aria-label={`One more ${line.label} of ${line.name}`} onClick={() => setQuantity(line.packId, line.quantity + 1)}>+</Button>
        </div>
        <Button variant="plain" type="button" className="checkout-text-action text-ui-13" aria-label={`Remove ${line.name} from cart`} onClick={() => setQuantity(line.packId, 0)}>Remove</Button>
      </div>
    </article>
  );
}

export function SellerOrder({ order: { seller, lines }, orders, isOpen, onClose, go = url => window.location.assign(url) }: {
  order: SellerOrderLines;
  /** The other orders in the cart, to move between. */
  orders?: ReactNode;
  isOpen: boolean;
  onClose: () => void;
  /** Leaves for the seller's checkout. */
  go?: (url: string) => void;
}) {
  const { isAuthenticated } = useAuth();
  const [country] = useShipCountry();
  const [keep, setKeep] = useState(true);
  const wasSent = useAppStore(state => state.sentToSeller.includes(seller.slug));
  const markSent = useAppStore(state => state.markSentToSeller);
  const clear = useAppStore(state => state.clearSellerOrder);
  const reaches = sellerShipsTo(seller, country);
  const what = lines.map(line => `${line.packId}*${line.quantity}`).join();

  const quote = useQuery({
    queryKey: ['seller-quote', seller.slug, what, country],
    queryFn: () => askSellerShop(seller.slug, lines, country),
    enabled: isOpen && reaches && !wasSent, retry: false, staleTime: 60_000, placeholderData: keepPreviousData,
  });
  const checkout = useMutation({
    mutationFn: () => askSellerShop(seller.slug, lines, country, { keepInChest: isAuthenticated && keep }),
    onSuccess: ({ checkout_url }) => {
      if (!checkout_url) return;
      markSent(seller.slug);
      go(checkout_url);
    },
  });
  // Back from the checkout, the browser may show this page just as it was left.
  const { reset } = checkout;
  useEffect(() => {
    window.addEventListener('pageshow', reset);
    return () => window.removeEventListener('pageshow', reset);
  }, [reset]);

  const error = checkout.error ?? (quote.isError ? quote.error : null);
  const troubled = error instanceof ApiError && typeof error.data?.pack_id === 'string' ? error.data.pack_id : null;
  const priced = quote.data?.quote;
  const total = priced ?? { amount: lines.reduce((sum, line) => sum + line.amount * line.quantity, 0), currency: lines[0].currency };
  const from = priced?.shipping_from;

  return (
    <>
      <div className="flex min-h-14 shrink-0 items-center gap-2 pl-2 pr-4">
        <Button variant="plain" type="button" onClick={onClose} aria-label="Close cart" className="flex min-h-tap min-w-tap items-center justify-center text-tea-text-sec transition-colors hover:text-tea-text">
          <Icons.Close className="h-5 w-5" />
        </Button>
        <h2 className="mr-auto min-w-0 font-display text-ui-22 leading-none text-tea-text">Your order</h2>
      </div>
      <div className="tea-card-scroll min-h-0 flex-1 space-y-6 overflow-y-auto px-4 pb-6 pt-1" data-testid="seller-order">
        {orders}
        <p className="font-body text-ui-14 text-tea-text-sec">Sold and shipped by <span className="text-tea-text">{seller.name}</span>. You pay at their checkout.</p>
        {wasSent && (
          <div role="status" className="space-y-1 bg-tea-elevated px-3 py-2">
            <p className="font-body text-ui-14 text-tea-text">You went on to {seller.name}&rsquo;s checkout with this order.</p>
            <Button variant="plain" type="button" className="checkout-text-action text-ui-13" onClick={() => clear(seller.slug)}>I have paid, clear it</Button>
          </div>
        )}
        <div className="space-y-7">
          {lines.map(line => <Line key={line.packId} line={line} onNavigate={onClose} trouble={troubled === line.packId ? error?.message : undefined} />)}
        </div>
        <div className="space-y-2">
          <ShipToPicker id={`order-ship-to-${seller.slug}`} />
          <ShippingWords seller={seller} />
        </div>
        {isAuthenticated && (
          <label className="flex min-h-tap items-center gap-3 font-body text-ui-14 text-tea-text">
            <input type="checkbox" checked={keep} onChange={event => setKeep(event.target.checked)} className="h-5 w-5 accent-[var(--tea-gold)]" />
            Put these in my Tea Chest once they are paid
          </label>
        )}
      </div>
      <div className="shrink-0 space-y-2 bg-tea-surface px-4 py-3">
        {error && !troubled && <p role="alert" className="bg-tea-elevated px-3 py-2 font-body text-ui-13 leading-snug text-tea-text">{error.message}</p>}
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <span className="num text-ui-26 leading-none text-tea-text" data-testid="seller-order-total">{sellerMoney(total.amount, total.currency)}</span>
          <span className="font-body text-ui-13 text-tea-text-sec" data-testid="seller-order-shipping">
            {from && country ? (from.amount > 0 ? `Shipping to ${theCountry(country)} from ${sellerMoney(from.amount, from.currency)}` : `Free shipping to ${theCountry(country)}`) : 'Shipping is added at checkout'}
          </span>
        </div>
        {priced?.price_changed && <p role="status" className="font-body text-ui-13 text-tea-text-sec">{seller.name} changed a price. This is today&rsquo;s total.</p>}
        <Button type="button" fullWidth className="btn-words" disabled={!reaches || checkout.isPending || checkout.isSuccess} onClick={() => checkout.mutate()}>
          {checkout.isPending || checkout.isSuccess ? `Opening ${seller.name}…` : `Go to ${seller.name}’s checkout`}
        </Button>
      </div>
    </>
  );
}
