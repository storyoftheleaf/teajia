// Option 2, "Counter" (placeholder name). Tiles all the way down, on one
// screen: the type or seller tiles stay on top, the teas of the one picked
// are a grid of cards under them, and a tea opens one pad where the amount,
// the price and Add sit together. The same pad opens from a line on the
// receipt to change its amount or price or take it off.
import React, { useMemo, useState } from 'react';
import { Button } from '../../../components/shared/Button';
import { Modal } from '../../../components/shared/Modal';
import { enteredNumber } from '../../../admin/productUpdatePayload';
import { getTeaLedgerTones } from '../../../designTokens';
import { useTheme } from '../../../context/ThemeContext';
import { useStepParam } from '../../../hooks/useStepParam';
import { teaById } from './fixtures';
import { amountOptions, amountWords, leftWords, lineTotal, money, rateWords, startAmount, totalFor, useDraft, type DraftLine } from './draft';
import { ByToggle, CAPS, GroupTile, Head, OpenInvoice, SendFoot, TeaTile, WordsLine, findGroup, groupsBy, type By, type Tea } from './parts';

const FIELD = 'border-0 border-b border-tea-border bg-transparent p-0 text-center text-tea-text outline-none focus:border-tea-gold focus:ring-0 focus:!shadow-none focus:!outline-none';

const TeaCard: React.FC<{ tea: Tea; onOpen: () => void }> = ({ tea, onOpen }) => {
  const { theme } = useTheme();
  const draft = useDraft();
  const tones = getTeaLedgerTones(tea.product.type, theme);
  const on = draft.onInvoice(tea.productId);
  const none = tea.eligibility.available_quantity <= 0;
  return (
    <button type="button" disabled={none} onClick={onOpen} data-testid="tea-card"
      style={{ backgroundImage: `linear-gradient(to bottom, ${tones.wash}, transparent 60%)` }}
      className={`flex min-w-0 flex-col rounded-md border text-left transition-colors hover:border-tea-gold disabled:opacity-50 ${on ? 'border-tea-gold/60' : 'border-tea-border'}`}>
      <span className="flex items-start justify-between gap-2 p-2.5 pb-2">
        <TeaTile tea={tea} />
        <span className="num pt-0.5 text-right text-ui-12 tabular-nums text-tea-text-sec">{rateWords(tea).replace(' a gram', '/g')}</span>
      </span>
      <span className="block min-h-[2.6rem] px-2.5 font-display text-ui-18 font-medium leading-tight text-tea-text">{tea.name}</span>
      <span className={`mt-1.5 block truncate border-t border-tea-border px-2.5 py-1.5 font-body text-ui-12 italic ${on ? 'bg-tea-gold/10 text-tea-gold' : 'text-tea-text-sec'}`}>
        {on ? `${amountWords(on, tea.unit)} on the invoice` : leftWords(tea)}
      </span>
    </button>
  );
};

/** What the pad is open on: a tea to add, or a line to change. */
type PadSubject = { tea: Tea; line?: DraftLine } | { tea?: undefined; line: DraftLine };

const Pad: React.FC<{ subject: PadSubject; onClose: () => void }> = ({ subject, onClose }) => {
  const draft = useDraft();
  const { tea, line } = subject;
  const unit = tea?.unit ?? 'pcs';
  const [amount, setAmount] = useState(line?.quantity ?? (tea ? startAmount(tea) : 1));
  const [price, setPrice] = useState<number | null>(line ? line.price : tea?.price ?? null);
  const [other, setOther] = useState(false);
  const rate = price ?? 0;
  const options = useMemo(() => tea ? amountOptions(tea, rate)
    : Array.from({ length: 6 }, (_, i) => ({ grams: i + 1, totalUsd: (i + 1) * rate, label: amountWords(i + 1, 'pcs') })), [tea, rate]);
  const total = tea ? totalFor(tea, rate, amount) : amount * rate;
  const changed = tea && price !== tea.price;
  const save = () => {
    if (line) { draft.setQuantity(line.id, amount); draft.setPrice(line.id, price); }
    else if (tea) draft.addTea(tea, amount, price);
    onClose();
  };
  return (
    <Modal isOpen onClose={onClose} variant="sheet" title={tea?.name ?? line?.name} initialFocus="container" className="dark">
      <div className="px-4 pb-6" data-testid="amount-pad">
        <p className="py-3 font-body text-ui-13 italic text-tea-text-sec">
          {tea ? `${tea.code} · ${tea.product.type} · ${leftWords(tea)}` : 'Added by hand'}
        </p>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Amount">
          {options.map(option => {
            const on = !other && option.grams === amount;
            return (
              <button key={option.grams} type="button" role="radio" aria-checked={on} onClick={() => { setOther(false); setAmount(option.grams); }} data-testid="pad-amount"
                className={`flex h-[60px] min-w-0 flex-col items-center justify-center rounded-md border px-1 transition-colors ${on ? 'border-tea-gold bg-tea-gold/10' : 'border-tea-border hover:border-tea-gold'}`}>
                <span className={`max-w-full truncate font-display text-ui-18 leading-tight ${on ? 'text-tea-gold-lt' : 'text-tea-text'}`}>{option.label ?? `${option.grams} g`}</span>
                <span className="num text-ui-12 tabular-nums text-tea-text-sec">{price === null ? '—' : money(option.totalUsd)}</span>
              </button>
            );
          })}
          {tea?.unit === 'g' && (
            <label className={`flex h-[60px] min-w-0 flex-col items-center justify-center rounded-md border px-1 ${other ? 'border-tea-gold bg-tea-gold/10' : 'border-tea-border'}`}>
              <span className="flex items-baseline font-display text-ui-18 leading-tight text-tea-text">
                <input type="number" min={1} inputMode="numeric" aria-label="Other amount in grams" placeholder="Other" value={other ? amount : ''}
                  onFocus={() => setOther(true)} onChange={e => { setOther(true); setAmount(Math.max(0, enteredNumber(e.target.value) ?? 0)); }}
                  className={`w-14 font-display text-ui-18 placeholder:text-tea-text-dim ${FIELD} border-b-0`} />
                {other && ' g'}
              </span>
              <span className="num text-ui-12 tabular-nums text-tea-text-sec">{other ? money(total) : 'grams'}</span>
            </label>
          )}
        </div>
        <div className="mt-4 flex items-center justify-between gap-3 border-y border-tea-border py-2">
          <span className={`${CAPS} text-tea-text-sec`}>Price</span>
          <span className="font-body text-ui-13 italic text-tea-text-sec">
            {changed && <span className="mr-2 text-tea-text-dim">shop {tea ? rateWords(tea).replace(/ .*/, '') : ''}</span>}
            $
            <input type="number" min={0} step={0.01} inputMode="decimal" aria-label={unit === 'pcs' ? 'Price each (USD)' : 'Price per gram (USD)'}
              value={price ?? ''} onChange={e => setPrice(enteredNumber(e.target.value))} placeholder="0.00" data-testid="pad-price"
              className={`mx-1 min-h-tap w-20 font-body text-ui-18 not-italic ${FIELD}`} />
            {unit === 'pcs' ? 'each' : 'a gram'}
          </span>
        </div>
        <div className="mt-4 flex items-center gap-3">
          {line && <Button variant="danger" onClick={() => { draft.remove(line.id); onClose(); }}>Remove</Button>}
          <Button size="lg" className="flex-1" disabled={amount <= 0 || price === null} onClick={save} data-testid="pad-add">
            {line ? 'Save' : 'Add'} {amountWords(amount, unit)} · {price === null ? '—' : money(total)}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

const ReceiptRow: React.FC<{ line: DraftLine; onOpen: () => void }> = ({ line, onOpen }) => {
  const draft = useDraft();
  return (
    <button type="button" onClick={onOpen} data-testid="receipt-row" className="flex min-h-tap w-full items-center gap-2 text-left">
      <span className="num w-[4.5rem] shrink-0 text-ui-12 tabular-nums text-tea-text-dim">{amountWords(line.quantity, line.unit)}</span>
      <span className="min-w-0 flex-1 truncate font-display text-ui-18 leading-tight text-tea-text">{line.name}{draft.opened && !line.saved && <span className={`${CAPS} ml-2 text-tea-gold`}>new</span>}</span>
      <span className="num shrink-0 text-ui-13 font-medium tabular-nums text-tea-text">{money(lineTotal(line))}</span>
    </button>
  );
};

export const OptionTwo: React.FC = () => {
  const draft = useDraft();
  const [by, setBy] = useStepParam('by', 'type');
  const [g, setG] = useStepParam('g');
  const [panel, setPanel] = useStepParam('panel');
  const [pad, setPad] = useState<PadSubject | null>(null);
  const group = g ? findGroup(g) : undefined;
  const openLine = (line: DraftLine) => {
    const tea = line.productId ? teaById.get(line.productId) : undefined;
    setPad(tea ? { tea, line } : { line });
  };
  const latest = draft.lines.slice(-2);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Head onNumber={() => setPanel('open')} />
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
        <div className="py-3"><WordsLine onOpenInvoice={draft.open} /></div>
        {/* history: refine */}
        <ByToggle by={by as By} onBy={next => { setBy(next, { refine: true }); }} />
        <div className={`mt-2.5 grid gap-2 ${group ? 'grid-cols-3' : 'grid-cols-2'}`} data-testid="group-grid">
          {groupsBy(by as By).map(item => (
            <div key={item.id} className={`grid min-w-0 rounded-md ${group?.id === item.id ? 'ring-1 ring-tea-gold' : ''}`}>
              {/* history: refine */}
              <GroupTile group={item} size={group ? 'small' : 'big'} onOpen={() => setG(item.id, { refine: Boolean(group) })} />
            </div>
          ))}
        </div>
        {group ? (
          <>
            <div className="flex items-baseline justify-between gap-4 pb-2 pt-4">
              <h2 className="min-w-0 truncate font-display text-ui-24 font-normal tracking-[0.02em] text-tea-text">
                {group.kicker && <span className={`${CAPS} mr-2.5 align-middle text-tea-gold`}>{group.kicker}</span>}{group.title}
              </h2>
              <span className="num text-ui-11 tabular-nums text-tea-text-dim">{String(group.teas.length).padStart(2, '0')}</span>
            </div>
            <div className="grid grid-cols-2 gap-2" data-testid="tea-grid">
              {group.teas.map(tea => <TeaCard key={tea.productId} tea={tea} onOpen={() => setPad({ tea })} />)}
            </div>
          </>
        ) : null}
      </div>
      <footer className="shrink-0 border-t border-tea-border bg-tea-bg px-4 pb-2.5 pt-1.5" data-testid="invoice-tray">
        {latest.map(line => <ReceiptRow key={line.id} line={line} onOpen={() => openLine(line)} />)}
        <div className="flex items-center gap-3 pt-1">
          <Button variant="secondary" disabled={draft.lines.length === 0} onClick={() => setPanel('review')} data-testid="open-receipt">
            {draft.lines.length > 2 ? `All ${draft.lines.length} lines` : draft.lines.length === 0 ? 'Nothing yet' : 'Review and send'}
          </Button>
          <span className={`ml-auto ${CAPS} text-tea-text-sec`}>Total</span>
          <span className="font-display text-ui-26 leading-none tabular-nums text-tea-text">{money(draft.total)}</span>
        </div>
      </footer>
      <Modal isOpen={panel === 'review' && !pad} onClose={() => setPanel(null)} variant="sheet" title={`Invoice ${draft.number}`} initialFocus="container" className="dark">
        <div className="px-4 pb-6" data-testid="invoice-review">
          <div className="divide-y divide-tea-border">
            {draft.lines.map(line => <ReceiptRow key={line.id} line={line} onOpen={() => openLine(line)} />)}
          </div>
          <SendFoot className="border-t border-tea-border" />
        </div>
      </Modal>
      {pad && <Pad subject={pad} onClose={() => setPad(null)} />}
      <OpenInvoice isOpen={panel === 'open'} onClose={() => setPanel(null)} />
    </div>
  );
};
