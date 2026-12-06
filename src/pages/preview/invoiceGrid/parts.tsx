// The parts all three options share: the sheet's head with the invoice
// number, the type or seller tiles, the free-words line, the lines as the
// shop's rows, and opening an unpaid invoice by its number.
import React, { useMemo, useRef, useState } from 'react';
import { ChevronDown, Plus, X } from 'lucide-react';
import { Button } from '../../../components/shared/Button';
import { Modal } from '../../../components/shared/Modal';
import { TeaSaveTile } from '../../../components/shop/TeaSaveTile';
import { TeaLedgerRow } from '../../../components/shop/TeaLedger';
import { InvoiceLineRow } from '../../../admin/components/InvoiceLineRow';
import { enteredNumber } from '../../../admin/productUpdatePayload';
import { getTeaLedgerTones } from '../../../designTokens';
import { useTheme } from '../../../context/ThemeContext';
import type { EligibleQuickInvoiceSuggestion } from '../../../admin/components/QuickInvoiceModal';
import { OPEN_INVOICES, SELLERS, TEAS, TYPE_ORDER, teaByCode, teaById } from './fixtures';
import { amountWords, leftWords, lineTotal, money, readInvoiceNumber, totalFor, useDraft, type DraftLine } from './draft';
import { readWords } from './words';

export type Tea = EligibleQuickInvoiceSuggestion;
export type By = 'type' | 'seller';
export const CAPS = 'text-ui-10 uppercase tracking-[0.2em]';
const FIELD = 'border-0 border-b border-tea-border bg-transparent p-0 text-tea-text outline-none focus:border-tea-gold focus:ring-0 focus:!shadow-none focus:!outline-none';

export interface Group { id: string; by: By; title: string; kicker: string; type: string; teas: Tea[] }

const shortType = (type: string) => type.replace(/ Puer$/, '');
export function groupsBy(by: By): Group[] {
  return by === 'seller'
    ? SELLERS.map(seller => {
        const teas = TEAS.filter(tea => tea.vendorCode === seller.code);
        return { id: seller.code, by, title: seller.name, kicker: seller.code, type: teas[0]?.product.type ?? 'Misc', teas };
      })
    : TYPE_ORDER.map(type => ({ id: type, by, title: shortType(type), kicker: '', type, teas: TEAS.filter(tea => tea.product.type === type) }));
}
export const findGroup = (id: string): Group | undefined => [...groupsBy('seller'), ...groupsBy('type')].find(group => group.id === id);

/** The sheet's head: who it is for, and the invoice number, which opens another invoice. */
export const Head: React.FC<{ onNumber: () => void }> = ({ onNumber }) => {
  const draft = useDraft();
  return (
    <header className="shrink-0 border-b border-tea-border bg-tea-bg px-4 pb-2.5 pt-2.5" data-testid="invoice-head">
      <div className="flex items-center gap-1.5">
        <Button variant="icon" aria-label="Close" className="-ml-2.5 shrink-0"><X size={18} /></Button>
        <div className="min-w-0 flex-1">
          <p className={`${CAPS} text-tea-gold`}>{draft.opened ? `Unpaid, ${draft.opened.date}` : 'New invoice'}</p>
          <h1 className="truncate font-display text-ui-24 font-medium leading-tight text-tea-text">For {draft.customer}</h1>
        </div>
        <Button variant="plain" onClick={onNumber} aria-label={`Invoice ${draft.number}. Open another invoice`} data-testid="invoice-number"
          className="tap-target shrink-0 gap-1.5 rounded-md border border-tea-border px-2.5 text-tea-text-sec hover:border-tea-gold">
          <span className="num text-ui-13 font-medium tabular-nums text-tea-text">{draft.number}</span>
          <ChevronDown size={12} aria-hidden />
        </Button>
      </div>
    </header>
  );
};

/** Type or Seller, drawn as the shop's own shelf tabs. */
export const ByToggle: React.FC<{ by: By; onBy: (by: By) => void }> = ({ by, onBy }) => (
  <div role="tablist" aria-label="Group teas by" className="flex h-11 overflow-hidden rounded-md border border-tea-border">
    {(['type', 'seller'] as const).map((id, index) => (
      <button key={id} type="button" role="tab" aria-selected={by === id} onClick={() => onBy(id)}
        className={`flex-1 px-4 ${CAPS} transition-colors ${index > 0 ? 'border-l border-tea-border' : ''} ${by === id ? 'bg-tea-gold/10 text-tea-gold' : 'text-tea-text-sec hover:text-tea-text'}`}>
        {id === 'type' ? 'Type' : 'Seller'}
      </button>
    ))}
  </div>
);

/** One type or seller as a tile, on the liquor ground the shop's rows use. */
export const GroupTile: React.FC<{ group: Group; onOpen: () => void; size?: 'big' | 'small' }> = ({ group, onOpen, size = 'big' }) => {
  const { theme } = useTheme();
  const draft = useDraft();
  const tones = getTeaLedgerTones(group.type, theme, group.by === 'type' ? 1.6 : 0.8);
  const on = group.teas.filter(tea => draft.onInvoice(tea.productId) > 0).length;
  const inStock = group.teas.filter(tea => tea.eligibility.available_quantity > 0).length;
  const big = size === 'big';
  return (
    <button type="button" onClick={onOpen} data-testid="group-tile" aria-label={`${group.kicker} ${group.title}, ${inStock} in stock`}
      style={{ backgroundImage: `linear-gradient(135deg, ${tones.wash}, transparent 70%)` }}
      className={`relative flex min-w-0 flex-col justify-between rounded-md border border-tea-border text-left transition-colors hover:border-tea-gold active:bg-tea-accent-sub ${big ? 'h-[104px] p-3' : 'h-[76px] p-2'}`}>
      <span className="flex items-baseline justify-between gap-2">
        <span className={`${CAPS} text-tea-gold`}>{group.kicker}</span>
        <span className="num text-ui-11 tabular-nums text-tea-text-dim">{String(inStock).padStart(2, '0')}</span>
      </span>
      <span className="min-w-0">
        <span className={`block truncate font-display font-medium leading-tight text-tea-text ${big ? 'text-ui-22' : 'text-ui-16'}`}>{group.title}</span>
        {big && (
          <span className={`block truncate font-body text-ui-12 italic ${on ? 'text-tea-gold' : 'text-tea-text-sec'}`}>
            {on ? `${on} on the invoice` : group.by === 'seller' ? SELLERS.find(seller => seller.code === group.id)?.place : [...new Set(group.teas.map(tea => tea.vendorName))].join(', ')}
          </span>
        )}
      </span>
      {!big && on > 0 && <span aria-hidden className="absolute bottom-2 right-2 h-1.5 w-1.5 rounded-full bg-tea-gold" />}
    </button>
  );
};

/** The shop's tile for a tea: its year or kind over its code. */
export const TeaTile: React.FC<{ tea: Tea }> = ({ tea }) => {
  const { theme } = useTheme();
  const tones = getTeaLedgerTones(tea.product.type, theme);
  return <TeaSaveTile name={tea.name} saved={false} background={tones.markBg} savedColor={tones.savedBg}
    year={tea.product.year} type={tea.product.type} mark={tea.unit === 'pcs' ? 'Ware' : undefined} caption={tea.code ?? undefined} />;
};

/** The free-words line. It says what the words will add before they are added. */
export const WordsLine: React.FC<{ onOpenInvoice: (number: string) => void; placeholder?: string; bare?: boolean }> = ({ onOpenInvoice, placeholder, bare }) => {
  const draft = useDraft();
  const [text, setText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const result = useMemo(() => readWords(text, TEAS), [text]);
  const add = () => {
    if (!result) return;
    if (result.kind === 'tea') draft.addTea(result.tea, result.quantity);
    else if (result.kind === 'hand') draft.addByHand(result.name, result.quantity, result.price);
    else if (result.known) onOpenInvoice(result.number);
    else return;
    setText('');
    inputRef.current?.focus();
  };
  const says = !result ? null
    : result.kind === 'tea' ? { name: result.tea.name, rest: `${amountWords(result.quantity, result.tea.unit)} · ${result.tea.code}`, total: money(totalFor(result.tea, result.tea.price ?? 0, result.quantity)), action: 'Add' }
    : result.kind === 'hand' ? { name: result.name, rest: `${amountWords(result.quantity, 'pcs')} at $${result.price} each · by hand`, total: money(result.quantity * result.price), action: 'Add' }
    : result.known ? { name: result.number, rest: `${OPEN_INVOICES.find(invoice => invoice.number === result.number)?.customer} · unpaid`, total: '', action: 'Open' }
    : { name: result.number, rest: 'No unpaid invoice with this number', total: '', action: '' };
  return (
    <div data-testid="words-line">
      <div className="flex items-center gap-2.5">
        {!bare && (
          <span aria-hidden className="tea-save-tile border border-dashed border-tea-border bg-transparent text-tea-text-sec">
            <span className="tea-save-tile-year"><Plus size={14} /></span>
            <span className="tea-save-tile-action label-caps">Say it</span>
          </span>
        )}
        <input ref={inputRef} value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
          placeholder={placeholder ?? 'V1T2 50g, or teapot at $100'} aria-label="Add a line in words" autoCapitalize="off" autoCorrect="off" enterKeyHint="done"
          className={`min-h-tap min-w-0 flex-1 px-0 font-display text-ui-18 placeholder:text-tea-text-dim ${FIELD}`} />
      </div>
      {text.trim() && (
        <div className="mt-1.5 flex items-center gap-2.5 rounded-md border border-tea-border bg-tea-elevated px-3 py-2" data-testid="words-says">
          {says ? (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-display text-ui-18 font-medium leading-tight text-tea-text">{says.name}</span>
                <span className="block truncate font-body text-ui-13 italic text-tea-text-sec">{says.rest}</span>
              </span>
              {says.total && <span className="num shrink-0 text-ui-13 font-medium tabular-nums text-tea-text">{says.total}</span>}
              {says.action && <Button size="sm" className="shrink-0" onMouseDown={e => e.preventDefault()} onClick={add}>{says.action}</Button>}
            </>
          ) : (
            <p className="font-body text-ui-13 italic text-tea-text-sec">Say a code and an amount, or a thing and its price.</p>
          )}
        </div>
      )}
    </div>
  );
};

/** A line typed by hand, as the shop's row: so many at so much each. */
const HandLine: React.FC<{ line: DraftLine }> = ({ line }) => {
  const draft = useDraft();
  return (
    <div data-testid="invoice-line">
      <TeaLedgerRow item={{ name: line.name, year: '', type: 'Teaware', origin: '' }} showType={false} saved={false}
        onToggleSave={() => draft.remove(line.id)} tileAction="Remove" mark="Hand" label="By hand"
        below={
          <p className="font-body text-ui-13 italic text-tea-text-sec">
            <input type="number" min={1} step={1} inputMode="numeric" aria-label="How many" value={line.quantity}
              onChange={e => draft.setQuantity(line.id, Math.max(1, enteredNumber(e.target.value) ?? 1))}
              className={`mx-0.5 w-9 text-center font-body text-ui-16 not-italic ${FIELD}`} />
            at $
            <input type="number" min={0} step={0.01} inputMode="decimal" aria-label="Price each (USD)" value={line.price ?? ''}
              onChange={e => draft.setPrice(line.id, enteredNumber(e.target.value))}
              className={`mx-0.5 w-16 text-center font-body text-ui-16 not-italic ${FIELD}`} />
            each
          </p>
        }
        trailing={<span className="flex h-9 w-[92px] items-center justify-center rounded-md border border-tea-border num text-ui-12 font-medium tabular-nums text-tea-text">{money(lineTotal(line))}</span>} />
    </div>
  );
};

/** The invoice's lines as the New Invoice sheet draws them today (InvoiceLineRow), price and amount on the line. */
export const Lines: React.FC = () => {
  const draft = useDraft();
  return (
    <div className="px-4">
      {draft.lines.map(line => {
        const tea = line.productId ? teaById.get(line.productId) : undefined;
        return tea
          ? <InvoiceLineRow key={line.id} linked={tea} quantity={line.quantity} price={line.price} curve={!!line.curve}
              stockLine={line.saved ? 'Already on it' : leftWords(tea)}
              onQuantity={quantity => draft.setQuantity(line.id, quantity)} onPrice={price => draft.setPrice(line.id, price)} onRemove={() => draft.remove(line.id)} />
          : <HandLine key={line.id} line={line} />;
      })}
    </div>
  );
};

/** Total and the one send button. The wording is a placeholder for the sheet's own footer. */
export const SendFoot: React.FC<{ className?: string }> = ({ className = '' }) => {
  const draft = useDraft();
  const first = draft.customer.split(' ')[0];
  return (
    <div className={className}>
      <div className="flex items-baseline justify-between py-3">
        <span className={`${CAPS} text-tea-text-sec`}>Total</span>
        <span className="font-display text-ui-26 leading-none tabular-nums text-tea-text">{money(draft.total)}</span>
      </div>
      <Button size="lg" fullWidth disabled={draft.fresh === 0} data-testid="invoice-send">
        {draft.opened ? `Add ${draft.fresh} ${draft.fresh === 1 ? 'line' : 'lines'} to ${draft.number}` : `Send to ${first} on WhatsApp · ${money(draft.total)}`}
      </Button>
    </div>
  );
};

/** Open an unpaid invoice by its number and keep adding to it. */
export const OpenInvoice: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const draft = useDraft();
  const [text, setText] = useState('');
  const wanted = readInvoiceNumber(text);
  const digits = text.replace(/\D/g, '').replace(/^0+/, '');
  const shown = OPEN_INVOICES.filter(invoice => !digits || invoice.number.replace(/\D/g, '').replace(/^0+/, '').startsWith(digits));
  const open = (number: string) => { if (draft.open(number)) { setText(''); onClose(); } };
  return (
    <Modal isOpen={isOpen} onClose={onClose} variant="sheet" title="Open an invoice" initialFocus="container" className="dark">
      <div className="px-4 pb-6" data-testid="open-invoice">
        <div className="flex items-center gap-2 py-3">
          <span className="num text-ui-18 text-tea-text-dim">TJB-</span>
          <input value={text} onChange={e => setText(e.target.value)} inputMode="numeric" placeholder="00007" aria-label="Invoice number"
            onKeyDown={e => { if (e.key === 'Enter' && shown[0]) open(wanted && shown.some(invoice => invoice.number === wanted) ? wanted : shown[0].number); }}
            className={`min-h-tap min-w-0 flex-1 num text-ui-18 tabular-nums placeholder:text-tea-text-dim ${FIELD}`} />
        </div>
        <p className={`${CAPS} pb-1 pt-2 text-tea-text-sec`}>Unpaid</p>
        {shown.length === 0 && <p className="py-3 font-body text-ui-13 italic text-tea-text-sec">No unpaid invoice with this number</p>}
        {shown.map(invoice => {
          const total = invoice.lines.reduce((sum, line) => { const tea = teaByCode(line.code); return sum + (tea ? totalFor(tea, tea.price ?? 0, line.grams) : 0); }, 0);
          return (
            <button key={invoice.number} type="button" onClick={() => open(invoice.number)} data-testid="open-invoice-row"
              className="-mx-4 flex w-[calc(100%+2rem)] items-center gap-2.5 border-b border-tea-border px-4 py-3 text-left hover:bg-tea-text/5">
              <TeaSaveTile name={invoice.number} saved={false} background="var(--tea-accent-sub)" savedColor="var(--tea-gold)" mark={invoice.date} caption="Unpaid" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-display text-ui-18 font-medium leading-tight text-tea-text">{invoice.customer}</span>
                <span className="block truncate font-body text-ui-13 italic text-tea-text-sec">{invoice.number} · {invoice.lines.length} {invoice.lines.length === 1 ? 'line' : 'lines'}</span>
              </span>
              <span className="flex h-9 shrink-0 items-center rounded-md border border-tea-border px-2.5 num text-ui-12 font-medium tabular-nums text-tea-text">{money(total)}</span>
            </button>
          );
        })}
        {draft.opened && <Button variant="quiet" size="sm" className="mt-2" onClick={() => { draft.startNew(); onClose(); }}>Start a new invoice</Button>}
      </div>
    </Modal>
  );
};

/** What is on the invoice so far, pinned under the list: count, the latest names, the total. Opens the lines. */
export const Tray: React.FC<{ onOpen: () => void }> = ({ onOpen }) => {
  const draft = useDraft();
  const names = draft.lines.slice(-2).reverse().map(line => `${line.name} ${amountWords(line.quantity, line.unit)}`).join(', ');
  return (
    <footer className="shrink-0 border-t border-tea-border bg-tea-bg px-4 py-2">
      <button type="button" onClick={onOpen} data-testid="invoice-tray" aria-label={`${draft.lines.length} on the invoice, ${money(draft.total)}. Open the invoice`}
        className="flex min-h-tap w-full items-center gap-3 text-left">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md border num text-ui-14 font-medium tabular-nums ${draft.lines.length ? 'border-tea-gold/60 bg-tea-gold/10 text-tea-gold' : 'border-tea-border text-tea-text-dim'}`}>{draft.lines.length}</span>
        <span className="min-w-0 flex-1">
          <span className={`block ${CAPS} text-tea-text-sec`}>On the invoice</span>
          <span className="block truncate font-body text-ui-13 italic text-tea-text-sec">{names || 'Nothing yet'}</span>
        </span>
        <span className="shrink-0 font-display text-ui-24 leading-none tabular-nums text-tea-text">{money(draft.total)}</span>
      </button>
    </footer>
  );
};
