import '../../../../styles/manage-rooms.css';
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, type SetURLSearchParams } from 'react-router-dom';
import { INVENTORY_FOLD_ALL_OPEN, INVENTORY_FOLD_PARAM, readInventoryFold, withInventoryFold } from '../helpers';

import { glideTeas, measureTeas } from './stockGlide';
import { effectivePurpose, type InventoryStage } from '../domain';
import type { Product } from '../../../types';

export function useStockLayout() {
  const [layout, setLayout] = useState<'cards' | 'table'>(() => localStorage.getItem('teajia-stock-layout') === 'cards' ? 'cards' : 'table');
  const before = useRef<ReturnType<typeof measureTeas>>(null);
  useLayoutEffect(() => { const from = before.current; before.current = null; if (from) glideTeas(from); }, [layout]);
  const chooseLayout = (next: 'cards' | 'table') => {
    if (next !== layout) before.current = measureTeas();
    localStorage.setItem('teajia-stock-layout', next);
    setLayout(next);
  };
  return [layout, chooseLayout] as const;
}

/** The one next step a working tea has, or null when it has none worth a button. */
export function stockNextStepLabel(product: Product, stage: InventoryStage): 'Review listing' | 'Develop tea' | 'Develop piece' | null {
  if (effectivePurpose(product) !== 'working') return null;
  if (stage === 'published' || stage === 'ready_private') return 'Review listing';
  if (stage === 'needs_preparation') return product.type === 'Teaware' ? 'Develop piece' : 'Develop tea';
  return null;
}

/** Runs a tea's next step: the focused shop review, the linked Curate work, or the record. */
export function useStockNextStep(onOpen: (product: Product) => void, onListingReview: (id: string) => void) {
  const navigate = useNavigate();
  return useCallback((product: Product, stage: InventoryStage) => {
    if (effectivePurpose(product) !== 'working') { onOpen(product); return; }
    if (stage === 'published' || stage === 'ready_private') {
      onOpen(product);
      onListingReview(product.id);
      return;
    }
    if (stage === 'needs_preparation') {
      navigate(product.sourceCompassEntryId
        ? `/admin/compass?tab=sourcing&entry=${encodeURIComponent(product.sourceCompassEntryId)}`
        : `/admin/compass?tab=sourcing&developProduct=${encodeURIComponent(product.id)}&developName=${encodeURIComponent(product.givenName || product.productName)}&developType=${encodeURIComponent(product.type)}`);
      return;
    }
    onOpen(product);
  }, [navigate, onOpen, onListingReview]);
}

/**
 * Group folding remains encoded in the inventory address for reload and browser
 * history. A laptop's Stock grouped by supplier opens with every supplier folded
 * to its one line (Adrian, 2026-12-18: "too large of a scroll to find what
 * you're looking for"; all 253 teas open was about 24 screens). A supplier opens
 * from its heading or the rail, and a search shows its teas open. Once anything
 * is folded or opened by hand the address holds it ("-" for all open), so reload
 * and back keep that shape.
 */
export function useStockGroupFolds(searchParams: URLSearchParams, setSearchParams: SetURLSearchParams, defaults: {
  foldsByDefault: boolean; searching: boolean; groups: ReadonlyArray<{ key: string }> | null | undefined;
}) {
  const { foldsByDefault, searching, groups } = defaults;
  const foldUnset = !searchParams.has(INVENTORY_FOLD_PARAM);
  const collapsedGroups = useMemo(
    () => foldsByDefault && foldUnset && !searching && groups ? new Set(groups.map(group => group.key)) : readInventoryFold(searchParams),
    [foldsByDefault, foldUnset, searching, groups, searchParams],
  );
  const setFolds = useCallback((next: ReadonlySet<string>) => setSearchParams(params => {
    const folded = new Set([...next].filter(key => key !== INVENTORY_FOLD_ALL_OPEN));
    const written = withInventoryFold(params, folded);
    if (folded.size === 0 && foldsByDefault) written.set(INVENTORY_FOLD_PARAM, INVENTORY_FOLD_ALL_OPEN);
    return written;
  }, { replace: true }), [foldsByDefault, setSearchParams]); // history: refine
  const toggleCollapsedGroup = useCallback((groupKey: string) => {
    const next = new Set(collapsedGroups);
    if (next.has(groupKey)) next.delete(groupKey); else next.add(groupKey);
    setFolds(next);
  }, [collapsedGroups, setFolds]);
  return [collapsedGroups, toggleCollapsedGroup, setFolds] as const;
}
