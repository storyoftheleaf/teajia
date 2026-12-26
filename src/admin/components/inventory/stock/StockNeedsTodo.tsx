import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { AgentFindsSheet, errorText, useAgentLists } from '../../../../components/curate/AgentInbox';
import { CurateRedesignProvider, NEW_CURATE } from '../../../../components/curate/curateRedesign';
import { listName } from '../../../../components/curate/curateV2Model';
import { useIncomingShares } from '../../../../components/curate/useIncomingShares';
import { useSavedImports } from '../../../../components/curate/useSavedImports';
import { useTodoList } from '../../../../components/curate/useTodoList';
import { useDriveBroken, WaitingAgentFailed } from '../../../../components/curate/WaitingFromOthers';
import { Button } from '../../../../components/shared/Button';
import { ConfirmDialog } from '../../../../components/shared/ConfirmDialog';
import { SupplierLine } from '../../../../components/shared/SupplierLine';
import { useStepParam } from '../../../../hooks/useStepParam';
import { useAppStore } from '../../../../lib/store';
import { OTHER_GROUP_TITLES } from '../../../../../shared/needsYou/kinds';
import { useTeaCompassStore } from '../../../../lib/teaCompassStore';
import { refreshSamples } from '../sampleHoldings';
import { useBlankRecords } from '../../../../components/curate/useBlankRecords';

// The last group of "Needs you" (Adrian's picture to-do-today-and-after.png,
// 2026-12-25): what an agent found, lists not finished, teas another shop
// shared, and reminders. Curate's Waiting reads and answers the same ones.

const TITLE = OTHER_GROUP_TITLES.todo;

interface TodoRow { key: string; name: string; facts: Array<string | null | undefined | false>; seller: string; done?: boolean; open?: () => void; actions: ReactNode }

export default function StockNeedsTodo({ folded, onFold, onOpenTea, columns }: {
  folded: boolean;
  onFold: () => void;
  onOpenTea: (entryId: string) => void;
  /** The table's columns above it, so the rows line up. Left out on the phone. */
  columns?: { keys: readonly string[]; group: ReactNode };
}) {
  const client = useQueryClient();
  const accountId = useAppStore(state => state.activeAccountId);
  const userId = useAppStore(state => state.activeUserId);
  const lists = useAgentLists();
  const imports = useSavedImports(accountId, userId);
  const shares = useIncomingShares();
  const todo = useTodoList(lists.todos);
  const [findId, setFindId] = useStepParam('find', '');
  const act = (word: string, label: string, onClick: (trigger: HTMLButtonElement) => void, disabled = false) =>
    <Button variant="secondary" type="button" className="way-act btn-words" aria-label={label} disabled={disabled} onClick={event => onClick(event.currentTarget)}>{word}</Button>;

  const driveBroken = useDriveBroken();
  const blank = useBlankRecords();
  const [clearing, setClearing] = useState(false);

  const rows: TodoRow[] = [
    ...(driveBroken ? [{ key: 'drive', name: 'Connect Google Drive again', facts: ['Tea photos are not being copied'], seller: '', actions: <Link to="/admin/account-settings#drive" className="way-act btn-words btn-secondary">Settings</Link> }] : []),
    ...(blank.length ? [{ key: 'blank', name: `${blank.length} records with nothing in them`, facts: ['No name, note, photo or tasting'], seller: '', actions: act('Delete', 'Delete the empty records', () => setClearing(true)) }] : []),
    ...lists.groups.map((find): TodoRow => {
      const teas = find.teas.map(tea => listName(tea.name));
      const name = teas.slice(0, 3).join(', ') + (teas.length > 3 ? ` and ${teas.length - 3} more` : '');
      return { key: `find-${find.batch_id}`, name, facts: [`Found by ${find.found_by || 'your agent'}`], seller: find.vendor ?? '', actions: act('Pick', `Pick from ${name}`, () => setFindId(find.batch_id)) };
    }),
    ...imports.waiting.map((list): TodoRow => ({ key: `list-${list.id}`, name: list.title, facts: [!list.toConfirm ? 'A list you started' : list.toConfirm === 1 ? 'One tea to confirm' : `${list.toConfirm} teas to confirm`], seller: '',
      actions: act('Continue', `Continue ${list.title}`, trigger => imports.continueImport(list.id, trigger)) })),
    ...shares.shares.map((share): TodoRow => ({ key: `share-${share.id}`, name: share.name, facts: [`Shared by ${share.from}`, share.detail], seller: '',
      actions: <>{act('Not now', `Not now, ${share.name}`, () => shares.decline(share.id), shares.acting === share.id)}{act('Take it', `Take ${share.name}`, () => shares.take(share.id, { onSuccess: () => refreshSamples(client) }), shares.acting === share.id)}</> })),
    ...todo.rows.map((item): TodoRow => {
      const done = todo.isDone(item);
      return { key: `todo-${item.id}`, name: item.text, facts: [listName(item.tea_name ?? ''), item.from_agent && `from ${item.from_agent}`], seller: item.vendor_name ?? '', done,
        open: item.compass_entry_id ? () => onOpenTea(item.compass_entry_id!) : undefined,
        actions: done ? act('Undo', `Undo ${item.text}`, () => todo.undo(item), todo.undoing) : act('Done', `Done: ${item.text}`, () => todo.done(item)) };
    }),
  ];
  const words = (row: TodoRow) => <>
    <span className={`block break-words font-display ${columns ? 'text-ui-15' : 'text-ui-16'} leading-snug text-tea-text ${row.done ? 'line-through' : ''}`}>{row.name}</span>
    <span className="flex flex-wrap gap-x-3 text-ui-12 text-tea-text-sec">{[...row.facts, columns ? '' : row.seller].filter((fact): fact is string => !!fact).map(fact => <span key={fact}>{fact}</span>)}</span>
  </>;
  const name = (row: TodoRow) => row.open ? <button type="button" className="min-h-tap w-full min-w-0 text-left" onClick={row.open}>{words(row)}</button> : <div className="min-w-0">{words(row)}</div>;
  const foot = <div className="px-3">{todo.addLine}{shares.error ? <p className="text-ui-12 text-tea-error" role="alert">{errorText(shares.error)}</p> : null}</div>;

  return <CurateRedesignProvider value={NEW_CURATE}>
    {lists.failed && <div className="px-3"><WaitingAgentFailed onRetry={lists.retry} /></div>}
    {rows.length === 0 ? foot : columns ? <div data-stock-group={TITLE} data-collapsed={folded} data-testid="needs-todo">
      <div className="stock-group-head stock-group-menu-head">
        <button type="button" className="stock-group-main-toggle" aria-label={`${folded ? 'Expand' : 'Collapse'} ${TITLE}`} aria-expanded={!folded} onClick={onFold}>
          <span className="stock-group-name">{TITLE}</span><span className="stock-group-summary"><span>{rows.length}</span></span>
        </button>
        <div className="stock-group-actions"><button type="button" className="tap-target" aria-label={`${folded ? 'Expand' : 'Collapse'} group ${TITLE}`} onClick={onFold}>{folded ? <ChevronRight size={16} /> : <ChevronDown size={16} />}</button></div>
      </div>
      {!folded && <><table className="inv-tight w-full table-fixed border-collapse" aria-label={TITLE}>
        <colgroup>{columns.group}</colgroup>
        <tbody>{rows.map(row => <tr key={row.key} data-needs-todo>{columns.keys.map(key => <td key={key} className="px-3 py-1 align-middle text-ui-13 text-tea-text-sec">
          {key === 'productName' ? name(row) : key === 'vendor' ? row.seller : key === 'needsAct' ? <span className="needs-act">{row.actions}</span> : null}
        </td>)}</tr>)}</tbody>
      </table>{foot}</>}
    </div> : <section aria-label={TITLE} data-testid="needs-todo">
      <div className="px-2"><SupplierLine plain name={TITLE} meta={rows.length} expanded={!folded} onToggle={onFold} /></div>
      {!folded && <><ul>{rows.map(row => <li key={row.key} className="needs-phone-row"><div className="min-w-0 flex-1 basis-1/2">{name(row)}</div><span className="needs-act">{row.actions}</span></li>)}</ul>{foot}</>}
    </section>}
    <AgentFindsSheet group={lists.groups.find(find => find.batch_id === findId) ?? null} onClose={() => { setFindId(null); refreshSamples(client); }} />
    {clearing && <ConfirmDialog isOpen title={`Delete ${blank.length} empty records?`} message="Each one has no name, note, photo or tasting." confirmText="Delete" cancelText="Keep"
      onConfirm={() => { setClearing(false); blank.forEach(id => useTeaCompassStore.getState().removeEntry(id)); refreshSamples(client); }} onCancel={() => setClearing(false)} />}
    {/* Over the whole page: the list it opens from scrolls in a box of its own. */}
    {imports.panel && createPortal(imports.panel, document.body)}
  </CurateRedesignProvider>;
}
