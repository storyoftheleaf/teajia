import React, { useMemo, useRef, useState } from 'react';
import Fuse from 'fuse.js';
import { Loader2, Plus } from 'lucide-react';
import { Button } from '../../components/shared/Button';
import { parseShortCode } from '../../lib/shortCodes';
import { TeaSaveTile } from '../../components/shop/TeaSaveTile';
import { getTeaLedgerTones } from '../../designTokens';
import { useTheme } from '../../context/ThemeContext';
import type { EligibleQuickInvoiceSuggestion, QuickInvoiceEligibilityStatus } from './QuickInvoiceModal';

// One field at the end of an invoice's lines: type a tea's code ("V1T2"), a
// vendor's code ("V1") or words from its name, and pick. Teas with no code are
// found by name; anything not in stock is added by hand. (Adrian, 2026-11-29:
// "it should have the number somewhere for me, like V1T2. Maybe I can even
// add it based on that number." Design: Fable.)

interface Props {
  suggestions: EligibleQuickInvoiceSuggestion[];
  status: QuickInvoiceEligibilityStatus;
  onRetry: () => void;
  /** Product ids already on the invoice, marked "on this invoice". */
  onInvoice: ReadonlySet<string>;
  onPick: (suggestion: EligibleQuickInvoiceSuggestion, quantity?: number) => void;
  onAddByHand: (name: string) => void;
  /** Told when the field gains or loses focus, so a phone can make room for the list. */
  onFocusChange?: (focused: boolean) => void;
}

type Row =
  | { kind: 'tea'; suggestion: EligibleQuickInvoiceSuggestion; quantity?: number }
  | { kind: 'byHand'; name: string };

/** The shop's tile for a tea in the list: its year or kind, with its code underneath. */
const ResultTile: React.FC<{ suggestion: EligibleQuickInvoiceSuggestion }> = ({ suggestion }) => {
  const { theme } = useTheme();
  const tones = getTeaLedgerTones(suggestion.product.type, theme);
  return (
    <TeaSaveTile name={suggestion.name} saved={false} background={tones.markBg} savedColor={tones.savedBg}
      year={suggestion.product.year} type={suggestion.product.type} caption={suggestion.code ?? undefined} />
  );
};
const left = (s: EligibleQuickInvoiceSuggestion) => s.eligibility.available_quantity;
const codeOrder = (a: EligibleQuickInvoiceSuggestion, b: EligibleQuickInvoiceSuggestion) =>
  (a.code ?? '￿').localeCompare(b.code ?? '￿', undefined, { numeric: true }) || a.name.localeCompare(b.name);

/** What the typed words find, in order, with an optional weight ("V1T2 100"). */
export function invoiceAddMatches(text: string, suggestions: EligibleQuickInvoiceSuggestion[], fuse?: Fuse<EligibleQuickInvoiceSuggestion>) {
  const typed = text.trim();
  if (!typed) return { teas: [...suggestions].sort(codeOrder).slice(0, 6), vendor: null as string | null, quantity: undefined as number | undefined, code: null as string | null };
  const withWeight = /^(.*?)\s+(\d+(?:\.\d+)?)\s*g?$/i.exec(typed);
  const codeText = withWeight && parseShortCode(withWeight[1]) ? withWeight[1] : typed;
  const code = parseShortCode(codeText);
  if (code) {
    const vendorTeas = suggestions.filter(s => s.vendorCode?.toUpperCase() === code.vendor);
    const teas = code.tea == null ? vendorTeas.sort(codeOrder) : vendorTeas.filter(s => s.teaNumber === code.tea);
    return {
      teas,
      vendor: code.tea == null ? code.vendor : null,
      quantity: withWeight && codeText !== typed ? Number(withWeight[2]) : undefined,
      code: code.tea == null ? code.vendor : `${code.vendor}T${code.tea}`,
    };
  }
  const search = fuse ?? new Fuse(suggestions, { keys: ['name', 'code'], threshold: 0.35, ignoreLocation: true });
  return { teas: search.search(typed).map(r => r.item).slice(0, 6), vendor: null, quantity: undefined, code: null };
}

const priceLabel = (s: EligibleQuickInvoiceSuggestion) =>
  s.price === null ? '—' : s.unit === 'pcs' ? `$${Number(s.price.toFixed(2))} each` : `$${s.price.toFixed(2)} a gram`;

export const InvoiceAddField: React.FC<Props> = ({ suggestions, status, onRetry, onInvoice, onPick, onAddByHand, onFocusChange }) => {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const fuse = useMemo(() => new Fuse(suggestions, { keys: ['name', 'code'], threshold: 0.35, ignoreLocation: true }), [suggestions]);
  const found = useMemo(() => invoiceAddMatches(text, suggestions, fuse), [text, suggestions, fuse]);
  const typed = text.trim();

  const rows: Row[] = [
    ...found.teas.map(suggestion => ({ kind: 'tea' as const, suggestion, quantity: found.quantity })),
    ...(typed && !found.code ? [{ kind: 'byHand' as const, name: typed }] : []),
  ];
  const pickable = (row: Row) => row.kind === 'byHand' || left(row.suggestion) > 0;

  const choose = (row: Row) => {
    if (!pickable(row)) return;
    if (row.kind === 'byHand') onAddByHand(row.name);
    else onPick(row.suggestion, row.quantity);
    // A vendor's list stays open so several of its teas can go on in a row.
    if (!found.vendor) { setText(''); setHighlight(0); } else setHighlight(-1);
    inputRef.current?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setHighlight(i => Math.min(i + 1, rows.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHighlight(i => Math.max(i - 1, 0)); }
    else if (e.key === 'Escape') setOpen(false);
    else if (e.key === 'Enter') {
      e.preventDefault();
      const row = typed && highlight >= 0 ? rows[highlight] : undefined;
      if (row) choose(row);
    }
  };

  const vendorName = found.vendor && found.teas[0]?.vendorName;

  return (
    <div data-testid="invoice-add-field">
      {/* The shop's row, empty: a dashed tile where the next tea's tile will be, and its name written in. */}
      <div className="flex items-center gap-2.5 py-3 scroll-mt-3">
        <span aria-hidden className="tea-save-tile border border-dashed border-tea-border bg-transparent text-tea-text-sec">
          <span className="tea-save-tile-year">{status === 'loading' ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}</span>
          <span className="tea-save-tile-action label-caps">Add</span>
        </span>
        <input
          ref={inputRef}
          value={text}
          onChange={e => {
            const code = parseShortCode(e.target.value);
            setText(e.target.value); setOpen(true);
            // A vendor's list waits for an arrow or a tap; anything else picks the first.
            setHighlight(code && code.tea == null ? -1 : 0);
          }}
          onFocus={e => { setOpen(true); onFocusChange?.(true); e.currentTarget.parentElement?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }}
          onBlur={() => setTimeout(() => { setOpen(false); onFocusChange?.(false); }, 150)}
          onKeyDown={onKeyDown}
          placeholder="Add a tea: V1T2 or a name"
          aria-label="Add a tea by code or name"
          autoCapitalize="off"
          autoCorrect="off"
          enterKeyHint="enter"
          className="flex-1 min-w-0 min-h-tap border-0 border-b border-tea-border bg-transparent px-0 outline-none focus:border-tea-gold focus:ring-0 focus:!shadow-none focus:!outline-none font-display text-ui-18 text-tea-text placeholder:text-tea-text-dim"
        />
      </div>

      {open && (
        <div className="rounded-md border border-tea-border bg-tea-elevated overflow-hidden" role="listbox" aria-label="Teas">
          {status === 'loading' && <p role="status" className="px-3 py-2 text-ui-12 text-tea-text-sec">Loading teas</p>}
          {status === 'error' && (
            <div className="flex items-center justify-between gap-2 px-3 py-1">
              <p role="alert" className="text-ui-12 text-tea-text-sec">Teas could not load</p>
              <Button variant="quiet" size="sm" onMouseDown={e => e.preventDefault()} onClick={onRetry}>Retry</Button>
            </div>
          )}
          {found.vendor && found.teas.length > 0 && (
            <p className="px-3 pt-2 pb-1 label-caps text-tea-text-sec">{found.vendor}{vendorName ? ` · ${vendorName}` : ''} · {found.teas.length} {found.teas.length === 1 ? 'tea' : 'teas'}</p>
          )}
          {status === 'ready' && found.code && found.teas.length === 0 && (
            <p className="px-3 py-2 text-ui-12 text-tea-text-sec">No tea with code {found.code}</p>
          )}
          {status === 'ready' && typed && !found.code && found.teas.length === 0 && (
            <p className="px-3 pt-2 text-ui-12 text-tea-text-sec">Nothing in stock matches</p>
          )}
          <div className={found.vendor ? 'max-h-72 overflow-y-auto' : ''}>
            {rows.map((row, idx) => {
              const active = idx === highlight;
              if (row.kind === 'byHand') {
                return (
                  <Button key="by-hand" variant="plain" role="option" aria-selected={active}
                    onMouseDown={e => e.preventDefault()} onClick={() => choose(row)}
                    className={`flex w-full min-h-tap items-center px-3 py-2 text-left text-ui-13 text-tea-text-sec hover:bg-tea-accent-sub ${active ? 'bg-tea-accent-sub' : ''}`}>
                    Add “{row.name}” by hand
                  </Button>
                );
              }
              const s = row.suggestion;
              const none = left(s) <= 0;
              const stock = none ? 'none left'
                : onInvoice.has(s.productId) ? 'on this invoice'
                : `${Number(left(s).toFixed(2))}${s.unit === 'pcs' ? ' left' : ' g left'}${s.eligibility.owner_id ? ` · ${s.eligibility.owner_name || 'Stock owner'}` : ''}`;
              return (
                <Button key={s.productId} variant="plain" role="option" aria-selected={active} aria-disabled={none}
                  onMouseDown={e => e.preventDefault()} onClick={() => choose(row)}
                  className={`flex w-full min-h-tap items-center gap-2.5 border-b border-tea-border px-3 py-2.5 text-left last:border-b-0 ${none ? 'cursor-default opacity-50' : 'hover:bg-tea-text/5'} ${active && !none ? 'bg-tea-accent-sub' : ''}`}>
                  <ResultTile suggestion={s} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display text-ui-18 font-medium leading-tight text-tea-text">{s.name}</span>
                    <span className="block truncate font-body text-ui-13 italic text-tea-text-sec">{stock}{row.quantity ? `, adds ${row.quantity} g` : ''}</span>
                  </span>
                  <span className="shrink-0 rounded-md border border-tea-border px-2 py-1.5 num text-ui-12 tabular-nums text-tea-text">{priceLabel(s)}</span>
                </Button>
              );
            })}
          </div>
        </div>
      )}

      <Button variant="quiet" size="sm" className="mt-1" onClick={() => onAddByHand('')}>Add a line by hand</Button>
    </div>
  );
};
