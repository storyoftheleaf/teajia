// The invoice's tea grid (Adrian, 2026-12-06: "first the type of tea or the
// tea seller. I can toggle it... Then the teas inside of there. Then, when I
// pick it, I pick the quantity. Click add and then do it again. Doing it again
// has to be easy." He picked Fable's option 3, "One page"). Big tiles by type
// or by seller; a tile opens its teas in place, and every tea carries its
// usual amounts as buttons with their prices: one tap puts that amount on the
// invoice and the shelf stays open for the next tea.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../../components/shared/Button';
import { CapsTabs } from '../../components/shared/CapsTabs';
import { TeaSaveTile } from '../../components/shop/TeaSaveTile';
import { TeaQuantityPicker } from '../../components/shop/TeaQuantityPicker';
import { getTeaLedgerTones } from '../../designTokens';
import { useTheme } from '../../context/ThemeContext';
import { useStepParam } from '../../hooks/useStepParam';
import { wholePieceOf } from '../../lib/teaPricing';
import { fmtShopPrice } from '../../utils/formatNumber';
import { TEA_TYPES, inventoryTeaType } from '../../wisdom/vocabulary';
import type { EligibleQuickInvoiceSuggestion } from './QuickInvoiceModal';
import { invoiceAmountOptions, invoiceShopItem } from './invoiceLineAmounts';

type Tea = EligibleQuickInvoiceSuggestion;
export type InvoiceGridBy = 'type' | 'seller';
const CAPS = 'text-ui-10 uppercase tracking-[0.2em]';
const CHIP = 'flex min-h-tap min-w-0 flex-col items-center justify-center rounded-md border px-1 transition-colors';

export interface InvoiceTeaGroup { id: string; by: InvoiceGridBy; title: string; kicker: string; type: string; teas: Tea[] }

const TYPE_ORDER = [...TEA_TYPES.map(inventoryTeaType), 'Teaware'];
const typeTitle = (type: string) => type.replace(/ Puer$/, '');
const sellerKey = (tea: Tea) => tea.vendorCode?.toUpperCase() || (tea.vendorName ? `n:${tea.vendorName}` : 'none');
const vendorNumber = (code: string) => Number(code.replace(/\D/g, '')) || Infinity;

/** The teas gathered by type (the shop's order) or by seller (V number order, then name). */
export function invoiceTeaGroups(teas: Tea[], by: InvoiceGridBy): InvoiceTeaGroup[] {
  const groups = new Map<string, InvoiceTeaGroup>();
  for (const tea of teas) {
    const id = by === 'type' ? tea.product.type : sellerKey(tea);
    const group = groups.get(id) ?? (by === 'type'
      ? { id, by, title: typeTitle(id), kicker: '', type: id, teas: [] }
      : { id, by, title: tea.vendorName || 'No seller', kicker: tea.vendorCode?.toUpperCase() ?? '', type: tea.product.type, teas: [] });
    group.teas.push(tea);
    groups.set(id, group);
  }
  const list = [...groups.values()];
  for (const group of list) {
    group.teas.sort((a, b) => (a.teaNumber ?? Infinity) - (b.teaNumber ?? Infinity) || a.name.localeCompare(b.name));
  }
  return by === 'type'
    ? list.sort((a, b) => (TYPE_ORDER.indexOf(a.id) + 1 || 99) - (TYPE_ORDER.indexOf(b.id) + 1 || 99) || a.id.localeCompare(b.id))
    : list.sort((a, b) => vendorNumber(a.kicker) - vendorNumber(b.kicker) || a.title.localeCompare(b.title));
}

const left = (tea: Tea) => tea.eligibility.available_quantity;
const amountWords = (quantity: number, unit: 'g' | 'pcs') => unit === 'pcs' ? `${quantity} ${quantity === 1 ? 'piece' : 'pieces'}` : `${Number(quantity.toFixed(2))} g`;
const rateWords = (tea: Tea) => tea.price === null ? 'no price yet' : tea.unit === 'pcs' ? `${fmtShopPrice(tea.price)} each` : `$${tea.price.toFixed(2)} a gram`;
const leftWords = (tea: Tea) => left(tea) <= 0 ? 'none left' : tea.unit === 'pcs' ? `${Number(left(tea).toFixed(2))} left` : `${Number(left(tea).toFixed(2))} g left`;
const shortLabel = (label?: string) => label?.replace(/^The (.)/, (_, c: string) => c.toUpperCase());

/** The amounts shown on a row: 25 g, 50 g, 100 g and the whole piece when there is one; pieces for teaware. */
function quickAmounts(tea: Tea) {
  const options = invoiceAmountOptions(tea, tea.price ?? 0);
  if (tea.unit === 'pcs') return options.slice(0, 4);
  const piece = wholePieceOf(tea.product.form, tea.product.pieceWeightG)?.grams;
  const wanted = [25, 50, 100, piece].filter((grams): grams is number => grams != null);
  const picked = options.filter(option => wanted.includes(option.grams));
  return (picked.length >= 2 ? picked : options).slice(0, 4);
}

/** One tea with its amounts as buttons; a tap adds that amount. */
const QuickRow: React.FC<{ tea: Tea; onInvoice: number; onAdd: (tea: Tea, quantity: number) => void }> = ({ tea, onInvoice, onAdd }) => {
  const { theme } = useTheme();
  const tones = getTeaLedgerTones(tea.product.type, theme);
  const [flash, setFlash] = useState<number | null>(null);
  const [choosing, setChoosing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const options = useMemo(() => quickAmounts(tea), [tea]);
  const none = left(tea) <= 0;
  const add = (quantity: number) => {
    onAdd(tea, quantity);
    setFlash(quantity);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setFlash(null), 1200);
  };
  return (
    <div data-testid="invoice-grid-tea" className={`-mx-4 border-b border-tea-border px-4 py-3 ${none ? 'opacity-50' : ''}`}>
      <div className="flex items-center gap-2.5">
        <TeaSaveTile name={tea.name} saved={false} background={tones.markBg} savedColor={tones.savedBg}
          year={tea.product.year} type={tea.product.type} mark={tea.unit === 'pcs' ? 'Ware' : undefined} caption={tea.code ?? undefined} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-display text-ui-18 font-medium leading-tight text-tea-text">{tea.name}</h3>
          <p className={`truncate font-body text-ui-13 italic ${onInvoice ? 'text-tea-gold' : 'text-tea-text-sec'}`}>
            {onInvoice ? `On the invoice · ${amountWords(onInvoice, tea.unit)}` : `${rateWords(tea)} · ${leftWords(tea)}`}
          </p>
        </div>
      </div>
      {!none && (
        <div className="mt-2 grid grid-cols-5 gap-1.5">
          {options.map(option => (
            <button key={option.grams} type="button" onClick={() => add(option.grams)}
              aria-label={`Add ${option.label ?? `${option.grams} g`} of ${tea.name}`}
              className={`${CHIP} ${flash === option.grams ? 'border-tea-gold bg-tea-gold/10' : 'border-tea-border hover:border-tea-gold'}`}>
              {flash === option.grams ? <span className="text-ui-13 text-tea-gold-lt" aria-live="polite">Added</span> : (
                <>
                  <span className="num max-w-full truncate text-ui-13 leading-tight tabular-nums text-tea-text">{shortLabel(option.label) ?? `${option.grams} g`}</span>
                  <span className="num text-ui-12 leading-tight tabular-nums text-tea-text-dim">{tea.price === null ? '' : fmtShopPrice(option.totalUsd)}</span>
                </>
              )}
            </button>
          ))}
          {tea.unit === 'g' && (
            <button type="button" onClick={() => setChoosing(true)} aria-label={`Another amount of ${tea.name}`}
              className={`${CHIP} border-dashed border-tea-border text-ui-13 text-tea-text-sec hover:border-tea-gold`}>Other</button>
          )}
        </div>
      )}
      {choosing && (
        <TeaQuantityPicker item={invoiceShopItem(tea, tea.price ?? 0)} onClose={() => setChoosing(false)}
          onChooseGrams={grams => { setChoosing(false); add(grams); }} sentence="Choose an amount to add." />
      )}
    </div>
  );
};

/** A type or seller as a big tile on the liquor ground the shop's rows use. */
const GroupTile: React.FC<{ group: InvoiceTeaGroup; onInvoice: number; small: boolean; onOpen: () => void }> = ({ group, onInvoice, small, onOpen }) => {
  const { theme } = useTheme();
  const tones = getTeaLedgerTones(group.type, theme, group.by === 'type' ? 1.6 : 0.8);
  const inStock = group.teas.filter(tea => left(tea) > 0).length;
  const under = group.by === 'type'
    ? [...new Set(group.teas.map(tea => tea.vendorName).filter(Boolean))].join(', ')
    : [...new Set(group.teas.map(tea => typeTitle(tea.product.type)))].join(', ');
  return (
    <button type="button" onClick={onOpen} data-testid="invoice-grid-tile" aria-label={`${group.kicker ? `${group.kicker} ` : ''}${group.title}, ${inStock} in stock`}
      style={{ backgroundImage: `linear-gradient(135deg, ${tones.wash}, transparent 70%)` }}
      className={`relative flex min-w-0 flex-col justify-between rounded-md border border-tea-border text-left transition-colors hover:border-tea-gold active:bg-tea-accent-sub ${small ? 'h-[76px] p-2' : 'h-[104px] p-3'}`}>
      <span className="flex items-baseline justify-between gap-2">
        <span className={`${CAPS} text-tea-gold`}>{group.kicker}</span>
        <span className="num text-ui-11 tabular-nums text-tea-text-dim">{String(inStock).padStart(2, '0')}</span>
      </span>
      <span className="min-w-0">
        <span className={`block truncate font-display font-medium leading-tight text-tea-text ${small ? 'text-ui-16' : 'text-ui-22'}`}>{group.title}</span>
        {!small && (
          <span className={`block truncate font-body text-ui-12 italic ${onInvoice ? 'text-tea-gold' : 'text-tea-text-sec'}`}>
            {onInvoice ? `${onInvoice} on the invoice` : under}
          </span>
        )}
      </span>
      {small && onInvoice > 0 && <span aria-hidden className="absolute bottom-2 right-2 h-1.5 w-1.5 rounded-full bg-tea-gold" />}
    </button>
  );
};

interface Props {
  teas: Tea[];
  /** How much of a tea is on the invoice (0 when none). */
  amountOn: (productId: string) => number;
  onAdd: (tea: Tea, quantity: number) => void;
  /** Lines are on the invoice, so the tiles sit smaller to leave them room. */
  compact: boolean;
}

export const InvoiceTeaGrid: React.FC<Props> = ({ teas, amountOn, onAdd, compact }) => {
  const [byParam, setBy] = useStepParam('invoice_by', 'type');
  const [shelf, setShelf] = useStepParam('invoice_shelf');
  const by: InvoiceGridBy = byParam === 'seller' ? 'seller' : 'type';
  const groups = useMemo(() => invoiceTeaGroups(teas, by), [teas, by]);
  const group = shelf ? groups.find(item => item.id === shelf) ?? invoiceTeaGroups(teas, by === 'type' ? 'seller' : 'type').find(item => item.id === shelf) : undefined;

  if (group) return (
    <section data-testid="invoice-grid-shelf">
      <div className="flex items-center justify-between gap-3 pt-3">
        <h2 className="min-w-0 truncate font-display text-ui-24 font-normal tracking-[0.02em] text-tea-text">
          {group.kicker && <span className={`${CAPS} mr-2.5 align-middle text-tea-gold`}>{group.kicker}</span>}{group.title}
        </h2>
        <Button variant="quiet" size="sm" className="-mr-3 shrink-0" onClick={() => setShelf(null)}>{group.by === 'seller' ? 'All sellers' : 'All types'}</Button>
      </div>
      <div className="-mx-4 h-px bg-tea-gold/20" aria-hidden />
      {group.teas.map(tea => <QuickRow key={tea.productId} tea={tea} onInvoice={amountOn(tea.productId)} onAdd={onAdd} />)}
    </section>
  );

  return (
    <section className="pt-1" data-testid="invoice-grid">
      <CapsTabs
        ariaLabel="Show teas by"
        tabs={[{ id: 'type', label: 'Type' }, { id: 'seller', label: 'Seller' }]}
        active={by}
        // history: refine
        onChange={next => setBy(next, { refine: true })}
      />
      <div className={`mt-2 grid gap-2 ${compact ? 'grid-cols-3' : 'grid-cols-2'}`}>
        {groups.map(item => (
          <GroupTile key={item.id} group={item} small={compact}
            onInvoice={item.teas.filter(tea => amountOn(tea.productId) > 0).length}
            onOpen={() => setShelf(item.id)} />
        ))}
      </div>
    </section>
  );
};
