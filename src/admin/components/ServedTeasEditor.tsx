import { useId, useMemo, useRef, useState } from 'react';
import { emptyMoneyFields, TeaChestMoneyFields, type MoneyFieldsValue } from '../../components/AccountPanel/TeaChestMoneyFields';
import { readPersonalTeaMoney } from '../../lib/personalTeaMoney';
import { enteredNumber } from '../productUpdatePayload';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '../../components/shared/Button';
import { TeaPickDialog, usePickStep } from '../../components/shared/TeaPickDialog';
import { chestPickTea, shopPickTea } from '../../components/shared/shopPickTea';
import type { PickTea } from '../../components/shared/teaPick';
import type { CellarItem } from '../../lib/teaChestTypes';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { api } from '../../lib/api';
import { teaPurchaseQuote } from '../../lib/shopPurchase';
import { useAppStore } from '../../lib/store';
import { fetchStoreProducts } from '../../lib/storefrontApi';
import { useTeaMenu } from '../hooks/useEventData';
import { usePrivateQueryScope } from '../hooks/usePrivateQueryScope';
import {
  duplicateServedTea,
  readLegacyTeaNames,
  readServedTeas,
  servedTeaFromMenu,
  updateServedTeas,
  type ServedTea,
} from './ServedTeaLedger';

const sourceLabels: Record<ServedTea['source'], string> = {
  menu: 'Session menu',
  chest: 'Tea Chest',
  shop: 'Shop',
  session: 'This session',
};

const small = TYPOGRAPHY_CLASSES.bodyLight + ' text-tea-text-sec';
const field = 'input-field w-full text-ui-16';

interface ServedTeasEditorProps {
  eventId: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

export function ServedTeasEditor({ eventId, value, onChange, disabled = false }: ServedTeasEditorProps) {
  const scope = usePrivateQueryScope();
  const heading = useId();
  const picking = usePickStep('served_tea');
  const served = useMemo(() => readServedTeas(value), [value]);
  const legacyNames = useMemo(() => readLegacyTeaNames(value), [value]);
  const { menuTeas, choices, chest, loading, failed } = useServedChoices(eventId, picking.open);

  // Read at the time of the call: a tea named and kept in the Tea Chest answers later.
  const latest = useRef(value);
  latest.current = value;
  const add = (candidates: ServedTea[]) => {
    const next = [...readServedTeas(latest.current)];
    for (const candidate of candidates) {
      if (!next.some(current => duplicateServedTea(current, candidate))) next.push({ ...candidate, id: candidate.id || crypto.randomUUID() });
    }
    onChange(updateServedTeas(latest.current, next));
  };
  const remove = (gone: (tea: ServedTea) => boolean) =>
    onChange(updateServedTeas(latest.current, readServedTeas(latest.current).filter(tea => !gone(tea))));
  const asServed = (id: string) => choices.get(id)?.served ?? null;
  const isOn = (id: string) => { const tea = asServed(id); return Boolean(tea && served.some(current => duplicateServedTea(current, tea))); };

  return (
    <section aria-labelledby={heading} className="rounded-md border border-tea-border bg-tea-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={heading} className={TYPOGRAPHY_CLASSES.h3}>Teas served</h3>
        <div className="flex flex-wrap items-center gap-2">
          {menuTeas.some(tea => !served.some(item => duplicateServedTea(item, tea))) && (
            <Button type="button" variant="quiet" size="sm" disabled={disabled} onClick={() => add(menuTeas)}>Use session menu</Button>
          )}
          <Button type="button" variant="secondary" size="sm" icon={<Plus size={14} />} onClick={picking.show} disabled={disabled || !scope.ready}>
            Add tea
          </Button>
        </div>
      </div>
      {served.length > 0 && (
        <ul className="mt-2 divide-y divide-tea-border">
          {served.map(tea => (
            <li key={tea.id} className="flex min-w-0 items-center justify-between gap-2 py-2">
              <div className="min-w-0">
                <p className="break-words text-tea-text">{tea.name}</p>
                <p className={small}>{sourceLabels[tea.source]}</p>
              </div>
              <Button type="button" variant="icon" size="sm" icon={<Trash2 size={14} />} className="tap-target shrink-0"
                aria-label={`Remove ${tea.name}`} disabled={disabled}
                onClick={() => remove(item => item.id === tea.id)} />
            </li>
          ))}
        </ul>
      )}
      {legacyNames.length > 0 && (
        <p className={`mt-2 ${small}`}>Earlier tea notes: {legacyNames.join(', ')}</p>
      )}
      {!served.length && !legacyNames.length && (
        <p className={`mt-2 ${small}`}>Choose what you poured from the menu, Tea Chest, or Shop.</p>
      )}
      {picking.open && scope.ready && !disabled && (
        <TeaPickDialog title="Teas served" param="served_tea" onClose={picking.hide}
          teas={[...choices.values()].map(choice => choice.tea)}
          status={choices.size ? null : loading ? 'Loading teas' : failed ? 'Teas could not load' : null}
          toggle={{ on: isOn, toggle: tea => {
            const chosen = asServed(tea.id);
            if (!chosen) return;
            if (isOn(tea.id)) remove(current => duplicateServedTea(current, chosen));
            else add([chosen]);
          } }}
          typed={(text, clear) => <NamedTea key={`${eventId}:${JSON.stringify(scope.key)}`} name={text} chest={chest} onAdd={tea => { add([tea]); clear(); }} />} />
      )}
    </section>
  );
}

/** What a session's teas are chosen from: the shop's and the person's own Tea Chest, with the session's menu beside them. */
function useServedChoices(eventId: string, open: boolean) {
  const scope = usePrivateQueryScope();
  const [accountId] = scope.key;
  const activeAccount = useAppStore(state => state.activeAccount);
  const memberSlug = useAppStore(state => state.memberships.find(item => item.account_id === accountId)?.slug);
  const activeSlug = activeAccount?.id === accountId ? activeAccount.slug : memberSlug;
  const menu = useTeaMenu(eventId);
  const chest = useQuery({
    queryKey: ['session-picker-tea-chest', ...scope.key],
    queryFn: () => api.cellar.list(),
    enabled: scope.ready && open,
    staleTime: 0,
  });
  const shop = useQuery({
    queryKey: ['session-picker-shop', ...scope.key, activeSlug],
    queryFn: async () => {
      const slug = activeSlug ?? (await api.accounts.get(accountId)).slug;
      return { slug, teas: (await fetchStoreProducts(slug)).filter(tea => tea.category === 'tea' && tea.name.trim() && teaPurchaseQuote(tea)) };
    },
    enabled: scope.ready && open,
  });
  const slug = shop.data?.slug ?? activeSlug;
  const menuTeas = useMemo(() => (menu.data ?? []).flatMap(item => servedTeaFromMenu(item, slug) ?? []), [menu.data, slug]);
  const choices = useMemo(() => {
    const out = new Map<string, { served: ServedTea; tea: PickTea }>([
      ...(shop.data?.teas ?? []).map(tea => [tea.id, {
        served: { id: '', source: 'shop', source_id: tea.id, name: tea.name, product_id: tea.id, shop_slug: shop.data?.slug },
        tea: shopPickTea(tea),
      }] as const),
      ...(chest.data?.items ?? []).map(tea => [tea.id, {
        served: { id: '', source: 'chest', source_id: tea.id, name: tea.name }, tea: chestPickTea(tea),
      }] as const),
    ]);
    // A menu tea that is in neither list is offered as the menu names it.
    for (const served of menuTeas) {
      if (served.product_id && out.has(served.product_id)) continue;
      out.set(served.id, { served, tea: { id: served.id, name: served.name, type: 'Tea', unit: 'g', left: null, note: 'Session menu' } });
    }
    return out;
  }, [shop.data, chest.data, menuTeas]);
  return {
    choices, menuTeas, chest: chest.data?.items,
    loading: chest.isPending || shop.isPending || menu.isPending,
    failed: chest.isError || shop.isError || menu.isError,
  };
}

/** A tea that is not on the list, added by the name typed; kept in the Tea Chest too when asked. */
function NamedTea({ name, chest, onAdd }: { name: string; chest: CellarItem[] | undefined; onAdd: (tea: ServedTea) => void }) {
  const scope = usePrivateQueryScope();
  const queryClient = useQueryClient();
  const [keepInChest, setKeepInChest] = useState(false);
  // A Tea Chest tea always says what it cost (the shop's money rule).
  const [cost, setCost] = useState<MoneyFieldsValue>(emptyMoneyFields);
  const keptCost = readPersonalTeaMoney(enteredNumber(cost.amount), cost.currency);
  const teaName = name.trim();
  const old = chest?.find(item => item.name.toLowerCase() === teaName.toLowerCase());
  const keep = useMutation({
    mutationFn: (input: { name: string; costAmount: number; costCurrency: string }) => api.cellar.create(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['session-picker-tea-chest', ...scope.key] });
      void queryClient.invalidateQueries({ queryKey: ['cellar'] });
    },
  });
  const addNamed = () => {
    if (!teaName || keep.isPending) return;
    if (!keepInChest) return onAdd({ id: '', name: teaName, source: 'session' });
    if (old) return onAdd({ id: '', name: old.name, source: 'chest', source_id: old.id });
    if (!keptCost) return;
    // Per-call callbacks stop on unmount, so a late answer cannot add to another session.
    keep.mutate({ name: teaName, costAmount: keptCost.amount, costCurrency: keptCost.currency }, {
      onSuccess: ({ item }) => onAdd({ id: '', name: item.name, source: 'chest', source_id: item.id }),
    });
  };
  return (
    <div className="tea-pick-typed space-y-2 border-b border-tea-border pb-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="secondary" className="btn-words" loading={keep.isPending} onClick={addNamed}
          disabled={!teaName || (keepInChest && !keptCost && !old)}>Add “{teaName}” by name</Button>
        <label className={`inline-flex min-h-tap items-center gap-2 ${small}`}>
          <input type="checkbox" checked={keepInChest} disabled={!chest} onChange={event => setKeepInChest(event.target.checked)} />
          Keep in Tea Chest
        </label>
      </div>
      {keepInChest && !old && <TeaChestMoneyFields label="What you paid" required value={cost} onChange={setCost} fieldClass={field} />}
      {keep.isError && <p role="alert" className={small}>Could not keep this tea. Try again.</p>}
    </div>
  );
}
