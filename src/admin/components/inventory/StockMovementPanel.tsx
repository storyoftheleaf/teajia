import React, { useEffect, useRef, useState } from 'react';
import { CountFreshness } from './CountFreshness';
import { X } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAppStore } from '../../../lib/store';
import { refreshCommerceQueries } from '../../../lib/refreshCommerce';
import { movementStorageKey, readPendingMovement, type PendingMovement } from './movementRecovery';
import { ApiError, api } from '../../../lib/api';
import { useStepParam } from '../../../hooks/useStepParam';
import { useTeaShortCode } from '../../hooks/useTeaShortCode';
import type { Product } from '../../types';
import { StockLedgerPanel } from '../StockLedgerPanel';
import { StockPlacesSection, stockPlacesKey } from './StockPlacesSection';
import { StockUndoLine } from './StockUndoLine';
import { countAtPlace, isRefusal, moveBetween } from '../../../../shared/stockSplit';

type MovementType = 'receipt' | 'sample_use' | 'gift' | 'waste' | 'return' | 'recount' | 'transfer';

/*
 * Change stock, redesigned with Fable (Adrian, 2026-12-17: "very narrow and it
 * scrolls ... too many options ... the totality of the ledger does not need to
 * be underneath it"). Three acts instead of seven chips: Count (what is on the
 * shelf now, the common one), Took out and Came in, each with its reasons only
 * once chosen. On a desktop the act sits left and the latest changes right, and
 * nothing scrolls; the whole ledger and the place editor open in that right
 * column. The server's movement types are unchanged. Moved shifts an amount
 * between his places (China to Bali, art studio to home) without changing the
 * total, through the same split the place editor saves; Took out offers the
 * usual pours as presets (Adrian, 2026-12-17 05:45).
 */
type Mode = 'count' | 'out' | 'in' | 'move';
const MODES: Array<{ value: Mode; label: string }> = [
  { value: 'count', label: 'Count' },
  { value: 'out', label: 'Took out' },
  { value: 'in', label: 'Came in' },
  { value: 'move', label: 'Moved' },
];
const REASONS: Record<'out' | 'in', Array<{ value: MovementType; label: string }>> = {
  out: [{ value: 'sample_use', label: 'Sample use' }, { value: 'gift', label: 'Gift' }, { value: 'waste', label: 'Waste' }, { value: 'transfer', label: 'To another holding' }],
  in: [{ value: 'receipt', label: 'Received' }, { value: 'return', label: 'Return' }],
};
const modeOf = (type: MovementType): Mode => (type === 'recount' ? 'count' : OUTWARD.has(type) ? 'out' : 'in');

const readStoredMovement = (key:string) => {try{return readPendingMovement(sessionStorage.getItem(key))}catch{return null}};

const OUTWARD = new Set<MovementType>(['sample_use', 'gift', 'waste', 'transfer']);

export interface StockMovementPanelProps {
  product: Product;
  products: Product[];
  trigger?: HTMLElement | null;
  onClose: () => void;
  onRecorded: (afterBalance: number, unit: 'g' | 'unit', destination?: { id: string; afterBalance: number }) => void;
  /** Shows a change on the screen the moment it is confirmed, before the save
   * lands, and again with the old figure if the save is refused (Adrian,
   * 2026-12-18: "confirm 130 gram ... froze for a while"). onRecorded still
   * follows with the server's figure once the save is in. */
  onOptimistic?: (afterBalance: number, unit: 'g' | 'unit', destination?: { id: string; afterBalance: number }) => void;
  initialMovementType?: MovementType;
}

export const StockMovementPanel: React.FC<StockMovementPanelProps> = ({
  product, products, trigger, onClose, onRecorded, onOptimistic, initialMovementType = 'recount',
}) => {
  const queryClient = useQueryClient();
  const accountId = useAppStore(state => state.activeAccountId);
  const userId = useAppStore(state => state.activeUserId);
  // Your usual take-out amounts, set by you, kept on this device (Adrian, 2026-12-17).
  const pourPresets = useAppStore(state => state.pourPresets);
  const setPourPresets = useAppStore(state => state.setPourPresets);
  const [editingPresets, setEditingPresets] = useState(false); // history: not a step (a form mode)
  const storageKey = movementStorageKey(`${accountId}:${userId}`, product.id);
  const [pending, setPending] = useState<PendingMovement | null>(() => readStoredMovement(storageKey));
  const scopeRef = useRef(storageKey); scopeRef.current = storageKey;
  const savingRef = useRef(false);
  const movementUnit: 'g' | 'unit' = product.type === 'Teaware' ? 'unit' : 'g';
  const transferDestinations = products.filter(candidate => candidate.id !== product.id
    && !!product.sourceCompassEntryId
    && candidate.sourceCompassEntryId === product.sourceCompassEntryId
    && (candidate.type === 'Teaware') === (product.type === 'Teaware'));
  const initialBalance = movementUnit === 'unit' ? Number(product.quantityUnits || 0) : Number(product.stockGrams || 0);
  const amountRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);
  const triggerRef = useRef(trigger);
  const [movementType, setMovementType] = useState<MovementType>(initialMovementType);
  const [quantity, setQuantity] = useState('');
  const [balance, setBalance] = useState(String(initialBalance));
  const [currentBalance, setCurrentBalance] = useState(initialBalance);
  const [note, setNote] = useState('');
  const [reference, setReference] = useState('');
  const [destinationId, setDestinationId] = useState(transferDestinations[0]?.id || '');
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  // The right column: the latest changes, the whole ledger, or the place editor. A step, so Back returns to the latest.
  const [side, setSide] = useStepParam('stockSide', 'recent');
  const [placeId, setPlaceId] = useState('');
  const [moving, setMoving] = useState(false); // history: not a step (a form mode)
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const teaCode = useTeaShortCode(product);
  const placesQuery = useQuery({ queryKey: stockPlacesKey(product.id), queryFn: () => api.stockPlaces.forProduct(product.id) });
  const split = placesQuery.data?.stock_places;
  const places = split?.places ?? [];
  const place = places.find(candidate => candidate.id === placeId) ?? null;
  const current = currentBalance;
  const amount = Number(quantity);
  const mode: Mode = moving ? 'move' : modeOf(movementType);
  const counting = mode === 'count';
  // A recount at a place counts that place; the tea's one total follows (shared/stockSplit.ts).
  const placeCount = counting && place && split && split.total === current && balance.trim() !== ''
    ? countAtPlace({ total: split.total, not_placed: split.not_placed, places: places.map(row => ({ place_id: row.id, name: row.name, amount: row.amount })) }, place.id, Number(balance), movementUnit)
    : null;
  const next = counting
    ? (place ? (placeCount && !isRefusal(placeCount) ? placeCount.total : NaN) : Number(balance))
    : current + (OUTWARD.has(movementType) ? -amount : amount);
  const placeShort = !!place && OUTWARD.has(movementType) && Number.isFinite(amount) && amount > place.amount;
  const invalidQuantity = !counting && (!Number.isFinite(amount) || amount <= 0 || (movementUnit === 'unit' && !Number.isInteger(amount)));
  const invalidBalance = counting && (balance.trim() === '' || !Number.isFinite(next) || next < 0 || (movementUnit === 'unit' && !Number.isInteger(next)));
  const insufficient = OUTWARD.has(movementType) && Number.isFinite(amount) && amount > current;
  const transferUnavailable = movementType === 'transfer' && !destinationId;
  const canSubmit = !saving && (Boolean(pending) || (!invalidQuantity && !invalidBalance && !insufficient && !placeShort && !transferUnavailable));
  // Moved: an amount from one place (or stock not placed yet) to another; the total stays.
  const fromAmount = fromId ? (places.find(candidate => candidate.id === fromId)?.amount ?? 0) : (split?.not_placed ?? 0);
  const moveShort = mode === 'move' && Number.isFinite(amount) && amount > fromAmount;
  const canMove = mode === 'move' && !saving && !!split && !!toId && fromId !== toId && !invalidQuantity && !moveShort;
  const unit = movementUnit === 'unit' ? ' units' : 'g';
  const unitWord = movementUnit === 'unit' ? 'units' : 'g';
  const reasons = mode === 'count' || mode === 'move' ? [] : REASONS[mode].filter(reason => reason.value !== 'transfer' || transferDestinations.length > 0);

  useEffect(() => {
    const restored = readStoredMovement(storageKey);
    setPending(restored); setSaving(false); savingRef.current=false;
    if (restored) {
      setMovementType(restored.body.movement_type as MovementType);
      setQuantity(String(restored.body.quantity ?? '')); setBalance(String(restored.body.balance ?? initialBalance));
      setCurrentBalance(restored.body.expected_balance); setNote(restored.body.note || '');
      setReference(restored.body.source_invoice_number || ''); setDestinationId(restored.body.destination_product_id || '');
      setError('The previous movement is unconfirmed. Retry the original request to confirm its result.');
    }
  }, [storageKey]);

  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  // Focus lands on the number, selected, so a count is typed straight away.
  useEffect(() => {
    const frame = requestAnimationFrame(() => { amountRef.current?.focus(); amountRef.current?.select(); });
    return () => {
      cancelAnimationFrame(frame);
      requestAnimationFrame(() => triggerRef.current?.focus());
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); onCloseRef.current(); return; }
      if (event.key !== 'Tab' || !panelRef.current) return;
      const controls = Array.from(panelRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])')).filter(element => !element.hasAttribute('hidden') && element.getAttribute('aria-hidden') !== 'true');
      if (!controls.length) return;
      const first = controls[0]; const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const selectAction = (value: MovementType) => {
    setMovementType(value);
    setError('');
    if (value === 'recount') setBalance(String(place ? place.amount : current));
  };
  const selectMode = (value: Mode) => {
    if (value === mode) return;
    setMoving(value === 'move');
    if (value === 'move') { setError(''); setFromId(placeId || ''); setToId(places.find(candidate => candidate.id !== placeId)?.id ?? ''); return; }
    selectAction(value === 'count' ? 'recount' : REASONS[value][0].value);
  };

  const selectPlace = (value: string) => {
    setPlaceId(value);
    const chosen = places.find(candidate => candidate.id === value);
    if (counting) setBalance(String(chosen ? chosen.amount : current));
  };

  const submitMove = async () => {
    if (!canMove || !split || savingRef.current) return;
    savingRef.current = true; setSaving(true); setError('');
    try {
      const moved = moveBetween({ total: split.total, not_placed: split.not_placed, places: places.map(row => ({ place_id: row.id, name: row.name, amount: row.amount })) }, fromId || null, toId, amount, movementUnit);
      if (isRefusal(moved)) { setError(moved.message); return; }
      const amounts = moved.places.map(row => ({ place_id: row.place_id, amount: row.amount }));
      const from = fromId ? places.find(candidate => candidate.id === fromId)?.name : 'not placed yet';
      const to = places.find(candidate => candidate.id === toId)?.name;
      await api.stockPlaces.setForProduct(product.id, { amounts, expected_total: current, note: [`Moved ${amount}${unit} from ${from} to ${to}`, note.trim()].filter(Boolean).join('. ') });
      await queryClient.invalidateQueries({ queryKey: stockPlacesKey(product.id) });
      setQuantity(''); setNote('');
    } catch (caught: any) {
      setError(caught?.message || 'The move could not be saved. Nothing changed.');
    } finally {
      savingRef.current = false; setSaving(false);
    }
  };

  // Reads that follow a save run behind the screen: the panel is free the moment
  // the write is in, never held while every commerce list reloads.
  const refreshAfterSave = () => {
    void refreshCommerceQueries(queryClient, accountId, { shelfRowsReconciled: true }).catch(() => undefined);
    void queryClient.invalidateQueries({ queryKey: stockPlacesKey(product.id) });
    void queryClient.invalidateQueries({ queryKey: ['stock_ledger', product.id] });
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (mode === 'move') { await submitMove(); return; }
    if (!canSubmit || savingRef.current) return;
    savingRef.current = true;
    const requestScope = storageKey;
    setSaving(true);
    setError('');
    const intent: PendingMovement = pending || {productId:product.id, body:{
      movement_type: movementType,
      unit: movementUnit,
      expected_balance: current,
      idempotency_key: idempotencyKey,
      ...(movementType === 'recount' ? { balance: next } : { quantity: amount }),
      ...(movementType === 'transfer' ? { destination_product_id: destinationId } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(reference.trim() ? { source_invoice_number: reference.trim() } : {}),
      ...(place ? { place_id: place.id, ...(movementType === 'recount' ? { place_balance: Number(balance) } : {}) } : {}),
    }};
    // The screen moves first: the new figure shows and the form clears now; the
    // save follows. A refusal puts back the old figure and the typed values.
    const before = { balance: current, quantity, balanceText: balance, note, reference };
    const destination = movementType === 'transfer' ? products.find(candidate => candidate.id === destinationId) : undefined;
    const destinationBefore = destination ? Number(movementUnit === 'unit' ? destination.quantityUnits || 0 : destination.stockGrams || 0) : 0;
    const predicted = !pending && Number.isFinite(next) ? next : null;
    if (predicted !== null) {
      onOptimistic?.(predicted, movementUnit, destination ? { id: destination.id, afterBalance: destinationBefore + amount } : undefined);
      setCurrentBalance(predicted);
      setQuantity(''); setNote(''); setReference('');
      setBalance(String(place ? Number(balance) : predicted));
    }
    const putBack = () => {
      if (predicted === null) return;
      onOptimistic?.(before.balance, movementUnit, destination ? { id: destination.id, afterBalance: destinationBefore } : undefined);
      setCurrentBalance(before.balance);
      setQuantity(before.quantity); setBalance(before.balanceText); setNote(before.note); setReference(before.reference);
    };
    try {
      sessionStorage.setItem(requestScope, JSON.stringify(intent));
      setPending(intent);
      const result = await api.stockMovements.create(intent.productId, intent.body, { callerRefreshesCommerce: true });
      sessionStorage.removeItem(requestScope);
      // The shelf was moved ahead of the save, so it is settled even if the panel has since moved on.
      onRecorded(Number(result.after_balance), movementUnit, result.destination_product_id
        ? { id: String(result.destination_product_id), afterBalance: Number(result.destination_after_balance) }
        : undefined);
      if (scopeRef.current !== requestScope) return;
      setPending(null);
      setCurrentBalance(Number(result.after_balance));
      if (predicted === null) { setQuantity(''); setNote(''); setReference(''); setBalance(String(place ? Number(balance) : result.after_balance)); }
      else if (!place && Number(result.after_balance) !== predicted) setBalance(String(result.after_balance));
      setIdempotencyKey(crypto.randomUUID());
      // onRecorded has just reconciled this tea (and a transfer's destination) into
      // the shelf, so the full shelf is not read again; its dependents still are.
      refreshAfterSave();
    } catch (caught: any) {
      if (scopeRef.current !== requestScope) {
        // The panel moved on: the shelf still gets its old figure back.
        if (predicted !== null) onOptimistic?.(before.balance, movementUnit, destination ? { id: destination.id, afterBalance: destinationBefore } : undefined);
        return;
      }
      putBack();
      if (caught instanceof ApiError && [400,403,404].includes(caught.status)) { sessionStorage.removeItem(requestScope); setPending(null); }
      if (caught instanceof ApiError && caught.status === 409 && Number.isFinite(Number(caught.data?.current_balance))) {
        sessionStorage.removeItem(requestScope); setPending(null);
        const latest = Number(caught.data?.current_balance);
        setCurrentBalance(latest);
        onOptimistic?.(latest, movementUnit);
        setIdempotencyKey(crypto.randomUUID());
        setError(`Stock changed to ${latest}${unit}. Review and retry.`);
      } else {
        setError(`${caught?.message || 'Movement could not be confirmed.'} Retry the original movement; its values are kept unchanged.`);
      }
    } finally {
      savingRef.current = false;
      if (scopeRef.current === requestScope) setSaving(false);
    }
  };

  const undone = async (afterBalance: number) => {
    onRecorded(afterBalance, movementUnit);
    setCurrentBalance(afterBalance);
    setBalance(String(afterBalance));
    setIdempotencyKey(crypto.randomUUID());
    refreshAfterSave();
  };

  const name = product.givenName || product.productName;
  const question = counting
    ? (place ? `What's at ${place.name} now?` : "What's on the shelf now?")
    : mode === 'out' ? 'How much went out?' : mode === 'move' ? 'How much moved?' : 'How much came in?';
  const fieldLabel = counting ? (place ? `Now at ${place.name}` : 'New balance') : 'Quantity';
  const primary = saving ? 'Saving…' : mode === 'move' ? `Move${quantity && Number.isFinite(amount) ? ` ${amount} ${unitWord}` : ''}` : pending ? 'Retry original movement'
    : counting ? (Number.isFinite(next) && next === current ? `Confirm ${current} ${unitWord}` : `Save ${Number.isFinite(next) && balance.trim() !== '' ? `${place ? balance : next} ${unitWord}` : ''}`.trim())
      : `${mode === 'out' ? 'Take out' : 'Add'}${quantity && Number.isFinite(amount) ? ` ${amount} ${unitWord}` : ''}`;
  const tile = (selected: boolean) => `tap-target flex min-w-0 flex-1 flex-col items-start justify-center basis-[8rem] rounded-md border px-3 py-2 text-left transition-colors ${selected ? 'border-tea-gold bg-tea-accent-sub' : 'border-tea-border hover:border-tea-gold'}`;
  const chip = (selected: boolean) => `tap-target rounded-md border px-3 text-ui-12 transition-colors ${selected ? 'border-tea-gold bg-tea-accent-sub text-tea-text' : 'border-tea-border text-tea-text-sec hover:border-tea-gold hover:text-tea-text'}`;

  return (
    <div className="fixed inset-0 z-modal flex items-center justify-center bg-tea-bg/70 p-3 sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Change stock: ${product.productName || product.givenName}`}
        className="relative w-full max-w-[440px] lg:max-w-[920px] lg:h-[min(640px,calc(100dvh-3rem))] max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] bg-tea-elevated border border-tea-border rounded-xl flex flex-col overflow-hidden"
      >
        <header className="relative shrink-0 flex flex-wrap items-baseline gap-x-4 gap-y-1 px-5 py-4 pr-14 border-b border-tea-border">
          <button type="button" onClick={onClose} aria-label="Close stock movement" className="tap-target absolute right-4 top-3 p-1 text-tea-text-sec hover:text-tea-text transition-colors">
            <X size={18} />
          </button>
          <span className="text-ui-11 uppercase tracking-[0.12em] text-tea-text-sec">Change stock</span>
          {/* The tea's code is always shown (Adrian, 2026-12-17: "there should always be the T number"). */}
          {teaCode && <span className="text-ui-12 tracking-[0.08em] text-tea-gold tabular-nums">{teaCode}</span>}
          <h2 className="font-serif text-ui-20 text-tea-text leading-tight">{product.productName || product.givenName}</h2>
          <p className="text-ui-12 text-tea-text-sec truncate">{name} · {current}{unit}</p>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto lg:overflow-hidden lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <form onSubmit={submit} className="flex flex-col gap-4 px-5 py-5 lg:min-h-0 lg:overflow-y-auto">
            <fieldset disabled={saving || Boolean(pending)} className="flex flex-col gap-4">
              <div role="group" aria-label="Movement type" className="inline-flex self-start rounded-md border border-tea-border p-0.5">
                {MODES.map(option => (
                  <button key={option.value} type="button" aria-pressed={mode === option.value} onClick={() => selectMode(option.value)}
                    className={`tap-target rounded-md px-4 text-ui-13 transition-colors ${mode === option.value ? 'bg-tea-accent-sub text-tea-text ring-1 ring-tea-gold' : 'text-tea-text-sec hover:text-tea-text'}`}>
                    {option.label}
                  </button>
                ))}
              </div>

              {reasons.length > 0 && <div role="group" aria-label="Why" className="flex flex-wrap gap-1.5">
                {reasons.map(reason => <button key={reason.value} type="button" aria-pressed={movementType === reason.value} onClick={() => selectAction(reason.value)} className={chip(movementType === reason.value)}>{reason.label}</button>)}
              </div>}

              <div>
                <p className="font-serif text-ui-18 text-tea-text">{question}</p>
                <label className="mt-1 flex items-baseline gap-2 border-b border-tea-border focus-within:border-tea-gold pb-1 lg:max-w-[22rem]">
                  <input
                    ref={amountRef}
                    aria-label={fieldLabel}
                    type="number"
                    min="0"
                    step={movementUnit === 'unit' ? 1 : 'any'}
                    value={counting ? balance : quantity}
                    onChange={event => counting ? setBalance(event.target.value) : setQuantity(event.target.value)}
                    className="min-w-0 flex-1 bg-transparent !outline-none !shadow-none !ring-0 font-serif text-ui-40 leading-none text-tea-text tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <span className="font-serif text-ui-20 text-tea-text-sec">{unitWord}</span>
                </label>
                {/* The last count by hand, with the ring the Stock list shows beside the number (Adrian, 2026-12-17). */}
                {counting && product.type !== 'Teaware' && <p className="mt-2 flex items-center gap-1.5 text-ui-12 text-tea-text">
                  <CountFreshness product={product} />
                  {product.stockVerifiedAt ? `Last counted by hand ${new Date(product.stockVerifiedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Never counted by hand'}
                </p>}
                {mode !== 'move' && (!counting || place || (Number.isFinite(next) && next !== current)) && <p aria-live="polite" className="mt-2 text-ui-12 text-tea-text-sec tabular-nums">
                  {Number.isFinite(next) && (counting || quantity) ? `${current}${unit} → ${next}${unit}` : `Now ${current}${unit}`}
                </p>}
                {insufficient && <p className="mt-1 text-ui-12 text-tea-error">Only {current}{unit} available</p>}
                {!insufficient && placeShort && place && <p className="mt-1 text-ui-12 text-tea-error">Only {place.amount}{unit} at {place.name}</p>}
                {moveShort && <p className="mt-1 text-ui-12 text-tea-error">Only {fromAmount}{unit} there</p>}
                {mode === 'out' && movementUnit === 'g' && <div role="group" aria-label="Usual amounts" className="mt-2 flex flex-wrap items-center gap-1.5">
                  {editingPresets
                    ? pourPresets.map((grams, index) => <label key={index} className="flex items-center gap-1 rounded-md border border-tea-border px-2 text-ui-12 text-tea-text-sec">
                        <input type="number" min={0.1} step="any" inputMode="decimal" aria-label={`Usual amount ${index + 1}`} defaultValue={grams}
                          onBlur={event => {
                            const value = Number(event.target.value);
                            if (!Number.isFinite(value) || value <= 0) { event.target.value = String(grams); return; }
                            setPourPresets(pourPresets.map((old, at) => (at === index ? value : old)));
                          }}
                          className="tap-target w-12 border-0 bg-transparent p-0 text-right text-tea-text tabular-nums focus:ring-0 focus:!shadow-none" />
                        g
                      </label>)
                    : pourPresets.map(grams => <button key={grams} type="button" aria-pressed={amount === grams} onClick={() => setQuantity(String(grams))} className={chip(amount === grams)}>About {grams} g</button>)}
                  <button type="button" onClick={() => setEditingPresets(open => !open)} className="tap-target px-1 text-ui-12 text-tea-text-sec underline decoration-tea-border underline-offset-2 hover:text-tea-text">
                    {editingPresets ? 'Done' : 'Your amounts'}
                  </button>
                </div>}
              </div>

              {movementType === 'transfer' && transferDestinations.length > 0 && <label className="block text-ui-12 text-tea-text-sec">
                To
                <select aria-label="Transfer destination" value={destinationId} onChange={event => setDestinationId(event.target.value)} className="admin-input mt-1 w-full">
                  {transferDestinations.map(candidate => <option key={candidate.id} value={candidate.id}>{candidate.givenName || candidate.productName} · {movementUnit === 'unit' ? Number(candidate.quantityUnits || 0) : Number(candidate.stockGrams || 0)}{unit}</option>)}
                </select>
              </label>}

              {mode === 'move' && (places.length === 0
                ? <p className="text-ui-12 text-tea-text-sec">Add the places this tea is kept first. <button type="button" onClick={() => setSide('places')} className="tap-target underline">Edit places</button></p>
                : (['From', 'To'] as const).map(end => <div key={end}>
                  <span className="text-ui-11 uppercase tracking-[0.12em] text-tea-text-sec">{end}</span>
                  <div role="group" aria-label={`Move ${end.toLowerCase()}`} className="mt-2 flex flex-wrap gap-2">
                    {end === 'From' && <button type="button" aria-pressed={fromId === ''} onClick={() => setFromId('')} className={tile(fromId === '')}>
                      <span className="block text-ui-12 text-tea-text-sec">Not placed yet</span>
                      <span className="block font-serif text-ui-18 text-tea-text tabular-nums">{split?.not_placed ?? 0}<span className="text-ui-12 text-tea-text-sec"> {unitWord}</span></span>
                    </button>}
                    {places.map(candidate => {
                      const selected = end === 'From' ? fromId === candidate.id : toId === candidate.id;
                      return <button key={candidate.id} type="button" aria-pressed={selected} disabled={end === 'To' && fromId === candidate.id} onClick={() => end === 'From' ? setFromId(candidate.id) : setToId(candidate.id)} className={`${tile(selected)} disabled:opacity-40`}>
                        <span className="block truncate text-ui-12 text-tea-text-sec">{candidate.name}</span>
                        <span className="block font-serif text-ui-18 text-tea-text tabular-nums">{candidate.amount}<span className="text-ui-12 text-tea-text-sec"> {unitWord}</span></span>
                      </button>;
                    })}
                  </div>
                </div>))}

              {mode !== 'move' && places.length > 0 && movementType !== 'transfer' && <div>
                <div className="flex items-baseline justify-between">
                  <span className="text-ui-11 uppercase tracking-[0.12em] text-tea-text-sec">Where it is kept</span>
                  <button type="button" onClick={() => setSide(side === 'places' ? 'recent' : 'places')} className="tap-target text-ui-12 text-tea-text-sec underline decoration-tea-border underline-offset-2 hover:text-tea-text">{side === 'places' ? 'Done' : 'Edit places'}</button>
                </div>
                <div role="group" aria-label="Where" className="mt-2 flex flex-wrap gap-2">
                  <button type="button" aria-pressed={!place} onClick={() => selectPlace('')} className={tile(!place)}>
                    <span className="block text-ui-12 text-tea-text-sec">{counting ? 'The whole tea' : 'Not placed yet'}</span>
                    <span className="block font-serif text-ui-18 text-tea-text tabular-nums">{counting ? current : split?.not_placed ?? 0}<span className="text-ui-12 text-tea-text-sec"> {unitWord}</span></span>
                  </button>
                  {places.map(candidate => <button key={candidate.id} type="button" aria-pressed={placeId === candidate.id} onClick={() => selectPlace(candidate.id)} className={tile(placeId === candidate.id)}>
                    <span className="block truncate text-ui-12 text-tea-text-sec">{candidate.name}</span>
                    <span className="block font-serif text-ui-18 text-tea-text tabular-nums">{candidate.amount}<span className="text-ui-12 text-tea-text-sec"> {unitWord}</span></span>
                  </button>)}
                </div>
              </div>}

              <input aria-label="Movement note" value={note} onChange={event => setNote(event.target.value)} placeholder="Add a note" className="admin-input w-full text-ui-13" />
              {mode === 'in' && <input aria-label="Movement reference" value={reference} onChange={event => setReference(event.target.value)} placeholder="Invoice or receipt" className="admin-input w-full" />}
            </fieldset>

            {!pending && mode !== 'move' && <StockUndoLine productId={product.id} unit={movementUnit} onUndone={undone} />}
            {error && <div role="alert" className="rounded-md border border-tea-border bg-tea-surface px-3 py-2 text-ui-12 text-tea-error">{error}</div>}
            <div className="mt-auto flex justify-between items-center pt-2">
              <button type="button" onClick={onClose} className="tap-target text-ui-13 text-tea-text-sec hover:text-tea-text">Cancel</button>
              <button type="submit" disabled={mode === 'move' ? !canMove : !canSubmit} className="btn-primary tap-target">
                {primary}
              </button>
            </div>
          </form>

          <aside aria-label="Stock history" className="border-t border-tea-border px-5 py-5 lg:border-t-0 lg:border-l lg:min-h-0 lg:overflow-y-auto">
            {side === 'places'
              ? <StockPlacesSection productId={product.id} total={current} unit={movementUnit} vendorId={product.vendorId} />
              : side === 'all'
                ? <StockLedgerPanel productId={product.id} productName={name} onClose={() => setSide('recent')} />
                : <StockLedgerPanel productId={product.id} productName={name} recent={4} onSeeAll={() => setSide('all')} />}
          </aside>
        </div>
      </section>
    </div>
  );
};
