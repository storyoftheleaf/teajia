// Teas filed without a cost, each answered in place (Adrian, 2026-12-15:
// "Perhaps there's a small section in your table that sorts it out very
// easily"). The row says which tea and how much is at hand; Add cost opens
// one line under it: what was paid, in which money, for how many grams. It
// saves through the product's own commercial update, so the shop prices it
// the usual way (cost x3 plus freight).
import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { API_URL, api, authedFetch } from '../../../lib/api';
import { readPersonalTeaMoney } from '../../../lib/personalTeaMoney';
import { NEEDS_COST_KEY, type NeedsCost } from '../../../lib/needsCostTypes';
import { enteredNumber } from '../../../admin/productUpdatePayload';
import { TeaChestMoneyFields, emptyMoneyFields, type MoneyFieldsValue } from '../TeaChestMoneyFields';
import { LedgerAsk, LedgerTile } from './ledgerParts';
import { teaNumberOnly } from '../../../lib/shortCodes';

const fetchNeedsCost = (): Promise<NeedsCost> => authedFetch(`${API_URL}/api/inventory/needs-cost`);
const FIRST_SHOWN = 3;
const FIELD = 'h-8 w-full rounded border border-tea-border bg-tea-bg px-2 font-sans text-ui-13 text-tea-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-tea-gold';

function CostForm({ tea, onDone }: { tea: NeedsCost['teas'][number]; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [money, setMoney] = React.useState<MoneyFieldsValue>(emptyMoneyFields);
  // Grams already recorded as bought stay as they are; stock at hand is only the offer when none is.
  const [grams, setGrams] = React.useState(String(tea.purchased ?? tea.grams));
  const cost = enteredNumber(money.amount);
  const paid = readPersonalTeaMoney(cost, money.currency);
  const forGrams = enteredNumber(grams);
  const save = useMutation({
    mutationFn: () => api.products.updateCommercial(tea.id, { cost_amount: paid?.amount, cost_currency: paid?.currency, quantity_purchased: forGrams }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: NEEDS_COST_KEY }); onDone(); },
  });
  const ready = paid !== null && forGrams !== null && forGrams > 0 && !save.isPending;
  return (
    <form className="flex flex-wrap items-end gap-2 pb-4 pt-1"
      onSubmit={event => { event.preventDefault(); if (ready) save.mutate(); }}>
      <div className="min-w-0 flex-1"><TeaChestMoneyFields label="Paid" value={money} onChange={setMoney} fieldClass={FIELD} required /></div>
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
      tile={<LedgerTile mark={[tea.short_code ? teaNumberOnly(tea.short_code) : '·']} />}
      title={tea.name}
      meta={[tea.short_code, `${tea.grams} g`].filter(Boolean).join(' · ')}
      onOpen={() => setOpen(value => !value)}
      open={open}
      actions={[{ label: open ? 'Close' : 'Add cost', onClick: () => setOpen(value => !value), primary: !open }]}
      below={open ? <CostForm tea={tea} onDone={() => setOpen(false)} /> : null}
    />
  );
}

export const useNeedsCost = () => useQuery({ queryKey: NEEDS_COST_KEY, queryFn: fetchNeedsCost, retry: false, staleTime: 60_000 });

/** The teas waiting on their cost, for the shop's owner. Nothing shows when none wait. */
export function LedgerCostAsks() {
  const needs = useNeedsCost();
  const [showAll, setShowAll] = React.useState(false);
  const teas = needs.data?.teas ?? [];
  if (teas.length === 0) return null;
  const total = Math.max(needs.data?.total ?? 0, teas.length);
  // Three in view, the rest folded under one line, so a long list of teas
  // without a cost does not push everything else down the page.
  const shown = showAll ? teas : teas.slice(0, FIRST_SHOWN);
  const folded = teas.length - shown.length;
  const elsewhere = total - teas.length;
  return (
    <ul className="m-0 list-none p-0" data-block="needs-cost">
      {shown.map(tea => <CostAsk key={tea.id} tea={tea} />)}
      {folded > 0 && (
        <li className="mt-2 px-1">
          <button type="button" onClick={() => setShowAll(true)} className="tap-target font-sans text-ui-12 text-tea-text-sec hover:text-tea-gold">
            {folded} more {folded === 1 ? 'tea' : 'teas'} without a cost
          </button>
        </li>
      )}
      {showAll && elsewhere > 0 && <li className="mt-2 px-1 font-sans text-ui-12 text-tea-text-sec">{elsewhere} more in Stock</li>}
    </ul>
  );
}
