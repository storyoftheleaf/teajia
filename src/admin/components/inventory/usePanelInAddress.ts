import { useCallback, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useLiveSearchParams } from '../../../hooks/useStepParam';
import type { Product } from '../../types';
import { withParam } from './helpers';
import { isCurateRow } from './sampleRows';

/** Goes with a link that opens a record from inside Stock: closing it steps back to where it was opened. */
export const OPENED_HERE = { state: { panelOpenedHere: true } } as const;

/**
 * Stock's open record, kept in the address (?panel=) so the browser's back
 * closes it and forward reopens it (Adrian, 2026-11-25: back did nothing in the
 * admin; CLAUDE.md, "Back and forward").
 *
 * Opening is a new history entry; stepping to the next or previous record
 * replaces it; closing a record opened here steps back off that entry rather
 * than stacking a second copy of the list. The snapshot covers a record the
 * list has not caught up with yet, such as one just created. Linked panels
 * resolve against the current store's product list.
 */
export function usePanelInAddress(products: Product[]) {
  const [searchParams, setSearchParams] = useLiveSearchParams();
  const { state: navigationState } = useLocation();
  const navigate = useNavigate();
  const panelParam = searchParams.get('panel') || '';
  const [selected, setSelected] = useState<Product | null>(null);
  // A Curate-only sample is not in the store's products; its id alone reopens
  // it after forward or a reload (the side bar loads the record itself).
  const sampleStub = useMemo(() => isCurateRow(panelParam) ? ({ id: panelParam } as Product) : null, [panelParam]);
  const panelProduct = panelParam
    ? products.find(product => product.id === panelParam) ?? (selected?.id === panelParam ? selected : sampleStub)
    : null;
  const panelOpenedHere = Boolean((navigationState as { panelOpenedHere?: boolean } | null)?.panelOpenedHere);
  const setPanelProduct = useCallback((product: Product | null) => {
    setSelected(product);
    if (!product && !panelParam) return;
    if (!product && panelOpenedHere) { navigate(-1); return; }
    const baseState = navigationState && typeof navigationState === 'object' ? navigationState as Record<string, unknown> : {};
    if (product && !panelParam) {
      setSearchParams(previous => withParam(previous, 'panel', product.id), { state: { ...baseState, panelOpenedHere: true } });
      return;
    }
    if (product?.id === panelParam) return;
    setSearchParams(previous => withParam(withParam(previous, 'part', null), 'panel', product?.id ?? null), { replace: true, state: navigationState }); // history: refine (next / previous record)
  }, [panelParam, panelOpenedHere, navigationState, navigate, setSearchParams]);
  return { panelProduct, setPanelProduct, setSelectedPanelProduct: setSelected };
}
