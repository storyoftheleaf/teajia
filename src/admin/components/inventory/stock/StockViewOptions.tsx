import '../../../../styles/manage-rooms.css';
import type { ReactNode } from "react";
import { BottomSheet, SheetRow } from '../../../../components/shared/BottomSheet';
import { TYPOGRAPHY_CLASSES as T } from '../../../../designTokens';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The phone has no side bar, so its grouping stays here (the laptop's is the side bar's icons). */
  group?: { value: string; options: readonly { value: string; label: string }[]; onChange: (value: string) => void };
  sortValue: string;
  sortDirection: 'asc' | 'desc';
  sortOptions: readonly (readonly [string, string])[];
  onSortChange: (value: string) => void;
  onSortDirectionChange: (value: 'asc' | 'desc') => void;
  priceMode: 'retail' | 'cost';
  onPriceModeChange: (value: 'retail' | 'cost') => void;
  columns?: readonly { key: string; label: string; checked: boolean; disabled?: boolean }[];
  onColumnChange: (key: string) => void;
  /** The phone's type, supplier and tasting, and in Samples the words that narrow them. */
  filters?: ReactNode;
  previewCurrency: { value: string; options: readonly string[]; onChange: (value: string) => void };
  /** Optional: one row that starts Count mode over the teas in view (the phone). */
  onCount?: () => void;
  /** The laptop's view choices, folded here off the top row (Adrian, 2026-12-19). */
  fold?: { folded: boolean; onToggle: () => void };
  onEdit?: () => void;
  /** The few tools that stay with Stock (Export, Incoming), at the foot. */
  tools?: ReactNode;
};

/** One choice among several, as words to tap rather than a drop-down (Adrian, 2026-12-23). */
export function Words({ label, value, options, onChange }: { label: string; value: string; options: readonly (readonly [string, string])[]; onChange: (value: string) => void }) {
  return <fieldset><legend className={T.label}>{label}</legend><div className="stock-show-words">
    {options.map(([key, name]) => <button key={key} type="button" className="stock-drafts-chip" aria-pressed={value === key} onClick={() => onChange(key)}>{name}</button>)}
  </div></fieldset>;
}

export function StockViewOptions(props: Props) {
  return <BottomSheet open={props.open} onOpenChange={props.onOpenChange} title="View options" description="Arrange the list. Your tea details stay the same.">
    <div className="stock-view-options">
      {(props.fold || props.onEdit) && <div className="stock-view-segments" data-testid="stock-view-top">
        {props.fold && <button type="button" data-testid="stock-fold-all" onClick={props.fold.onToggle}>{props.fold.folded ? 'Expand all' : 'Collapse all'}</button>}
        {props.onEdit && <button type="button" data-testid="inventory-edit" onClick={props.onEdit}>Edit the table</button>}
      </div>}
      {props.onCount && <div className="border-t border-tea-border"><SheetRow label="Count" value="the teas in view" onSelect={props.onCount} /></div>}
      {props.filters}
      {props.group && <Words label="Group by" value={props.group.value} options={props.group.options.map(option => [option.value, option.label] as const)} onChange={props.group.onChange} />}
      <Words label="Order by" value={props.sortValue} options={props.sortOptions} onChange={props.onSortChange} />
      <fieldset><legend className={T.label}>Direction</legend><div className="stock-view-segments">{(['asc', 'desc'] as const).map(value => <button key={value} type="button" aria-pressed={props.sortDirection === value} onClick={() => props.onSortDirectionChange(value)}>{value === 'asc' ? 'Ascending ↑' : 'Descending ↓'}</button>)}</div></fieldset>
      <fieldset><legend className={T.label}>Prices · USD</legend><div className="stock-view-segments">{(['retail', 'cost'] as const).map(value => <button key={value} type="button" aria-pressed={props.priceMode === value} onClick={() => props.onPriceModeChange(value)}>{value === 'retail' ? 'Retail' : 'Cost'}</button>)}</div></fieldset>
      {props.columns && <details className="stock-view-details"><summary>Table columns</summary><div className="grid grid-cols-2 gap-x-3 pt-2">{props.columns.map(column => <label key={column.key} className="flex min-h-tap items-center gap-2 text-ui-14"><input type="checkbox" className="accent-tea-gold" checked={column.checked} disabled={column.disabled} onChange={() => props.onColumnChange(column.key)} />{column.label}</label>)}</div></details>}
      <Words label="Shop preview currency" value={props.previewCurrency.value} options={props.previewCurrency.options.map(value => [value, value] as const)} onChange={props.previewCurrency.onChange} />
      {props.tools && <fieldset><legend className={T.label}>Tools</legend><div className="stock-show-words">{props.tools}</div></fieldset>}
    </div>
  </BottomSheet>;
}
