import { useRef, type ReactNode } from 'react';
import type { Product } from '../../admin/types';
import type { TeaCompassEntry } from '../TeaCompass/types';
import { GROUP_ORDER, GROUP_TITLES, type OtherGroupId, type WaitingGroupId } from '../../../shared/needsYou/kinds';
import type { SupplierReach } from '../../../shared/needsYou/suppliersToReach';
import type { WaitingGroup } from './libraryWaiting';
import { StockOnlyWaitingRow } from './StockOnlyWaitingRow';
import { WaitingRow, waitingGuide, type WaitingRowContext, type WaitingRowHandlers } from './WaitingRow';
import type { TeaCardGuideStep } from '../tea/TeaCard';
import { WaitingAgentFailed, WaitingDrive, WaitingFinds, WaitingFoldProvider, WaitingGroupSection, WaitingImports, WaitingJump, WaitingRows, WaitingScrollToGroup, WaitingShares, WaitingSuppliers, WaitingTodos, type WaitingFaces, type WaitingImport, type WaitingShare } from './WaitingFromOthers';
import type { useAgentLists } from './AgentInbox';
import { useArrivalStep } from './ArrivalReview';
import { plainFigures, useCurateRedesign, waitingDraft, waitingIsBoard, waitingIsCards } from './curateRedesign';
import { useStepParam } from '../../hooks/useStepParam';
import { Button } from '../shared/Button';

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
  /** Optional: the same action as a word, for the tea's Library card. */
  act?: (entry: TeaCompassEntry) => { word: string; run: () => void } | null;
}

/** Long groups of cards show this many, then "Show all". */
const CARDS_FIRST = 3;

/** Draft 3: the two places Waiting is opened from. The words are placeholders; the names are Adrian's. */
type WaitingPlace = 'table' | 'desk';
const PLACES: ReadonlyArray<{ id: WaitingPlace; word: string }> = [{ id: 'table', word: 'At the table' }, { id: 'desk', word: 'At the desk' }];
const TABLE_GROUPS: ReadonlySet<string> = new Set<WaitingGroupId>(['taste', 'decide']);

export function LibraryWaiting({ groups, entries, matches, searching, agentLists, reach, driveBroken, waitingOthers, sortEntries, contextFor, handlers, onOpenTodoTea, intake, extraGroup, renderCard, supplierFace }: {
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
  /** Optional: the tea's own Library card wearing this guide line. Where
   *  Waiting is the Library guided, every tea is drawn with it. */
  renderCard?: (entry: TeaCompassEntry, guide: TeaCardGuideStep) => ReactNode;
  /** Optional: a supplier's face, for the rows that are not teas. */
  supplierFace?: WaitingFaces['supplier'];
}) {
  const redesign = useCurateRedesign();
  const cards = waitingIsCards(redesign) && renderCard ? renderCard : null;
  // A tea stays in the group it was in when it was tapped until Waiting is
  // left, so it does not jump away under the thumb.
  const pins = useRef(new Map<string, WaitingGroupId>());
  const arrival = useArrivalStep();
  const rowHandlers: WaitingRowHandlers = { ...handlers, onReview: entryId => arrival.open({ kind: 'tea', entryId }) };
  const now = new Map<string, WaitingGroupId>();
  for (const group of groups) for (const entry of group.entries) now.set(entry.id, group.id);
  const pin = (entry: TeaCompassEntry) => { const group = now.get(entry.id); if (group && !pins.current.has(entry.id)) pins.current.set(entry.id, group); };
  const byId = new Map(entries.map(entry => [entry.id, entry]));
  const faces: WaitingFaces = { supplier: supplierFace, tea: id => { const entry = byId.get(id); return entry && { photo: (entry.photos ?? []).find(Boolean), type: entry.type }; } };
  const rowsClass = cards ? 'library-waiting-rows library-waiting-cards' : 'library-waiting-rows';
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
      <WaitingGroupSection key={group.id} id={group.id} title={group.title} tone={index % 2} rowsClassName={rowsClass}>
        <WaitingRows first={cards ? CARDS_FIRST : undefined}>
          {list.map(entry => <div key={entry.id} onClickCapture={() => pin(entry)}>
            {cards
              ? cards(entry, waitingGuide({ entry, shown: group.id, now: now.get(entry.id) ?? null, context: contextFor(entry), handlers: rowHandlers, sentence: plainFigures(redesign) }))
              : <WaitingRow entry={entry} shown={group.id} now={now.get(entry.id) ?? null} context={contextFor(entry)} handlers={rowHandlers} />}
          </div>)}
          {stockOnly.map((product: Product) => <StockOnlyWaitingRow key={product.id} product={product} />)}
        </WaitingRows>
      </WaitingGroupSection>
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
    <WaitingGroupSection key={`extra-${extraGroup.id}`} id={extraGroup.id} title={extraGroup.title} tone={index % 2} rowsClassName={rowsClass}>
      <WaitingRows first={cards ? CARDS_FIRST : undefined}>
        {extraList.map(entry => {
          const act = extraGroup.act?.(entry);
          return cards ? <div key={entry.id}>{cards(entry, { fact: [contextFor(entry).supplier, extraGroup.fact(entry)].filter(Boolean).join(' · '), word: act?.word, onAct: act?.run })}</div>
          : <WaitingRow key={entry.id} entry={entry} shown={extraGroup.after} now={extraGroup.after} context={contextFor(entry)}
          handlers={rowHandlers} fact={extraGroup.fact(entry)} action={extraGroup.action(entry)} />;
        })}
      </WaitingRows>
    </WaitingGroupSection>
  );
  const later = ordered.filter(group => group.id !== 'arrival');
  const extraAt = extraGroup ? (() => {
    const at = later.findIndex(group => GROUP_ORDER.indexOf(group.id) > GROUP_ORDER.indexOf(extraGroup.after));
    return at < 0 ? later.length : at;
  })() : -1;
  const others = !searching;
  // The groups that hold something, in the order they are drawn.
  const board = waitingIsBoard(redesign);
  const draft = waitingDraft(redesign);
  const drawn = (id: WaitingGroupId) => ordered.some(group => group.id === id && shownIn(id).length + (searching ? 0 : group.stockOnly.length) > 0);
  const other = (id: OtherGroupId, has: boolean) => others && has ? [id] : [];
  const pathWords = later.filter(group => drawn(group.id)).map(group => group.id as WaitingGroupId | { id: string; word: string });
  if (extraGroup && extraList.length > 0) {
    const at = pathWords.findIndex(group => typeof group === 'string' && GROUP_ORDER.indexOf(group) > GROUP_ORDER.indexOf(extraGroup.after));
    pathWords.splice(at < 0 ? pathWords.length : at, 0, { id: extraGroup.id, word: extraGroup.title });
  }
  const order = [
    ...(drawn('arrival') ? ['arrival' as const] : []),
    ...other('found', agentLists.groups.length > 0), ...other('shared', !!intake?.shares.length), ...other('imports', !!intake?.imports.length),
    ...other('todo', !agentLists.todosLoading && agentLists.todos.length > 0),
    ...pathWords,
    ...other('reach', reach.length > 0), ...other('drive', driveBroken),
  ];
  const ids = order.map(group => typeof group === 'string' ? group : group.id);
  // Draft 2, what is next: every group folded to its heading but the one
  // opened (`&open=`, or the group a link named); with none, the first peeks.
  const [openParam, setOpenParam] = useStepParam('open');
  const [linked] = useStepParam('group');
  const opened = openParam || linked;
  const fold = draft === 2 ? {
    open: opened && ids.includes(opened) ? opened : null,
    first: opened ? null : ids[0] ?? null,
    // history: refine (which group of the same list is unfolded)
    onToggle: (id: string) => setOpenParam(opened === id ? 'none' : id, { refine: true }),
  } : null;
  // Draft 3, by where you are: the table holds the teas to taste and answer,
  // the desk the rest. One word is lit; with one side empty there is no choice.
  const [placeParam, setPlaceParam] = useStepParam('place');
  const atTable = (id: string) => TABLE_GROUPS.has(id);
  const places = draft === 3 && ids.some(atTable) && ids.some(id => !atTable(id));
  const place: WaitingPlace | null = !places ? null : placeParam === 'desk' ? 'desk' : 'table';
  const here = (id: string) => !place || atTable(id) === (place === 'table');
  const desk = others && place !== 'table';
  const body = (
    <>
      {ordered.filter(group => group.id === 'arrival' && here(group.id)).map(teaGroup)}
      {desk && <WaitingFinds groups={agentLists.groups} />}
      {desk && intake && <WaitingShares shares={intake.shares} acting={intake.actingShare} onTake={intake.onTakeShare} onDecline={intake.onDeclineShare} />}
      {desk && intake && <WaitingImports imports={intake.imports} onContinue={intake.onContinueImport} />}
      {desk && !agentLists.todosLoading && <WaitingTodos todos={agentLists.todos} onOpenTea={onOpenTodoTea} faces={faces} />}
      {later.flatMap((group, index) => {
        const tea = here(group.id) ? teaGroup(group, index + (extraAt >= 0 && index >= extraAt ? 2 : 1)) : null;
        return index === extraAt && extraGroup && here(extraGroup.id) ? [extraSection(index + 1), tea] : [tea];
      })}
      {extraAt === later.length && extraGroup && here(extraGroup.id) && extraSection(later.length + 1)}
      {desk && <WaitingSuppliers suppliers={reach} faces={faces} />}
      {desk && <WaitingDrive broken={driveBroken} />}
    </>
  );
  return (
    <div className="library-supplier-groups library-waiting" data-testid="library-waiting">
      <WaitingScrollToGroup />
      <WaitingJump groups={board ? order : []} />
      {place && <div role="group" aria-label="Where you are" className="library-waiting-places flex flex-wrap gap-x-3 px-1" data-testid="library-waiting-places">
        {PLACES.map(item => <Button key={item.id} variant="plain" type="button" className="tap-target text-ui-14 text-tea-text-sec" aria-pressed={item.id === place}
          // history: refine (which half of the same list is shown)
          onClick={() => setPlaceParam(item.id === 'table' ? null : item.id, { refine: true })}>{item.word}</Button>)}
      </div>}
      {teaCount === 0 && (searching || waitingOthers === 0) && !agentLists.failed && !agentLists.todosLoading
        && <p className="py-8 text-center text-ui-12 text-tea-text-sec">Nothing is waiting on you.</p>}
      {agentLists.failed && <WaitingAgentFailed onRetry={agentLists.retry} />}
      {fold ? <WaitingFoldProvider value={fold}>{body}</WaitingFoldProvider> : body}
    </div>
  );
}
