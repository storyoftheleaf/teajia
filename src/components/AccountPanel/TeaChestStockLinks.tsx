import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api, type TeaChestAccount } from '../../lib/api';
import { useAppStore } from '../../lib/store';
import { teaChestStockAccountApi } from '../../lib/personalStockOfferApi';
import { Button } from '../shared/Button';

export function useTeaChestStockAccount(enabled = true) {
  const userId = useAppStore(state => state.activeUserId);
  return useQuery({
    queryKey: ['tea-chest-stock-account', userId],
    enabled,
    queryFn: teaChestStockAccountApi.get,
    staleTime: 60_000,
    retry: false,
  });
}

interface TeaChestStockLinksProps {
  account?: TeaChestAccount | null;
  loading: boolean;
  error: Error | null;
  /** Holds a shop or already keeps stock: only then does the shop's own vocabulary (Stock, Sales) apply. */
  keepsStock?: boolean;
}

/** Opens one account's Stock or Sales: the one way into and out of a Tea Chest. */
async function openAccount(accountId: string, destination: '/admin/stock' | '/admin/orders') {
  await api.accounts.switch(accountId);
  window.location.assign(destination);
}

async function openTeaChest(account: TeaChestAccount | null | undefined, destination: '/admin/stock' | '/admin/orders') {
  const target = account ?? (await teaChestStockAccountApi.create()).account;
  await openAccount(target.id, destination);
}

/**
 * Stock on its Tea chest side, the toggle's own move, for a door elsewhere
 * (Your Table's Tea Chest heading, for someone who keeps stock).
 */
export function useOpenTeaChestStock(enabled = true) {
  const chest = useTeaChestStockAccount(enabled);
  // Read before opening, so a tap before the read lands never makes a second chest.
  return useMutation({
    mutationFn: async () => {
      const read = chest.isSuccess ? chest : await chest.refetch();
      if (!read.isSuccess) throw read.error ?? new Error('Your Tea Chest could not be read. Try again.');
      await openTeaChest(read.data.account, '/admin/stock');
    },
  });
}

export function TeaChestStockLinks({ account, loading, error, keepsStock = true }: TeaChestStockLinksProps) {
  const open = useMutation({
    mutationFn: (destination: '/admin/stock' | '/admin/orders') => openTeaChest(account, destination),
  });
  if (!keepsStock) {
    // A buyer who owns no shop: one quiet way to start keeping stock, not the shop's words.
    return (
      <section aria-label="Your own stock" className="space-y-2">
        {(error || open.error) && <p role="alert" className="text-ui-13 text-tea-text-sec">{(open.error ?? error)?.message}</p>}
        <Button type="button" variant="quiet" disabled={loading || open.isPending} onClick={() => open.mutate('/admin/stock')}>
          Keep stock of your own
        </Button>
      </section>
    );
  }
  return (
    <section aria-label="Tea Chest Stock and Sales" className="space-y-2">
      <p className="text-ui-14 text-tea-text-sec">The teas you own, apart from the shop's. Open Stock to add one or change what is left.</p>
      {(error || open.error) && <p role="alert" className="text-ui-13 text-tea-text-sec">{(open.error ?? error)?.message}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" disabled={loading || open.isPending}
          onClick={() => open.mutate('/admin/stock')}>
          Open Stock
        </Button>
        <Button type="button" variant="secondary" disabled={loading || open.isPending}
          onClick={() => open.mutate('/admin/orders')}>
          Open Sales
        </Button>
        {account?.public_enabled === 1 && (
          <Link to={`/store/${encodeURIComponent(account.slug)}`} className="btn-quiet">View your shop</Link>
        )}
      </div>
    </section>
  );
}

const LAST_SHOP_KEY = 'teajia:stock-last-shop';

function readLastShop(): string | null {
  try { return window.localStorage.getItem(LAST_SHOP_KEY); } catch { return null; }
}

function rememberShop(id: string) {
  try { window.localStorage.setItem(LAST_SHOP_KEY, id); } catch { /* a convenience only */ }
}

/**
 * The Stock header's toggle, Stock and Tea chest: the same screen for the
 * shop's stock and the person's own Tea Chest, one tap apart. A person who holds only a Tea Chest sees its name, no switch.
 */
export function TeaChestStockSwitch({ shopName }: { shopName: string }) {
  const { memberships, activeAccountId } = useAppStore();
  const chest = useTeaChestStockAccount(Boolean(activeAccountId));
  const chestId = chest.data?.account?.id ?? null;
  const shops = memberships.filter(m => m.account_id !== chestId);
  const inChest = Boolean(chestId) && activeAccountId === chestId;
  const inShop = !chest.isPending && !inChest && Boolean(activeAccountId) && shops.some(m => m.account_id === activeAccountId);
  useEffect(() => { if (inShop && activeAccountId) rememberShop(activeAccountId); }, [inShop, activeAccountId]);
  const lastShop = readLastShop();
  const returnShop = shops.find(m => m.account_id === lastShop) ?? shops[0];
  const move = useMutation({
    mutationFn: (to: 'shop' | 'chest') => to === 'chest'
      ? openTeaChest(chest.data?.account, '/admin/stock')
      : openAccount(returnShop!.account_id, '/admin/stock'),
  });
  if (chest.isPending || !returnShop) {
    return <span className="font-mono text-ui-11 text-tea-text-dim" title={shopName}>{inChest ? 'Tea chest' : 'Stock'}</span>;
  }
  const word = (active: boolean) => `tap-target font-mono text-ui-11 ${active ? 'text-tea-gold' : 'text-tea-text-sec hover:text-tea-text'}`;
  return (
    <div role="group" aria-label="Which stock" className="flex items-center gap-1" data-testid="tea-chest-switch">
      <button type="button" aria-pressed={!inChest} disabled={move.isPending} className={word(!inChest)}
        title={inChest ? returnShop.account_name : shopName}
        onClick={() => { if (inChest) move.mutate('shop'); }}>Stock</button>
      <span className="text-tea-text-dim" aria-hidden="true">·</span>
      <button type="button" aria-pressed={inChest} disabled={move.isPending} className={word(inChest)}
        onClick={() => { if (!inChest) move.mutate('chest'); }}>Tea chest</button>
      {move.error && <span role="alert" className="sr-only">{move.error.message}</span>}
    </div>
  );
}
