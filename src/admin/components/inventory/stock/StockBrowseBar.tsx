import '../../../../styles/manage-rooms.css';
import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { Button } from '../../../../components/shared/Button';
import { ListControls } from '../../../../components/shared/ListControls';

type Choice = { value: string; label: string };
export type StockBrowseProps = {
  tea: boolean;
  type: string;
  types: readonly string[];
  onType: (value: string) => void;
  supplier: string;
  suppliers: readonly string[];
  onSupplier: (value: string) => void;
  view: string;
  views: readonly (Choice & { filter: string })[];
  onView: (value: string) => void;
  tasting: string;
  onTasting: (value: string) => void;
  /** One plain line about the tab that is open, such as who sees the Tea chest. */
  about?: string;
  /** How many teas need a decision, beside the word "Needs you". */
  needsCount?: number | null;
  /** Puts every choice back to All. Shown only while at least one choice narrows the list. */
  onClearAll?: () => void;
  /** What else narrows the list, in plain words, such as "Missing: Price" in Samples. */
  also?: readonly string[];
};
type Props = StockBrowseProps & {
  children?: ReactNode;
  /** The Private · Shop · Published switch is on screen, so the menu leaves those views out. */
  placeSwitch?: boolean;
  /** The phone's one line of controls (Adrian, 2026-11-29): which teas, the
   *  children (the grouping), then search and view options as icons. */
  phone?: { search: { value: string; onChange: (value: string) => void; label: string; extra?: ReactNode }; onView: () => void; leading?: ReactNode };
  /** Type, supplier and tasting only, for the phone's View options sheet. */
  sheet?: boolean;
  /** In the sheet: Sheet or Cards, on the phone. */
  layout?: { cards: boolean; onChoose: (layout: 'cards' | 'table') => void };
  /** The Samples tab's steps, which take the Show menu's place on a laptop. */
  steps?: ReactNode;
};

const TASTING_LABELS: Record<string, string> = {
  Untasted: 'To taste', Tasted: 'Tasted', HasProductTasting: 'Has profile', NeedsProductTasting: 'Needs profile',
};

/** The laptop's Show words under the tabs (Adrian, 2026-12-23: "I really don't
 *  like drop-downs"): only views that narrow the tab you are on. The phone keeps
 *  its full list. */
const SHOW_WORDS: readonly (readonly [string, string])[] = [
  ['All', 'All'], ['Needs', 'Needs you'], ['Drafts', 'Drafts'], ['ToTaste', 'Not tasted'], ['LowStock', 'Running low'],
  ['NeedsWriting', 'Needs writing'], ['NoCost', 'No cost'], ['NoPrice', 'No price'], ['NoPhoto', 'No photo'],
  ['Unverified', 'To count'], ['MissingLocation', 'No place'], ['Archived', 'Archived'],
];

/** Only built-in views duplicate the path buttons. Saved views can also carry columns, grouping and order. */
const PLACE_VIEWS = new Set(['Working', 'ForSale', 'Personal']);

/** The choices that are hiding teas right now, in plain words, e.g. "Stock: Samples". */
export function activeStockChoices(props: Pick<Props, 'tea' | 'type' | 'supplier' | 'view' | 'views' | 'tasting' | 'placeSwitch' | 'also'>): string[] {
  const active: string[] = [];
  const view = props.views.find(choice => choice.value === props.view);
  // Samples (with the tabs on screen), On the way and Needs you are lists of their own, not choices hiding teas.
  if (view && view.filter !== 'All' && !(props.placeSwitch && view.filter === 'Samples') && view.filter !== 'Way' && view.filter !== 'Needs') active.push(`Stock: ${view.label}`);
  if (props.tea && props.type) active.push(`Type: ${props.type}`);
  if (props.supplier) active.push(`Supplier: ${props.supplier}`);
  if (props.tea && props.tasting) active.push(`Tasting: ${TASTING_LABELS[props.tasting] ?? props.tasting}`);
  return [...active, ...(props.also ?? [])];
}

const viewSection = (filter: string) => ['All', 'Working', 'ForSale', 'Samples', 'Way', 'Personal'].includes(filter) ? 'Collection'
  : ['ToTaste', 'Untasted', 'Tasted', 'HasProductTasting', 'NeedsProductTasting'].includes(filter) ? 'Tasting'
  : ['Archived', 'SoldOut'].includes(filter) ? 'Archive' : 'Work to do';

/** The phone keeps type, supplier and tasting in its View options sheet. On a
 *  laptop (Adrian, 2026-12-22) the side bar already chooses the supplier, so
 *  the row is one small Show menu, whose list holds the tasting views too; in
 *  Samples the row is the sample's steps. */
export function StockBrowseBar(props: Props) {
  const sections = ['Collection', 'Tasting', 'Work to do', 'Archive'];
  const active = props.onClearAll ? activeStockChoices(props) : [];
  const about = props.about && <p className="stock-about" data-testid="stock-about">{props.about}</p>;
  const note = active.length > 0 && <p className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-tea-border px-3 py-2 text-ui-12 text-tea-text-sec" data-testid="stock-active-filters">
    <span>Showing only {active.join(' · ')}</span>
    <button type="button" className="tap-target text-tea-gold underline underline-offset-4" onClick={props.onClearAll}>Clear all</button>
  </p>;
  const typeChoice = props.tea && <label><span>Type</span><select aria-label="Tea type" title={props.type || 'All types'} value={props.type} onChange={event => props.onType(event.target.value)}><option value="">All</option>{props.types.map(type => <option key={type} value={type}>{type}</option>)}</select></label>;
  const supplierChoice = <label><span>Supplier</span><select aria-label="Supplier" title={props.supplier || 'All suppliers'} value={props.supplier} onChange={event => props.onSupplier(event.target.value)}><option value="">All</option>{props.suppliers.map(name => <option key={name} value={name}>{name}</option>)}</select></label>;
  const viewOptions = sections.map(section => <optgroup key={section} label={section}>{props.views.filter(view => viewSection(view.filter) === section && !(props.placeSwitch && view.value.startsWith('default-') && PLACE_VIEWS.has(view.filter))).map(view => <option key={view.value} value={view.value}>{view.filter === 'All' ? 'All' : view.filter === 'Needs' && props.needsCount ? `${view.label} ${props.needsCount}` : view.label}</option>)}</optgroup>);
  const tastingChoice = props.tea && <label><span>Tasting</span><select aria-label="Tasting status" value={props.tasting} onChange={event => props.onTasting(event.target.value)}><option value="">Any</option><option value="Untasted">To taste</option><option value="Tasted">Tasted</option><option value="HasProductTasting">Has profile</option><option value="NeedsProductTasting">Needs profile</option></select></label>;
  if (props.sheet) return <><div className="stock-browse-bar stock-browse-sheet">{typeChoice}{supplierChoice}{tastingChoice}</div>
    {props.layout && <fieldset><legend className="text-ui-11 text-tea-text-dim">Layout</legend><div className="stock-view-segments">{(['table', 'cards'] as const).map(value => <Button key={value} variant="plain" type="button" aria-pressed={props.layout!.cards === (value === 'cards')} onClick={() => props.layout!.onChoose(value)}>{value === 'cards' ? 'Cards' : 'Sheet'}</Button>)}</div></fieldset>}</>;
  if (props.phone) {
    const current = props.views.find(view => view.value === props.view);
    const name = !current || current.filter === 'All' ? 'All' : current.label;
    // The view name reads as one word with a small arrow; the native menu sits
    // over it, so the tap opens the phone's own picker. The count left this
    // line (2026-11-29): the rail beside the list says how many.
    return <><ListControls testId="inventory-purpose-row" className="max-sm:-mx-1" leading={props.phone.leading} search={props.phone.search}
      onView={props.phone.onView} viewChanged={active.length > 0} viewLabel="View options">
      <label className="tap-target relative inline-flex min-w-0 items-center sm:gap-1 sm:pr-1 font-display text-ui-14 sm:text-ui-17 font-medium leading-none text-tea-text">
        <span className="truncate">{name}</span>
        <ChevronDown size={14} className="shrink-0 text-tea-text-sec" aria-hidden="true" />
        <select aria-label="Show teas" value={props.view} onChange={event => props.onView(event.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0">{viewOptions}</select>
      </label>
      {props.children}
    </ListControls>{about}{note}</>;
  }
  const current = props.views.find(view => view.value === props.view)?.filter ?? 'All';
  const saved = props.views.filter(view => !view.value.startsWith('default-') && !view.value.startsWith('stock-'));
  const word = (key: string, label: string, view: Choice & { filter: string }, on: boolean) => <Button key={key} variant="plain" type="button" className="stock-drafts-chip" aria-pressed={on}
    onClick={() => props.onView(on && view.filter !== 'All' ? props.views[0].value : view.value)}>{label}{view.filter === 'Needs' && props.needsCount ? <span>{props.needsCount}</span> : null}</Button>;
  const builtIn = SHOW_WORDS.flatMap(([filter, label]) => {
    const view = props.views.find(choice => choice.filter === filter);
    return view ? [word(filter, label, view, current === filter && !saved.some(choice => choice.value === props.view))] : [];
  });
  // Views Adrian saved himself keep their own word after the built-in ones.
  const words = [...builtIn, ...saved.map(view => word(view.value, view.label, view, props.view === view.value))];
  return <><div className="stock-browse-bar stock-browse-show" data-testid="inventory-purpose-row" data-inventory-header-row>
    {props.steps ?? <div role="group" aria-label="Show teas" className="stock-show-words">{words}</div>}
    {about}
    {props.children}
  </div>{note}</>;
}
