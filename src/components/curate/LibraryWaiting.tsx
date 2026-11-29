import { useRef, type ReactNode } from 'react';
import type { Product } from '../../admin/types';
import type { TeaCompassEntry } from '../TeaCompass/types';
import { GROUP_ORDER, GROUP_TITLES, type OtherGroupId, type WaitingGroupId } from '../../../shared/needsYou/kinds';
import type { SupplierReach } from '../../../shared/needsYou/suppliersToReach';
import type { WaitingGroup } from './libraryWaiting';
import { StockOnlyWaitingRow } from './StockOnlyWaitingRow';
import { WaitingRow, type WaitingRowContext, type WaitingRowHandlers } from './WaitingRow';
import { WaitingAgentFailed, WaitingDrive, WaitingFinds, WaitingImports, WaitingJump, WaitingRows, WaitingScrollToGroup, WaitingShares, WaitingSuppliers, WaitingTodos, type WaitingImport, type WaitingShare } from './WaitingFromOthers';
import type { useAgentLists } from './AgentInbox';
import { useArrivalStep } from './ArrivalReview';
import { useCurateRedesign, waitingIsBoard } from './curateRedesign';

/** The Library's Waiting tab: one list of groups, each row one line with one
 *  action (the Curate and Waiting plan, slice 9). */
/** Shares and imports, which the Curate page reads and acts on. */
export interface WaitingIntake {
  shares: readonly WaitingShare[];
  actingShare: string | null;
  onTakeShare: (id: string) => void;
  onDeclineShare: (id: string) => void;
  imports: readonly WaitingImport[];
  onContinueImport: (id: string, trigger: HTMLButtonElement) => void;
}

/** One more group of teas, drawn with the same rows, placed after one of the path's groups. */
export interface WaitingExtraGroup {
  id: string;
  title: string;
  after: WaitingGroupId;
  entries: readonly TeaCompassEntry[];
  /** The row's one fact. */
  fact: (entry: TeaCompassEntry) => string;
  /** The row's one action. */
  action: (entry: TeaCompassEntry) => ReactNode;
}

export function LibraryWaiting({ groups, entries, matches, searching, agentLists, reach, driveBroken, waitingOthers, sortEntries, contextFor, handlers, onOpenTodoTea, intake, extraGroup }: {
  groups: readonly WaitingGroup[];
  /** Every Library card, so a row that has moved on can still be drawn. */
  entries: readonly TeaCompassEntry[];
  /** The cards a search or view still shows. */
  matches: ReadonlySet<string>;
  /** A tea search, or the transferred view: what someone left is hidden. */
  searching: boolean;
  agentLists: ReturnType<typeof useAgentLists>;
  reach: readonly SupplierReach[];
  driveBroken: boolean;
  waitingOthers: number;
  sortEntries: (list: TeaCompassEntry[]) => TeaCompassEntry[];
  contextFor: (entry: TeaCompassEntry) => WaitingRowContext;
  handlers: WaitingRowHandlers;
  onOpenTodoTea: (id: string) => void;
  intake?: WaitingIntake;
  /** Optional: one more group (the preview's Running low). */
  extraGroup?: WaitingExtraGroup;
}) {
  // A tea stays in the group it was in when it was tapped until Waiting is
  // left, so it does not jump away under the thumb.
  const pins = useRef(new Map<string, WaitingGroupId>());
  const arrival = useArrivalStep();
  const rowHandlers: WaitingRowHandlers = { ...handlers, onReview: entryId => arrival.open({ kind: 'tea', entryId }) };
  const now = new Map<string, WaitingGroupId>();
  for (const group of groups) for (const entry of group.entries) now.set(entry.id, group.id);
  const pin = (entry: TeaCompassEntry) => { const group = now.get(entry.id); if (group && !pins.current.has(entry.id)) pins.current.set(entry.id, group); };
  const byId = new Map(entries.map(entry => [entry.id, entry]));
  const shownIn = (id: WaitingGroupId): TeaCompassEntry[] => {
    const list: TeaCompassEntry[] = [];
    for (const [entryId, groupId] of now) if (groupId === id && !pins.current.has(entryId)) list.push(byId.get(entryId)!);
    for (const [entryId, groupId] of pins.current) if (groupId === id && byId.has(entryId)) list.push(byId.get(entryId)!);
    return list.filter(entry => entry && matches.has(entry.id));
  };

  const teaGroup = (group: WaitingGroup, index: number) => {
    const list = sortEntries(shownIn(group.id));
    // Stock teas with no Library card have nothing for a search to match.
    const stockOnly = searching ? [] : group.stockOnly;
    if (list.length + stockOnly.length === 0) return null;
    return (
      <section key={group.id} aria-label={group.title} className="library-supplier-group" data-tone={index % 2} data-waiting-group={group.id} data-testid={`library-waiting-${group.id}`}>
        <div className="library-supplier-header">
          <span className="library-supplier-heading"><span className="library-supplier-name">{group.title}</span></span>
        </div>
        <div className="library-supplier-content library-waiting-rows">
          <WaitingRows>
            {list.map(entry => <div key={entry.id} onClickCapture={() => pin(entry)}>
              <WaitingRow entry={entry} shown={group.id} now={now.get(entry.id) ?? null} context={contextFor(entry)} handlers={rowHandlers} />
            </div>)}
            {stockOnly.map((product: Product) => <StockOnlyWaitingRow key={product.id} product={product} />)}
          </WaitingRows>
        </div>
      </section>
    );
  };
  // A group emptied by a tap stays drawn while its pinned rows are there.
  const pinnedGroups = new Set(pins.current.values());
  const ordered = GROUP_ORDER.map(id => groups.find(group => group.id === id)
    ?? (pinnedGroups.has(id) ? { id, title: GROUP_TITLES[id], entries: [], stockOnly: [] } : null))
    .filter((group): group is WaitingGroup => !!group);
  const extraList = extraGroup ? sortEntries(extraGroup.entries.filter(entry => matches.has(entry.id))) : [];
  const teaCount = ordered.reduce((sum, group) => sum + shownIn(group.id).length + (searching ? 0 : group.stockOnly.length), 0) + extraList.length;
  const extraSection = (index: number) => extraGroup && extraList.length > 0 && (
    <section key={`extra-${extraGroup.id}`} aria-label={extraGroup.title} className="library-supplier-group" data-tone={index % 2} data-waiting-group={extraGroup.id} data-testid={`library-waiting-${extraGroup.id}`}>
      <div className="library-supplier-header">
        <span className="library-supplier-heading"><span className="library-supplier-name">{extraGroup.title}</span></span>
      </div>
      <div className="library-supplier-content library-waiting-rows">
        <WaitingRows>
          {extraList.map(entry => <WaitingRow key={entry.id} entry={entry} shown={extraGroup.after} now={extraGroup.after} context={contextFor(entry)}
            handlers={rowHandlers} fact={extraGroup.fact(entry)} action={extraGroup.action(entry)} />)}
        </WaitingRows>
      </div>
    </section>
  );
  const later = ordered.filter(group => group.id !== 'arrival');
  const extraAt = extraGroup ? (() => {
    const at = later.findIndex(group => GROUP_ORDER.indexOf(group.id) > GROUP_ORDER.indexOf(extraGroup.after));
    return at < 0 ? later.length : at;
  })() : -1;
  const others = !searching;
  // The board's jump row: the groups that hold something, in the order they are drawn.
  const board = waitingIsBoard(useCurateRedesign());
  const drawn = (id: WaitingGroupId) => ordered.some(group => group.id === id && shownIn(id).length + (searching ? 0 : group.stockOnly.length) > 0);
  const other = (id: OtherGroupId, has: boolean) => others && has ? [id] : [];
  const pathWords = later.filter(group => drawn(group.id)).map(group => group.id as WaitingGroupId | { id: string; word: string });
  if (extraGroup && extraList.length > 0) {
    const at = pathWords.findIndex(group => typeof group === 'string' && GROUP_ORDER.indexOf(group) > GROUP_ORDER.indexOf(extraGroup.after));
    pathWords.splice(at < 0 ? pathWords.length : at, 0, { id: extraGroup.id, word: extraGroup.title });
  }
  const jump = board ? [
    ...(drawn('arrival') ? ['arrival' as const] : []),
    ...other('found', agentLists.groups.length > 0), ...other('shared', !!intake?.shares.length), ...other('imports', !!intake?.imports.length),
    ...other('todo', !agentLists.todosLoading && agentLists.todos.length > 0),
    ...pathWords,
    ...other('reach', reach.length > 0), ...other('drive', driveBroken),
  ] : [];
  return (
    <div className="library-supplier-groups library-waiting" data-testid="library-waiting">
      <WaitingScrollToGroup />
      <WaitingJump groups={jump} />
      {teaCount === 0 && (searching || waitingOthers === 0) && !agentLists.failed && !agentLists.todosLoading
        && <p className="py-8 text-center text-ui-12 text-tea-text-sec">Nothing is waiting on you.</p>}
      {agentLists.failed && <WaitingAgentFailed onRetry={agentLists.retry} />}
      {ordered.filter(group => group.id === 'arrival').map(teaGroup)}
      {others && <WaitingFinds groups={agentLists.groups} />}
      {others && intake && <WaitingShares shares={intake.shares} acting={intake.actingShare} onTake={intake.onTakeShare} onDecline={intake.onDeclineShare} />}
      {others && intake && <WaitingImports imports={intake.imports} onContinue={intake.onContinueImport} />}
      {others && !agentLists.todosLoading && <WaitingTodos todos={agentLists.todos} onOpenTea={onOpenTodoTea} />}
      {later.flatMap((group, index) => index === extraAt ? [extraSection(index + 1), teaGroup(group, index + 2)] : [teaGroup(group, index + (extraAt >= 0 && index > extraAt ? 2 : 1))])}
      {extraAt === later.length && extraSection(later.length + 1)}
      {others && <WaitingSuppliers suppliers={reach} />}
      {others && <WaitingDrive broken={driveBroken} />}
    </div>
  );
}

