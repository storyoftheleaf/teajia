// Who sells a tea that is not the shop's own, said the same way in their
// store, on the tea's page and in the order: their name, where it ships from,
// and whether it reaches the person looking.

import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { COUNTRIES, countryName, goesOnlyTo, theCountry, useShipCountry } from '../../lib/countries';
import { buildPublicProductHref } from '../../lib/publicProductNavigation';
import { fetchAlsoFrom } from '../../lib/sellerAsks';
import { packMoney, sellerShipsTo } from '../../lib/sellerShop';
import type { InventoryItem, TeaSeller } from '../../types';
import { QUIET_LINK } from '../../pages/wisdom/frame';
import { GroupHead } from '../people/immersive';
import { useShopPrice } from './shopPrice';

/** The buyer's country, set once and used everywhere they shop from a seller. */
export function ShipToPicker({ id }: { id: string }) {
  const [country, choose] = useShipCountry();
  return (
    <span className="flex min-w-0 items-center gap-2">
      <label htmlFor={id} className="shrink-0 font-body text-ui-13 text-tea-text-sec">Send to</label>
      <select id={id} className="checkout-currency min-w-0" value={country ?? ''} onChange={event => choose(event.target.value)}>
        {!country && <option value="" disabled>Choose a country</option>}
        {COUNTRIES.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
      </select>
    </span>
  );
}

/** So few countries that naming them says it all, wherever the reader is. */
export const shipsToFew = (seller: TeaSeller) => seller.shipsTo.length > 0 && seller.shipsTo.length <= 3;

/** One sentence on whether it reaches them. `brief` stands under the seller's own name and always says where they ship. */
export function ShippingWords({ seller, brief }: { seller: TeaSeller; brief?: boolean }) {
  const [country] = useShipCountry();
  const reaches = sellerShipsTo(seller, country);
  const few = shipsToFew(seller);
  return (
    <p role="status" className={`font-body text-ui-14 ${reaches ? 'text-tea-text-sec' : 'text-tea-text'}`} data-testid="seller-shipping">
      {few && brief ? `Ships ${goesOnlyTo(seller.shipsTo)}.`
        : few && !(country && reaches) ? `${seller.name} ships ${goesOnlyTo(seller.shipsTo)}.`
        : !country ? 'Choose your country to see if it reaches you.'
        : !reaches ? `${seller.name} does not ship to ${theCountry(country)}.`
        : seller.shipsTo.length ? `Ships to ${theCountry(country)}${seller.shipsFrom && seller.shipsFrom !== country ? ` from ${theCountry(seller.shipsFrom)}` : ''}.`
        : `${seller.name} confirms shipping to ${theCountry(country)} at checkout.`}
    </p>
  );
}

/** On the tea's page, before anyone adds it: whose it is, who found it, and whether it reaches them. */
export function SellerPanel({ item }: { item: InventoryItem }) {
  const { seller, foundBy } = item;
  if (!seller) return null;

  return (
    <section aria-label={`Sold by ${seller.name}`} className="mx-5 mt-6 space-y-2 border-y border-tea-border py-4 lg:mx-0" data-testid="seller-panel">
      <p className="font-display text-ui-20 leading-tight text-tea-text">Sold and shipped by <Link to={`/store/${encodeURIComponent(seller.slug)}`} className={QUIET_LINK}>{seller.name}</Link></p>
      {foundBy && (
        <p className="font-body text-ui-14 text-tea-text-sec">
          Found by <Link to={`/people/${encodeURIComponent(foundBy.slug)}`} className={QUIET_LINK}>{foundBy.name}</Link>
        </p>
      )}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <ShippingWords seller={seller} />
        <ShipToPicker id={`ship-to-${item.id}`} />
      </div>
    </section>
  );
}

/** The same tea from other people here. Each lot is its own, so each keeps its own page and price. */
export function AlsoFrom({ item }: { item: InventoryItem }) {
  const others = useQuery({ queryKey: ['products', 'also-from', item.id], queryFn: () => fetchAlsoFrom(item.id), staleTime: 5 * 60_000, retry: false });
  const [country] = useShipCountry();
  const price = useShopPrice();
  if (!others.data?.length) return null;
  return (
    <section aria-label="The same tea from others" className="mx-5 lg:mx-0" data-testid="also-from">
      <GroupHead label="The same tea from others" />
      {others.data.map(other => {
        const pack = other.packs?.find(size => size.available);
        const perGram = Number.parseFloat(other.price_per_gram ?? '');
        const cost = pack ? `${pack.label}, ${packMoney(pack)}` : Number.isFinite(perGram) ? price.perGram(perGram) : '';
        const ship = !other.seller || !country ? '' : sellerShipsTo(other.seller, country) ? `Ships to ${theCountry(country)}` : `Does not ship to ${theCountry(country)}`;
        return (
          <Link key={other.id} to={buildPublicProductHref(other)} className="tap-target flex w-full flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-tea-border py-3">
            <span className="min-w-0">
              <span className="block font-display text-ui-18 text-tea-text">{other.seller?.name ?? 'Teajia'}</span>
              <span className="block font-body text-ui-13 text-tea-text-sec">
                {[other.seller?.shipsFrom && `From ${countryName(other.seller.shipsFrom)}`, ship].filter(Boolean).join(' · ')}
              </span>
            </span>
            <span className="num shrink-0 text-ui-14 text-tea-text">{cost}</span>
          </Link>
        );
      })}
    </section>
  );
}
