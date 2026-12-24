// The one list a person picks teas from, drawn with the shop's own parts: its
// type words, headings, rows and price box (Adrian, 2026-12-23: "use the visual
// styling and make it much much more like the shop"). The weight opens the big
// amounts, a picked tea stays lit, and what is left and the price a gram sit
// under the place. Who a tea came from shows only when the caller was given it,
// which the worker does for the shop's curator alone.
import './tea-pick.css';
import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useInputParam, useStepParam } from '../../hooks/useStepParam';
import { ThumbImage } from './ThumbImage';
import { smallShopPhoto } from '../../lib/smallShopPhoto';
import type { InventoryItem } from '../../types';
import { ShopTypeHead, TeaLedgerRow } from '../shop/TeaLedger';
import { TeawareGlyph, teawareVesselFor } from '../shop/TeawareGlyph';
import { TeaWeighControl, type WeighOption } from '../shop/TeaWeighControl';
import { CapsTabs } from './CapsTabs';
import { VendorFace } from '../vendors/VendorFace';
import { findTeas, pickGroups, pickSteps, pickType, quickAmounts, startAmount, type PickBy, type PickGroup, type PickTea } from './teaPick';

/** Picking with an amount and a price: an invoice, an order. */
export interface PickAmounts {
  /** How much is on it now; 0 when none. */
  on: (id: string) => number;
  /** Puts exactly this much on; 0 takes the tea off. */
  set: (tea: PickTea, amount: number) => void;
  /** What the price button adds first, where it is not the usual 50 g or one piece. */
  start?: (tea: PickTea) => number;
  /** What an amount costs, as it is read. */
  price: (tea: PickTea, amount: number) => string | null;
  /** A whole cake or brick, offered among the big amounts. */
  whole?: (tea: PickTea) => { grams: number; word: string } | undefined;
  /** A few words on the line, such as an amount saved on it earlier. */
  note?: (tea: PickTea) => string | null;
}
/** Picking without one: a table, a menu, a collection. */
export interface PickToggle {
  on: (id: string) => boolean;
  toggle: (tea: PickTea) => void;
  /** For pickers that save each choice immediately. */
  busy?: boolean;
  feedback?: string;
}

export interface TeaPickListProps {
  teas: PickTea[];
  /** Names this picker's places in the address: `invoice` gives invoice_by, invoice_type, invoice_seller, invoice_q. */
  param: string;
  amounts?: PickAmounts;
  toggle?: PickToggle;
  /** Shown over the list while something is typed, e.g. what the words would add. */
  typed?: (text: string, clear: () => void) => React.ReactNode;
}

const WARE_TABS = [{ id: 'tea', label: 'Tea' }, { id: 'ware', label: 'Teaware' }] as const;
const BY_TABS = [{ id: 'type', label: 'Type' }, { id: 'seller', label: 'Seller' }] as const;
const BY_KEY = 'teajia.pick_by';
const rememberedBy = (): PickBy => { try { return localStorage.getItem(BY_KEY) === 'seller' ? 'seller' : 'type'; } catch { return 'type'; } };
const rememberBy = (by: PickBy) => { try { localStorage.setItem(BY_KEY, by); } catch { /* private mode */ } };

const figure = (n: number) => Number(n.toFixed(2)).toLocaleString('en-US');
const count = (group: PickGroup) => `${group.teas.length} ${group.ware ? (group.teas.length === 1 ? 'piece' : 'pieces') : group.teas.length === 1 ? 'tea' : 'teas'}`;
/** Faces on the phone before "More". */
const FACES = 4;

export const PickPhoto: React.FC<{ tea: Pick<PickTea, 'photo' | 'chineseName' | 'unit'> }> = ({ tea }) => (
  <span className="tea-pick-photo" aria-hidden="true">
    {tea.photo ? <ThumbImage src={smallShopPhoto(tea.photo)} size={52} />
      : <span lang="zh">{tea.chineseName?.trim().slice(-2) || (tea.unit === 'pcs' ? '器' : '茶')}</span>}
  </span>
);

/** The tea as the shop's own row and price box read it. */
const asShopItem = (tea: PickTea): InventoryItem => ({
  id: tea.id, name: tea.name, year: tea.year ?? '', type: tea.type, origin: tea.origin ?? '', terroir: tea.about ?? undefined,
  chineseName: tea.chineseName ?? undefined, category: tea.unit === 'pcs' ? 'ware' : 'tea', stock_g: tea.left ?? undefined,
}) as InventoryItem;

const Row: React.FC<{ tea: PickTea; by: PickBy; amounts?: PickAmounts; toggle?: PickToggle; open: boolean; onOpen: (open: boolean) => void }> = ({ tea, by, amounts, toggle, open, onOpen }) => {
  const [waiting, setWaiting] = useState(() => amounts?.start?.(tea) ?? startAmount(tea));
  const [other, setOther] = useState('');
  const item = useMemo(() => asShopItem(tea), [tea]);
  const on = amounts ? amounts.on(tea.id) : 0;
  const picked = amounts ? on > 0 : Boolean(toggle?.on(tea.id));
  // What is gone cannot be sold, but it can still be chosen for a page or a menu.
  const none = Boolean(amounts) && tea.left !== null && tea.left <= 0;
  const amount = on || waiting;
  const say = (n: number) => (tea.unit === 'pcs' ? `${n} ${n === 1 ? 'piece' : 'pieces'}` : `${n} g`);
  const price = (n: number) => amounts?.price(tea, n) ?? (picked ? 'On' : '');
  // An amount typed by hand stands among the steps, so − and + leave from it.
  const options: WeighOption[] = amounts && !none && !tea.closed
    ? [...new Set([...pickSteps(tea), amount])].sort((a, b) => a - b).map(n => ({ grams: n, totalUsd: 0, price: price(n), label: tea.unit === 'pcs' ? `${n} pc` : `${figure(n)}g` }))
    : [];
  const choose = (next: number) => { amounts?.set(tea, next); setWaiting(next); onOpen(false); setOther(''); };
  const typed = Number(other);
  const typedFits = other.trim() !== '' && Number.isFinite(typed) && typed > 0 && (tea.left === null || typed <= tea.left) && (tea.unit === 'g' || Number.isInteger(typed));
  const facts = [
    tea.left === null || none ? null : tea.unit === 'pcs' ? `${tea.left} left` : `${figure(tea.left)}g left`,
    none || tea.rate === undefined ? null : tea.rate ?? '—',
    by === 'type' ? tea.source?.code : null,
  ].filter(Boolean).join(' · ');
  const note = tea.closed ?? amounts?.note?.(tea) ?? tea.note;
  const vessel = tea.unit === 'pcs' ? teawareVesselFor({ name: tea.name }) : null;
  const mark = tea.unit !== 'pcs' ? undefined : tea.photo || !vessel ? <PickPhoto tea={tea} />
    : <TeawareGlyph vessel={vessel} className="h-8 w-9 text-tea-text-sec" />;
  return (
    <div className="tea-pick-row" data-testid="tea-pick-row" data-on={picked || undefined}>
      <TeaLedgerRow item={item} showType={by === 'seller' && tea.unit === 'g'} label={by === 'seller' && tea.unit === 'g' ? pickType(tea.type) : null} saved={false} kindless photoLook="leaf" photo={tea.leaf}
        mark={mark}
        below={(facts || note) && <p className="tea-pick-facts num">{facts}{note && <span className="text-tea-gold-lt">{facts && ' · '}{note}</span>}</p>}
        trailing={tea.closed ? null : none ? <span className="tea-ledger-closed">None left</span> : amounts ? (
          <TeaWeighControl item={item} preferredGrams={amount} formatPrice={String} options={options} picked={picked} lastOfStock amountsOpen={open}
            onStep={option => { if (on) amounts.set(tea, option.grams); setWaiting(option.grams); }}
            onAddToCart={() => amounts.set(tea, picked ? 0 : amount)} onChooseAmount={() => onOpen(!open)}
            spoken={{ add: picked ? `Take ${tea.name} off` : `Add ${say(amount)} of ${tea.name}`, amount: `${say(amount)} of ${tea.name}. Choose another amount`, less: `Less ${tea.name}`, more: `More ${tea.name}` }} />
        ) : toggle && (
          <div className="tea-weigh flex w-[92px] flex-col items-stretch sm:w-[116px]">
            <button type="button" className="tea-weigh-price tap-target flex items-center" disabled={toggle.busy} aria-pressed={picked} aria-label={picked ? `Take ${tea.name} off` : `Add ${tea.name}`} onClick={() => toggle.toggle(tea)}>
              <span>{picked ? 'Added' : 'Add'}</span>
            </button>
          </div>
        )} />
      {amounts && open && !none && !tea.closed && (
        <form className="tea-pick-amounts" data-testid="tea-pick-amounts" onSubmit={event => { event.preventDefault(); if (typedFits) choose(typed); }}>
          {quickAmounts(tea, amounts.whole?.(tea)).map(option => (
            <button key={option.amount} type="button" aria-pressed={on === option.amount} onClick={() => choose(option.amount)}>
              <b>{option.label}</b><small>{amounts.price(tea, option.amount)}</small>
            </button>
          ))}
          <label>
            <input value={other} onChange={event => setOther(event.target.value)} inputMode="decimal" enterKeyHint="done" placeholder="Other"
              aria-label={`Another amount of ${tea.name}`} aria-invalid={other.trim() !== '' && !typedFits} />
            {typedFits ? <button type="submit">Set</button> : other && <small>{tea.unit === 'pcs' ? 'pc' : 'g'}</small>}
          </label>
        </form>
      )}
    </div>
  );
};

export const TeaPickList: React.FC<TeaPickListProps> = ({ teas, param, amounts, toggle, typed }) => {
  const [byParam, setBy] = useStepParam(`${param}_by`, rememberedBy());
  const [wareParam, setWare] = useStepParam(`${param}_ware`);
  const [typeParam, setType] = useStepParam(`${param}_type`);
  const [sellerParam, setSeller] = useStepParam(`${param}_seller`);
  const [q, setQ] = useInputParam(`${param}_q`);
  const searchInput = React.useRef<HTMLInputElement>(null);
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [allFaces, setAllFaces] = useState(false);

  const hasTea = teas.some(tea => tea.unit === 'g');
  const hasWare = teas.some(tea => tea.unit === 'pcs');
  const ware = hasWare && (wareParam === '1' || !hasTea);
  const sold = useMemo(() => teas.filter(tea => (tea.unit === 'pcs') === ware), [teas, ware]);
  const sellers = useMemo(() => (sold.some(tea => tea.source) ? pickGroups(sold, 'seller') : []), [sold]);
  const by: PickBy = byParam === 'seller' && sellers.length ? 'seller' : 'type';
  const types = useMemo(() => (ware ? [] : pickGroups(sold, 'type')), [sold, ware]);
  const seller = by === 'seller' ? sellers.find(group => group.key === sellerParam) : undefined;
  /** A chosen seller's own kinds: the person first, then the kind of tea. */
  const kinds = seller && !ware ? pickGroups(seller.teas, 'type') : [];
  const type = (by === 'type' ? types : kinds).find(group => group.key === typeParam);
  const searching = q.trim() !== '';
  const shown = useMemo(() => {
    if (searching) return pickGroups(findTeas(teas, q), by);
    if (by === 'type') return ware ? pickGroups(sold, 'type') : type ? [type] : types;
    if (!seller) return sellers;
    return type ? [{ ...seller, teas: type.teas }] : [seller];
  }, [searching, teas, q, by, ware, sold, type, types, seller, sellers]);

  // Out of All is a step, so the browser's Back returns to it; from one to the next stays on that step.
  // Either one also ends a search, and another seller starts on all their kinds, in the same move.
  const openType = (key: string | null) => setType(key, { refine: Boolean(typeParam && key), drop: [`${param}_q`] });
  const openSeller = (key: string | null) => { setAllFaces(false); setSeller(key, { refine: Boolean(sellerParam && key), drop: [`${param}_q`, `${param}_type`] }); };
  const showBy = (next: PickBy) => { rememberBy(next); setBy(next, { refine: true }); };
  // A save can finish after the picker closes or the next name is underway.
  const clear = () => {
    if (searchInput.current?.value === q) setQ('');
  };

  const hidden = by === 'seller' && !allFaces && sellers.length > FACES + 1
    ? sellers.filter((group, at) => at >= FACES && group.key !== seller?.key) : [];
  const kindButtons = (groups: PickGroup[], label: string) => (
    <nav className="tea-ledger-jump" aria-label={label}>
      <button type="button" aria-pressed={!type && !searching} onClick={() => openType(null)}>All</button>
      {groups.map(group => (
        <button key={group.key} type="button" aria-pressed={!searching && group.key === type?.key} onClick={() => openType(group.key)} data-testid="tea-pick-type">{group.title}</button>
      ))}
    </nav>
  );

  return (
    <section className="tea-pick tea-ledger-shop" data-testid="tea-pick">
      <div className="tea-pick-bar">
        {hasTea && hasWare && <CapsTabs ariaLabel="Tea or teaware" tabs={WARE_TABS} active={ware ? 'ware' : 'tea'} onChange={next => setWare(next === 'ware' ? '1' : null)} />}
        <label className="tea-pick-search">
          <Search size={16} strokeWidth={1.5} aria-hidden />
          <input ref={searchInput} type="search" value={q} onChange={event => setQ(event.target.value)} placeholder="Search" aria-label="Search teas" autoCapitalize="off" autoCorrect="off" />
        </label>
        {sellers.length > 0 && <CapsTabs ariaLabel="Show teas by" tabs={BY_TABS} active={by} onChange={showBy} />}
      </div>
      {by === 'type' && types.length > 1 && <div className="tea-pick-side tea-ledger-jump-row">{kindButtons(types, 'Types of tea')}</div>}
      {by === 'seller' && (
        <nav className="tea-pick-side tea-pick-faces" aria-label="Sellers">
          <button type="button" aria-pressed={!seller && !searching} onClick={() => openSeller(null)}>
            <i className="tea-pick-all">All</i><span>All teas</span>
          </button>
          {sellers.map(group => (
            <button key={group.key} type="button" aria-pressed={!searching && group.key === seller?.key} data-fold={hidden.includes(group) || undefined} data-testid="tea-pick-seller"
              onClick={() => openSeller(group.key)}>
              <VendorFace name={group.title} photo={group.source?.photo} size={40} quiet label={group.source?.photo ? undefined : group.source?.code} />
              <span>{group.title}</span>
            </button>
          ))}
          {hidden.length > 0 && (
            <button type="button" className="tea-pick-more" aria-expanded={false} onClick={() => setAllFaces(true)}>
              <i className="tea-pick-all">+{hidden.length}</i><span>More</span>
            </button>
          )}
        </nav>
      )}
      <div className="tea-pick-list custom-scrollbar">
        {kinds.length > 1 && !searching && <div className="tea-ledger-jump-row">{kindButtons(kinds, `${seller!.title}'s teas`)}</div>}
        {searching && typed?.(q, clear)}
        {shown.map(group => (
          <section key={group.key} aria-label={group.title} className="tea-ledger-group">
            <ShopTypeHead type={group.title} count={count(group)} note={by === 'type'} code={by === 'seller' ? group.source?.code : undefined}
              face={by === 'seller' && group.source?.photo ? <VendorFace name={group.title} photo={group.source.photo} size={32} quiet /> : undefined} />
            <div className="tea-ledger-tray">
              {group.teas.map(tea => (
                <Row key={tea.id} tea={tea} by={by} amounts={amounts} toggle={toggle} open={openRow === tea.id} onOpen={open => setOpenRow(open ? tea.id : null)} />
              ))}
            </div>
          </section>
        ))}
        {shown.length === 0 && <p className="tea-pick-empty" role="status">{searching ? `Nothing called “${q.trim()}”` : 'Nothing to pick from yet'}</p>}
      </div>
    </section>
  );
};
