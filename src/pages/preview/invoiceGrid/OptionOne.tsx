// Option 1, "Shelves" (placeholder name). The grid opens a shelf drawn as the
// shop's own list: each tea is the shop's row, its tile says Add, minus and
// plus step the amount, and the price box adds what it shows. The invoice
// waits in a tray at the foot; opening it shows the lines as the New Invoice
// sheet draws them today, where a price is changed on its line.
import React, { useMemo, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { Button } from '../../../components/shared/Button';
import { Modal } from '../../../components/shared/Modal';
import { TeaLedgerRow } from '../../../components/shop/TeaLedger';
import { TeaWeighControl } from '../../../components/shop/TeaWeighControl';
import { TeaQuantityPicker } from '../../../components/shop/TeaQuantityPicker';
import { fmtShopPrice } from '../../../utils/formatNumber';
import { useStepParam } from '../../../hooks/useStepParam';
import { amountOptions, amountWords, shopItem, startAmount, totalFor, useDraft } from './draft';
import { ByToggle, CAPS, GroupTile, Head, Lines, OpenInvoice, SendFoot, Tray, WordsLine, findGroup, groupsBy, type By, type Group, type Tea } from './parts';

const ShelfRow: React.FC<{ tea: Tea; bySeller: boolean }> = ({ tea, bySeller }) => {
  const draft = useDraft();
  const [amount, setAmount] = useState(() => startAmount(tea));
  const [choosing, setChoosing] = useState(false);
  const item = useMemo(() => shopItem(tea), [tea]);
  const options = useMemo(() => {
    const list = amountOptions(tea);
    if (!list.some(option => option.grams === amount)) list.push({ grams: amount, totalUsd: totalFor(tea, tea.price ?? 0, amount) });
    // The shop's price box is 92px on a phone: "The cake" is "Cake" there, so the price stays inside it.
    return list.sort((a, b) => a.grams - b.grams).map(option => ({ ...option, label: option.label?.replace(/^The (.)/, (_, c: string) => c.toUpperCase()).replace(/^Half a /, 'Half ').replace(/^Two /, '2 ') }));
  }, [tea, amount]);
  const on = draft.onInvoice(tea.productId);
  const none = tea.eligibility.available_quantity <= 0;
  return (
    <div data-testid="shelf-row" className={none ? 'opacity-50' : ''}>
      <TeaLedgerRow
        item={item} showType={false} saved={false}
        label={bySeller ? `${tea.code} · ${tea.product.type.replace(/ Puer$/, '')}` : tea.code}
        onToggleSave={none ? undefined : () => draft.addTea(tea, amount)} tileAction={none ? undefined : 'Add'}
        bought={on ? `On the invoice · ${amountWords(on, tea.unit)}` : null}
        trailing={none ? <span className="text-ui-11 uppercase tracking-[0.1em] text-tea-text-dim">None left</span> : (
          <TeaWeighControl item={item} preferredGrams={amount} formatPrice={fmtShopPrice} options={options}
            onStep={option => setAmount(option.grams)} onAddToCart={(_, grams) => draft.addTea(tea, grams)}
            onChooseAmount={tea.unit === 'pcs' ? undefined : () => setChoosing(true)} />
        )}
      />
      {choosing && <TeaQuantityPicker item={item} onClose={() => setChoosing(false)} onChooseGrams={setAmount} sentence="Choose an amount, then Add." />}
    </div>
  );
};

const Shelf: React.FC<{ group: Group; onBack: () => void }> = ({ group, onBack }) => (
  <div data-testid="shelf">
    <Button variant="quiet" size="sm" className="-ml-3 mt-1" onClick={onBack} icon={<ChevronLeft size={14} />}>{group.by === 'seller' ? 'Sellers' : 'Types'}</Button>
    <div className="flex items-baseline justify-between gap-4 pb-2">
      <h2 className="min-w-0 truncate font-display text-ui-26 font-normal tracking-[0.02em] text-tea-text">
        {group.kicker && <span className={`${CAPS} mr-2.5 align-middle text-tea-gold`}>{group.kicker}</span>}{group.title}
      </h2>
      <span className="num text-ui-11 tabular-nums text-tea-text-dim">{String(group.teas.length).padStart(2, '0')}</span>
    </div>
    <div className="-mx-4 h-px bg-tea-gold/20" aria-hidden />
    {group.teas.map(tea => <ShelfRow key={tea.productId} tea={tea} bySeller={group.by === 'type'} />)}
  </div>
);

export const OptionOne: React.FC = () => {
  const draft = useDraft();
  const [by, setBy] = useStepParam('by', 'type');
  const [g, setG] = useStepParam('g');
  const [panel, setPanel] = useStepParam('panel');
  const group = g ? findGroup(g) : undefined;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Head onNumber={() => setPanel('open')} />
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
        {group ? <Shelf group={group} onBack={() => setG(null)} /> : (
          <>
            <div className="py-3"><WordsLine onOpenInvoice={draft.open} /></div>
            {/* history: refine */}
            <ByToggle by={by as By} onBy={next => setBy(next, { refine: true })} />
            <div className="mt-3 grid grid-cols-2 gap-2.5" data-testid="group-grid">
              {groupsBy(by as By).map(item => <GroupTile key={item.id} group={item} onOpen={() => setG(item.id)} />)}
            </div>
          </>
        )}
      </div>
      <Tray onOpen={() => setPanel('review')} />
      <Modal isOpen={panel === 'review'} onClose={() => setPanel(null)} variant="sheet" title={`Invoice ${draft.number}`} initialFocus="container" className="dark">
        <div data-testid="invoice-review">
          {draft.lines.length === 0 && <p className="px-4 py-4 font-body text-ui-13 italic text-tea-text-sec">Nothing on it yet</p>}
          <Lines />
          <SendFoot className="px-4 pb-6" />
        </div>
      </Modal>
      <OpenInvoice isOpen={panel === 'open'} onClose={() => setPanel(null)} />
    </div>
  );
};
