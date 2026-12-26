import { useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, Check, Download, Pencil, Plus, Save, Search, SlidersHorizontal, X } from 'lucide-react';
import { Button } from '../../../components/shared/Button';
import type { SourcesLayout } from '../sourcesLayout';
import { ManagePageLink } from '../../../components/ManagePageLink';

// People > Suppliers' one bar, the same shape as Customers' (2026-12-25): the
// words, then list or faces, search, View, Edit and New. What sat in menus
// opens as words under the bar, never behind three dots. The phone's cards have no
// columns, groups or typing in place, so it is not offered them.

export interface SupplierColumn<K extends string> { key: K; label: string; alwaysVisible?: boolean }

const Line = ({ name, className = '', children }: { name: string; className?: string; children: ReactNode }) => (
  <div role="group" aria-label={name} className={`flex flex-wrap items-center gap-1 ${className}`}>
    <span className="w-20 shrink-0 text-ui-12 text-tea-text-sec">{name}</span>
    {children}
  </div>
);

const Word = ({ on, onClick, disabled, children }: { on: boolean; onClick: () => void; disabled?: boolean; children: ReactNode }) => (
  <button type="button" aria-pressed={on} disabled={disabled} onClick={onClick} className={on ? 'pill-active' : 'pill'}>{children}</button>
);

export function SuppliersBar<K extends string>({ sellers, unreachable, onlyUnreachable, onOnlyUnreachable, layout, onLayout, search, onSearch, editing, onEditing, onNew, onExport,
  views, activeViewId, onView, onSaveView, onDeleteView, groups, groupBy, onGroupBy, columns, shownColumns, onColumn, sort, onSort }: {
  /** Tea, Teaware and Cabinet, each with how many. */
  sellers: ReactNode;
  unreachable: number;
  onlyUnreachable: boolean;
  onOnlyUnreachable: (on: boolean) => void;
  layout: SourcesLayout;
  onLayout: (next: SourcesLayout) => void;
  search: string;
  onSearch: (next: string) => void;
  editing: boolean;
  onEditing: (on: boolean) => void;
  onNew: () => void;
  onExport: () => void;
  views: ReadonlyArray<{ id: string; name: string }>;
  activeViewId: string;
  onView: (id: string) => void;
  onSaveView: (name: string) => void;
  onDeleteView: (id: string) => void;
  groups: ReadonlyArray<{ value: string; label: string }>;
  groupBy: string | null;
  onGroupBy: (value: string | null) => void;
  columns: ReadonlyArray<SupplierColumn<K>>;
  shownColumns: readonly string[];
  onColumn: (key: K) => void;
  sort?: { key: K; direction: 'asc' | 'desc' };
  onSort: (key: K) => void;
}) {
  const [open, setOpen] = useState(false);
  const [naming, setNaming] = useState<string | null>(null);
  const save = () => { if (naming?.trim()) { onSaveView(naming.trim()); setNaming(null); } };

  return (
    <div className={`sticky top-0 z-sticky flex-shrink-0 border-b border-tea-border transition-colors ${editing ? 'bg-tea-surface/95' : 'bg-tea-bg/90 backdrop-blur-md'}`}>
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 md:px-6 lg:px-10">
        <div className="flex min-w-0 flex-wrap items-center gap-1">
          {sellers}
          {(unreachable > 0 || onlyUnreachable) && <>
            <span className="h-4 w-px shrink-0 bg-tea-border" />
            <Word on={onlyUnreachable} onClick={() => onOnlyUnreachable(!onlyUnreachable)}>No way to reach<span className="ml-0.5 text-ui-9 opacity-70">{unreachable}</span></Word>
          </>}
        </div>
        <div className="ml-auto flex w-full flex-wrap items-center gap-1 sm:w-auto">
          <div role="group" aria-label="Show vendors as" className="inline-flex shrink-0 items-center gap-1">
            {(['list', 'faces'] as const).map(option => (
              <Button key={option} type="button" variant="chip" onClick={() => onLayout(option)} aria-pressed={layout === option} data-testid={`sources-layout-${option}`}>
                {option === 'list' ? 'List' : 'Faces'}
              </Button>
            ))}
          </div>
          <div className="relative min-w-0 flex-1 sm:w-44 sm:flex-none">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-tea-text-sec" size={14} aria-hidden />
            <input
              type="text"
              placeholder="Search..."
              aria-label="Search suppliers"
              value={search}
              onChange={event => onSearch(event.target.value)}
              className="w-full rounded-none border-b border-tea-border bg-transparent py-1.5 pl-8 pr-3 font-serif text-base text-tea-text outline-none transition-colors placeholder-tea-text-sec/50 focus:border-tea-text-sec focus-visible:ring-2 focus-visible:ring-tea-gold/50 focus-visible:ring-offset-1 focus-visible:ring-offset-tea-bg md:text-xs"
            />
          </div>
          <Button type="button" variant="chip" aria-expanded={open} aria-label="View" title="View" onClick={() => { setOpen(now => !now); setNaming(null); }}><SlidersHorizontal size={14} aria-hidden /></Button>
          <Button type="button" variant="chip" className="max-md:!hidden" aria-pressed={editing} aria-label={editing ? 'Done editing' : 'Edit the list'} title={editing ? 'Done editing' : 'Edit the list'} onClick={() => onEditing(!editing)}>{editing ? <Check size={13} aria-hidden /> : <Pencil size={13} aria-hidden />}</Button>
          <button type="button" onClick={onNew} aria-label="New supplier" className="btn-primary"><Plus size={13} aria-hidden /><span className="hidden sm:inline">New</span></button>
        </div>
      </div>
      {open && (
        <div data-testid="suppliers-view" className="mx-auto w-full max-w-7xl space-y-1 px-4 pb-3 md:px-6 lg:px-10">
          <Line name="Views">
            {views.map(view => <span key={view.id} className="inline-flex items-center">
              <Word on={activeViewId === view.id} onClick={() => onView(view.id)}>{view.name}</Word>
              {!view.id.startsWith('default-') && <button type="button" aria-label={`Remove ${view.name}`} onClick={() => onDeleteView(view.id)} className="tap-target p-1 text-tea-text-sec hover:text-tea-text"><X size={12} aria-hidden /></button>}
            </span>)}
            {naming === null
              ? <button type="button" onClick={() => setNaming('')} className="pill"><Save size={12} aria-hidden /> Save view</button>
              : <form className="flex items-center gap-1" onSubmit={event => { event.preventDefault(); save(); }}>
                <input autoFocus aria-label="Name of the view" placeholder="Name of the view" value={naming} onChange={event => setNaming(event.target.value)}
                  onKeyDown={event => { if (event.key === 'Escape') setNaming(null); }}
                  className="w-40 border-b border-tea-border bg-transparent px-1 py-1.5 text-base text-tea-text outline-none focus:border-tea-text-sec md:text-ui-13" />
                <button type="submit" disabled={!naming.trim()} className="pill">Save</button>
              </form>}
          </Line>
          <Line name="Group by" className="max-md:!hidden">
            {groups.map(group => <Word key={group.value} on={(groupBy ?? '') === group.value} onClick={() => onGroupBy(group.value || null)}>{group.label}</Word>)}
          </Line>
          <Line name="Sort" className="md:hidden">
            {columns.map(column => <Word key={column.key} on={sort?.key === column.key} onClick={() => onSort(column.key)}>
              {column.label}{sort?.key === column.key && (sort.direction === 'asc' ? <ArrowUp size={12} aria-label="up" /> : <ArrowDown size={12} aria-label="down" />)}
            </Word>)}
          </Line>
          <Line name="Columns" className="max-md:!hidden">
            {columns.map(column => <Word key={column.key} on={shownColumns.includes(column.key)} disabled={column.alwaysVisible} onClick={() => onColumn(column.key)}>{column.label}</Word>)}
          </Line>
          <Line name="Other shops">
            <ManagePageLink id="network" />
            <ManagePageLink id="catalog" />
          </Line>
          <Line name="Export">
            <button type="button" onClick={onExport} className="pill"><Download size={12} aria-hidden /> CSV</button>
          </Line>
        </div>
      )}
    </div>
  );
}
