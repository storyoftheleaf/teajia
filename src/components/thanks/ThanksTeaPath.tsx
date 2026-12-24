// "Did you like this one?" The evening's teas, one open at a time: buy it
// while the taste is still there, or taste it if it is already at home
// (Adrian, 2026-12-24).
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import type { PublicSessionTea } from '../../../shared/sessionTea';
import type { InventoryItem } from '../../types';
import { TYPOGRAPHY_CLASSES as T } from '../../designTokens';
import { guestSignInPath } from '../../lib/authNavigation';
import { holdKeepTeaser } from '../../lib/keepTeaser';
import { mediaUrl } from '../../lib/mediaUrl';
import { boughtAmount, useMyBoughtTeas } from '../../lib/myBoughtTeas';
import { rememberOrderVia } from '../../lib/orderVia';
import { teaPurchaseQuote } from '../../lib/shopPurchase';
import { useAppStore } from '../../lib/store';
import { holdTea, takeHeldTeas } from '../../lib/tableThanks';
import { Button } from '../shared/Button';
import { LinkTeaPage } from '../shop/LinkTeaPage';
import { quickAmounts, TeaAmountTiles } from '../shop/TeaAmountTiles';
import { startingIndex } from '../shop/TeaWeighControl';
import { useOpenLinkTea } from '../shop/useOpenLinkTea';
import { sessionOfferItem } from '../sessions/SessionTeaRow';

export type AddToCart = (item: InventoryItem, grams: number, totalUsd: number) => void;
const ORDER = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];

/** "The first tea we drank", or who brought it. */
export function teaLine(tea: PublicSessionTea, index: number): string {
  if (tea.by) return `${tea.by.trim().split(/\s+/)[0]} brought it`;
  return ORDER[index] ? `The ${ORDER[index]} tea we drank` : '';
}

type Row = { key: string; tea: PublicSessionTea; index: number; item: InventoryItem | null };

export function ThanksTeaPath({ teas, thanksRef, onAddToCart, onTouched, preview = false }: {
  teas: PublicSessionTea[];
  thanksRef: string | null;
  onAddToCart?: AddToCart;
  /** The tea they opened last, for the account's own picture of the evening. */
  onTouched?: (item: InventoryItem) => void;
  /** The host reading it over: nothing is ordered or kept. */
  preview?: boolean;
}) {
  const rows = useMemo<Row[]>(() => teas.map((tea, index) => ({
    key: tea.id ?? `tea-${index}`, tea, index, item: tea.kind === 'tea' && tea.offer ? sessionOfferItem(tea.offer.product) : null,
  })), [teas]);
  const [openKey, setOpenKey] = useState(() => rows.find(row => row.item)?.key ?? null);
  // Said here, for a tea bought where the site cannot know it.
  const [have, setHave] = useState<string[]>([]);
  const bought = useMyBoughtTeas(!preview);
  const { openId, open, close } = useOpenLinkTea();
  const signedIn = useAppStore(state => Boolean(state.activeUserId));
  const keepTea = useAppStore(state => state.setFavoriteTea);
  useEffect(() => {
    if (signedIn && !preview) takeHeldTeas().forEach(id => keepTea(id, true));
  }, [signedIn, preview, keepTea]);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // A tasting is kept in an account, so signed out the account comes first and brings them back to this tasting.
  const taste = (item: InventoryItem) => {
    rememberOrderVia(thanksRef);
    if (signedIn) return open(item.id, { taste: true });
    holdKeepTeaser({ path: pathname, from: '', teas: [{ name: item.name }], what: { tea: item.name } });
    navigate(guestSignInPath(`${pathname}?tea=${encodeURIComponent(item.id)}&taste=1`));
  };
  const reading = openId ? rows.find(row => row.item?.id === openId)?.item : null;
  if (!rows.length) return null;

  const current = rows.find(row => row.key === openKey);
  const atHome = (row: Row) => Boolean(row.item && (bought.byId.has(row.item.id) || have.includes(row.item.id)));
  const heading = !current?.item ? 'The teas we drank' : atHome(current) ? 'Taste it again at home' : 'Did you like this one?';
  return (
    <section aria-labelledby="thanks-teas" data-testid="thanks-teas">
      <h2 id="thanks-teas" className={T.h2}>{heading}</h2>
      <ul className="m-0 mt-4 list-none p-0">
        {rows.map(row => {
          const photo = row.item?.image ? mediaUrl(row.item.image) : null;
          if (row.item && row.key === openKey) {
            const known = bought.byId.get(row.item.id);
            return (
              <li key={row.key} className="-mx-3 border-t border-tea-border bg-tea-elevated" data-testid="thanks-tea-open">
                {photo && <img src={photo} alt="" className="block h-52 w-full object-cover" />}
                <div className="px-3 pb-4 pt-4">
                  <h3 className="m-0 break-words font-display text-ui-28 leading-tight text-tea-text">{row.tea.name}</h3>
                  <p className={`${T.bodyLight} mt-1`}>{known ? boughtAmount(known) : teaLine(row.tea, row.index)}</p>
                  <OpenTea key={row.item.id} item={row.item} atHome={atHome(row)} preview={preview}
                    onHave={() => setHave(list => [...list, row.item!.id])}
                    onTaste={() => taste(row.item!)}
                    onAdd={onAddToCart && ((item, grams, total) => { rememberOrderVia(thanksRef); onAddToCart(item, grams, total); })} />
                </div>
              </li>
            );
          }
          const body = (
            <>
              {photo && <img src={photo} alt="" loading="lazy" className="h-14 w-14 shrink-0 object-cover" />}
              <span className="min-w-0 flex-1">
                <span className="block break-words font-display text-ui-20 leading-tight text-tea-text">{row.tea.name}</span>
                {row.tea.by && <span className={`${T.bodyLight} block`}>{teaLine(row.tea, row.index)}</span>}
              </span>
            </>
          );
          const line = 'flex min-h-tap w-full items-center gap-4 py-3 text-left';
          const page = row.item ? null : (row.tea.kind === 'tea' ? row.tea.href : null) ?? row.tea.wisdom ?? null;
          return (
            <li key={row.key} className="border-b border-tea-border">
              {row.item ? (
                <Button variant="plain" type="button" className={line} aria-expanded={false}
                  onClick={() => { setOpenKey(row.key); onTouched?.(row.item!); }}>{body}</Button>
              ) : page && !preview ? <Link to={page} className={line}>{body}</Link> : <div className={line}>{body}</div>}
            </li>
          );
        })}
      </ul>
      {reading && <LinkTeaPage item={reading} onClose={close} onAddToCart={onAddToCart} yoursLine="Poured at your table" />}
    </section>
  );
}

function OpenTea({ item, atHome, preview, onHave, onTaste, onAdd }: {
  item: InventoryItem; atHome: boolean; preview: boolean; onHave: () => void; onTaste: () => void; onAdd?: AddToCart;
}) {
  const [grams, setGrams] = useState<number | null>(null);
  const [more, setMore] = useState(false);
  const kept = useAppStore(state => state.favoriteTeas.includes(item.id));
  const setKept = useAppStore(state => state.setFavoriteTea);
  const signedIn = useAppStore(state => Boolean(state.activeUserId));
  const keep = () => {
    setKept(item.id, !kept);
    if (!signedIn) holdTea(item.id, !kept);
  };
  const quick = quickAmounts(item);
  const buying = quick.length > 0 && (!atHome || more);
  const take = () => {
    const quote = teaPurchaseQuote(item, grams ?? quick[startingIndex(quick, 50)].grams);
    if (quote) onAdd?.(item, quote.grams, quote.totalUsd);
  };
  return (
    <div className="mt-4 grid gap-3">
      {atHome && <Button type="button" size="lg" fullWidth className="mx-auto tap-target" onClick={preview ? undefined : onTaste}>Taste this tea</Button>}
      {buying && (
        <>
          <TeaAmountTiles item={item} grams={grams} onChange={setGrams} />
          <Button type="button" size="lg" fullWidth variant={atHome ? 'secondary' : 'primary'} className="mx-auto tap-target" onClick={preview ? undefined : take}>
            {atHome ? 'Take more home' : 'Take some home'}
          </Button>
        </>
      )}
      {!atHome && quick.length === 0 && <p className={T.body}>None left just now.</p>}
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="quiet" className="tap-target" aria-pressed={kept} onClick={preview ? undefined : keep}>{kept ? 'Kept' : 'Keep for later'}</Button>
        {!atHome ? <Button type="button" variant="quiet" className="tap-target" onClick={preview ? undefined : onHave}>I have it</Button>
          : quick.length > 0 && !more && <Button type="button" variant="quiet" className="tap-target" onClick={() => setMore(true)}>I’d like more</Button>}
      </div>
    </div>
  );
}
