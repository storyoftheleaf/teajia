import '../../../../styles/manage-rooms.css';
import { Fragment, useCallback, useMemo, useState } from 'react';
import { useNavigate, type SetURLSearchParams } from 'react-router-dom';
import { INVENTORY_FOLD_PARAM, readInventoryFold, withInventoryFold } from '../helpers';

/** The address word for "every group open", where folded is the default. */
const ALL_OPEN = '-';
import { StockTeaCard } from './StockTeaCard';
import { deriveInventoryStage, effectivePurpose, preparationHeadingText, preparationHeadings, type IncomingInventorySummary, type InventoryStage } from '../domain';
import type { InventoryCategory, InventoryProductGroup } from '../types';
import type { Product } from '../../../types';
import { fmtNum } from '../../../../utils/formatNumber';

const headingCache = new WeakMap<InventoryProductGroup, ReturnType<typeof preparationHeadings>>();
function needHeadingsFor(group: InventoryProductGroup) {
  let headings = headingCache.get(group);
  if (!headings) { headings = preparationHeadings(group.items); headingCache.set(group, headings); }
  return headings;
}

export function useStockLayout() {
  const [layout, setLayout] = useState<'cards' | 'table'>(() => localStorage.getItem('teajia-stock-layout') === 'cards' ? 'cards' : 'table');
  const chooseLayout = (next: 'cards' | 'table') => {
    localStorage.setItem('teajia-stock-layout', next);
    setLayout(next);
  };
  return [layout, chooseLayout] as const;
}

/** The one next step a working tea has, or null when it has none worth a button. */
export function stockNextStepLabel(product: Product, stage: InventoryStage): 'Review listing' | 'Develop tea' | null {
  if (effectivePurpose(product) !== 'working') return null;
  if (stage === 'published' || stage === 'ready_private') return 'Review listing';
  if (stage === 'needs_preparation') return 'Develop tea';
  return null;
}

/** Runs a tea's next step: the focused shop review, the linked Curate work, or the record. */
export function useStockNextStep(onOpen: (product: Product) => void, onListingReview: (id: string) => void) {
  const navigate = useNavigate();
  return useCallback((product: Product, stage: InventoryStage) => {
    if (effectivePurpose(product) !== 'working') { onOpen(product); return; }
    if (stage === 'published' || stage === 'ready_private') {
      onListingReview(product.id);
      onOpen(product);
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

/** Keeps the card groups and their next-action routing together, inside the existing scroll container. */
export function StockCardSections({ groups, category, incomingByProductId, onOpen, onListingReview }: {
  groups: InventoryProductGroup[];
  category: InventoryCategory;
  incomingByProductId: Record<string, IncomingInventorySummary>;
  onOpen: (product: Product) => void;
  onListingReview: (id: string) => void;
}) {
  const openAction = useStockNextStep(onOpen, onListingReview);
  return (
    <div className="stock-card-sections" data-testid="stock-card-sections">
      {groups.filter(group => group.items.length > 0).map(group => (
        <section key={group.key} data-stock-group={group.label} data-testid={group.lifecycle ? `inventory-stage-${group.key}` : undefined} aria-label={`${group.label}, ${group.items.length} ${category === 'tea' ? 'teas' : 'items'}`}>
          <div className="stock-card-section-heading">
            <h2>{group.label}</h2>
            <span>{group.items.length} {category === 'tea' ? group.items.length === 1 ? 'tea' : 'teas' : 'items'} · {fmtNum(group.totalStock, 0)} {category === 'tea' ? 'g' : 'units'}</span>
          </div>
          <div className="stock-card-grid">
            {group.items.map(product => {
              const needHeading = group.lifecycle && group.key === 'needs_preparation' && category === 'tea' ? needHeadingsFor(group).get(product.id) : undefined;
              return <Fragment key={product.id}>{needHeading && <h3 className="col-span-full pt-2 text-ui-12 text-tea-text-sec" data-preparation-need={needHeading.need}>{preparationHeadingText(needHeading)}</h3>}<StockTeaCard product={product}
              stage={group.lifecycle ? group.key as InventoryStage : deriveInventoryStage(product, incomingByProductId[product.id])}
              incoming={incomingByProductId[product.id]} onOpen={onOpen} onAction={openAction} /></Fragment>;
            })}
          </div>
        </section>
      ))}
    </div>
  );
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
    const folded = new Set([...next].filter(key => key !== ALL_OPEN));
    const written = withInventoryFold(params, folded);
    if (folded.size === 0 && foldsByDefault) written.set(INVENTORY_FOLD_PARAM, ALL_OPEN);
    return written;
  }, { replace: true }), [foldsByDefault, setSearchParams]); // history: refine
  const toggleCollapsedGroup = useCallback((groupKey: string) => {
    const next = new Set(collapsedGroups);
    if (next.has(groupKey)) next.delete(groupKey); else next.add(groupKey);
    setFolds(next);
  }, [collapsedGroups, setFolds]);
  return [collapsedGroups, toggleCollapsedGroup, setFolds] as const;
}
