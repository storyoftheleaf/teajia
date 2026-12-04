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
 */

export type ShopBarVariant = 1 | 2 | 3;

export function readShopBarVariant(params: URLSearchParams): ShopBarVariant | null {
  const n = Number(params.get('bar'));
  return n === 1 || n === 2 || n === 3 ? n : null;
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
const STICKY = 'sticky top-[env(safe-area-inset-top)] z-sticky';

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
const Tabs: React.FC<{ head: ShopBarHead; look: 'serif' | 'caps' }> = ({ head, look }) => (
  <div role="tablist" aria-label="Shop shelves" className={`flex shrink-0 items-center ${look === 'serif' ? 'gap-4' : 'gap-3.5'}`}>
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
              ? `font-display text-ui-22 leading-none tracking-[0.02em] ${on ? 'text-tea-text' : 'text-tea-text-sec hover:text-tea-text'}`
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
const PriceMenu: React.FC<{ weight?: ShopBarFilters['weight'] }> = ({ weight }) => {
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
          <span className="num">{currency}{weight ? ` · ${weight.value}g` : ''}</span>
          <Icons.ChevronDown className={`h-3 w-3 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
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

interface BarProps { head: ShopBarHead; filters?: ShopBarFilters }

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
const ControlPanel: React.FC<BarProps & { anyActive: boolean }> = ({ head, filters, anyActive }) => {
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
      {filters && anyActive && (
        <div className="flex justify-start py-2">
          <Button type="button" variant="quiet" size="sm" onClick={filters.clear}>Clear filters</Button>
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

export const ShopBar: React.FC<BarProps> = props => (
  <>
    <h1 className="sr-only">Shop</h1>
    {props.head.variant === 1 ? <TwoHairlines {...props} /> : props.head.variant === 2 ? <TheSentence {...props} /> : <TheCapsule {...props} />}
  </>
);
