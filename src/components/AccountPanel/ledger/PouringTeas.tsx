// The teas a pourer brings to a gathering, under it in Your place (Adrian,
// 2026-12-15). A tea is named once; guests see it after the sit with who
// brought it. Selling is a door on the tea, never asked of everyone: "Would
// you like guests to be able to buy this?" Opened, it asks a price with its
// currency, the grams that price is for, and the WhatsApp number guests write
// to. Only this gathering's guests see the price, after the sit, and they pay
// the pourer directly. Server: worker/src/gatheringPourers.ts.
import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { enteredNumber } from '../../../admin/productUpdatePayload';
import { api } from '../../../lib/api';
import type { BroughtTea, MyPouring } from '../../../lib/hostingApi';
import { formatPersonalTeaMoney, readPersonalTeaMoney } from '../../../lib/personalTeaMoney';
import { Button } from '../../shared/Button';
import { TeaChestMoneyFields, type MoneyFieldsValue } from '../TeaChestMoneyFields';

export const POURINGS_KEY = ['me', 'pouring'] as const;
const field = 'w-full min-w-0 rounded-md border border-tea-border bg-tea-bg px-3 py-2 text-ui-14 text-tea-text focus:border-tea-gold focus:outline-none';
const quiet = 'tap-target font-sans text-ui-12 text-tea-text-sec underline underline-offset-4 hover:text-tea-text';

/** "IDR 300,000 for 50 g" */
export function offerWords(tea: Pick<BroughtTea, 'price_amount' | 'price_currency' | 'price_grams'>): string | null {
  if (tea.price_amount == null || !tea.price_currency || !tea.price_grams) return null;
  return `${formatPersonalTeaMoney(tea.price_amount, tea.price_currency)} for ${tea.price_grams} g`;
}

export function PouringTeas({ pouring }: { pouring: MyPouring }) {
  const queryClient = useQueryClient();
  const keep = (answer: { pourings: MyPouring[] }) => queryClient.setQueryData(POURINGS_KEY, answer);
  const chest = useQuery({ queryKey: ['cellar'], queryFn: () => api.cellar.list(), staleTime: 60_000, retry: false });
  const [name, setName] = useState('');
  const bring = useMutation({
    mutationFn: (typed: string) => {
      const match = (chest.data?.items ?? []).find(item => item.name.trim().toLowerCase() === typed.trim().toLowerCase());
      return api.tables.bringTea(pouring.id, { name: typed.trim(), cellar_item_id: match?.id ?? null });
    },
    retry: false,
    onSuccess: answer => { keep(answer); setName(''); },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim() && !bring.isPending) bring.mutate(name);
  };
  const listId = `chest-teas-${pouring.id}`;
  return (
    <li className="border-b border-tea-border py-3 pl-6 lg:pl-8" data-testid="pouring-teas">
      <p className="font-sans text-ui-12 tracking-[0.02em] text-tea-text-sec">Teas you’re bringing</p>
      {pouring.teas.length > 0 && (
        <ul className="m-0 mt-1 list-none space-y-2 p-0">
          {pouring.teas.map(tea => <BroughtTeaRow key={tea.id} pouring={pouring} tea={tea} onSaved={keep} />)}
        </ul>
      )}
      <form className="mt-2 flex flex-wrap items-center gap-2" onSubmit={submit}>
        <input className={`${field} flex-1 basis-40`} value={name} maxLength={120} list={listId} placeholder="Name of the tea"
          onChange={event => setName(event.target.value)} aria-label="Name of the tea" data-testid="pouring-tea-name" />
        <datalist id={listId}>{(chest.data?.items ?? []).map(item => <option key={item.id} value={item.name} />)}</datalist>
        <Button type="submit" variant="secondary" size="sm" disabled={!name.trim() || bring.isPending} data-testid="pouring-tea-add">Bring it</Button>
      </form>
      {bring.isError && <p className="mt-1 font-sans text-ui-12 text-tea-text-sec" role="alert">{(bring.error as Error).message}</p>}
    </li>
  );
}

function BroughtTeaRow({ pouring, tea, onSaved }: { pouring: MyPouring; tea: BroughtTea; onSaved: (answer: { pourings: MyPouring[] }) => void }) {
  const [open, setOpen] = useState(false);
  const drop = useMutation({ mutationFn: () => api.tables.dropTea(pouring.id, tea.id), retry: false, onSuccess: onSaved });
  const stop = useMutation({ mutationFn: () => api.tables.offerTea(pouring.id, tea.id, { offered: false }), retry: false, onSuccess: onSaved });
  const offered = tea.offered ? offerWords(tea) : null;
  return (
    <li data-testid="brought-tea">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="font-body text-ui-15 text-tea-text">{tea.name}</span>
        <button type="button" className={quiet} disabled={drop.isPending} onClick={() => drop.mutate()}>Not bringing it</button>
      </div>
      {offered && !open && (
        <p className="font-sans text-ui-12 text-tea-text-sec" data-testid="brought-tea-offered">
          Guests of this gathering can ask you for it: <span className="tabular-nums text-tea-text">{offered}</span>{' '}
          <button type="button" className={quiet} onClick={() => setOpen(true)}>Change</button>{' '}
          <button type="button" className={quiet} disabled={stop.isPending} onClick={() => stop.mutate()}>Stop offering</button>
        </p>
      )}
      {!offered && !open && (
        <button type="button" className={quiet} onClick={() => setOpen(true)} data-testid="brought-tea-door">
          Would you like guests to be able to buy this?
        </button>
      )}
      {open && <OfferForm pouring={pouring} tea={tea} onDone={answer => { onSaved(answer); setOpen(false); }} onCancel={() => setOpen(false)} />}
    </li>
  );
}

function OfferForm({ pouring, tea, onDone, onCancel }: {
  pouring: MyPouring; tea: BroughtTea; onDone: (answer: { pourings: MyPouring[] }) => void; onCancel: () => void;
}) {
  const [money, setMoney] = useState<MoneyFieldsValue>({
    amount: tea.price_amount == null ? '' : String(tea.price_amount), currency: tea.price_currency ?? '',
  });
  const [grams, setGrams] = useState(tea.price_grams == null ? '' : String(tea.price_grams));
  const [whatsapp, setWhatsapp] = useState(pouring.whatsapp ?? '');
  const price = readPersonalTeaMoney(enteredNumber(money.amount), money.currency);
  const weight = enteredNumber(grams);
  const valid = Boolean(price && price.amount > 0 && weight && weight > 0 && whatsapp.replace(/\D/g, '').length >= 7);
  const save = useMutation({
    mutationFn: () => api.tables.offerTea(pouring.id, tea.id, {
      offered: true, price_amount: price!.amount, price_currency: price!.currency, price_grams: weight!, whatsapp: whatsapp.trim(),
    }),
    retry: false,
    onSuccess: onDone,
  });
  return (
    <form className="mt-2 space-y-2 rounded-md border border-tea-border p-3" data-testid="brought-tea-offer"
      onSubmit={event => { event.preventDefault(); if (valid && !save.isPending) save.mutate(); }}>
      <p className="font-body text-ui-13 text-tea-text-sec">Only guests of this gathering see it, after the sit. They write to you on WhatsApp and pay you directly.</p>
      <TeaChestMoneyFields label="Price" value={money} onChange={setMoney} fieldClass={field} required positive />
      <div className="grid grid-cols-2 gap-2">
        <label className="block min-w-0 space-y-1 text-ui-13 text-tea-text-sec">
          <span>For how many grams</span>
          <input type="number" inputMode="decimal" min={1} step="any" className={field} value={grams} onChange={event => setGrams(event.target.value)} required />
        </label>
        <label className="block min-w-0 space-y-1 text-ui-13 text-tea-text-sec">
          <span>Your WhatsApp</span>
          <input type="tel" className={field} value={whatsapp} onChange={event => setWhatsapp(event.target.value)} autoComplete="tel" required />
        </label>
      </div>
      {save.isError && <p className="font-sans text-ui-12 text-tea-text" role="alert">{(save.error as Error).message}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={onCancel}>Cancel</Button>
        <Button type="submit" size="sm" disabled={!valid || save.isPending}>Offer it to guests</Button>
      </div>
    </form>
  );
}
