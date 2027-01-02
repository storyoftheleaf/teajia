import React, { createContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { Icons } from '../Icons';
import { AnchoredMenu } from '../shared/AnchoredMenu';
import { Button } from '../shared/Button';
import { useAppStore } from '../../lib/store';
import { CURRENCY_OPTIONS } from './CurrencySelect';
import { useShopPrice } from './shopPrice';
import { ShareCollectionButton } from './ShareCollection';

/**
 * The shop's one top bar (Adrian, 2026-12-04: "half as big or less without
 * losing any of the function", then "ideally this bar is dynamic, so if I
 * click the search button, it opens up, but it's collapsed before that").
 *
 * At rest it is one row under the iPhone status strip: the shelves in a box
 * (Tea, Teaware, Saved), then a mark for search, a mark for filters, the
 * currency chip and the cart. Each mark opens its own drawer under the row;
 * one drawer at a time, and moving down the list puts it away. Over a
 * list the drawer lies on top, so opening it never moves the page; on the
 * Saved shelf it starts open and sits in the page, so it hides nothing. While
 * filters are on and the drawer is shut, the filter mark carries a gold count.
 *
 * It is fed from two places: `head` from Shop.tsx (shelves, cart, stores, the
 * owner's view, the person's collections) through ShopBarHeadContext, and the
 * list's own controls from the shelf that draws it (`filters` from
 * TeaInventory, `ware` from TeawareCatalog). A storefront page has no head,
 * and gets the same marks without the shelves.
 */

interface Option { id: string; label: string }

/** One pick-one control. `''` is its resting choice where it has one. */

/** Keys that move the page; any other key (Escape closing a menu) is not the person scrolling. */
const SCROLL_KEYS = new Set(['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', ' ', 'Home', 'End']);
export interface ShopBarChoice {
  /** What the control is called: Type, Place. */
  name: string;
  current: string;
  currentLabel: string;
  /** True when it narrows or reorders the list, so it is drawn gold and counted. */
  changed: boolean;
  options: Option[];
  pick: (id: string) => void;
}

export interface ShopBarToggle { on: boolean; set: (on: boolean) => void }

/** What the tea shelf offers the bar. */
export interface ShopBarFilters {
  type: ShopBarChoice;
  place?: ShopBarChoice;
  feeling?: ShopBarChoice;
  sort: ShopBarChoice;
  /** Rows or squares (Adrian, 2026-12-19). */
  view?: ShopBarChoice;
  saved?: ShopBarToggle;
  bought?: ShopBarToggle;
  search: { text: string; set: (text: string) => void };
  weight: { value: 50 | 100; set: (grams: 50 | 100) => void };
}

/** What the teaware shelf offers the bar in place of the tea filters. */
export interface ShopWareFilters {
  category: ShopBarChoice;
  sort: ShopBarChoice;
  /** Rows or squares; absent where the list has only rows (a storefront). */
  view?: ShopBarChoice;
  search: { text: string; set: (text: string) => void };
}

export interface ShopBarHead {
  tabs: Option[];
  activeTab: string;
  onTab: (id: string) => void;
  /** A tag to open (Liu Bao, Dancong): each has its own address, which is what gets shared. Shown with the tea shelf's filters. */
  tag?: ShopBarChoice;
  /** The owner's Published / Unpublished view. Absent for everyone else. */
  review?: { unpublished: boolean; set: (unpublished: boolean) => void };
  cart?: { count: number; open: () => void };
  stores?: { options: Option[]; active: string; label: string; pick: (id: string) => void };
  /** The Saved shelf's drawer: "All kept" (id `''`) and the person's collections. */
  saved?: { options: Option[]; active: string; pick: (id: string) => void; make?: () => void };
}

/** Shop.tsx provides the head; the shelf that is showing reads it and draws the bar. */
export const ShopBarHeadContext = createContext<ShopBarHead | null>(null);

const CAPS = 'text-ui-11 uppercase tracking-[0.15em]';
const tone = (on: boolean) => (on ? 'text-tea-gold' : 'text-tea-text-sec hover:text-tea-text');
const count = (n: number) => (
  <span className="solid-mark absolute right-0 top-2 flex h-4 w-4 items-center justify-center rounded-full text-ui-9 font-bold">{n > 9 ? '9+' : n}</span>
);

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

/* A readout: a small label over its value. The cells sit on the hairline
   colour with a pixel between them, so the rules draw themselves and a row of
   cells that does not fit wraps to a second row of cells instead of clipping. */
const CELL = 'flex h-11 max-w-full flex-[1_0_auto] flex-col items-center justify-center gap-1 bg-tea-bg px-2.5 lg:flex-none lg:px-6';
const CELL_LABEL = 'text-ui-9 uppercase leading-none tracking-[0.14em] text-tea-text-sec';
const cellValue = (on: boolean, rest = 'text-tea-text') =>
  `max-w-full truncate whitespace-nowrap font-display text-ui-15 leading-none transition-colors ${on ? 'text-tea-gold' : rest}`;

const ReadoutMenu: React.FC<{ choice: ShopBarChoice }> = ({ choice }) => (
  <AnchoredMenu
    align="left"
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

const ReadoutToggle: React.FC<{ label: string; value: string; toggle: ShopBarToggle; testId?: string }> = ({ label, value, toggle, testId }) => (
  <button type="button" aria-pressed={toggle.on} aria-label={`${label} ${value.toLowerCase()}`} onClick={() => toggle.set(!toggle.on)} data-testid={testId} className={CELL}>
    <span className={CELL_LABEL}>{label}</span>
    <span className={cellValue(toggle.on, 'text-tea-text-sec')}>{value}</span>
  </button>
);

type DrawerId = 'search' | 'filter' | 'price' | 'saved';

/** A mark on the resting row. Open, it is gold and reads as the way to close its drawer. */
const DrawerMark: React.FC<{
  label: string; closeLabel: string; open: boolean; lit?: boolean; marked?: number; onClick: () => void; children: React.ReactNode;
}> = ({ label, closeLabel, open, lit = false, marked = 0, onClick, children }) => (
  <button
    type="button"
    aria-label={open ? closeLabel : label}
    aria-expanded={open}
    onClick={onClick}
    className={`relative flex h-12 w-8 shrink-0 items-center justify-center transition-colors sm:w-10 ${tone(open || lit)}`}
  >
    {open ? <X className="h-4 w-4" aria-hidden="true" /> : children}
    {!open && marked > 0 && count(marked)}
  </button>
);

export const ShopBar: React.FC<{
  head?: ShopBarHead | null; filters?: ShopBarFilters; ware?: ShopWareFilters;
}> = ({ head, filters, ware }) => {
  const { code: currency, currencyCodes } = useShopPrice();
  const setCurrency = useAppStore(s => s.setCurrency);
  const saved = head?.activeTab === 'collection' ? head.saved : undefined;
  // The four-shelf preview or larger type can put the tools on a second line.
  // Keep sticky tea headings and jump targets below the actual bar in that list.
  const bar = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const row = bar.current;
    const list = row?.parentElement;
    if (!row || !list || typeof ResizeObserver === 'undefined') return;
    const measure = () => list.style.setProperty('--shop-bar-h', `${row.offsetHeight}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => {
      observer.disconnect();
      list.style.removeProperty('--shop-bar-h');
    };
  }, []);
  const [drawer, setDrawer] = useState<DrawerId | null>(saved ? 'saved' : null);
  // What the drawer last held, so it keeps its content while it closes.
  const [shown, setShown] = useState<DrawerId>(drawer ?? 'filter');
  const toggle = (id: DrawerId) => {
    if (drawer === id) { setDrawer(null); return; }
    setShown(id);
    setDrawer(id);
  };

  // Moving down the list puts the drawer away; the gold count on the mark stays.
  // Only a scroll the person makes counts: a list that grows or shrinks under a
  // choice made in the drawer (Grid, a filter) moves the page by itself, and
  // that must not shut the drawer while they are still using it.
  useEffect(() => {
    if (!drawer) return undefined;
    const from = window.scrollY;
    let movedAt = 0;
    const onMove = () => { movedAt = Date.now(); };
    const onKey = (event: KeyboardEvent) => { if (SCROLL_KEYS.has(event.key)) onMove(); };
    const onScroll = () => {
      if (Date.now() - movedAt < 800 && window.scrollY > from + 24) setDrawer(null);
    };
    window.addEventListener('wheel', onMove, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('wheel', onMove);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll);
    };
  }, [drawer]);

  const review = head?.review;
  const choices = [filters?.type, filters && head?.tag, filters?.place, filters?.feeling, filters?.sort, filters?.view, ware?.category, ware?.sort, ware?.view]
    .filter((choice): choice is ShopBarChoice => Boolean(choice));
  const narrowed = choices.filter(choice => choice.changed).length
    + (filters?.saved?.on ? 1 : 0) + (filters?.bought?.on ? 1 : 0) + (review?.unpublished ? 1 : 0);
  const hasCells = choices.length > 0 || Boolean(review);
  const search = filters?.search ?? ware?.search;
  const searchWords = ware ? 'Search teaware' : 'Search teas';
  const searchText = search?.text ?? '';
  const closeSearch = () => { search?.set(''); setDrawer(null); };

  const body: Record<DrawerId, React.ReactNode> = {
    search: search && (
      <label className="flex h-11 w-full min-w-0 items-center gap-2 rounded-md border border-tea-border bg-tea-surface px-2.5 focus-within:border-tea-gold lg:max-w-xl" data-testid="tea-shop-search">
        <Icons.Search className="h-4 w-4 shrink-0 text-tea-text-sec" aria-hidden="true" />
        <input
          type="search"
          autoFocus={drawer === 'search'}
          value={searchText}
          onChange={event => search.set(event.target.value)}
          onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); closeSearch(); } }}
          placeholder={searchWords}
          aria-label={searchWords}
          className="h-full w-full min-w-0 flex-1 appearance-none !border-0 bg-transparent text-ui-16 text-tea-text outline-none placeholder:text-tea-text-sec focus:!shadow-none focus:!outline-none [&::-webkit-search-cancel-button]:appearance-none"
          style={{ fontFamily: 'var(--font-body)' }}
        />
      </label>
    ),
    filter: (
      <div className="flex w-full flex-wrap gap-px bg-tea-border lg:w-auto">
        {choices.map(choice => <ReadoutMenu key={choice.name} choice={choice} />)}
        {filters?.saved && <ReadoutToggle label="Only" value="Kept" toggle={filters.saved} />}
        {filters?.bought && <ReadoutToggle label="Only" value="Bought" toggle={filters.bought} testId="shop-bought-toggle" />}
        {review && <ReadoutToggle label="Show" value="Unpublished" toggle={{ on: review.unpublished, set: review.set }} />}
      </div>
    ),
    price: (
      <div className="flex w-full flex-wrap items-center gap-x-3 lg:gap-x-5">
        <div role="group" aria-label="Currency" className="flex min-w-0 flex-1 flex-wrap gap-x-2.5 min-[390px]:gap-x-3 lg:gap-x-5">
          {CURRENCY_OPTIONS.filter(option => currencyCodes.includes(option.code)).map(option => (
            <button
              key={option.code}
              type="button"
              aria-pressed={option.code === currency}
              title={option.label}
              onClick={() => setCurrency(option.code)}
              className={`relative inline-flex h-11 shrink-0 items-center text-ui-11 uppercase tracking-[0.12em] transition-colors ${tone(option.code === currency)}`}
            >
              {option.code}
              {option.code === currency && <span aria-hidden="true" className="absolute inset-x-0 bottom-2 h-px bg-tea-gold" />}
            </button>
          ))}
        </div>
        {head?.stores && (
          <AnchoredMenu
            align="right"
            width={200}
            className="!bg-tea-elevated"
            role="listbox"
            trigger={props => (
              <button {...props} type="button" aria-label={`Choose store, currently ${head.stores?.label}`} className={`inline-flex min-h-tap shrink-0 items-center gap-1 ${CAPS} ${tone(false)}`}>
                <Icons.Location className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{head.stores?.label}</span>
              </button>
            )}
          >
            {close => head.stores && <MenuRows options={head.stores.options} current={head.stores.active} pick={head.stores.pick} close={close} />}
          </AnchoredMenu>
        )}
        {filters && (
          <div role="group" aria-label="Price weight" className="flex shrink-0 items-center overflow-hidden rounded-md border border-tea-border">
            {([50, 100] as const).map(grams => (
              <button
                key={grams}
                type="button"
                aria-pressed={filters.weight.value === grams}
                onClick={() => filters.weight.set(grams)}
                className={`btn-chip${filters.weight.value === grams ? ' is-active' : ''}`}
              >
                {grams}g
              </button>
            ))}
          </div>
        )}
      </div>
    ),
    saved: saved && (
      <div className="flex w-full items-start gap-x-2">
        <div role="group" aria-label="Collections" className="flex max-h-36 min-w-0 flex-1 flex-wrap items-baseline gap-x-1.5 gap-y-1.5 overflow-y-auto">
          {saved.options.map(option => (
            <div key={option.id || 'all'} className="grid min-h-11 max-w-full shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center">
              <Button type="button" variant="chip" size="sm" className="max-w-full justify-self-start [&>span]:truncate" aria-pressed={saved.active === option.id} onClick={() => saved.pick(option.id)}>
                {option.label}
              </Button>
              {option.id && <ShareCollectionButton slug={option.id} title={option.label} />}
            </div>
          ))}
        </div>
        {saved.make && (
          <button type="button" aria-label="New collection" onClick={saved.make} className={`inline-flex min-h-tap shrink-0 items-center gap-1 border-l border-tea-border pl-3 ${CAPS} text-tea-text-sec transition-colors hover:text-tea-gold`}>
            <Icons.Plus className="h-3.5 w-3.5" aria-hidden="true" />New<span className="hidden sm:inline">&nbsp;collection</span>
          </button>
        )}
      </div>
    ),
  };

  return (
    /* Under a page header where there is one (its measured height), and under
       the status strip always: the strip is the page's own colour, fixed, so
       nothing shows through above the bar on an iPhone. */
    <div
      ref={bar}
      data-testid="shop-bar"
      className={`sticky ${head ? 'z-sticky' : 'z-dropdown'} shop-bar-bleed border-b border-tea-border bg-tea-bg ${head ? 'shop-bar-row' : ''}`}
      style={{ top: 'calc(var(--page-header-h, 0px) + var(--status-strip-h, 0px))' }}
    >
      <div className={`flex min-h-12 flex-wrap items-center gap-x-1 ${head ? 'lg:grid lg:grid-cols-[1fr_auto_1fr]' : ''}`}>
        {head && (
          /* Plain words with a gold line under the open shelf, not a boxed button group (Adrian, 2026-12-19).
             The first word stands on the list's own left edge (2026-12-23); each tab's tap reaches past its word.
             On a laptop this row is the site header's second row, its words centred and set as every section's are. */
          <div role="tablist" aria-label="Shop shelves" className="shop-shelves -ml-1.5 flex h-11 shrink-0 gap-2 pl-1.5 min-[390px]:gap-3 sm:gap-7 md:ml-0 md:pl-4 lg:col-start-2 lg:pl-0">
            {head.tabs.map(tab => {
              const on = tab.id === head.activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => head.onTab(tab.id)}
                  className={`relative min-w-0 shrink-0 border-b text-ui-11 uppercase tracking-[0.02em] transition-colors before:absolute before:-inset-x-1 min-[390px]:before:-inset-x-1.5 before:inset-y-0 before:content-[''] min-[420px]:tracking-[0.08em] sm:before:-inset-x-3.5 ${
                    on ? 'border-tea-gold text-tea-gold' : 'border-transparent text-tea-text-sec hover:text-tea-text'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}
        <div className="ml-auto flex shrink-0 items-center min-[420px]:gap-x-1 lg:col-start-3">
          {search && (
            <DrawerMark label={searchWords} closeLabel={ware ? 'Close teaware search' : 'Close tea search'} open={drawer === 'search'} lit={searchText !== ''} onClick={() => (drawer === 'search' ? closeSearch() : toggle('search'))}>
              <Icons.Search className="h-4 w-4" aria-hidden="true" />
            </DrawerMark>
          )}
          {saved ? (
            <DrawerMark label="Collections" closeLabel="Close collections" open={drawer === 'saved'} lit={saved.active !== ''} onClick={() => toggle('saved')}>
              <Icons.Bookmark className="h-4 w-4" aria-hidden="true" />
            </DrawerMark>
          ) : hasCells && (
            <DrawerMark label="Filters" closeLabel="Close filters" open={drawer === 'filter'} lit={narrowed > 0} marked={narrowed} onClick={() => toggle('filter')}>
              <Icons.Filter className="h-4 w-4" aria-hidden="true" />
            </DrawerMark>
          )}
          {/* Plain words with a chevron, so it reads as something to press without a second box beside the tabs. */}
          <button
            type="button"
            aria-label={`Prices in ${currency}${filters ? `, for ${filters.weight.value} grams` : ''}`}
            aria-expanded={drawer === 'price'}
            onClick={() => toggle('price')}
            className="group inline-flex h-11 min-w-11 shrink-0 items-center justify-center min-[390px]:ml-0.5 lg:mr-1.5"
          >
            <span
              className={`num inline-flex h-8 items-center gap-1 px-1 text-ui-11 uppercase tracking-[0.04em] transition-colors sm:px-2.5 ${
                drawer === 'price' ? 'text-tea-gold' : 'text-tea-text group-hover:text-tea-gold-lt'
              }`}
            >
              <span>{currency}{filters ? <span className={head && head.tabs.length > 3 ? 'hidden min-[440px]:inline' : 'hidden min-[375px]:inline'}>{` · ${filters.weight.value}g`}</span> : null}</span>
              <Icons.ChevronDown className={`hidden h-3 w-3 transition-transform duration-200 motion-reduce:transition-none min-[390px]:block ${drawer === 'price' ? 'rotate-180' : ''}`} aria-hidden="true" />
            </span>
          </button>
          {head?.cart && (
            <button type="button" onClick={head.cart.open} aria-label="Open shopping cart" className="relative -mr-2 flex h-12 w-9 shrink-0 items-center justify-center text-tea-text-sec transition-colors hover:text-tea-text lg:hidden">
              <Icons.Bag className="h-5 w-5" aria-hidden="true" />
              {head.cart.count > 0 && count(head.cart.count)}
            </button>
          )}
        </div>
      </div>
      <div
        data-testid="shop-bar-drawer"
        data-open={drawer !== null}
        inert={drawer === null}
        className={`${saved ? '-mx-4 md:-mx-6 lg:-mx-4' : 'absolute inset-x-0 top-full'} ${head ? 'shop-bar-row' : ''} grid overflow-hidden bg-tea-bg px-4 transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none md:px-6 lg:px-4 ${
          drawer ? 'grid-rows-[1fr] border-b border-t border-tea-border opacity-100 shadow-lg' : 'pointer-events-none grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="min-h-0 overflow-hidden">
          <div key={shown} className="flex min-h-11 items-center pt-2 animate-[fadeIn_0.18s_ease-out] motion-reduce:animate-none">
            {drawer !== null || shown !== 'search' ? body[shown] : null}
          </div>
          <div className="h-2" />
        </div>
      </div>
    </div>
  );
};
