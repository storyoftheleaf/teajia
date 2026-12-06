// Option 3, "One page" (placeholder name). The invoice is the page. Its lines
// sit on top, the grid under them opens a seller or type in place, and every
// tea carries its amounts on its own row: a tap on an amount adds it. The
// words line and the send button stay pinned at the foot. A line opens in
// place to change its amount or price or take it off.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../../../components/shared/Button';
import { TeaQuantityPicker } from '../../../components/shop/TeaQuantityPicker';
import { wholePieceOf } from '../../../lib/teaPricing';
import { enteredNumber } from '../../../admin/productUpdatePayload';
import { useStepParam } from '../../../hooks/useStepParam';
import { teaById } from './fixtures';
import { amountOptions, amountWords, leftWords, lineTotal, money, rateWords, shopItem, useDraft, type DraftLine } from './draft';
import { ByToggle, CAPS, GroupTile, Head, OpenInvoice, TeaTile, WordsLine, findGroup, groupsBy, type By, type Tea } from './parts';

const FIELD = 'border-0 border-b border-tea-border bg-transparent p-0 text-center text-tea-text outline-none focus:border-tea-gold focus:ring-0 focus:!shadow-none focus:!outline-none';
const CHIP = 'flex min-h-tap min-w-0 flex-col items-center justify-center rounded-md border px-1 transition-colors';

const short = (label?: string) => label?.replace(/^The (.)/, (_, c: string) => c.toUpperCase());

/** The amounts shown on a row: a taste, the shop's usual two, and the whole piece when there is one. */
function quickAmounts(tea: Tea) {
  const options = amountOptions(tea);
  if (tea.unit === 'pcs') return options.slice(0, 3);
  const piece = wholePieceOf(tea.product.form, tea.product.pieceWeightG)?.grams;
  const wanted = [25, 50, 100, piece].filter((grams): grams is number => grams != null);
  const picked = options.filter(option => wanted.includes(option.grams));
  return (picked.length >= 2 ? picked : options).slice(0, 4);
}

const QuickRow: React.FC<{ tea: Tea }> = ({ tea }) => {
  const draft = useDraft();
  const [flash, setFlash] = useState<number | null>(null);
  const [choosing, setChoosing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const options = useMemo(() => quickAmounts(tea), [tea]);
  const on = draft.onInvoice(tea.productId);
  const none = tea.eligibility.available_quantity <= 0;
  const add = (grams: number) => {
    draft.addTea(tea, grams);
    setFlash(grams);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setFlash(null), 1200);
  };
  return (
    <div data-testid="quick-row" className={`-mx-4 border-b border-tea-border px-4 py-3 ${none ? 'opacity-50' : ''}`}>
      <div className="flex items-center gap-2.5">
        <TeaTile tea={tea} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-display text-ui-18 font-medium leading-tight text-tea-text">{tea.name}</h3>
          <p className={`truncate font-body text-ui-13 italic ${on ? 'text-tea-gold' : 'text-tea-text-sec'}`}>
            {on ? `On the invoice · ${amountWords(on, tea.unit)}` : `${rateWords(tea)} · ${leftWords(tea)}`}
          </p>
        </div>
      </div>
      {!none && (
        <div className="mt-2 grid grid-cols-5 gap-1.5">
          {options.map(option => (
            <button key={option.grams} type="button" onClick={() => add(option.grams)} data-testid="quick-amount"
              aria-label={`Add ${option.label ?? `${option.grams} g`} of ${tea.name}`}
              className={`${CHIP} ${flash === option.grams ? 'border-tea-gold bg-tea-gold/10' : 'border-tea-border hover:border-tea-gold'}`}>
              {flash === option.grams ? <span className="text-ui-13 text-tea-gold-lt" aria-live="polite">Added</span> : (
                <>
                  <span className="num max-w-full truncate text-ui-13 leading-tight tabular-nums text-tea-text">{short(option.label) ?? `${option.grams} g`}</span>
                  <span className="num text-ui-12 leading-tight tabular-nums text-tea-text-dim">{money(option.totalUsd)}</span>
                </>
              )}
            </button>
          ))}
          {tea.unit === 'g' && (
            <button type="button" onClick={() => setChoosing(true)} className={`${CHIP} border-dashed border-tea-border text-ui-13 text-tea-text-sec hover:border-tea-gold`}>Other</button>
          )}
        </div>
      )}
      {choosing && <TeaQuantityPicker item={shopItem(tea)} onClose={() => setChoosing(false)} onChooseGrams={add} sentence="Choose an amount to add." />}
    </div>
  );
};

/** One line of the invoice. It opens in place: amounts, the price, Remove. */
const LineStrip: React.FC<{ line: DraftLine; open: boolean; onToggle: () => void }> = ({ line, open, onToggle }) => {
  const draft = useDraft();
  const tea = line.productId ? teaById.get(line.productId) : undefined;
  const options = useMemo(() => tea ? amountOptions(tea, line.price ?? 0)
    : Array.from({ length: 4 }, (_, i) => ({ grams: i + 1, totalUsd: (i + 1) * (line.price ?? 0), label: amountWords(i + 1, 'pcs') })), [tea, line.price]);
  return (
    <div data-testid="line-strip" className={`-mx-4 border-b border-tea-border px-4 ${open ? 'bg-tea-accent-sub' : ''}`}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-h-tap w-full items-center gap-2 text-left">
        <span className="num w-[4.5rem] shrink-0 text-ui-12 tabular-nums text-tea-text-dim">{amountWords(line.quantity, line.unit)}</span>
        <span className="min-w-0 flex-1 truncate font-display text-ui-18 leading-tight text-tea-text">{line.name}{draft.opened && !line.saved && <span className={`${CAPS} ml-2 text-tea-gold`}>new</span>}</span>
        <span className="num shrink-0 text-ui-13 font-medium tabular-nums text-tea-text">{money(lineTotal(line))}</span>
      </button>
      {open && (
        <div className="pb-3" data-testid="line-edit">
          <div className="grid grid-cols-4 gap-1.5">
            {options.map(option => {
              const on = option.grams === line.quantity;
              return (
                <button key={option.grams} type="button" aria-pressed={on} onClick={() => draft.setQuantity(line.id, option.grams)}
                  className={`${CHIP} ${on ? 'border-tea-gold bg-tea-gold/10' : 'border-tea-border hover:border-tea-gold'}`}>
                  <span className={`num max-w-full truncate text-ui-13 tabular-nums ${on ? 'text-tea-gold-lt' : 'text-tea-text'}`}>{option.label ?? `${option.grams} g`}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-1 flex items-center justify-between gap-3">
            <p className="font-body text-ui-13 italic text-tea-text-sec">
              at $
              <input type="number" min={0} step={0.01} inputMode="decimal" aria-label={line.unit === 'pcs' ? 'Price each (USD)' : 'Price per gram (USD)'}
                value={line.price ?? ''} onChange={e => draft.setPrice(line.id, enteredNumber(e.target.value))} placeholder="0.00" data-testid="line-price"
                className={`mx-1 min-h-tap w-20 font-body text-ui-18 not-italic ${FIELD}`} />
              {line.unit === 'pcs' ? 'each' : 'a gram'}
              {tea && line.price !== tea.price && <span className="ml-2 text-tea-text-dim">shop {rateWords(tea).replace(/ .*/, '')}</span>}
            </p>
            <Button variant="quiet" size="sm" onClick={() => draft.remove(line.id)}>Remove</Button>
          </div>
        </div>
      )}
    </div>
  );
};

export const OptionThree: React.FC = () => {
  const draft = useDraft();
  const [by, setBy] = useStepParam('by', 'type');
  const [g, setG] = useStepParam('g');
  const [panel, setPanel] = useStepParam('panel');
  const [openLine, setOpenLine] = useState<string | null>(null);
  const group = g ? findGroup(g) : undefined;
  const first = draft.customer.split(' ')[0];
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Head onNumber={() => setPanel('open')} />
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
        {draft.lines.length > 0 && (
          <section data-testid="invoice-lines">
            <p className={`${CAPS} pb-1 pt-3 text-tea-text-sec`}>On the invoice</p>
            <div className="-mx-4 h-px bg-tea-gold/20" aria-hidden />
            {draft.lines.map(line => <LineStrip key={line.id} line={line} open={openLine === line.id} onToggle={() => setOpenLine(openLine === line.id ? null : line.id)} />)}
          </section>
        )}
        {group ? (
          <section data-testid="shelf">
            <div className="flex items-center justify-between gap-3 pt-3">
              <h2 className="min-w-0 truncate font-display text-ui-24 font-normal tracking-[0.02em] text-tea-text">
                {group.kicker && <span className={`${CAPS} mr-2.5 align-middle text-tea-gold`}>{group.kicker}</span>}{group.title}
              </h2>
              <Button variant="quiet" size="sm" className="-mr-3 shrink-0" onClick={() => setG(null)}>{group.by === 'seller' ? 'All sellers' : 'All types'}</Button>
            </div>
            <div className="-mx-4 h-px bg-tea-gold/20" aria-hidden />
            {group.teas.map(tea => <QuickRow key={tea.productId} tea={tea} />)}
          </section>
        ) : (
          <section className="pt-3">
            {/* history: refine */}
            <ByToggle by={by as By} onBy={next => setBy(next, { refine: true })} />
            <div className={`mt-2.5 grid gap-2 ${draft.lines.length ? 'grid-cols-3' : 'grid-cols-2'}`} data-testid="group-grid">
              {groupsBy(by as By).map(item => <GroupTile key={item.id} group={item} size={draft.lines.length ? 'small' : 'big'} onOpen={() => setG(item.id)} />)}
            </div>
          </section>
        )}
      </div>
      <footer className="shrink-0 border-t border-tea-border bg-tea-bg px-4 pb-2.5 pt-1" data-testid="invoice-tray">
        <WordsLine bare onOpenInvoice={draft.open} placeholder="Say it: V1T2 50g, teapot at $100" />
        <div className="flex items-center gap-3 pt-2">
          <span className="shrink-0">
            <span className={`block ${CAPS} text-tea-text-sec`}>{draft.lines.length} {draft.lines.length === 1 ? 'line' : 'lines'}</span>
            <span className="block font-display text-ui-24 leading-none tabular-nums text-tea-text">{money(draft.total)}</span>
          </span>
          <Button className="min-w-0 flex-1" disabled={draft.fresh === 0} data-testid="invoice-send">
            {draft.opened ? `Add ${draft.fresh} to ${draft.number}` : `Send to ${first} on WhatsApp`}
          </Button>
        </div>
      </footer>
      <OpenInvoice isOpen={panel === 'open'} onClose={() => setPanel(null)} />
    </div>
  );
};
