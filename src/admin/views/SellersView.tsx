import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/shared/Button';
import { LoadFailed } from '../../components/shared/LoadFailed';
import { ManualCopyLink } from '../../components/shared/ManualCopyLink';
import { useLinkCopy } from '../../hooks/useLinkCopy';
import { COUNTRIES, goesOnlyTo } from '../../lib/countries';
import { changeOwnerSeller, inviteOwnerSeller, listOwnerSellers, type OwnerSeller } from '../../lib/sellerPageApi';

const KEY = ['owner-sellers'];
const LABEL = 'block text-ui-13 text-tea-text-sec';
/** Their shop is given and its teas are still on the way. */
const comingIn = (seller: OwnerSeller) => Boolean(seller.shop && !seller.last_read && !seller.trouble);
const STAGE: Record<OwnerSeller['stage'], string> = {
  invited: 'Hidden · waiting for their shop\u2019s address',
  choosing: 'Hidden · choosing their teas',
  agreed: 'Hidden · ready for you to open',
  open: 'Open',
};

/** People \u203a Sellers: people who sell their own teas here from the shop they already run, each with a private link to pass on. */
export const SellersView: React.FC = () => {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [shop, setShop] = useState('');
  const sellers = useQuery({ queryKey: KEY, queryFn: listOwnerSellers, retry: false, refetchInterval: ({ state }) => state.data?.some(comingIn) ? 4000 : false });
  const invite = useMutation({
    mutationFn: inviteOwnerSeller,
    onSuccess: () => { setName(''); setShop(''); },
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
  const trouble = invite.error?.message ?? invite.data?.trouble;
  return (
    <div className="h-full min-h-0 overflow-y-auto bg-tea-bg pb-nav-gap">
      <div className="mx-auto max-w-7xl px-4 pb-6 pt-4 md:px-6 lg:px-10"><div className="max-w-3xl">
        <form aria-label="Invite a seller" className="flex flex-wrap items-end gap-3 border-b border-tea-border pb-6" onSubmit={event => { event.preventDefault(); invite.mutate({ name, shop_address: shop }); }}>
          <span className="min-w-40 flex-1"><label className={LABEL} htmlFor="seller-name">Their name</label><input id="seller-name" className="input-field min-h-tap px-3 py-2 text-ui-16" required maxLength={120} value={name} onChange={event => setName(event.target.value)} /></span>
          <span className="min-w-40 flex-1"><label className={LABEL} htmlFor="seller-shop">Their Shopify shop</label><input id="seller-shop" className="input-field min-h-tap px-3 py-2 text-ui-16" inputMode="url" placeholder="theirshop.com" value={shop} onChange={event => setShop(event.target.value)} /></span>
          <Button type="submit" loading={invite.isPending}>Make their link</Button>
          <p role="status" className="w-full text-ui-13 text-tea-text-sec">{invite.isPending ? 'Finding their shop.' : trouble || 'They get a store and a page of their own, hidden until you open them.'}</p>
        </form>
        {sellers.isError ? <LoadFailed sentence="Could not load the sellers." onRetry={() => { void sellers.refetch(); }} /> : (
          <ul aria-label="Sellers" className="divide-y divide-tea-border">
            {sellers.data?.map(seller => <Seller key={seller.seller} seller={seller} />)}
          </ul>
        )}
      </div></div>
    </div>
  );
};

function Seller({ seller }: { seller: OwnerSeller }) {
  const queryClient = useQueryClient();
  const { copiedUrl, manualUrl, copy } = useLinkCopy();
  const change = useMutation({
    mutationFn: (countries: string[]) => changeOwnerSeller(seller.seller, { ships_only_to: countries }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
  const only = seller.ships_only_to;
  return (
    <li className="space-y-3 py-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-ui-15 font-medium text-tea-text">{seller.name}</h2>
        <p className="text-ui-12 text-tea-text-sec">{seller.paused ? 'Orders paused' : comingIn(seller) ? 'Hidden · their teas are coming in' : STAGE[seller.stage]}</p>
      </div>
      <p className="text-ui-13 text-tea-text-sec">{[seller.shop, only ? `ships ${goesOnlyTo(only)}` : 'ships wherever their shop does'].filter(Boolean).join(' · ')}</p>
      {(seller.trouble || change.error) && <p role="alert" className="text-ui-13 text-tea-error">{change.error?.message ?? seller.trouble}</p>}
      <div className="flex flex-wrap items-end gap-3">
        <Button type="button" variant="secondary" onClick={() => { void copy(seller.link); }}>{copiedUrl ? 'Copied' : 'Copy their private link'}</Button>
        <a href={seller.link} target="_blank" rel="noreferrer" className="tap-target py-3 text-ui-13 text-tea-text-sec underline decoration-tea-border underline-offset-4 hover:text-tea-text">See their page</a>
        <span><label className={LABEL} htmlFor={`only-${seller.seller}`}>Ship to</label>
          <select id={`only-${seller.seller}`} className="input-field min-h-tap px-3 py-2 text-ui-16" disabled={change.isPending} value={only?.length === 1 ? only[0] : only ? 'several' : ''} onChange={event => change.mutate(event.target.value ? [event.target.value] : [])}>
            <option value="">Everywhere their shop does</option>
            {only && only.length > 1 && <option value="several" disabled>{only.length} countries</option>}
            {COUNTRIES.map(({ code, name }) => <option key={code} value={code}>Only {name}</option>)}
          </select>
        </span>
      </div>
      {manualUrl && <ManualCopyLink url={manualUrl} privateLink />}
    </li>
  );
}
