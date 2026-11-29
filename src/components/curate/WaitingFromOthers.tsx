import { Children, createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, hasToken, type CurateSuggestionGroup, type CurateTodo } from '../../lib/api';
import { DRIVE_KEY } from './DriveLine';
import { useStepParam } from '../../hooks/useStepParam';
import { TeaCard, TeaCardMeta, TeaCardTitle } from '../tea/TeaCard';
import { Button } from '../shared/Button';
import { LoadFailed } from '../shared/LoadFailed';
import { AGENT_KEYS, AgentFindsSheet, errorText } from './AgentInbox';
import { listName } from './curateV2Model';
import { GROUP_SHORT, OTHER_GROUP_TITLES, type OtherGroupId, type WaitingGroupId } from '../../../shared/needsYou/kinds';
import { useCurateRedesign, waitingDraft, waitingIsBoard, waitingIsCards } from './curateRedesign';
import { CardImage } from '../shared/CardImage';
import { VendorFace } from '../vendors/VendorFace';
import type { SupplierReach } from '../../../shared/needsYou/suppliersToReach';

// The parts of Waiting that are not a tea's next step: what an agent found,
// the to-dos, and suppliers with no way to reach them (Adrian, 2026-11-28,
// yes to the plan's questions 1, 2 and 11). They were only in Curate
// version 2; here they sit beside the tea groups, in the one list.

/** Groups folded to their headings (the "what is next" draft): the one that
 *  is open, the first one drawn, and what a tap on a heading does. */
export interface WaitingFold { open: string | null; first: string | null; onToggle: (id: string) => void }
const WaitingFoldContext = createContext<WaitingFold | null>(null);
export const WaitingFoldProvider = WaitingFoldContext.Provider;
/** True inside the first group while nothing is opened: it shows its first row only. */
const WaitingPeekContext = createContext(false);

/** One group of Waiting: its heading and its rows. Every group is drawn by
 *  this, a tea's next step or not. Inside a fold the heading is a button. */
export function WaitingGroupSection({ id, title, tone, rowsClassName, children, sectionRef }: {
  id: string;
  title: string;
  /** Optional: the tea groups alternate two tints. */
  tone?: number;
  /** Optional: one more class on the rows' box. */
  rowsClassName?: string;
  children: ReactNode;
  sectionRef?: Ref<HTMLElement>;
}) {
  const fold = useContext(WaitingFoldContext);
  const peek = !!fold && fold.open === null && fold.first === id;
  const open = !fold || fold.open === id;
  const name = <span className="library-supplier-name">{title}</span>;
  return (
    <section ref={sectionRef} aria-label={title} className="library-supplier-group" data-tone={tone} data-waiting-group={id} data-open={fold ? open || peek : undefined} data-testid={`library-waiting-${id}`}>
      <div className="library-supplier-header">
        {fold
          ? <button type="button" className="library-supplier-heading library-waiting-fold" aria-expanded={open} onClick={() => fold.onToggle(id)}>
              {name}{open ? <ChevronDown size={16} aria-hidden /> : <ChevronRight size={16} aria-hidden />}
            </button>
          : <span className="library-supplier-heading">{name}</span>}
      </div>
      {(open || peek) && <div className={['library-supplier-content', rowsClassName].filter(Boolean).join(' ')}>
        <WaitingPeekContext.Provider value={peek}>{children}</WaitingPeekContext.Provider>
      </div>}
    </section>
  );
}

function WaitingSection({ id, children, sectionRef }: { id: OtherGroupId; children: ReactNode; sectionRef?: Ref<HTMLElement> }) {
  return <WaitingGroupSection id={id} title={OTHER_GROUP_TITLES[id]} sectionRef={sectionRef}>{children}</WaitingGroupSection>;
}

/** `&group=<id>` in the address (Today and agents link there) brings that
 *  group to the top once it is drawn. The Library is drawn twice, so it
 *  scrolls the copy on screen. */
export function WaitingScrollToGroup() {
  const [params] = useSearchParams();
  const group = params.get('group');
  const scrolled = useRef<string | null>(null);
  useEffect(() => {
    if (!group || scrolled.current === group) return;
    if (scrollToWaitingGroup(group)) scrolled.current = group;
  });
  return null;
}

/** Brings one group to the top. The Library is drawn twice, so it scrolls the copy on screen. */
function scrollToWaitingGroup(group: string): boolean {
  const target = Array.from(document.querySelectorAll<HTMLElement>('[data-waiting-group]'))
    .find(element => element.dataset.waitingGroup === group && element.getClientRects().length > 0);
  target?.scrollIntoView({ block: 'start' });
  return !!target;
}

/** The board's jump row: each group that has something, by a word or two; a
 *  tap brings that group to the top. No numbers (nothing is counted at you). */
export function WaitingJump({ groups }: { groups: ReadonlyArray<WaitingGroupId | OtherGroupId | { id: string; word: string }> }) {
  if (groups.length < 3) return null;
  return (
    <nav aria-label="Jump to a group" className="library-waiting-jump flex flex-wrap gap-x-3 px-1" data-testid="library-waiting-jump">
      {groups.map(group => {
        const id = typeof group === 'string' ? group : group.id;
        return <Button key={id} variant="plain" type="button" className="tap-target text-ui-12 text-tea-text-sec" onClick={() => scrollToWaitingGroup(id)}>{typeof group === 'string' ? GROUP_SHORT[group] : group.word}</Button>;
      })}
    </nav>
  );
}

const FOLD_AFTER = 4;

/** The picture a row that is not a tea leads with, where Waiting is the
 *  Library guided: a supplier's face, or a tea's photo. Nothing elsewhere. */
export function WaitingFace({ supplier, photo, code, tea, teaType }: {
  /** A supplier's name: their face, or their code or initials on gold. */
  supplier?: string | null;
  photo?: string;
  code?: string | null;
  /** A tea: its photo, or its type's stand-in. */
  tea?: boolean;
  teaType?: string | null;
}) {
  const cards = waitingIsCards(useCurateRedesign());
  if (!cards || (!supplier && !tea)) return null;
  return <span className="library-waiting-face" aria-hidden="true">
    {tea ? <CardImage src={photo} alt="" teaType={teaType ?? undefined} className="rounded" /> : <VendorFace name={supplier!} photo={photo} size={40} label={code ?? undefined} />}
  </span>;
}

/** What Waiting knows about a supplier's face and a tea's photo, for its rows that are not teas. */
export interface WaitingFaces {
  supplier?: (id: string) => { photo?: string; code?: string | null } | undefined;
  tea?: (entryId: string) => { photo?: string; type?: string | null } | undefined;
}

/** A group's rows. On the board and the checklist drafts a long group shows
 *  its first four (`first`) and one "Show all" line; anywhere else, and once
 *  opened, every row. */
export function WaitingRows({ children, first = FOLD_AFTER }: { children: ReactNode; first?: number }) {
  const redesign = useCurateRedesign();
  const draft = waitingDraft(redesign);
  const peek = useContext(WaitingPeekContext);
  const [all, setAll] = useState(false); // history: in-page
  const rows = Children.toArray(children);
  // What is next: the first row alone; its heading opens the rest.
  if (peek) return <>{rows.slice(0, 1)}</>;
  // A group opened from its heading shows every row. Never a fold that hides
  // one row: the line would take the room the row does.
  const folds = waitingIsBoard(redesign) || draft === 1 || draft === 3 || draft === 4;
  if (!folds || all || rows.length <= first + 1) return <>{children}</>;
  return (
    <>
      {rows.slice(0, first)}
      <Button variant="plain" type="button" className="library-waiting-more tap-target w-full text-left text-ui-13 text-tea-text-sec" onClick={() => setAll(true)}>Show all</Button>
    </>
  );
}

/** What an agent left could not be read. Said once, above the tea groups,
 *  which still show. */
export function WaitingAgentFailed({ onRetry }: { onRetry: () => void }) {
  return <LoadFailed className="px-1 py-2" sentence="What your agent left could not be read, so finds and to-dos may be missing." onRetry={onRetry} />;
}

/** Each find an agent left, one row a find; Pick opens it (?find=). */
export function WaitingFinds({ groups }: { groups: readonly CurateSuggestionGroup[] }) {
  const [findId, setFindId] = useStepParam('find', '');
  const open = groups.find(group => group.batch_id === findId) ?? null;
  // The Library is drawn twice (phone and desktop, one hidden), so only the
  // copy on screen opens the sheet.
  const sectionRef = useRef<HTMLElement>(null);
  const [onScreen, setOnScreen] = useState(false);
  useLayoutEffect(() => { setOnScreen(!!sectionRef.current && sectionRef.current.getClientRects().length > 0); }, [findId, groups.length]);
  if (groups.length === 0) return null;
  return (
    <WaitingSection id="found" sectionRef={sectionRef}>
      <WaitingRows>{groups.map(group => (
        <TeaCard key={group.batch_id} testId="library-waiting-find-row"
          title={<><WaitingFace supplier={group.vendor} /><TeaCardTitle>{group.found_by || 'Your agent'}</TeaCardTitle></>}
          meta={<TeaCardMeta primary={[group.vendor, group.teas.map(tea => listName(tea.name)).slice(0, 3).join(', ')].filter(Boolean).join(' · ')} />}
          actions={<Button variant="secondary" size="sm" type="button" className="tap-target" onClick={() => setFindId(group.batch_id)}>Pick</Button>} />
      ))}</WaitingRows>
      <AgentFindsSheet group={onScreen ? open : null} onClose={() => setFindId(null)} />
    </WaitingSection>
  );
}

/** Open to-dos, yours and your agent's. Done keeps the row where it is with
 *  Undo, so a mistaken tap is one more tap away from right. */
export function WaitingTodos({ todos, onOpenTea, faces }: { todos: readonly CurateTodo[]; onOpenTea?: (entryId: string) => void; faces?: WaitingFaces }) {
  const queryClient = useQueryClient();
  const [ticked, setTicked] = useState<Map<string, CurateTodo>>(new Map());
  const [text, setText] = useState('');
  const [adding, setAdding] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: AGENT_KEYS.todos });
  const done = useMutation({
    mutationFn: (todo: CurateTodo) => api.compass.todoDone(todo.id),
    onMutate: (todo) => setTicked(prev => new Map(prev).set(todo.id, todo)),
    onError: (_e, todo) => setTicked(prev => { const next = new Map(prev); next.delete(todo.id); return next; }),
    onSettled: refresh,
  });
  const undo = useMutation({
    mutationFn: (todo: CurateTodo) => api.compass.todoUndo(todo.id),
    onSuccess: (_r, todo) => setTicked(prev => { const next = new Map(prev); next.delete(todo.id); return next; }),
    onSettled: refresh,
  });
  const add = useMutation({
    mutationFn: (value: string) => api.compass.addTodo({ text: value }),
    onSuccess: () => { setText(''); setAdding(false); void refresh(); },
  });
  const rows = [...todos.filter(todo => !ticked.has(todo.id)), ...ticked.values()]
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const failure = done.error ?? undo.error ?? add.error;

  const addLine = adding ? (
    <form className="flex flex-wrap items-center gap-2 py-2" onSubmit={(event) => { event.preventDefault(); const value = text.trim(); if (value) add.mutate(value); }}>
      <input autoFocus value={text} onChange={(event) => setText(event.target.value)} onBlur={() => { if (!text.trim()) setAdding(false); }}
        placeholder="Ask Wang about the 2018…" aria-label="Add a to-do" enterKeyHint="done"
        className="min-h-tap min-w-0 flex-1 border-0 border-b border-tea-border bg-transparent text-ui-14 text-tea-text outline-none focus:border-tea-gold placeholder:text-tea-text-dim" />
      <Button variant="secondary" size="sm" type="submit" className="tap-target" disabled={add.isPending}>Add</Button>
    </form>
  ) : (
    <button type="button" onClick={() => setAdding(true)} className="tap-target min-h-tap text-left text-ui-13 text-tea-text-sec" data-testid="library-waiting-add-todo">+ A to-do</button>
  );

  // With nothing to do, only the way to add one shows, without a heading.
  if (rows.length === 0) return <div className="px-1">{addLine}{failure ? <p className="text-ui-12 text-tea-error">{errorText(failure)}</p> : null}</div>;
  return (
    <WaitingSection id="todo">
      <WaitingRows>{rows.map(todo => {
        const isDone = ticked.has(todo.id);
        const subject = listName(todo.tea_name ?? '') || todo.vendor_name || '';
        const title = subject || todo.text;
        const tea = todo.compass_entry_id ? faces?.tea?.(todo.compass_entry_id) : undefined;
        const face = tea ? <WaitingFace tea photo={tea.photo} teaType={tea.type} />
          : todo.vendor_name ? <WaitingFace supplier={todo.vendor_name} {...(todo.vendor_id ? faces?.supplier?.(todo.vendor_id) : undefined)} /> : null;
        return (
          <TeaCard key={todo.id} testId="library-waiting-todo-row" className={isDone ? 'opacity-70' : undefined}
            title={<>{face}<TeaCardTitle className={isDone ? 'line-through' : ''}>
              {todo.compass_entry_id && onOpenTea
                ? <button type="button" className="text-left" onClick={() => onOpenTea(todo.compass_entry_id!)}>{title}</button>
                : title}
            </TeaCardTitle></>}
            meta={(subject || todo.from_agent) ? <TeaCardMeta primary={subject ? todo.text : `from ${todo.from_agent}`} /> : undefined}
            actions={isDone
              ? <Button variant="secondary" size="sm" type="button" className="tap-target" onClick={() => undo.mutate(todo)} disabled={undo.isPending}>Undo</Button>
              : <Button variant="secondary" size="sm" type="button" className="tap-target" aria-label={`Done: ${todo.text}`} onClick={() => done.mutate(todo)}>Done</Button>} />
        );
      })}</WaitingRows>
      {addLine}
      {failure ? <p className="text-ui-12 text-tea-error">{errorText(failure)}</p> : null}
    </WaitingSection>
  );
}

/** Suppliers with a live Library tea and no WeChat, WhatsApp or phone. */
export function WaitingSuppliers({ suppliers, faces }: { suppliers: readonly SupplierReach[]; faces?: WaitingFaces }) {
  if (suppliers.length === 0) return null;
  return (
    <WaitingSection id="reach">
      <WaitingRows>{suppliers.map(supplier => (
        <TeaCard key={supplier.id} testId="library-waiting-supplier-row"
          title={<><WaitingFace supplier={supplier.name} {...faces?.supplier?.(supplier.id)} /><TeaCardTitle>{supplier.name}</TeaCardTitle></>}
          meta={<TeaCardMeta primary="No WeChat, WhatsApp or phone yet" />}
          actions={<Link to={`/admin/vendors/${encodeURIComponent(supplier.id)}`} className="tap-target min-h-tap inline-flex items-center text-ui-12 text-tea-text">Add a way to reach them</Link>} />
      ))}</WaitingRows>
    </WaitingSection>
  );
}

/** Whether the shop's Google Drive link is broken. Waiting shows only that;
 *  the line itself lives in Settings (question 8). */
export function useDriveBroken(): boolean {
  const status = useQuery({ queryKey: DRIVE_KEY, queryFn: () => api.compass.driveStatus(), enabled: hasToken(), staleTime: 60_000 });
  return !!status.data?.connected && !!status.data.needs_reconnect;
}

/** One row, only when the Drive link is broken. */
export function WaitingDrive({ broken }: { broken: boolean }) {
  if (!broken) return null;
  return (
    <WaitingSection id="drive">
      <TeaCard testId="library-waiting-drive-row"
        title={<TeaCardTitle>Curate photos are not being copied</TeaCardTitle>}
        meta={<TeaCardMeta primary="Google no longer lets Teajia save to the shop's Drive" />}
        actions={<Link to="/admin/account-settings#drive" className="tap-target min-h-tap inline-flex items-center text-ui-12 text-tea-text">Reconnect in Settings</Link>} />
    </WaitingSection>
  );
}

/** A tea another shop shared, not yet taken or turned down. */
export interface WaitingShare { id: string; from: string; name: string; detail: string; /** Optional: the tea's type and photo, for its picture. */ type?: string | null; photo?: string }

/** Teas another shop shared with you (they were the Library tab's number). */
export function WaitingShares({ shares, acting, onTake, onDecline }: {
  shares: readonly WaitingShare[];
  acting: string | null;
  onTake: (id: string) => void;
  onDecline: (id: string) => void;
}) {
  if (shares.length === 0) return null;
  return (
    <WaitingSection id="shared">
      <WaitingRows>{shares.map(share => (
        <TeaCard key={share.id} testId="library-waiting-share-row"
          title={<><WaitingFace tea photo={share.photo} teaType={share.type} /><TeaCardTitle>{share.name}</TeaCardTitle></>}
          meta={<TeaCardMeta primary={[`From ${share.from}`, share.detail].filter(Boolean).join(' · ')} />}
          actions={<span className="flex flex-wrap items-center gap-2">
            <Button variant="quiet" size="sm" type="button" className="tap-target" disabled={acting === share.id} onClick={() => onDecline(share.id)}>Not now</Button>
            <Button variant="secondary" size="sm" type="button" className="tap-target" disabled={acting === share.id} onClick={() => onTake(share.id)}>Take it</Button>
          </span>} />
      ))}</WaitingRows>
    </WaitingSection>
  );
}

/** An import still in review, with how many teas wait to be confirmed. */
export interface WaitingImport { id: string; title: string; toConfirm: number }

export function WaitingImports({ imports, onContinue }: { imports: readonly WaitingImport[]; onContinue: (id: string, trigger: HTMLButtonElement) => void }) {
  if (imports.length === 0) return null;
  return (
    <WaitingSection id="imports">
      <WaitingRows>{imports.map(item => (
        <TeaCard key={item.id} testId="library-waiting-import-row"
          title={<TeaCardTitle>{item.title}</TeaCardTitle>}
          meta={<TeaCardMeta primary={item.toConfirm === 1 ? 'One tea to confirm' : `${item.toConfirm} teas to confirm`} />}
          actions={<Button variant="secondary" size="sm" type="button" className="tap-target" onClick={event => onContinue(item.id, event.currentTarget)}>Continue</Button>} />
      ))}</WaitingRows>
    </WaitingSection>
  );
}
