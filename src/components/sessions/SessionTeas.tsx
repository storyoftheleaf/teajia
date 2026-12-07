import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { PublicSessionTea } from '../../../shared/sessionTea';
import { useTheme } from '../../context/ThemeContext';
import { getTeaLedgerTones } from '../../designTokens';
import { useAppStore } from '../../lib/store';
import { buildWhatsAppUrl } from '../../lib/whatsapp';
import type { InventoryItem } from '../../types';
import { Button } from '../shared/Button';
import { LinkTeaPage } from '../shop/LinkTeaPage';
import { useShopPrice } from '../shop/shopPrice';
import { TeaSaveTile } from '../shop/TeaSaveTile';
import { TeaWeighControl } from '../shop/TeaWeighControl';
import { useOpenLinkTea } from '../shop/useOpenLinkTea';
import { TeaCard, TeaCardMeta, TeaCardTitle } from '../tea/TeaCard';
import { sessionOfferItem } from './SessionTeaRow';

type AddToCart = (item: InventoryItem, grams: number, totalUsd: number) => void;

/**
 * The teas of a sit as Stock's tea cards (the kind's tint, name, place and
 * kind), each with the shop's Save plate (hold it for collections), its price
 * where the shop sells it, and Taste. A sold tea opens as the shop's own page
 * over the page, to read about it, taste it and order it (Adrian, 2026-11-27:
 * "a place to read about it and buy it and save it"; 2026-12-07: Keep folded
 * into Save, Taste on the tea, cards like Stock). Used by the sit link and the
 * after-sit page.
 */
export function SessionTeas({ teas, onAddToCart, onOpenTea, yoursLine = 'Poured at this sit' }: {
  teas: PublicSessionTea[];
  onAddToCart?: AddToCart;
  /** Called as a tea's page opens (the thank-you remembers which sit an order began at). */
  onOpenTea?: () => void;
  yoursLine?: string;
}) {
  const { openId, open, move, close } = useOpenLinkTea();
  // One entry per product: a tea poured twice is one page, so the arrows never step onto the page already open.
  const sold = useMemo(() => {
    const seen = new Set<string>();
    return teas.flatMap(tea => {
      if (tea.kind !== 'tea' || !tea.offer) return [];
      const item = sessionOfferItem(tea.offer.product);
      if (seen.has(item.id)) return [];
      seen.add(item.id);
      return [item];
    });
  }, [teas]);
  const at = openId ? sold.findIndex(item => item.id === openId) : -1;
  return (
    <div className="mt-3 grid gap-3">
      {teas.map((tea, index) => (
        <SessionTeaCard key={tea.id ?? index} tea={tea}
          onOpen={(id, taste) => { onOpenTea?.(); open(id, { taste }); }} />
      ))}
      {at >= 0 && (
        <LinkTeaPage
          item={sold[at]}
          onClose={close}
          onAddToCart={onAddToCart}
          yoursLine={yoursLine}
          yoursNav={{
            index: at + 1,
            count: sold.length,
            onPrev: at > 0 ? () => move(sold[at - 1].id) : undefined,
            onNext: at < sold.length - 1 ? () => move(sold[at + 1].id) : undefined,
          }}
        />
      )}
    </div>
  );
}

function SessionTeaCard({ tea, onOpen }: { tea: PublicSessionTea; onOpen: (productId: string, taste: boolean) => void }) {
  const { theme } = useTheme();
  const shopPrice = useShopPrice();
  const favorites = useAppStore(state => state.favoriteTeas);
  const toggleFavorite = useAppStore(state => state.toggleFavoriteTea);
  const sale = tea.kind === 'tea' && tea.offer ? sessionOfferItem(tea.offer.product) : null;
  const type = tea.kind === 'tea' ? tea.type ?? '' : '';
  const year = tea.kind === 'tea' ? tea.year ?? null : null;
  const place = tea.kind === 'tea' ? tea.place ?? '' : '';
  const href = tea.kind === 'tea' ? tea.href ?? tea.wisdom ?? null : tea.wisdom ?? null;
  const tones = getTeaLedgerTones(type, theme);
  const read = sale ? () => onOpen(sale.id, false) : undefined;
  const name = read
    ? <button type="button" className="tap-target min-w-0 break-words text-left hover:text-tea-gold" onClick={read}>{tea.name}</button>
    : href ? <Link to={href} className="min-w-0 break-words hover:text-tea-gold">{tea.name}</Link> : tea.name;
  const ask = !sale && tea.ask;

  return (
    <TeaCard
      testId="session-tea"
      teaType={type}
      title={<TeaCardTitle className="min-w-0 flex-1">{name}</TeaCardTitle>}
      trailing={sale ? (
        <TeaSaveTile year={year} name={tea.name} type={type} saved={favorites.includes(sale.id)}
          background={tones.markBg} savedColor={tones.savedBg} collectId={sale.id}
          onToggle={() => toggleFavorite(sale.id)} />
      ) : undefined}
      meta={(place || type || (!sale && year)) ? <TeaCardMeta primary={place} type={type} trailing={sale ? undefined : year} /> : undefined}
      actions={(sale || ask) ? (
        <span className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <span className="flex flex-wrap items-center gap-x-4">
            {sale && <Button variant="quiet" type="button" className="tap-target" onClick={() => onOpen(sale.id, true)}>Taste</Button>}
            {sale && <Button variant="quiet" type="button" className="tap-target" onClick={read}>Read</Button>}
            {ask && (
              <a href={buildWhatsAppUrl(ask, `Hello, I would like to ask about ${tea.name}.`)} target="_blank" rel="noreferrer"
                className="tap-target text-ui-13 text-tea-text-sec underline underline-offset-4 hover:text-tea-text">Ask about this tea</a>
            )}
          </span>
          {sale && href && (
            <TeaWeighControl item={{ ...sale, name: tea.name }} preferredGrams={50} formatPrice={shopPrice.symbolTotal}
              href={href} count={tea.kind === 'tea' ? tea.offer?.count ?? (sale.exactPackPriceUsd == null ? 'weigh' : 'pack') : 'weigh'} />
          )}
        </span>
      ) : undefined}
    />
  );
}
