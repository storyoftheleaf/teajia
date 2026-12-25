import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { belongsInList, useSupplierKinds, type SupplierKind, type SupplierRef } from './supplierKinds';

/**
 * Tea sellers, teaware sellers and the cabinet's people apart on a list of
 * supplier cards (Adrian, 2026-12-18): someone whose teas sit only in the
 * private cabinet is not a seller until tea is bought from them to sell.
 * The chosen list lives in the address as `?sellers=` (a refinement).
 */
export function useSupplierListTabs<T extends SupplierRef>(cards: readonly T[]) {
  const [params, setParams] = useSearchParams();
  const raw = params.get('sellers');
  const sellers: SupplierKind = raw === 'teaware' || raw === 'cabinet' ? raw : 'tea';
  const choose = (next: SupplierKind) => setParams(current => {
    const out = new URLSearchParams(current);
    if (next === 'tea') out.delete('sellers'); else out.set('sellers', next);
    return out;
  }, { replace: true }); // history: refine
  const kinds = useSupplierKinds();
  const inList = useCallback((card: T, side: SupplierKind) => {
    const of = kinds.kindsOf(card);
    return side === 'cabinet' ? of.has('cabinet') && !of.has('tea') : belongsInList(of, side);
  }, [kinds]);
  const counts = useMemo(() => ({
    tea: cards.filter(c => inList(c, 'tea')).length,
    teaware: cards.filter(c => inList(c, 'teaware')).length,
    cabinet: cards.filter(c => inList(c, 'cabinet')).length,
  }), [cards, inList]);
  const shown = useMemo(() => cards.filter(c => inList(c, sellers)), [cards, inList, sellers]);
  const tabs = (
    <div role="group" aria-label="Which suppliers" className="flex flex-wrap items-center gap-1">
      {([['tea', 'Tea'], ['teaware', 'Teaware'], ['cabinet', 'Cabinet']] as const)
        .filter(([id]) => id !== 'cabinet' || counts.cabinet > 0 || sellers === 'cabinet')
        .map(([id, label]) => <button key={id} type="button" aria-pressed={sellers === id} onClick={() => choose(id)} className={sellers === id ? 'pill-active' : 'pill'}>
          {label}<span className="ml-0.5 text-ui-9 opacity-70">{counts[id]}</span>
        </button>)}
    </div>
  );
  return { shown, tabs };
}
