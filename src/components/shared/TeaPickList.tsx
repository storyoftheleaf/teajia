// The one list a person picks teas from (Adrian, 2026-12-23: the Stock shelf
// "is nice because of its cleanliness", the shop list "because you can add and
// manage more", and "if you're looking for dark tea, you know you're looking
// for dark tea"). Tea types up front, one tea a line with its price a gram, −
// and + on every line, and the number itself opens the big amounts. Who a tea
// came from shows only when the caller was given it, which the worker does for
// the shop's curator alone.
import './tea-pick.css';
import React, { useMemo, useState } from 'react';
import { Check, Minus, Plus, Search } from 'lucide-react';
import { useStepParam } from '../../hooks/useStepParam';
import { mediaUrl } from '../../lib/mediaUrl';
import { smallShopPhoto } from '../../lib/smallShopPhoto';
import { TEA_TYPE_HAN } from '../../lib/teaTypeHan';
import { VendorFace } from '../vendors/VendorFace';
import { matchesPick, nextStep, pickGroups, pickSteps, pickType, quickAmounts, startAmount, type PickBy, type PickGroup, type PickTea } from './teaPick';

/** Picking with an amount and a price: an invoice, an order. */
export interface PickAmounts {
  /** How much is on it now; 0 when none. */
  on: (id: string) => number;
  /** Puts exactly this much on; 0 takes the tea off. */
  set: (tea: PickTea, amount: number) => void;
  /** What an amount costs, as it is read. */
  price: (tea: PickTea, amount: number) => string | null;
  /** A whole cake or brick, offered among the big amounts. */
  whole?: (tea: PickTea) => { grams: number; word: string } | undefined;
  /** A few words on the line, such as an amount saved on it earlier. */
  note?: (tea: PickTea) => string | null;
}
/** Picking without one: a table, a menu, a collection. */
export interface PickToggle { on: (id: string) => boolean; toggle: (tea: PickTea) => void }

interface Props {
  teas: PickTea[];
  /** Names this picker's places in the address: `invoice` gives invoice_by, invoice_type, invoice_seller, invoice_q. */
  param: string;
  amounts?: PickAmounts;
  toggle?: PickToggle;
  /** On a wide screen the types or sellers stand in a column at the left. */
  rail?: boolean;
  /** Shown over the list while something is typed, e.g. what the words would add. */
  typed?: (text: string, clear: () => void) => React.ReactNode;
}

const BY_KEY = 'teajia.pick_by';
const rememberedBy = (): PickBy => { try { return localStorage.getItem(BY_KEY) === 'seller' ? 'seller' : 'type'; } catch { return 'type'; } };
const rememberBy = (by: PickBy) => { try { localStorage.setItem(BY_KEY, by); } catch { /* private mode */ } };

const figure = (n: number) => Number(n.toFixed(2)).toLocaleString('en-US');
const count = (group: PickGroup) => `${group.teas.length} ${group.ware ? (group.teas.length === 1 ? 'piece' : 'pieces') : group.teas.length === 1 ? 'tea' : 'teas'}`;
/** Faces on the phone before "More". */
const FACES = 4;

export const PickPhoto: React.FC<{ tea: Pick<PickTea, 'photo' | 'chineseName' | 'unit'> }> = ({ tea }) => (
  <span className="tea-pick-photo" aria-hidden="true">
    {tea.photo ? <img src={mediaUrl(smallShopPhoto(tea.photo))} alt="" loading="lazy" />
      : <span lang="zh">{tea.chineseName?.trim().slice(-2) || (tea.unit === 'pcs' ? '器' : '茶')}</span>}
  </span>
);

const Row: React.FC<{ tea: PickTea; by: PickBy; amounts?: PickAmounts; toggle?: PickToggle; open: boolean; onOpen: (open: boolean) => void }> = ({ tea, by, amounts, toggle, open, onOpen }) => {
  const [waiting, setWaiting] = useState(() => startAmount(tea));
  const [other, setOther] = useState('');
  const on = amounts ? amounts.on(tea.id) : 0;
  const picked = amounts ? on > 0 : Boolean(toggle?.on(tea.id));
  const none = tea.left !== null && tea.left <= 0;
  const amount = on || waiting;
  const words = tea.unit === 'pcs' ? `${amount} pc` : `${figure(amount)} g`;
  const spoken = tea.unit === 'pcs' ? `${amount} ${amount === 1 ? 'piece' : 'pieces'}` : `${amount} g`;
  const set = (next: number) => { if (on) amounts?.set(tea, next); setWaiting(next || startAmount(tea)); };
  const steps = pickSteps(tea);
  const down = nextStep(steps, amount, false);
  const up = nextStep(steps, amount, true);
  const choose = (next: number) => { amounts?.set(tea, next); setWaiting(next); onOpen(false); setOther(''); };
  const typed = Number(other);
  const typedFits = other.trim() !== '' && Number.isFinite(typed) && typed > 0 && (tea.left === null || typed <= tea.left) && (tea.unit === 'g' || Number.isInteger(typed));
  const facts = [
    by === 'seller' && tea.unit === 'g' ? pickType(tea.type) : null,
    tea.year || null,
    by === 'type' ? tea.source?.code : null,
    tea.left === null ? null : none ? 'none left' : tea.unit === 'pcs' ? `${tea.left} left` : `${figure(tea.left)} g left`,
  ].filter(Boolean).join(' · ');
  const note = amounts?.note?.(tea);
  return (
    <div className={`tea-pick-row ${amounts ? '' : 'tea-pick-row--plain'}`} data-testid="tea-pick-row" data-on={picked || undefined} data-none={none || undefined}>
      <PickPhoto tea={tea} />
      <h3 className="tea-pick-name">{tea.name}</h3>
      <p className="tea-pick-facts">{facts}{note && <span className="text-tea-gold-lt">{facts && ' · '}{note}</span>}</p>
      {tea.rate !== undefined && !none && <span className="tea-pick-rate">{tea.rate ?? '—'}</span>}
      {amounts && !none && (
        <>
          <span className="tea-pick-step">
            <button type="button" aria-label={`Less ${tea.name}`} disabled={!down && !on} onClick={() => (down ? set(down) : amounts.set(tea, 0))}><Minus size={15} aria-hidden /></button>
            <button type="button" className="tea-pick-amount" aria-expanded={open} aria-label={`${spoken} of ${tea.name}. Choose another amount`} onClick={() => onOpen(!open)}>{words}</button>
            <button type="button" aria-label={`More ${tea.name}`} disabled={!up} onClick={() => up && set(up)}><Plus size={15} aria-hidden /></button>
          </span>
          <button type="button" className="tea-pick-add" aria-pressed={picked}
            aria-label={picked ? `Take ${tea.name} off` : `Add ${spoken} of ${tea.name}`}
            onClick={() => amounts.set(tea, picked ? 0 : amount)}>
            {picked ? <Check size={13} aria-hidden /> : <Plus size={13} aria-hidden />}{amounts.price(tea, amount) ?? (picked ? 'On' : 'Add')}
          </button>
        </>
      )}
      {toggle && (
        <button type="button" className="tea-pick-add" aria-pressed={picked} aria-label={picked ? `Take ${tea.name} off` : `Add ${tea.name}`} onClick={() => toggle.toggle(tea)}>
          {picked ? <Check size={13} aria-hidden /> : <Plus size={13} aria-hidden />}{picked ? 'Added' : 'Add'}
        </button>
      )}
      {amounts && open && !none && (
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

export const TeaPickList: React.FC<Props> = ({ teas, param, amounts, toggle, rail, typed }) => {
  const [byParam, setBy] = useStepParam(`${param}_by`, rememberedBy());
  const [wareParam, setWare] = useStepParam(`${param}_ware`);
  const [typeParam, setType] = useStepParam(`${param}_type`);
  const [sellerParam, setSeller] = useStepParam(`${param}_seller`);
  const [q, setQ] = useStepParam(`${param}_q`);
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
    if (searching) return pickGroups(teas.filter(tea => matchesPick(tea, q)), by);
    if (by === 'type') return ware ? pickGroups(sold, 'type') : type ? [type] : types;
    if (!seller) return sellers;
    return type ? [{ ...seller, teas: type.teas }] : [seller];
  }, [searching, teas, q, by, ware, sold, type, types, seller, sellers]);

  // Out of All is a step, so the browser's Back returns to it; from one to the next stays on that step.
  const openType = (key: string | null) => setType(key, { refine: Boolean(typeParam && key) });
  const openSeller = (key: string | null) => { setAllFaces(false); setSeller(key, { refine: Boolean(sellerParam && key) }); };
  const showBy = (next: PickBy) => { rememberBy(next); setBy(next, { refine: true }); };
  const clear = () => setQ(null, { refine: true });

  const hidden = by === 'seller' && !allFaces && sellers.length > FACES + 1
    ? sellers.filter((group, at) => at >= FACES && group.key !== seller?.key) : [];
  const kindButtons = (groups: PickGroup[], total: number, className: string, label: string) => (
    <nav className={className} aria-label={label}>
      <button type="button" aria-pressed={!type && !searching} onClick={() => { clear(); openType(null); }}><span>All</span><em>{total}</em></button>
      {groups.map(group => (
        <button key={group.key} type="button" aria-pressed={!searching && group.key === type?.key} onClick={() => { if (searching) clear(); openType(group.key); }} data-testid="tea-pick-type">
          <span>{group.title}</span><em>{group.teas.length}</em>
        </button>
      ))}
    </nav>
  );

  return (
    <section className={`tea-pick ${rail ? 'tea-pick--rail' : ''}`} data-testid="tea-pick">
      <div className="tea-pick-bar">
        {hasTea && hasWare && (
          <div className="tea-pick-switch tea-pick-ware" role="group" aria-label="Tea or teaware">
            <button type="button" aria-pressed={!ware} onClick={() => setWare(null)}>Tea</button>
            <button type="button" aria-pressed={ware} onClick={() => setWare('1')}>Teaware</button>
          </div>
        )}
        <label className="tea-pick-search">
          <Search size={15} aria-hidden />
          <input type="search" value={q} onChange={event => setQ(event.target.value, { refine: true })} placeholder="Search" aria-label="Search teas" autoCapitalize="off" autoCorrect="off" />
        </label>
        {sellers.length > 0 && (
          <div className="tea-pick-switch tea-pick-by" role="group" aria-label="Show teas by">
            <button type="button" aria-pressed={by === 'type'} onClick={() => showBy('type')}>Type</button>
            <button type="button" aria-pressed={by === 'seller'} onClick={() => showBy('seller')}>Seller</button>
          </div>
        )}
      </div>
      <div className="tea-pick-side">
        {by === 'type' && types.length > 1 && kindButtons(types, sold.length, 'tea-pick-types', 'Types of tea')}
        {by === 'seller' && (
          <nav className="tea-pick-faces" aria-label="Sellers">
            <button type="button" aria-pressed={!seller && !searching} onClick={() => { clear(); openSeller(null); }}>
              <i className="tea-pick-all">All</i><span>All teas</span><em>{sold.length}</em>
            </button>
            {sellers.map(group => (
              <button key={group.key} type="button" aria-pressed={!searching && group.key === seller?.key} data-fold={hidden.includes(group) || undefined} data-testid="tea-pick-seller"
                onClick={() => { if (searching) clear(); setType(null, { refine: true }); openSeller(group.key); }}>
                <VendorFace name={group.title} photo={group.source?.photo} size={40} quiet label={group.source?.photo ? undefined : group.source?.code} />
                <span>{group.title}</span><em>{group.teas.length}</em>
              </button>
            ))}
            {hidden.length > 0 && (
              <button type="button" className="tea-pick-more" aria-expanded={false} onClick={() => setAllFaces(true)}>
                <i className="tea-pick-all">+{hidden.length}</i><span>More</span>
              </button>
            )}
          </nav>
        )}
      </div>
      <div className="tea-pick-list custom-scrollbar">
        {kinds.length > 1 && !searching && kindButtons(kinds, seller!.teas.length, 'tea-pick-kinds', `${seller!.title}'s teas`)}
        {searching && typed?.(q, clear)}
        {shown.map(group => (
          <section key={group.key} aria-label={group.title}>
            <header>
              {by === 'seller' && group.source && (group.source.photo
                ? <img src={mediaUrl(group.source.photo)} alt="" />
                : <i aria-hidden="true">{group.title.slice(0, 1)}</i>)}
              <h2>{group.title}</h2>
              {by === 'type' && TEA_TYPE_HAN[group.key] && <span className="tea-ledger-head-han" lang="zh" aria-hidden="true">{TEA_TYPE_HAN[group.key]}</span>}
              {group.source?.code && <span className="tea-pick-code">{group.source.code}</span>}
              <em>{count(group)}</em>
            </header>
            {group.teas.map(tea => (
              <Row key={tea.id} tea={tea} by={by} amounts={amounts} toggle={toggle} open={openRow === tea.id} onOpen={open => setOpenRow(open ? tea.id : null)} />
            ))}
          </section>
        ))}
        {shown.length === 0 && <p className="tea-pick-empty" role="status">{searching ? `Nothing called “${q.trim()}”` : 'Nothing to pick from yet'}</p>}
      </div>
    </section>
  );
};
