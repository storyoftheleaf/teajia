// Teas filed without a cost, each answered in place (Adrian, 2026-12-15:
// "Perhaps there's a small section in your table that sorts it out very
// easily"). The row says which tea and how much is at hand; Add cost opens
// one line under it: what was paid, in which money, for how many grams. It
// saves through the product's own commercial update, so the shop prices it
// the usual way (cost x3 plus freight).
import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { API_URL, api, authedFetch } from '../../../lib/api';
import { SHOP_CURRENCY_KEYS } from '../../../lib/currency';
import { NEEDS_COST_KEY, type NeedsCost } from '../../../lib/needsCostTypes';
import { enteredNumber } from '../../../admin/productUpdatePayload';
import { LedgerAsk, LedgerTile } from './ledgerParts';

const fetchNeedsCost = (): Promise<NeedsCost> => authedFetch(`${API_URL}/api/inventory/needs-cost`);
const CURRENCIES = SHOP_CURRENCY_KEYS.filter(key => key !== 'UNK');
const FIELD = 'h-8 rounded border border-tea-border bg-tea-bg px-2 font-sans text-ui-13 text-tea-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-tea-gold';

function CostForm({ tea, onDone }: { tea: NeedsCost['teas'][number]; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [amount, setAmount] = React.useState('');
  const [currency, setCurrency] = React.useState('Yuan');
  const [grams, setGrams] = React.useState(String(tea.grams));
  const cost = enteredNumber(amount);
  const forGrams = enteredNumber(grams);
  const save = useMutation({
    mutationFn: () => api.products.updateCommercial(tea.id, { cost_amount: cost, cost_currency: currency, quantity_purchased: forGrams }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: NEEDS_COST_KEY }); onDone(); },
  });
  const ready = cost !== null && cost >= 0 && forGrams !== null && forGrams > 0 && !save.isPending;
  return (
    <form className="mt-2 flex flex-wrap items-center gap-2 border-t border-tea-border pt-2"
      onSubmit={event => { event.preventDefault(); if (ready) save.mutate(); }}>
      <label className="sr-only" htmlFor={`cost-${tea.id}`}>Paid</label>
      <input id={`cost-${tea.id}`} inputMode="decimal" autoFocus placeholder="Paid" value={amount}
        onChange={event => setAmount(event.target.value)} className={`${FIELD} num w-16`} />
      <label className="sr-only" htmlFor={`cur-${tea.id}`}>Money</label>
      <select id={`cur-${tea.id}`} value={currency} onChange={event => setCurrency(event.target.value)} className={FIELD}>
        {CURRENCIES.map(key => <option key={key} value={key}>{key}</option>)}
      </select>
      <span className="font-sans text-ui-12 text-tea-text-sec">for</span>
      <label className="sr-only" htmlFor={`g-${tea.id}`}>Grams</label>
      <input id={`g-${tea.id}`} inputMode="numeric" value={grams} onChange={event => setGrams(event.target.value)} className={`${FIELD} num w-14`} />
      <span className="font-sans text-ui-12 text-tea-text-sec">g</span>
      <button type="submit" disabled={!ready} className="btn-primary ml-auto">Save</button>
      {save.isError && <p role="alert" className="w-full font-sans text-ui-12 text-tea-text">That did not save. Try again.</p>}
    </form>
  );
}

function CostAsk({ tea }: { tea: NeedsCost['teas'][number] }) {
  const [open, setOpen] = React.useState(false);
  return (
    <LedgerAsk
      testId="ledger-ask-cost"
      tile={<LedgerTile mark={[tea.code ? tea.code.replace(/^V\d+/, '') : '·']} />}
      title={tea.name}
      meta={[tea.code, `${tea.grams} g`].filter(Boolean).join(' · ')}
      actions={[{ label: open ? 'Close' : 'Add cost', onClick: () => setOpen(value => !value), primary: !open }]}
      below={open ? <CostForm tea={tea} onDone={() => setOpen(false)} /> : null}
    />
  );
}

/** The teas waiting on their cost, for the shop's owner. Nothing shows when none wait. */
export function LedgerCostAsks() {
  const needs = useQuery({ queryKey: NEEDS_COST_KEY, queryFn: fetchNeedsCost, retry: false, staleTime: 60_000 });
  const teas = needs.data?.teas ?? [];
  if (teas.length === 0) return null;
  const more = (needs.data?.total ?? 0) - teas.length;
  return (
    <ul className="m-0 list-none p-0" data-block="needs-cost">
      {teas.map(tea => <CostAsk key={tea.id} tea={tea} />)}
      {more > 0 && <li className="mt-2 px-1 font-sans text-ui-12 text-tea-text-sec">{more} more teas without a cost in Stock</li>}
    </ul>
  );
}
