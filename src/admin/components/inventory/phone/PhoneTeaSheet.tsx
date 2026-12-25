import React, { useEffect, useRef, useState } from 'react';
import { X as XIcon } from 'lucide-react';
import { useStepParam } from '../../../../hooks/useStepParam';
import { stockQuantityLabel } from '../domain';
import { TeaSideSwitch, useTalkOpensYours } from '../stock/StockTeaYours';
import { TeaNotes } from '../../../../components/tea/TeaNotes';
import { ApiError, api } from '../../../../lib/api';
import { useAppStore } from '../../../../lib/store';
import { movementStorageKey, readPendingMovement, type PendingMovement } from '../movementRecovery';
import type { Product } from '../../../types';
import { fmtNum } from '../../../../utils/formatNumber';
import { getThemeTextColor } from '../../../themeUtils';
import { useSheetAboveKeyboard } from '../../../../lib/useKeyboardInset';
import { teawareKindLabel } from '../../../../lib/teawareKinds';
import { DEFAULT_TASTE_GRAMS, isLow, isTeaware, isUnchecked, onHand, sellingPricePerGram } from './groupStock';


// The tea's sheet on the phone Stock list. Every value on it is its own control:
// tap the name, the grams, the price, and type. Nothing here keeps a copy of a
// number. Field edits go through the same save the full tea page and the laptop
// table use (InventoryView's handleProductUpdate, one product row in D1), and
// stock goes through the stock ledger (api.stockMovements), so a change made here
// is the change everywhere: the list behind, the tea page, the shop.

// Three ways to change the shelf, said plainly: type what is there now (tap the
// number), take some out (−, then why), or put some in (+). Each one is a stock
// ledger movement, so the history and every screen agree with it.
type Way = 'count' | 'out' | 'in';
type OutWhy = 'sample_use' | 'gift' | 'waste';
const OUT_WHY: ReadonlyArray<readonly [OutWhy, string]> = [
  ['sample_use', 'Sampled'], ['gift', 'Gift'], ['waste', 'Waste'],
];

export interface PhoneTeaSheetProps {
  product: Product;
  onClose: () => void;
  onOpenEditor: (product: Product) => void;
  onOpenSource: (product: Product) => void;
  /** InventoryView's handleProductUpdate: optimistic, then persisted to the product row. */
  onUpdate: (id: string, field: keyof Product, value: unknown) => void;
  /** InventoryView's handleMovementRecorded: puts the ledger's new balance into the list. */
  onMovementRecorded: (productId: string, afterBalance: number, unit: 'g' | 'unit') => void;
  /** Photo, Taste, Form and More, kept from the 26 October cards. */
  tools?: React.ReactNode;
  /** Talking, tasting and photos, as the sheet's second side (`side=yours`). */
  yours?: React.ReactNode;
  /** Optional: the On the shelf line reads more than a number (a sum, a place word)
   *  and says the result before Save. `saved` follows the recount. Left out, a number only. */
  readCount?: {
    read: (typed: string, product: Product) => { total: number; says: string } | { error: string };
    saved?: (product: Product, typed: string) => void;
  };
  /** Optional: the open On the shelf line held by the caller (a step in the address). */
  countStep?: { open: boolean; onChange: (open: boolean) => void };
}

/** A value that becomes its own input when tapped. Saves on Enter or leaving it, only if it changed. */
export const TapField: React.FC<{
  value: string;
  label: string;
  display?: React.ReactNode;
  numeric?: boolean;
  allowEmpty?: boolean;
  className?: string;
  inputClassName?: string;
  onSave: (value: string) => void;
}> = ({ value, label, display, numeric, allowEmpty, className = '', inputClassName = '', onSave }) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelled = useRef(false);
  useEffect(() => { if (!editing) setDraft(value); }, [value, editing]);
  useEffect(() => { if (editing) { inputRef.current?.focus(); inputRef.current?.select(); } }, [editing]);
  const finish = () => {
    setEditing(false);
    if (cancelled.current) { cancelled.current = false; return; }
    const next = draft.trim();
    if (next === value.trim()) return;
    if (!next && !allowEmpty) return;
    onSave(next);
  };
  if (editing) {
    return (
      <input
        ref={inputRef}
        aria-label={label}
        value={draft}
        inputMode={numeric ? 'decimal' : undefined}
        autoComplete="off"
        spellCheck={false}
        onChange={e => setDraft(e.target.value)}
        onBlur={finish}
        onKeyDown={e => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') { cancelled.current = true; e.currentTarget.blur(); }
        }}
        className={`min-w-0 w-full bg-transparent border-0 border-b border-tea-border focus:border-tea-gold outline-none py-1 px-0 text-tea-text ${inputClassName}`}
      />
    );
  }
  return (
    <button type="button" aria-label={label} onClick={() => setEditing(true)} className={`min-w-0 text-left border-b border-dashed border-transparent hover:border-tea-border ${className}`}>
      {display ?? (value || '—')}
    </button>
  );
};

export const PhoneTeaSheet: React.FC<PhoneTeaSheetProps> = ({
  product, onClose, onOpenEditor, onOpenSource, onUpdate, onMovementRecorded, tools, yours, readCount, countStep,
}) => {
  const [side, setSide] = useStepParam('side');
  useTalkOpensYours(product.id, setSide);
  const mine = side === 'yours' && !!yours;
  const ware = isTeaware(product);
  const unit: 'g' | 'unit' = ware ? 'unit' : 'g';
  const unitWord = ware ? 'pc' : 'g';
  const current = onHand(product);
  const [way, setOwnWay] = useState<Way | null>(null);
  const [amount, setAmount] = useState('');
  const [why, setWhy] = useState<OutWhy>('sample_use');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const accountId = useAppStore(state => state.activeAccountId);
  const userId = useAppStore(state => state.activeUserId);
  const storageKey = movementStorageKey(`${accountId}:${userId}`, product.id);
  const [retry, setRetry] = useState<{ key: string; movement: PendingMovement | null }>({ key: storageKey, movement: null });
  const pending = retry.key === storageKey && retry.movement?.productId === product.id ? retry.movement : null;
  const inFlight = useRef(false);
  const requestScope = useRef<string | null>(storageKey);
  const amountRef = useRef<HTMLInputElement>(null);
  const aboveKeyboard = useSheetAboveKeyboard();

  useEffect(() => {
    requestScope.current = storageKey;
    inFlight.current = false;
    setSaving(false);
    setError('');
    let movement: PendingMovement | null = null;
    try { movement = readPendingMovement(sessionStorage.getItem(storageKey)); } catch { /* Keep the mounted form usable. */ }
    setRetry({ key: storageKey, movement });
    return () => { requestScope.current = null; };
  }, [storageKey]);

  // The count line can be a step the caller holds: opening and closing it go through the caller.
  const setWay = (next: Way | null) => {
    if (countStep && (next === 'count') !== (way === 'count')) countStep.onChange(next === 'count');
    setOwnWay(next);
  };
  const stepOpen = countStep?.open;
  useEffect(() => {
    if (stepOpen === undefined) return;
    if (stepOpen && way !== 'count') { setOwnWay('count'); setAmount(String(current)); setError(''); }
    if (!stepOpen && way === 'count') { setOwnWay(null); setError(''); }
  }, [stepOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  // A different tea in the same sheet starts clean.
  useEffect(() => { if (countStep?.open) return; setOwnWay(null); setAmount(''); setError(''); }, [product.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (way) { amountRef.current?.focus(); amountRef.current?.select(); } }, [way]);

  const openWay = (w: Way) => {
    if (pending || inFlight.current) return;
    setWay(w);
    setError('');
    // A sample is usually 5 g, so − opens on Sampled with 5 already typed.
    setAmount(w === 'count' ? String(current) : w === 'out' ? String(DEFAULT_TASTE_GRAMS) : '');
    if (w === 'out') setWhy('sample_use');
  };

  const reading = way === 'count' && readCount && amount.trim() !== '' ? readCount.read(amount, product) : null;
  const typed = reading ? ('total' in reading ? reading.total : NaN) : Number(amount);
  const valid = amount.trim() !== '' && Number.isFinite(typed) && (way === 'count' ? typed >= 0 : typed > 0);
  const next = !way || !valid ? null : way === 'count' ? typed : current + (way === 'out' ? -typed : typed);
  const tooMuch = next != null && next < 0;

  const saveStock = async () => {
    if (inFlight.current || (!pending && (!way || !valid || tooMuch))) return;
    const intent = pending ?? {
      productId: product.id,
      body: {
        movement_type: way === 'count' ? 'recount' : way === 'in' ? 'receipt' : why,
        unit,
        expected_balance: current,
        idempotency_key: crypto.randomUUID(),
        ...(way === 'count' ? { balance: typed } : { quantity: typed }),
      },
    } satisfies PendingMovement;
    const isCurrent = () => requestScope.current === storageKey
      && useAppStore.getState().activeAccountId === accountId && useAppStore.getState().activeUserId === userId;
    const clearRetry = () => {
      try {
        if (readPendingMovement(sessionStorage.getItem(storageKey))?.body.idempotency_key === intent.body.idempotency_key) {
          sessionStorage.removeItem(storageKey);
        }
      } catch { /* The mounted state can still settle. */ }
      if (isCurrent()) setRetry({ key: storageKey, movement: null });
    };

    if (!isCurrent()) return;
    inFlight.current = true;
    setSaving(true);
    setError('');
    setRetry({ key: storageKey, movement: intent });
    try { sessionStorage.setItem(storageKey, JSON.stringify(intent)); } catch { /* Keep the mounted retry. */ }
    try {
      const result = await api.stockMovements.create(intent.productId, intent.body);
      clearRetry();
      if (!isCurrent()) return;
      onMovementRecorded(intent.productId, Number(result.after_balance), intent.body.unit);
      if (result.destination_product_id) {
        onMovementRecorded(String(result.destination_product_id), Number(result.destination_after_balance), intent.body.unit);
      }
      if (way === 'count' && readCount?.saved) readCount.saved(product, amount);
      setWay(null);
      setAmount('');
    } catch (caught: unknown) {
      const latest = caught instanceof ApiError && caught.status === 409 ? caught.data?.current_balance : undefined;
      const changed = typeof latest === 'number' && Number.isFinite(latest);
      if (changed || (caught instanceof ApiError && [400, 401, 403, 404, 422].includes(caught.status))) clearRetry();
      if (!isCurrent()) return;
      if (changed) {
        onMovementRecorded(product.id, latest, unit);
        setError(`Someone changed it meanwhile. It is ${latest} ${unitWord} now, check and save again.`);
      } else {
        setError(caught instanceof Error ? caught.message : 'Could not save. Try again.');
      }
    } finally {
      if (isCurrent()) { inFlight.current = false; setSaving(false); }
    }
  };

  const shopPrice = sellingPricePerGram(product);
  const costPerUnit = Number.isFinite(product.costPerGramUSD) ? product.costPerGramUSD : null;
  const counted = (() => {
    if (!product.stockVerifiedAt) return null;
    const d = new Date(product.stockVerifiedAt);
    return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  })();
  const given = (product.givenName || '').trim();
  const ownGiven = given && given.toLowerCase() !== 'unnamed' && given !== product.productName ? given : '';
  const shopOn = Boolean(product.isPublic);

  const term = 'text-ui-10 uppercase tracking-[0.1em] text-tea-text-dim whitespace-nowrap';
  const numVal = 'font-mono text-ui-17 tabular-nums text-tea-text';
  const editBtn = 'relative inline-block py-1 border-b border-dashed border-tea-border before:absolute before:-inset-y-3 before:-inset-x-1.5';

  return (
    <section
      aria-label={`${product.productName}, at a glance`}
      className="sheet-behind-nav fixed left-0 right-0 z-drawer rounded-t-xl bg-tea-surface px-4 pt-1.5"
      style={aboveKeyboard}
    >
      <div aria-hidden="true" className="mx-auto mb-1.5 h-[3px] w-8 rounded-full bg-tea-elevated" />
      <div className="flex items-center gap-2">
        <button type="button" onClick={onClose} aria-label="Close" className="-ml-3 -my-2 flex h-11 w-10 shrink-0 items-center justify-center text-tea-text-sec hover:text-tea-text"><XIcon size={16} aria-hidden="true" /></button>
        <div className="min-w-0 flex-1">
          <TapField
            value={product.productName || ''}
            label={`Rename ${product.productName}`}
            className="block w-full truncate py-1 font-display text-[23px] font-semibold leading-tight text-tea-text"
            inputClassName="font-display text-[23px] font-semibold leading-tight"
            onSave={v => onUpdate(product.id, 'productName', v)}
          />
        </div>
        <button type="button" onClick={() => onOpenEditor(product)} className="tap-target -mr-2 -my-2 shrink-0 px-2 text-ui-13 text-tea-gold">Full page ›</button>
      </div>
      <div className="ml-6 flex items-center gap-1.5 text-ui-13 text-tea-text-sec min-w-0">
        <span className="shrink-0" style={ware ? undefined : { color: getThemeTextColor(product.type) }}>{ware ? teawareKindLabel(product.teawareCategory) || product.type : product.type}</span>{/* color-data: the tea kind's own colour */}
        <span aria-hidden="true">·</span>
        <TapField
          value={ownGiven}
          label={`Your name for ${product.productName}`}
          allowEmpty
          display={ownGiven || <span className="text-tea-text-dim">add your name</span>}
          className="truncate py-1.5 -my-1"
          inputClassName="text-ui-13 w-32"
          onSave={v => onUpdate(product.id, 'givenName', v)}
        />
        {product.vendor ? <><span aria-hidden="true">·</span><button type="button" onClick={() => onOpenSource(product)} className="truncate py-1.5 -my-1 text-tea-text-sec underline decoration-tea-border underline-offset-2">{product.vendor}</button></> : null}
      </div>

      {yours && <TeaSideSwitch sides={['quick', 'yours']} side={side} onSide={setSide} label="Quick or mine" className="phone-tea-side" />}

      {mine ? <div className="max-h-[52dvh] overflow-y-auto">{yours}</div> : <>
      {/* One ruled band that reads like the list: a small label over each value.
          Whether it needs a recount rides in the Shelf label, not a line of its own. */}
      <div className="mt-2 flex flex-wrap items-start justify-between gap-x-2 gap-y-1 border-y border-tea-border py-2.5">
        <div className="flex flex-[1_0_min-content] flex-wrap items-center justify-between gap-x-2">
          <div className={term}>
            Shelf{' '}
            <span className={counted ? 'text-tea-text-sec normal-case tracking-normal' : 'text-tea-error normal-case tracking-normal'}>
              · {counted ?? (isUnchecked(product) ? 'recount' : '—')}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1 mt-0.5 -ml-2">
            <button type="button" disabled={Boolean(pending)} onClick={() => openWay('out')} aria-label={`Take some ${product.productName} out`}
              className={`relative flex h-8 w-8 shrink-0 items-center justify-center text-ui-20 leading-none before:absolute before:inset-x-0 before:-inset-y-1.5 ${way === 'out' ? 'text-tea-gold' : 'text-tea-text-sec hover:text-tea-text'}`}>−</button>
            <button
              type="button"
              onClick={() => openWay('count')}
              aria-label={`Type a new count for ${product.productName}`}
              disabled={Boolean(pending)}
              className={`${editBtn} shrink-0 min-w-[2.5rem] whitespace-nowrap text-center ${numVal} ${isLow(product) ? 'text-tea-error' : ''}`}
            >
              {ware && product.quantityUnits == null ? '—' : stockQuantityLabel(current)}
              <span className="ml-0.5 font-sans text-ui-10 text-tea-text-dim">{unitWord}</span>
            </button>
            <button type="button" disabled={Boolean(pending)} onClick={() => openWay('in')} aria-label={`Add some ${product.productName}`}
              className={`relative flex h-8 w-8 shrink-0 items-center justify-center text-ui-20 leading-none before:absolute before:inset-x-0 before:-inset-y-1.5 ${way === 'in' ? 'text-tea-gold' : 'text-tea-text-sec hover:text-tea-text'}`}>+</button>
          </div>
        </div>
        <div className="flex flex-auto justify-between gap-2">
          <div className="min-w-0 text-right">
            <div className={term}>Year</div>
            <div className="mt-0.5">
              <TapField
                value={product.year != null ? String(product.year) : ''}
                label={`Year of ${product.productName}`}
                numeric
                allowEmpty
                display={product.year || '—'}
                className={`${editBtn} min-w-[2.5rem] text-right ${numVal}`}
                inputClassName={`${numVal} w-14 text-right`}
                onSave={v => onUpdate(product.id, 'year', v)}
              />
            </div>
          </div>
          <div className="min-w-0 text-right">
            <div className={term}>{ware ? '$ ea' : '$/g'}</div>
            <div className="mt-0.5">
              <TapField
                value={product.fixedRetailPriceUSD != null ? String(product.fixedRetailPriceUSD) : ''}
                label={`Shop price per ${ware ? 'piece' : 'gram'} for ${product.productName}`}
                numeric
                allowEmpty
                display={shopPrice == null ? '—' : fmtNum(shopPrice)}
                className={`${editBtn} min-w-[2.5rem] text-right ${numVal}`}
                inputClassName={`${numVal} w-14 text-right`}
                onSave={v => onUpdate(product.id, 'fixedRetailPriceUSD', v)}
              />
            </div>
          </div>
          {/* What it cost per gram in dollars, beside what it sells for. The invoice
              itself is edited on the full page, where amount, currency and weight sit together. */}
          <div className="min-w-0 text-right">
            <div className={term}>{ware ? 'Cost ea' : 'Cost'}</div>
            <div className={`mt-0.5 inline-block py-1 border-b border-transparent ${numVal} text-tea-text-sec`}>{costPerUnit == null ? '—' : fmtNum(costPerUnit)}</div>
          </div>
          <div className="text-right">
            <div className={term}>Shop</div>
            <button
              type="button"
              role="switch"
              aria-checked={shopOn}
              aria-label={`Show ${product.productName} in the shop`}
              onClick={() => onUpdate(product.id, 'isPublic', !shopOn)}
              className={`relative mt-2.5 inline-flex h-4 w-7 items-center rounded-full transition-colors before:absolute before:-inset-3 ${shopOn ? 'bg-tea-gold' : 'bg-tea-elevated'}`}
            >
              <span aria-hidden="true" className={`h-3 w-3 rounded-full bg-tea-text transition-transform ${shopOn ? 'translate-x-3.5' : 'translate-x-0.5'}`} />
            </button>
          </div>
        </div>
      </div>

      {tools}
      {pending && <div className="flex flex-wrap items-center justify-between gap-2 border-b border-tea-border py-2">
        <p role="status" className="text-ui-12 text-tea-text-sec">
          {saving ? 'Checking stock change…' : 'The previous stock change is unconfirmed.'}{' '}
          {pending.body.movement_type === 'recount' ? 'Count' : 'Quantity'} {pending.body.balance ?? pending.body.quantity} {pending.body.unit === 'unit' ? 'pc' : 'g'}.
        </p>
        <button type="button" disabled={saving} onClick={() => { void saveStock(); }}
          className="tap-target px-1 text-ui-14 text-tea-gold disabled:text-tea-text-dim">
          Retry original movement
        </button>
      </div>}
      {way && !pending && (
        <form onSubmit={e => { e.preventDefault(); void saveStock(); }} className="border-b border-tea-border">
          <div className="flex min-h-14 flex-wrap items-center gap-x-1.5 text-ui-14 text-tea-text-sec">
            <span className="shrink-0">{way === 'count' ? 'Count' : way === 'in' ? 'Added' : 'Took out'}</span>
            <input
              ref={amountRef}
              aria-label={way === 'count' ? 'What is on the shelf' : way === 'in' ? 'How much was added' : 'How much went out'}
              inputMode={way === 'count' && readCount ? 'text' : 'decimal'}
              autoComplete="off"
              value={amount}
              onChange={e => setAmount(e.target.value)}
              onKeyDown={e => { if (e.key === 'Escape') { setWay(null); setError(''); } }}
              className="h-10 w-24 min-w-0 flex-auto rounded-md bg-tea-bg border border-tea-border focus:border-tea-gold outline-none px-1 text-right font-mono text-ui-17 tabular-nums text-tea-text"
            />
            <span className="shrink-0">{unitWord}</span>
            {next != null && way !== 'count' && <span className={`order-last w-full pb-1 text-ui-12 min-[390px]:order-none min-[390px]:w-auto min-[390px]:pb-0 ${tooMuch ? 'text-tea-error' : 'text-tea-text-dim'}`}>
              {tooMuch ? `only ${stockQuantityLabel(current)} ${unitWord} there` : `leaves ${stockQuantityLabel(next)} ${unitWord}`}
            </span>}
            <button type="button" onClick={() => { setWay(null); setError(''); }} className="tap-target ml-auto shrink-0 px-1 text-ui-14 text-tea-text-sec hover:text-tea-text">Cancel</button>
            <button type="submit" disabled={!valid || tooMuch || saving} className="tap-target -mr-2 shrink-0 px-1 text-ui-14 text-tea-gold disabled:text-tea-text-dim">{saving ? 'Saving' : 'Save'}</button>
          </div>
          {/* What a sum or a place word comes to, said before Save, under the line it was typed on. */}
          {reading && (
            <p data-testid="phone-count-says" className={`-mt-1 pb-2 text-ui-12 ${'error' in reading ? 'text-tea-error' : 'text-tea-text-dim'}`}>
              {'error' in reading ? reading.error : reading.says}
            </p>
          )}
          {way === 'out' && (
            <div role="radiogroup" aria-label="Why it went out" className="flex items-center gap-2 pb-1 -mt-1 text-ui-14">
              {OUT_WHY.map(([r, word]) => (
                <button key={r} type="button" role="radio" aria-checked={why === r} onClick={() => setWhy(r)}
                  className={`tap-target px-2 first:-ml-2 ${why === r ? 'text-tea-gold' : 'text-tea-text-sec hover:text-tea-text'}`}>{word}</button>
              ))}
            </div>
          )}
        </form>
      )}
      {error && <p role="alert" className="py-1.5 text-ui-12 text-tea-error">{error}</p>}
      {!yours && <div className="max-h-[40dvh] overflow-y-auto"><TeaNotes key={product.id} productId={product.id} shown={1} /></div>}
      </>}
      <div className="h-1.5" aria-hidden="true" />
    </section>
  );
};
