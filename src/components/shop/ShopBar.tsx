import React, { createContext, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { Icons } from '../Icons';
import { AnchoredMenu } from '../shared/AnchoredMenu';
import { BottomSheet } from '../shared/BottomSheet';
import { Button } from '../shared/Button';
import { useAppStore } from '../../lib/store';
import { useIsWide } from '../../admin/components/IndexRow';
import { CurrencySelect, CURRENCY_OPTIONS } from './CurrencySelect';

/**
 * The shop's one top bar, in three candidate shapes (preview: `?bar=1|2|3`).
 *
 * Today the shop stacks a page header (title, currency, cart, tabs, the
 * owner's Published / Unpublished) on a second sticky toolbar (filters, sort,
 * saved, search, price weight). This part draws all of it as ONE sticky band,
 * fed from two places: `head` from Shop.tsx (tabs, cart, stores, owner view)
 * and `filters` from TeaInventory.tsx (everything that narrows the list).
 *
 *   1  Two Hairlines   every control a visible word on two thin rows
 *   2  The Sentence    the title is the filter, written out; a fold tucks away
 *   3  The Capsule     one floating pill; the rest in one control panel
 *
 * Round two (Adrian: "make all 2 rows, think of notch on iphone, also teaware
 * needs to be shown"). Each is exactly two rows on a phone and never wraps,
 * shows Teaware beside Tea and Liked, and sticks under the iPhone status strip:
 *
 *   4  The Console     a row of small readouts, label over value, one tap each
 *   5  The Index       the tea types themselves are the second row, one tap
 *   6  The Counter     boxed shelves, an always-open search field, icon controls
 *
 * Round three merges 4 and 6 (Adrian: "ideally this bar is dynamic, so if I
 * click the search button, it opens up, but it's collapsed before that"):
 *
 *   7  The Drawer      one resting row; each mark opens its own drawer under it
 */

export type ShopBarVariant = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export function readShopBarVariant(params: URLSearchParams): ShopBarVariant | null {
  const n = Number(params.get('bar'));
  return n >= 1 && n <= 7 && Number.isInteger(n) ? (n as ShopBarVariant) : null;
}

interface Option { id: string; label: string }

/** One pick-one control. `''` is its resting choice where it has one. */
export interface ShopBarChoice {
  /** What the control is called at rest in small capitals: Type, Place. */
  name: string;
  /** What it reads at rest in a sentence: All tea, Everywhere. */
  rest: string;
  current: string;
  currentLabel: string;
  /** True when it narrows or reorders the list, so it is drawn gold. */
  changed: boolean;
  options: Option[];
  pick: (id: string) => void;
}

export interface ShopBarToggle { on: boolean; set: (on: boolean) => void }

export interface ShopBarFilters {
  type: ShopBarChoice;
  place?: ShopBarChoice;
  feeling?: ShopBarChoice;
  sort: ShopBarChoice;
  saved?: ShopBarToggle;
  bought?: ShopBarToggle;
  search: { text: string; set: (text: string) => void };
  weight: { value: 50 | 100; set: (grams: 50 | 100) => void };
  /** How many teas the list shows now. */
  count: number;
  clear: () => void;
}

/** What the Teaware shelf offers the bar in place of the tea filters. */
export interface ShopWareFilters {
  category: ShopBarChoice;
  view: ShopBarChoice;
  count: number;
  clear: () => void;
}

export interface ShopBarHead {
  variant: ShopBarVariant;
  tabs: Option[];
  activeTab: string;
  onTab: (id: string) => void;
  /** The owner's Published / Unpublished view. Absent for everyone else. */
  review?: { unpublished: boolean; set: (unpublished: boolean) => void };
  cart?: { count: number; open: () => void };
  stores?: { options: (Option & { sub?: string })[]; active: string; label: string; pick: (id: string) => void };
}

/** Shop.tsx provides the head; TeaInventory reads it and draws the bar with its filters. */
export const ShopBarHeadContext = createContext<ShopBarHead | null>(null);

const CAPS = 'text-ui-10 uppercase tracking-[0.15em]';
const tone = (on: boolean, open = false) =>
  on ? 'text-tea-gold' : open ? 'text-tea-text' : 'text-tea-text-sec hover:text-tea-text';
const BLEED = '-mx-4 px-4 md:-mx-10 md:px-6 lg:-mx-4 lg:px-4';
const STICKY = 'sticky top-[var(--safe-top,env(safe-area-inset-top))] z-sticky';

/* ───────────────────────── shared small parts ───────────────────────── */

const MenuRows: React.FC<{ options: Option[]; current: string; pick: (id: string) => void; close: () => void }> = ({ options, current, pick, close }) => (
  <>
    {options.map(option => (
      <button
        key={option.id || 'rest'}
        type="button"
        role="option"
        aria-selected={option.id === current}
        onClick={() => { pick(option.id); close(); }}
        className="flex min-h-tap w-full shrink-0 items-center justify-between gap-3 px-3 text-left text-ui-13 text-tea-text transition-colors hover:bg-tea-accent-sub"
      >
        <span>{option.label}</span>
        {option.id === current && <Icons.Check className="h-3.5 w-3.5 shrink-0 text-tea-gold" aria-hidden="true" />}
      </button>
    ))}
  </>
);

/** A word that opens its choices in a menu. Gold while it changes the list. */
const WordMenu: React.FC<{
  choice: ShopBarChoice;
  look?: 'caps' | 'serif';
  align?: 'left' | 'right';
  /** Sort has no resting name of its own: it always reads its value. */
  showValue?: boolean;
  chevron?: string;
}> = ({ choice, look = 'caps', align = 'left', showValue = false, chevron = '' }) => {
  const [open, setOpen] = useState(false);
  const word = look === 'serif'
    ? (choice.changed ? choice.currentLabel : choice.rest)
    : (choice.changed || showValue ? choice.currentLabel : choice.name);
  return (
    <AnchoredMenu
      align={align}
      width={208}
      className="max-h-[60vh] overflow-y-auto !bg-tea-elevated"
      role="listbox"
      open={open}
      onOpenChange={setOpen}
      trigger={props => (
        <button
          {...props}
          type="button"
          aria-label={`${choice.name}: ${choice.currentLabel}`}
          className={look === 'serif'
            ? `inline-flex min-h-tap items-center font-display text-ui-20 leading-none transition-colors ${choice.changed ? 'text-tea-gold' : 'text-tea-text hover:text-tea-gold-lt'}`
            : `inline-flex min-h-tap shrink-0 items-center gap-1 ${CAPS} transition-colors ${tone(choice.changed, open)}`}
        >
          {look === 'serif' ? (
            <span className={`border-b border-dotted pb-0.5 ${choice.changed ? 'border-tea-gold' : 'border-tea-text-dim'}`}>{word}</span>
          ) : (
            <>
              <span className="max-w-28 truncate">{word}</span>
              <Icons.ChevronDown className={`h-3 w-3 transition-transform ${open ? 'rotate-180' : ''} ${chevron}`} aria-hidden="true" />
            </>
          )}
        </button>
      )}
    >
      {close => <MenuRows options={choice.options} current={choice.current} pick={choice.pick} close={close} />}
    </AnchoredMenu>
  );
};

const ToggleWord: React.FC<{ label: string; toggle: ShopBarToggle; testId?: string }> = ({ label, toggle, testId }) => (
  <button
    type="button"
    aria-pressed={toggle.on}
    onClick={() => toggle.set(!toggle.on)}
    data-testid={testId}
    className={`inline-flex min-h-tap shrink-0 items-center ${CAPS} transition-colors ${tone(toggle.on)}`}
  >
    {label}
  </button>
);

/** Tea / Liked. Serif when the tabs stand in for the page title, capitals otherwise. */
const Tabs: React.FC<{ head: ShopBarHead; look: 'serif' | 'caps'; small?: boolean }> = ({ head, look, small = false }) => (
  <div role="tablist" aria-label="Shop shelves" className={`flex shrink-0 items-center ${small ? 'gap-3 min-[360px]:gap-3.5' : look === 'serif' ? 'gap-4' : 'gap-3.5'}`}>
    {head.tabs.map(tab => {
      const on = tab.id === head.activeTab;
      return (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={on}
          onClick={() => head.onTab(tab.id)}
          className={`relative inline-flex min-h-tap items-center transition-colors ${
            look === 'serif'
              ? `font-display ${small ? 'text-ui-18 min-[360px]:text-ui-20 lg:text-ui-22' : 'text-ui-22'} leading-none tracking-[0.02em] ${on ? 'text-tea-text' : 'text-tea-text-sec hover:text-tea-text'}`
              : `${CAPS} ${on ? 'text-tea-gold' : 'text-tea-text-sec hover:text-tea-text'}`
          }`}
        >
          {tab.label}
          {on && <span aria-hidden="true" className="absolute inset-x-0 bottom-1.5 h-px bg-tea-gold" />}
        </button>
      );
    })}
  </div>
);

/** The owner's view. One word on a phone (gold while unpublished), both words where there is room. */
const ReviewWords: React.FC<{ review: NonNullable<ShopBarHead['review']>; both?: string }> = ({ review, both = 'hidden lg:inline-flex' }) => (
  <div role="group" aria-label="Shop visibility" className="flex shrink-0 items-center gap-3.5">
    <button
      type="button"
      aria-pressed={!review.unpublished}
      onClick={() => review.set(false)}
      className={`${both} min-h-tap items-center ${CAPS} transition-colors ${tone(!review.unpublished)}`}
    >
      Published
    </button>
    <button
      type="button"
      aria-pressed={review.unpublished}
      onClick={() => review.set(!review.unpublished)}
      className={`inline-flex min-h-tap items-center ${CAPS} transition-colors ${tone(review.unpublished)}`}
    >
      Unpublished
    </button>
  </div>
);

const PriceSeg: React.FC<{ weight: ShopBarFilters['weight'] }> = ({ weight }) => (
  <div role="group" aria-label="Price weight" className="flex shrink-0 items-center overflow-hidden rounded-md border border-tea-border">
    {([50, 100] as const).map(grams => (
      <button
        key={grams}
        type="button"
        aria-pressed={weight.value === grams}
        onClick={() => weight.set(grams)}
        className={`num min-h-9 px-1.5 text-ui-10 uppercase tracking-wider sm:px-2.5 transition-colors ${
          weight.value === grams ? 'bg-tea-gold/10 text-tea-gold' : 'text-tea-text-sec hover:text-tea-text'
        }`}
      >
        {grams}g
      </button>
    ))}
  </div>
);

/** Currency and price weight as one word that shows both: "IDR · 50G". */
const PriceMenu: React.FC<{ weight?: ShopBarFilters['weight']; stores?: ShopBarHead['stores']; chevron?: boolean }> = ({ weight, stores, chevron = true }) => {
  const currency = useAppStore(s => s.currency);
  const setCurrency = useAppStore(s => s.setCurrency);
  const [open, setOpen] = useState(false);
  return (
    <AnchoredMenu
      align="right"
      width={224}
      className="max-h-[70vh] overflow-y-auto !bg-tea-elevated"
      open={open}
      onOpenChange={setOpen}
      trigger={props => (
        <button
          {...props}
          type="button"
          aria-label={`Prices in ${currency}${weight ? `, for ${weight.value} grams` : ''}`}
          className={`inline-flex min-h-tap shrink-0 items-center gap-1 ${CAPS} transition-colors ${tone(false, open)}`}
        >
          <span className="num">{currency}{weight ? <span className={chevron ? '' : 'hidden min-[360px]:inline'}>{` · ${weight.value}g`}</span> : null}</span>
          {chevron && <Icons.ChevronDown className={`h-3 w-3 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />}
        </button>
      )}
    >
      {close => (
        <>
          {weight && (
            <>
              <p className={`shrink-0 px-3 pb-1 pt-2 ${CAPS} text-tea-gold`}>Price for</p>
              <MenuRows
                options={[{ id: '50', label: '50 grams' }, { id: '100', label: '100 grams' }]}
                current={String(weight.value)}
                pick={id => weight.set(id === '100' ? 100 : 50)}
                close={close}
              />
              <div className="mx-3 my-1 h-px shrink-0 bg-tea-border" />
            </>
          )}
          <p className={`shrink-0 px-3 pb-1 pt-2 ${CAPS} text-tea-gold`}>Currency</p>
          <MenuRows
            options={CURRENCY_OPTIONS.map(option => ({ id: option.code, label: `${option.symbol}  ${option.label}` }))}
            current={currency}
            pick={id => setCurrency(id as typeof currency)}
            close={close}
          />
          {stores && (
            <>
              <div className="mx-3 my-1 h-px shrink-0 bg-tea-border" />
              <p className={`shrink-0 px-3 pb-1 pt-2 ${CAPS} text-tea-gold`}>Store</p>
              <MenuRows options={stores.options} current={stores.active} pick={stores.pick} close={close} />
            </>
          )}
        </>
      )}
    </AnchoredMenu>
  );
};

const StoreMenu: React.FC<{ stores: NonNullable<ShopBarHead['stores']> }> = ({ stores }) => {
  const [open, setOpen] = useState(false);
  return (
    <AnchoredMenu
      align="right"
      width={200}
      className="!bg-tea-elevated"
      role="listbox"
      open={open}
      onOpenChange={setOpen}
      trigger={props => (
        <button
          {...props}
          type="button"
          aria-label={`Choose store, currently ${stores.label}`}
          className={`inline-flex min-h-tap shrink-0 items-center gap-1 ${CAPS} transition-colors ${tone(false, open)}`}
        >
          <Icons.Location className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{stores.label}</span>
        </button>
      )}
    >
      {close => <MenuRows options={stores.options} current={stores.active} pick={stores.pick} close={close} />}
    </AnchoredMenu>
  );
};

const CartButton: React.FC<{ cart: NonNullable<ShopBarHead['cart']>; className?: string }> = ({ cart, className = '' }) => (
  <button
    type="button"
    onClick={cart.open}
    aria-label="Open shopping cart"
    className={`relative flex min-h-tap w-10 shrink-0 items-center justify-center rounded-md text-tea-text-sec transition-colors hover:text-tea-text lg:hidden ${className}`}
  >
    <Icons.Bag className="h-5 w-5" aria-hidden="true" />
    {cart.count > 0 && (
      <span className="cta-solid absolute right-0 top-1.5 flex h-4 w-4 items-center justify-center rounded-full text-ui-9 font-bold">
        {cart.count > 9 ? '9+' : cart.count}
      </span>
    )}
  </button>
);

const SearchButton: React.FC<{ onOpen: () => void; active: boolean }> = ({ onOpen, active }) => (
  <button
    type="button"
    aria-label="Search teas"
    onClick={onOpen}
    className={`flex min-h-tap w-10 shrink-0 items-center justify-center rounded-md transition-colors ${tone(active)}`}
  >
    <Icons.Search className="h-4 w-4" aria-hidden="true" />
  </button>
);

/** The search field, laid over the row it was opened from. Closing it clears it, as today. */
const SearchOver: React.FC<{ search: ShopBarFilters['search']; onClose: () => void; className?: string }> = ({ search, onClose, className = '' }) => (
  <div className={`absolute inset-0 z-10 flex items-center gap-2 bg-tea-bg ${className}`} data-testid="tea-shop-search" data-open="true">
    <Icons.Search className="ml-1 h-4 w-4 shrink-0 text-tea-gold" aria-hidden="true" />
    <input
      type="search"
      autoFocus
      value={search.text}
      onChange={event => search.set(event.target.value)}
      onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); search.set(''); onClose(); } }}
      placeholder="Search teas"
      aria-label="Search teas"
      className="h-full min-w-0 flex-1 appearance-none !border-0 bg-transparent text-ui-16 text-tea-text outline-none placeholder:text-tea-text-dim focus:!shadow-none focus:!outline-none [&::-webkit-search-cancel-button]:appearance-none"
      style={{ fontFamily: 'var(--font-body)' }}
    />
    <button
      type="button"
      aria-label="Close tea search"
      onClick={() => { search.set(''); onClose(); }}
      className="flex min-h-tap w-10 shrink-0 items-center justify-center text-tea-text-sec hover:text-tea-text"
    >
      <X className="h-4 w-4" aria-hidden="true" />
    </button>
  </div>
);

/** True while the reader is moving down the list; any move back up brings the fold back. */
function useReadingDown(): boolean {
  const [down, setDown] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 8) return;
      setDown(y > last && y > 96);
      last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return down;
}

interface BarProps { head: ShopBarHead; filters?: ShopBarFilters; ware?: ShopWareFilters }

/* ───────────────────────── 1 · Two Hairlines ───────────────────────── */

const TwoHairlines: React.FC<BarProps> = ({ head, filters }) => {
  const [searching, setSearching] = useState(false);
  return (
    <div data-testid="shop-bar" className={`${STICKY} ${BLEED} border-b border-tea-border bg-tea-bg/95 backdrop-blur-sm`}>
      <div className="lg:flex lg:min-h-14 lg:items-center lg:gap-x-8">
        {/* Line one: the shelves as the title, and what the whole shop answers to. */}
        <div className="relative flex min-h-tap flex-wrap items-center gap-x-2 lg:contents">
          <div className="lg:order-1"><Tabs head={head} look="serif" /></div>
          <div className="ml-auto flex items-center gap-x-2 lg:order-3 lg:gap-x-4">
            {head.review && <ReviewWords review={head.review} />}
            {filters && <SearchButton onOpen={() => setSearching(true)} active={filters.search.text !== ''} />}
            {head.stores && <StoreMenu stores={head.stores} />}
            <CurrencySelect look="word" />
            {head.cart && <CartButton cart={head.cart} className="-mr-2" />}
          </div>
          {searching && filters && <SearchOver search={filters.search} onClose={() => setSearching(false)} />}
        </div>
        {filters && (
          <>
            <div className="h-px bg-tea-border lg:hidden" />
            {/* Line two: what narrows the list. Wraps before it would ever scroll. */}
            <div className="flex min-h-tap flex-wrap items-center gap-x-2.5 min-[360px]:gap-x-3 lg:order-2 lg:gap-x-5">
              <WordMenu choice={filters.type} chevron="hidden sm:block" />
              {filters.place && <WordMenu choice={filters.place} chevron="hidden sm:block" />}
              {filters.feeling && <WordMenu choice={filters.feeling} chevron="hidden sm:block" />}
              <WordMenu choice={filters.sort} showValue chevron="hidden sm:block" />
              {filters.saved && <ToggleWord label="Saved" toggle={filters.saved} />}
              {filters.bought && <ToggleWord label="Bought" toggle={filters.bought} testId="shop-bought-toggle" />}
              <div className="ml-auto lg:ml-3"><PriceSeg weight={filters.weight} /></div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

/* ───────────────────────── 2 · The Sentence ───────────────────────── */

const Dot = () => <span aria-hidden="true" className="select-none text-ui-13 text-tea-gold">·</span>;

const TheSentence: React.FC<BarProps> = ({ head, filters }) => {
  const [searching, setSearching] = useState(false);
  const tucked = useReadingDown() && !searching;
  // The fold can wrap to a second line on a narrow phone; the room kept for it follows.
  const fold = useRef<HTMLDivElement>(null);
  const [foldHeight, setFoldHeight] = useState(44);
  useEffect(() => {
    const el = fold.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => setFoldHeight(Math.round(el.getBoundingClientRect().height)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <>
      <div data-testid="shop-bar" className={`${STICKY} ${BLEED} border-b border-tea-border bg-tea-bg lg:flex lg:items-center lg:gap-x-8`}>
        {/* The title is the filter, written out. Each underlined word opens its choices. */}
        <div className="relative z-10 flex min-h-tap items-center gap-x-1 bg-tea-bg lg:min-h-14 lg:flex-1">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2">
            {filters ? (
              <>
                {[filters.type, filters.place, filters.feeling].filter((choice): choice is ShopBarChoice => Boolean(choice)).map(choice => (
                  <span key={choice.name} className="inline-flex items-center gap-x-2">
                    <WordMenu choice={choice} look="serif" /><Dot />
                  </span>
                ))}
                <WordMenu choice={filters.sort} look="serif" />
              </>
            ) : (
              <span className="font-display text-ui-20 leading-none text-tea-text">
                {head.tabs.find(tab => tab.id === head.activeTab)?.label}
              </span>
            )}
          </div>
          {filters && <SearchButton onOpen={() => setSearching(true)} active={filters.search.text !== ''} />}
          {head.cart && <CartButton cart={head.cart} className="-mr-2" />}
          {searching && filters && <SearchOver search={filters.search} onClose={() => setSearching(false)} />}
        </div>
        {/* The fold: shelves and settings. On a phone it rests under the sentence
            and steps out of the way while the reader moves down the list. */}
        <div
          ref={fold}
          data-testid="shop-bar-fold"
          className={`absolute inset-x-0 top-full flex min-h-tap flex-wrap items-center gap-x-3.5 border-b border-tea-border bg-tea-bg px-4 transition-all duration-300 ease-out md:px-6 lg:static lg:min-h-0 lg:translate-y-0 lg:gap-x-5 lg:border-b-0 lg:px-0 lg:opacity-100 lg:pointer-events-auto ${
            tucked ? 'pointer-events-none -translate-y-3 opacity-0' : 'opacity-100'
          }`}
        >
          <Tabs head={head} look="caps" />
          {filters && (filters.saved || filters.bought) && <span aria-hidden="true" className="h-3 w-px bg-tea-border" />}
          {filters?.saved && <ToggleWord label="Saved" toggle={filters.saved} />}
          {filters?.bought && <ToggleWord label="Bought" toggle={filters.bought} testId="shop-bought-toggle" />}
          {head.review && <><span aria-hidden="true" className="h-3 w-px bg-tea-border" /><ReviewWords review={head.review} /></>}
          <div className="ml-auto flex items-center gap-x-3.5 lg:ml-3 lg:gap-x-5">
            {head.stores && <StoreMenu stores={head.stores} />}
            <PriceMenu weight={filters?.weight} />
          </div>
        </div>
      </div>
      {/* Room for the fold where the list begins, so it never covers the first tea. */}
      <div aria-hidden="true" className="lg:hidden" style={{ height: foldHeight }} />
    </>
  );
};

/* ───────────────────────── 3 · The Capsule ───────────────────────── */

const PanelSection: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="border-b border-tea-border py-2 last:border-b-0">
    <p className={`${CAPS} px-1 pb-0.5 text-tea-gold`}>{title}</p>
    <div className="flex flex-wrap gap-1">{children}</div>
  </div>
);

const Pill: React.FC<{ on: boolean; onClick: () => void; children: React.ReactNode }> = ({ on, onClick, children }) => (
  <button type="button" aria-pressed={on} onClick={onClick} className={`pill ${on ? 'pill-active' : ''}`}>{children}</button>
);

const ChoicePills: React.FC<{ choice: ShopBarChoice }> = ({ choice }) => (
  <PanelSection title={choice.name}>
    {choice.options.map(option => (
      <Pill key={option.id || 'rest'} on={option.id === choice.current} onClick={() => choice.pick(option.id)}>{option.label}</Pill>
    ))}
  </PanelSection>
);

/** Everything the bar does not show, on one panel: a sheet on a phone, a menu on a desk. */
const ControlPanel: React.FC<BarProps & { anyActive: boolean }> = ({ head, filters, ware, anyActive }) => {
  const currency = useAppStore(s => s.currency);
  const setCurrency = useAppStore(s => s.setCurrency);
  return (
    <div className="px-2" data-testid="shop-bar-panel">
      {head.review && (
        <PanelSection title="Showing">
          <Pill on={!head.review.unpublished} onClick={() => head.review?.set(false)}>Published</Pill>
          <Pill on={head.review.unpublished} onClick={() => head.review?.set(true)}>Unpublished</Pill>
        </PanelSection>
      )}
      {filters && (
        <>
          <ChoicePills choice={filters.type} />
          {filters.place && <ChoicePills choice={filters.place} />}
          {filters.feeling && <ChoicePills choice={filters.feeling} />}
          <ChoicePills choice={filters.sort} />
          {(filters.saved || filters.bought) && (
            <PanelSection title="Only">
              {filters.saved && <Pill on={filters.saved.on} onClick={() => filters.saved?.set(!filters.saved.on)}>Saved</Pill>}
              {filters.bought && <Pill on={filters.bought.on} onClick={() => filters.bought?.set(!filters.bought.on)}>Bought</Pill>}
            </PanelSection>
          )}
          <PanelSection title="Price for">
            <Pill on={filters.weight.value === 50} onClick={() => filters.weight.set(50)}>50g</Pill>
            <Pill on={filters.weight.value === 100} onClick={() => filters.weight.set(100)}>100g</Pill>
          </PanelSection>
        </>
      )}
      {ware && (
        <>
          <ChoicePills choice={ware.category} />
          <ChoicePills choice={ware.view} />
        </>
      )}
      <PanelSection title="Currency">
        {CURRENCY_OPTIONS.map(option => (
          <Pill key={option.code} on={option.code === currency} onClick={() => setCurrency(option.code)}>{option.code}</Pill>
        ))}
      </PanelSection>
      {head.stores && (
        <PanelSection title="Store">
          {head.stores.options.map(option => (
            <Pill key={option.id} on={option.id === head.stores?.active} onClick={() => head.stores?.pick(option.id)}>{option.label}</Pill>
          ))}
        </PanelSection>
      )}
      {(filters || ware) && anyActive && (
        <div className="flex justify-start py-2">
          <Button type="button" variant="quiet" size="sm" onClick={() => { filters?.clear(); ware?.clear(); }}>Clear filters</Button>
        </div>
      )}
    </div>
  );
};

const TheCapsule: React.FC<BarProps> = ({ head, filters }) => {
  const [searching, setSearching] = useState(false);
  const [panel, setPanel] = useState(false);
  const wide = useIsWide();
  const active = [
    head.review?.unpublished ? 'Unpublished' : null,
    filters?.type.changed ? filters.type.currentLabel : null,
    filters?.place?.changed ? filters.place.currentLabel : null,
    filters?.feeling?.changed ? filters.feeling.currentLabel : null,
    filters?.sort.changed ? filters.sort.currentLabel : null,
    filters?.saved?.on ? 'Saved' : null,
    filters?.bought?.on ? 'Bought' : null,
  ].filter((word): word is string => Boolean(word));
  const summary = (
    <span className={`min-w-0 flex-1 truncate text-left ${CAPS} ${active.length ? 'text-tea-gold' : 'text-tea-text-sec'}`}>
      {active.length ? active.join(' · ') : filters ? 'All' : ''}
    </span>
  );
  const slidersClass = `relative flex min-h-tap w-10 shrink-0 items-center justify-center rounded-full transition-colors ${tone(active.length > 0, panel)}`;
  const sliders = (
    <>
      <Icons.Filter className="h-4 w-4" aria-hidden="true" />
      {active.length > 0 && (
        <span className="cta-solid absolute right-0 top-1.5 flex h-4 w-4 items-center justify-center rounded-full text-ui-9 font-bold">{active.length}</span>
      )}
    </>
  );
  return (
    <div data-testid="shop-bar" className={`${STICKY} ${BLEED} pointer-events-none bg-gradient-to-b from-tea-bg from-60% to-transparent pb-2 pt-2`}>
      <div className="pointer-events-auto relative flex h-12 items-center gap-x-1 overflow-hidden rounded-full border border-tea-border bg-tea-elevated/90 pl-5 pr-2 shadow-lg backdrop-blur-md">
        <Tabs head={head} look="serif" />
        <span aria-hidden="true" className="mx-2 h-4 w-px shrink-0 bg-tea-border" />
        {wide ? (
          <>
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-5">
              {filters && (
                <>
                  <WordMenu choice={filters.type} />
                  {filters.place && <WordMenu choice={filters.place} />}
                  {filters.feeling && <WordMenu choice={filters.feeling} />}
                  <WordMenu choice={filters.sort} showValue />
                  {filters.saved && <ToggleWord label="Saved" toggle={filters.saved} />}
                  {filters.bought && <ToggleWord label="Bought" toggle={filters.bought} testId="shop-bought-toggle" />}
                </>
              )}
              {head.review && <ReviewWords review={head.review} />}
            </div>
            {filters && <PriceSeg weight={filters.weight} />}
            <span className="mx-2"><CurrencySelect look="word" /></span>
          </>
        ) : (
          <button type="button" onClick={() => setPanel(true)} aria-label="Open shop controls" className="flex min-h-tap min-w-0 flex-1 items-center">
            <span className="hidden min-w-0 flex-1 min-[360px]:flex">{summary}</span>
          </button>
        )}
        {filters && <SearchButton onOpen={() => setSearching(true)} active={filters.search.text !== ''} />}
        {wide ? (
          <AnchoredMenu
            align="right"
            width={440}
            className="max-h-[76vh] overflow-y-auto !bg-tea-elevated"
            open={panel}
            onOpenChange={setPanel}
            trigger={props => (
              <button {...props} type="button" aria-label="Shop controls" className={slidersClass}>{sliders}</button>
            )}
          >
            {() => <ControlPanel head={head} filters={filters} anyActive={active.length > 0} />}
          </AnchoredMenu>
        ) : (
          <button type="button" aria-label="Shop controls" aria-expanded={panel} onClick={() => setPanel(true)} className={slidersClass}>{sliders}</button>
        )}
        {head.cart && <CartButton cart={head.cart} />}
        {searching && filters && (
          <SearchOver search={filters.search} onClose={() => setSearching(false)} className="rounded-full !bg-tea-elevated pl-4 pr-1" />
        )}
      </div>
      {!wide && (
        <BottomSheet
          open={panel}
          onOpenChange={setPanel}
          title="Shop"
          description={filters ? `${filters.count} ${filters.count === 1 ? 'tea' : 'teas'}` : undefined}
          large
        >
          <ControlPanel head={head} filters={filters} anyActive={active.length > 0} />
        </BottomSheet>
      )}
    </div>
  );
};

/* ═════════════ Round two: two rows, Teaware, the iPhone status strip ═════════════ */

const ICON = 'relative flex h-11 w-9 shrink-0 items-center justify-center rounded-md transition-colors';

/** The owner's Unpublished view as one mark: gold while the unpublished shelf is showing. */
const ReviewEye: React.FC<{ review: NonNullable<ShopBarHead['review']> }> = ({ review }) => (
  <button
    type="button"
    aria-label="Unpublished"
    title={review.unpublished ? 'Showing unpublished. Show published' : 'Show unpublished'}
    aria-pressed={review.unpublished}
    onClick={() => review.set(!review.unpublished)}
    className={`${ICON} ${tone(review.unpublished)}`}
  >
    <Icons.EyeSlash className="h-4 w-4" aria-hidden="true" />
  </button>
);

const IconSearch: React.FC<{ onOpen: () => void; active: boolean }> = ({ onOpen, active }) => (
  <button type="button" aria-label="Search teas" onClick={onOpen} className={`${ICON} ${tone(active)}`}>
    <Icons.Search className="h-4 w-4" aria-hidden="true" />
  </button>
);

const IconCart: React.FC<{ cart: NonNullable<ShopBarHead['cart']> }> = ({ cart }) => (
  <button type="button" onClick={cart.open} aria-label="Open shopping cart" className={`${ICON} -mr-2 text-tea-text-sec hover:text-tea-text lg:hidden`}>
    <Icons.Bag className="h-5 w-5" aria-hidden="true" />
    {cart.count > 0 && (
      <span className="cta-solid absolute right-0 top-1.5 flex h-4 w-4 items-center justify-center rounded-full text-ui-9 font-bold">
        {cart.count > 9 ? '9+' : cart.count}
      </span>
    )}
  </button>
);

const BAR2 = `${STICKY} ${BLEED} border-b border-tea-border bg-tea-bg`;
const activeWords = (head: ShopBarHead, filters?: ShopBarFilters, ware?: ShopWareFilters): string[] => [
  head.review?.unpublished ? 'Unpublished' : null,
  filters?.type.changed ? filters.type.currentLabel : null,
  filters?.place?.changed ? filters.place.currentLabel : null,
  filters?.feeling?.changed ? filters.feeling.currentLabel : null,
  filters?.sort.changed ? filters.sort.currentLabel : null,
  filters?.saved?.on ? 'Saved' : null,
  filters?.bought?.on ? 'Bought' : null,
  ware?.category.changed ? ware.category.currentLabel : null,
].filter((word): word is string => Boolean(word));

/* ───────────────────────── 4 · The Console ───────────────────────── */

const CELL = 'flex h-11 w-full min-w-0 flex-col items-center justify-center gap-1 px-0.5 lg:w-auto lg:min-w-24 lg:px-5';
const CELL_LABEL = 'max-w-full truncate text-ui-9 uppercase leading-none tracking-[0.14em] text-tea-text-sec';
const cellValue = (on: boolean) => `max-w-full truncate font-display text-ui-14 leading-none transition-colors min-[390px]:text-ui-15 ${on ? 'text-tea-gold' : 'text-tea-text'}`;

const ReadoutMenu: React.FC<{ choice: ShopBarChoice; align?: 'left' | 'right' }> = ({ choice, align = 'left' }) => (
  <AnchoredMenu
    align={align}
    width={208}
    className="max-h-[60vh] overflow-y-auto !bg-tea-elevated"
    role="listbox"
    trigger={props => (
      <button {...props} type="button" aria-label={`${choice.name}: ${choice.currentLabel}`} className={CELL}>
        <span className={CELL_LABEL}>{choice.name}</span>
        <span className={cellValue(choice.changed)}>{choice.currentLabel}</span>
      </button>
    )}
  >
    {close => <MenuRows options={choice.options} current={choice.current} pick={choice.pick} close={close} />}
  </AnchoredMenu>
);

const ReadoutToggle: React.FC<{ label: string; toggle: ShopBarToggle; testId?: string }> = ({ label, toggle, testId }) => (
  <button type="button" aria-pressed={toggle.on} aria-label={`Only ${label.toLowerCase()}`} onClick={() => toggle.set(!toggle.on)} data-testid={testId} className={CELL}>
    <span className={CELL_LABEL}>Only</span>
    <span className={`max-w-full truncate font-display text-ui-14 leading-none transition-colors min-[390px]:text-ui-15 ${toggle.on ? 'text-tea-gold' : 'text-tea-text-sec'}`}>{label}</span>
  </button>
);

const TheConsole: React.FC<BarProps> = ({ head, filters, ware }) => {
  const [searching, setSearching] = useState(false);
  const cells: React.ReactNode[] = filters ? [
    <ReadoutMenu key="type" choice={filters.type} />,
    filters.place && <ReadoutMenu key="place" choice={filters.place} />,
    filters.feeling && <ReadoutMenu key="feeling" choice={filters.feeling} />,
    <ReadoutMenu key="sort" choice={filters.sort} align="right" />,
    filters.saved && <ReadoutToggle key="saved" label="Saved" toggle={filters.saved} />,
    filters.bought && <ReadoutToggle key="bought" label="Bought" toggle={filters.bought} testId="shop-bought-toggle" />,
  ].filter(Boolean) : ware ? [
    <ReadoutMenu key="category" choice={ware.category} />,
    <ReadoutMenu key="view" choice={ware.view} />,
  ] : [];
  return (
    <div data-testid="shop-bar" className={`${BAR2} lg:flex lg:items-center lg:gap-x-6`}>
      <div className="relative flex h-11 items-center lg:contents">
        <div className="lg:order-1"><Tabs head={head} look="caps" /></div>
        <div className="ml-auto flex items-center lg:order-3 lg:gap-x-2">
          {filters && <IconSearch onOpen={() => setSearching(true)} active={filters.search.text !== ''} />}
          {head.review && <ReviewEye review={head.review} />}
          <span className="pl-1.5"><PriceMenu weight={filters?.weight} stores={head.stores} chevron={false} /></span>
          {head.cart && <IconCart cart={head.cart} />}
        </div>
        {searching && filters && <SearchOver search={filters.search} onClose={() => setSearching(false)} />}
      </div>
      {cells.length > 0 && (
        <div data-testid="shop-bar-row2" className="grid auto-cols-fr grid-flow-col border-t border-tea-border lg:order-2 lg:flex lg:border-t-0">
          {cells.map((cell, index) => (
            <div key={index} className={`min-w-0 ${index > 0 ? 'border-l border-tea-border' : 'lg:border-l lg:border-tea-border'}`}>{cell}</div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ───────────────────────── 5 · The Index ───────────────────────── */

const TheIndex: React.FC<BarProps> = ({ head, filters, ware }) => {
  const [searching, setSearching] = useState(false);
  const [panel, setPanel] = useState(false);
  const wide = useIsWide();
  const strip = filters?.type ?? ware?.category;
  const active = activeWords(head, filters, ware);
  // The strip states its own choice, so the mark counts only what the panel holds.
  const hidden = active.length - (strip?.changed ? 1 : 0);
  const filterClass = `relative flex h-11 shrink-0 items-center gap-1.5 border-l border-tea-border pl-3 ${CAPS} transition-colors ${tone(hidden > 0, panel)}`;
  const filterMark = (
    <>
      <Icons.Filter className="h-4 w-4" aria-hidden="true" />
      <span className="hidden sm:inline">Filters</span>
      {hidden > 0 && <span className="cta-solid flex h-4 w-4 items-center justify-center rounded-full text-ui-9 font-bold">{hidden}</span>}
    </>
  );
  const panelBody = <ControlPanel head={head} filters={filters} ware={ware} anyActive={active.length > 0} />;
  return (
    <div data-testid="shop-bar" className={`${BAR2} lg:flex lg:h-14 lg:items-center lg:gap-x-8`}>
      <div className="relative flex h-11 items-center lg:contents">
        <div className="lg:order-1"><Tabs head={head} look="serif" small /></div>
        <div className="ml-auto flex items-center lg:order-3 lg:ml-0">
          {filters && <IconSearch onOpen={() => setSearching(true)} active={filters.search.text !== ''} />}
          {head.review && <ReviewEye review={head.review} />}
          <span className="hidden pl-1.5 min-[360px]:block"><CurrencySelect look="word" /></span>
          {head.cart && <IconCart cart={head.cart} />}
        </div>
        {searching && filters && <SearchOver search={filters.search} onClose={() => setSearching(false)} />}
      </div>
      <div data-testid="shop-bar-row2" className="flex h-11 min-w-0 items-center gap-x-3 border-t border-tea-border lg:order-2 lg:flex-1 lg:border-t-0">
        {/* One line of whole words: a type that does not fit is clipped, never wrapped, and is in Filters. */}
        <div className="flex h-11 min-w-0 flex-1 flex-wrap gap-x-3 overflow-hidden min-[390px]:gap-x-3.5 lg:gap-x-6">
          {strip?.options.map(option => {
            const on = option.id === strip.current;
            return (
              <button
                key={option.id || 'rest'}
                type="button"
                aria-pressed={on}
                onClick={() => strip.pick(on ? '' : option.id)}
                className={`relative h-11 shrink-0 items-center text-ui-10 uppercase tracking-[0.12em] transition-colors ${option.id ? 'inline-flex' : 'hidden min-[480px]:inline-flex'} ${on ? 'text-tea-gold' : 'text-tea-text-sec hover:text-tea-text'}`}
              >
                {/* "Pots & Kettles" reads "Pots" here; a phone has no All, tapping the gold word clears it. */}
                {option.label.split(' & ')[0]}
                {on && <span aria-hidden="true" className="absolute inset-x-0 bottom-2 h-px bg-tea-gold" />}
              </button>
            );
          })}
        </div>
        {wide ? (
          <AnchoredMenu
            align="right"
            width={440}
            className="max-h-[76vh] overflow-y-auto !bg-tea-elevated"
            open={panel}
            onOpenChange={setPanel}
            trigger={props => <button {...props} type="button" aria-label="Filters" className={filterClass}>{filterMark}</button>}
          >
            {() => panelBody}
          </AnchoredMenu>
        ) : (
          <button type="button" aria-label="Filters" aria-expanded={panel} onClick={() => setPanel(true)} className={filterClass}>{filterMark}</button>
        )}
      </div>
      {!wide && (
        <BottomSheet
          open={panel}
          onOpenChange={setPanel}
          title="Filters"
          description={filters ? `${filters.count} ${filters.count === 1 ? 'tea' : 'teas'}` : ware ? `${ware.count} ${ware.count === 1 ? 'piece' : 'pieces'}` : undefined}
          large
        >
          {panelBody}
        </BottomSheet>
      )}
    </div>
  );
};

/* ───────────────────────── 6 · The Counter ───────────────────────── */

const BoxTabs: React.FC<{ head: ShopBarHead }> = ({ head }) => (
  <div role="tablist" aria-label="Shop shelves" className="flex h-9 min-w-0 flex-1 overflow-hidden rounded-md border border-tea-border lg:w-80 lg:flex-none">
    {head.tabs.map((tab, index) => {
      const on = tab.id === head.activeTab;
      return (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={on}
          onClick={() => head.onTab(tab.id)}
          className={`min-w-0 flex-1 truncate px-1 text-ui-10 uppercase tracking-[0.12em] transition-colors ${index > 0 ? 'border-l border-tea-border' : ''} ${
            on ? 'bg-tea-gold/10 text-tea-gold' : 'text-tea-text-sec hover:text-tea-text'
          }`}
        >
          {tab.label}
        </button>
      );
    })}
  </div>
);

const TheCounter: React.FC<BarProps> = ({ head, filters, ware }) => {
  const narrowing = [filters?.type, filters?.place, filters?.feeling].filter((choice): choice is ShopBarChoice => Boolean(choice));
  const narrowed = narrowing.filter(choice => choice.changed).length;
  return (
    <div data-testid="shop-bar" className={`${BAR2} lg:flex lg:items-center lg:gap-x-4`}>
      <div className="flex h-11 items-center gap-x-2 lg:contents">
        <div className="flex min-w-0 flex-1 lg:order-1 lg:flex-none"><BoxTabs head={head} /></div>
        <div className="flex shrink-0 items-center lg:order-3">
          <span className="pl-1"><PriceMenu weight={filters?.weight} stores={head.stores} chevron={false} /></span>
          {!filters && !ware && head.review && <ReviewEye review={head.review} />}
          {head.cart && <IconCart cart={head.cart} />}
        </div>
      </div>
      <div data-testid="shop-bar-row2" className={`h-11 min-w-0 items-center gap-x-0.5 lg:order-2 lg:flex-1 ${filters || ware ? 'flex' : 'hidden lg:flex'}`}>
        {filters && (
          <>
            <label className="mr-1 flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md border border-tea-border bg-tea-surface px-2.5 focus-within:border-tea-gold lg:max-w-sm" data-testid="tea-shop-search">
              <Icons.Search className={`h-4 w-4 shrink-0 ${filters.search.text ? 'text-tea-gold' : 'text-tea-text-sec'}`} aria-hidden="true" />
              <input
                type="search"
                value={filters.search.text}
                onChange={event => filters.search.set(event.target.value)}
                placeholder="Search teas"
                aria-label="Search teas"
                className="h-full w-full min-w-0 flex-1 appearance-none !border-0 bg-transparent text-ui-16 text-tea-text outline-none placeholder:text-tea-text-sec focus:!shadow-none focus:!outline-none [&::-webkit-search-cancel-button]:appearance-none"
                style={{ fontFamily: 'var(--font-body)' }}
              />
              {filters.search.text !== '' && (
                <button type="button" aria-label="Clear search" onClick={() => filters.search.set('')} className="tap-target -mr-2.5 shrink-0 text-tea-text-sec hover:text-tea-text">
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </label>
            <AnchoredMenu
              align="right"
              width={320}
              className="max-h-[70vh] overflow-y-auto !bg-tea-elevated"
              trigger={props => (
                <button {...props} type="button" aria-label="Filter by type, place or feeling" className={`${ICON} ${tone(narrowed > 0)}`}>
                  <Icons.Filter className="h-4 w-4" aria-hidden="true" />
                  {narrowed > 0 && <span className="cta-solid absolute right-0 top-1.5 flex h-4 w-4 items-center justify-center rounded-full text-ui-9 font-bold">{narrowed}</span>}
                </button>
              )}
            >
              {() => (
                <div className="px-2" data-testid="shop-bar-panel">
                  {narrowing.map(choice => <ChoicePills key={choice.name} choice={choice} />)}
                </div>
              )}
            </AnchoredMenu>
            <AnchoredMenu
              align="right"
              width={208}
              className="!bg-tea-elevated"
              role="listbox"
              trigger={props => (
                <button {...props} type="button" aria-label={`Sort: ${filters.sort.currentLabel}`} className={`${ICON} ${tone(filters.sort.changed)}`}>
                  <Icons.ArrowUpDown className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            >
              {close => <MenuRows options={filters.sort.options} current={filters.sort.current} pick={filters.sort.pick} close={close} />}
            </AnchoredMenu>
            {filters.saved && (
              <button type="button" aria-label="Saved" title="Show saved teas only" aria-pressed={filters.saved.on} onClick={() => filters.saved?.set(!filters.saved.on)} className={`${ICON} ${tone(filters.saved.on)}`}>
                <Icons.Bookmark className="h-4 w-4" fill={filters.saved.on ? 'currentColor' : 'none'} aria-hidden="true" />
              </button>
            )}
            {filters.bought && (
              <button type="button" aria-label="Bought" title="Show the teas you bought" aria-pressed={filters.bought.on} onClick={() => filters.bought?.set(!filters.bought.on)} data-testid="shop-bought-toggle" className={`${ICON} ${tone(filters.bought.on)}`}>
                <Icons.Box className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </>
        )}
        {ware && (
          <>
            <AnchoredMenu
              align="left"
              width={240}
              className="!bg-tea-elevated"
              role="listbox"
              trigger={props => (
                <button {...props} type="button" aria-label={`Category: ${ware.category.currentLabel}`} className="mr-1 flex h-9 min-w-0 flex-1 items-center justify-between gap-2 rounded-md border border-tea-border bg-tea-surface px-2.5 lg:max-w-sm">
                  <span className={`${CAPS} text-tea-text-sec`}>Category</span>
                  <span className={`min-w-0 flex-1 truncate text-left font-display text-ui-16 ${ware.category.changed ? 'text-tea-gold' : 'text-tea-text'}`}>{ware.category.currentLabel}</span>
                  <Icons.ChevronDown className="h-3.5 w-3.5 shrink-0 text-tea-text-sec" aria-hidden="true" />
                </button>
              )}
            >
              {close => <MenuRows options={ware.category.options} current={ware.category.current} pick={ware.category.pick} close={close} />}
            </AnchoredMenu>
            {ware.view.options.map(option => (
              <button key={option.id} type="button" aria-label={`${option.label} view`} aria-pressed={ware.view.current === option.id} onClick={() => ware.view.pick(option.id)} className={`${ICON} ${tone(ware.view.current === option.id)}`}>
                {option.id === 'GRID' ? <Icons.Grid className="h-4 w-4" aria-hidden="true" /> : <Icons.List className="h-4 w-4" aria-hidden="true" />}
              </button>
            ))}
          </>
        )}
        {(filters || ware) && head.review && <ReviewEye review={head.review} />}
      </div>
    </div>
  );
};

/* ───────────────────────── 7 · The Drawer ───────────────────────── */

type DrawerId = 'search' | 'filter' | 'price' | 'saved';

/* A look preview only: the person's named collections are not wired to anything yet. */
const DEMO_COLLECTIONS = import.meta.env.DEV ? ['Morning oolongs', 'For gifts', 'Aged'] : [];

/** A mark on the resting row. Open, it is gold and reads as the way to close its drawer. */
const DrawerMark: React.FC<{
  label: string; open: boolean; lit?: boolean; count?: number; onClick: () => void; children: React.ReactNode;
}> = ({ label, open, lit = false, count = 0, onClick, children }) => (
  <button
    type="button"
    aria-label={open ? `Close ${label.toLowerCase()}` : label}
    aria-expanded={open}
    onClick={onClick}
    className={`relative flex h-12 w-8 shrink-0 items-center justify-center transition-colors sm:w-10 ${tone(open || lit)}`}
  >
    {open ? <X className="h-4 w-4" aria-hidden="true" /> : children}
    {!open && count > 0 && (
      <span className="cta-solid absolute right-0 top-2 flex h-4 w-4 items-center justify-center rounded-full text-ui-9 font-bold">{count}</span>
    )}
  </button>
);

const TheDrawer: React.FC<BarProps> = ({ head, filters, ware }) => {
  const currency = useAppStore(s => s.currency);
  const setCurrency = useAppStore(s => s.setCurrency);
  const onSaved = head.activeTab === 'collection';
  const [drawer, setDrawer] = useState<DrawerId | null>(onSaved ? 'saved' : null);
  // What the drawer last held, so it keeps its content while it closes.
  const [shown, setShown] = useState<DrawerId>(drawer ?? 'filter');
  const [collection, setCollection] = useState('');
  const open = (id: DrawerId) => { setShown(id); setDrawer(id); };
  const toggle = (id: DrawerId) => (drawer === id ? setDrawer(null) : open(id));

  // Moving down the list puts the drawer away; the gold count on the mark stays.
  useEffect(() => {
    if (!drawer) return undefined;
    const from = window.scrollY;
    const onScroll = () => { if (window.scrollY > from + 24) setDrawer(null); };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [drawer]);

  const narrowed = activeWords(head, filters, ware).length;
  const searchText = filters?.search.text ?? '';

  const cells: { node: React.ReactNode; wide?: boolean }[] = [
    ...(filters ? [
      { node: <ReadoutMenu choice={filters.type} /> },
      ...(filters.place ? [{ node: <ReadoutMenu choice={filters.place} /> }] : []),
      ...(filters.feeling ? [{ node: <ReadoutMenu choice={filters.feeling} /> }] : []),
      { node: <ReadoutMenu choice={filters.sort} align="right" /> },
      ...(filters.saved ? [{ node: <ReadoutToggle label="Saved" toggle={filters.saved} /> }] : []),
      ...(filters.bought ? [{ node: <ReadoutToggle label="Bought" toggle={filters.bought} testId="shop-bought-toggle" /> }] : []),
    ] : []),
    ...(ware ? [{ node: <ReadoutMenu choice={ware.category} /> }, { node: <ReadoutMenu choice={ware.view} /> }] : []),
    ...(head.review ? [{
      wide: true,
      node: (
        <button type="button" aria-pressed={head.review.unpublished} onClick={() => head.review?.set(!head.review.unpublished)} className={CELL}>
          <span className={CELL_LABEL}>Show</span>
          <span className={`max-w-full truncate font-display text-ui-14 leading-none transition-colors min-[390px]:text-ui-15 ${head.review.unpublished ? 'text-tea-gold' : 'text-tea-text-sec'}`}>Unpublished</span>
        </button>
      ),
    }] : []),
  ];

  const body: Record<DrawerId, React.ReactNode> = {
    search: filters && (
      <label className="flex h-9 w-full min-w-0 items-center gap-2 rounded-md border border-tea-border bg-tea-surface px-2.5 focus-within:border-tea-gold lg:max-w-xl" data-testid="tea-shop-search">
        <Icons.Search className="h-4 w-4 shrink-0 text-tea-text-sec" aria-hidden="true" />
        <input
          type="search"
          autoFocus={drawer === 'search'}
          value={searchText}
          onChange={event => filters.search.set(event.target.value)}
          onKeyDown={event => { if (event.key === 'Escape') { filters.search.set(''); setDrawer(null); } }}
          placeholder="Search teas"
          aria-label="Search teas"
          className="h-full w-full min-w-0 flex-1 appearance-none !border-0 bg-transparent text-ui-16 text-tea-text outline-none placeholder:text-tea-text-sec focus:!shadow-none focus:!outline-none [&::-webkit-search-cancel-button]:appearance-none"
          style={{ fontFamily: 'var(--font-body)' }}
        />
        {searchText !== '' && (
          <button type="button" aria-label="Clear search" onClick={() => filters.search.set('')} className="tap-target -mr-2.5 shrink-0 text-tea-text-sec hover:text-tea-text">
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </label>
    ),
    filter: (
      <div className="grid w-full auto-cols-fr grid-flow-col lg:flex lg:w-auto">
        {cells.map((cell, index) => (
          <div key={index} className={`min-w-0 ${cell.wide ? 'col-span-2' : ''} ${index > 0 ? 'border-l border-tea-border' : ''}`}>{cell.node}</div>
        ))}
      </div>
    ),
    price: (
      <div className="flex w-full items-center gap-x-3 lg:gap-x-5">
        <div role="group" aria-label="Currency" className="flex h-11 min-w-0 flex-1 flex-wrap gap-x-2.5 overflow-hidden min-[390px]:gap-x-3 lg:gap-x-5">
          {CURRENCY_OPTIONS.map(option => (
            <button
              key={option.code}
              type="button"
              aria-pressed={option.code === currency}
              onClick={() => setCurrency(option.code)}
              className={`relative inline-flex h-11 shrink-0 items-center text-ui-10 uppercase tracking-[0.12em] transition-colors ${option.code === currency ? 'text-tea-gold' : 'text-tea-text-sec hover:text-tea-text'}`}
            >
              {option.code}
              {option.code === currency && <span aria-hidden="true" className="absolute inset-x-0 bottom-2 h-px bg-tea-gold" />}
            </button>
          ))}
        </div>
        {head.stores && <StoreMenu stores={head.stores} />}
        {filters && <PriceSeg weight={filters.weight} />}
      </div>
    ),
    saved: (
      <div className="flex w-full items-center gap-x-2">
        <div className="flex h-11 min-w-0 flex-1 flex-wrap items-center gap-x-1.5 overflow-hidden">
        {[{ id: '', label: 'All saved' }, ...DEMO_COLLECTIONS.map(name => ({ id: name, label: name }))].map(chip => (
          <span key={chip.id || 'all'} className="flex h-11 shrink-0 items-center">
            <Button type="button" variant="chip" size="sm" aria-pressed={collection === chip.id} onClick={() => setCollection(chip.id)}>{chip.label}</Button>
          </span>
        ))}
        </div>
        <button type="button" aria-label="New collection" className={`inline-flex min-h-tap shrink-0 items-center gap-1 border-l border-tea-border pl-3 ${CAPS} text-tea-text-sec transition-colors hover:text-tea-gold`}>
          <Icons.Plus className="h-3.5 w-3.5" aria-hidden="true" />New<span className="hidden sm:inline">&nbsp;collection</span>
        </button>
      </div>
    ),
  };

  return (
    <div data-testid="shop-bar" className={`${BAR2} relative`}>
      <div className="flex h-12 items-center gap-x-1">
        <div role="tablist" aria-label="Shop shelves" className="mr-auto flex h-9 min-w-0 overflow-hidden rounded-md border border-tea-border">
          {head.tabs.map((tab, index) => {
            const on = tab.id === head.activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => head.onTab(tab.id)}
                className={`min-w-0 shrink-0 px-1 text-ui-9 uppercase tracking-[0.06em] transition-colors min-[360px]:px-1.5 min-[390px]:text-ui-10 min-[390px]:tracking-[0.08em] sm:px-4 lg:px-6 ${index > 0 ? 'border-l border-tea-border' : ''} ${
                  on ? 'bg-tea-gold/10 text-tea-gold' : 'text-tea-text-sec hover:text-tea-text'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        {filters && (
          <DrawerMark label="Search teas" open={drawer === 'search'} lit={searchText !== ''} onClick={() => toggle('search')}>
            <Icons.Search className="h-4 w-4" aria-hidden="true" />
          </DrawerMark>
        )}
        {onSaved ? (
          <DrawerMark label="Collections" open={drawer === 'saved'} lit={collection !== ''} onClick={() => toggle('saved')}>
            <Icons.Bookmark className="h-4 w-4" aria-hidden="true" />
          </DrawerMark>
        ) : cells.length > 0 && (
          <DrawerMark label="Filters" open={drawer === 'filter'} lit={narrowed > 0} count={narrowed} onClick={() => toggle('filter')}>
            <Icons.Filter className="h-4 w-4" aria-hidden="true" />
          </DrawerMark>
        )}
        {/* A keylined chip with a chevron, so it reads as something to press. */}
        <button
          type="button"
          aria-label={`Prices in ${currency}${filters ? `, for ${filters.weight.value} grams` : ''}`}
          aria-expanded={drawer === 'price'}
          onClick={() => toggle('price')}
          className={`num ml-0.5 inline-flex h-8 shrink-0 items-center gap-1 rounded-md border px-1.5 text-ui-10 uppercase tracking-[0.04em] sm:px-2.5 transition-colors ${
            drawer === 'price' ? 'border-tea-gold bg-tea-gold/10 text-tea-gold' : 'border-tea-border text-tea-text hover:border-tea-gold'
          }`}
        >
          <span>{currency}{filters ? <span className="hidden min-[360px]:inline">{` · ${filters.weight.value}g`}</span> : null}</span>
          <Icons.ChevronDown className={`h-3 w-3 transition-transform duration-200 motion-reduce:transition-none ${drawer === 'price' ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        {head.cart && <IconCart cart={head.cart} />}
      </div>
      {/* The drawer lies over the top of the list, so opening it never moves the page. */}
      <div
        data-testid="shop-bar-drawer"
        data-open={drawer !== null}
        inert={drawer === null}
        className={`absolute inset-x-0 top-full grid overflow-hidden bg-tea-bg px-4 transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none md:px-6 lg:px-4 ${
          drawer ? 'grid-rows-[1fr] border-b border-t border-tea-border opacity-100 shadow-lg' : 'pointer-events-none grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="min-h-0 overflow-hidden">
          <div key={shown} className="flex h-11 items-center animate-[fadeIn_0.18s_ease-out] motion-reduce:animate-none">
            {body[shown]}
          </div>
          <div className="h-2" />
        </div>
      </div>
    </div>
  );
};

/**
 * Dev only (`&notch=1`): an iPhone 15/16 Pro status bar drawn over the page, so
 * a screenshot shows how a bar sits under the clock and the Dynamic Island.
 * It sets `--safe-top`, which stands in for env(safe-area-inset-top) here.
 */
export const NotchPreview: React.FC = () => {
  useEffect(() => {
    document.documentElement.style.setProperty('--safe-top', '59px');
    return () => { document.documentElement.style.removeProperty('--safe-top'); };
  }, []);
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-priority h-[59px] text-tea-text" style={{ fontFamily: '-apple-system, "SF Pro Text", system-ui, sans-serif' }}>
      <span className="absolute left-[52px] top-[19px] text-ui-17 font-semibold leading-none">9:41</span>
      <span className="absolute left-1/2 top-[11px] h-[37px] w-[126px] -translate-x-1/2 rounded-full bg-black" />
      <span className="absolute right-[30px] top-[21px] flex items-center gap-[6px]">
        <svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="0.7" /><rect x="5" y="5.5" width="3" height="6.5" rx="0.7" /><rect x="10" y="3" width="3" height="9" rx="0.7" /><rect x="15" y="0" width="3" height="12" rx="0.7" /></svg>
        <svg width="16" height="12" viewBox="0 0 16 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M1.2 4.2a10 10 0 0 1 13.6 0" /><path d="M3.6 6.8a6.4 6.4 0 0 1 8.8 0" /><circle cx="8" cy="10" r="1.2" fill="currentColor" stroke="none" /></svg>
        <svg width="27" height="13" viewBox="0 0 27 13" fill="none"><rect x="0.5" y="0.5" width="23" height="12" rx="3.5" stroke="currentColor" opacity="0.4" /><rect x="2" y="2" width="20" height="9" rx="2" fill="currentColor" /><path d="M25 4.5v4c.8-.3 1.5-1 1.5-2s-.7-1.700-1.500-2z" fill="currentColor" opacity="0.4" /></svg>
      </span>
    </div>
  );
};

export const ShopBar: React.FC<BarProps> = props => (
  <>
    <h1 className="sr-only">Shop</h1>
    {props.head.variant === 1 ? <TwoHairlines {...props} />
      : props.head.variant === 2 ? <TheSentence {...props} />
      : props.head.variant === 3 ? <TheCapsule {...props} />
      : props.head.variant === 4 ? <TheConsole {...props} />
      : props.head.variant === 5 ? <TheIndex {...props} />
      : props.head.variant === 6 ? <TheCounter {...props} />
      : <TheDrawer {...props} />}
  </>
);
