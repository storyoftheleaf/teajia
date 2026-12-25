import '../../../styles/your-words.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft } from 'lucide-react';
import { BottomSheet } from '../../../components/shared/BottomSheet';
import { Button } from '../../../components/shared/Button';
import { CapsTabs } from '../../../components/shared/CapsTabs';
import { HighlightText } from '../../../components/shared/HighlightText';
import { ThumbImage } from '../../../components/shared/ThumbImage';
import { NoteUse } from '../../../components/tea/TeaNotes';
import { useInputParam, useStepParam } from '../../../hooks/useStepParam';
import { syncNotes } from '../../../lib/notesSync';
import { useAppStore } from '../../../lib/store';
import { noteDay, showNotesPractical } from '../../../lib/teaNotes';
import { marksOn, type WordMark } from '../../../lib/wordMarks';
import { isSubject, isUnused, type TeaWords, type WordPiece } from '../../../lib/yourWords';
import { yourWordsApi } from '../../../lib/yourWordsApi';
import { useAdminBack } from '../../hooks/useAdminBack';
import { withParam } from '../inventory/helpers';
import { useToast } from '../Toast';
import { AskWords } from './AskWords';

type Show = 'all' | 'unused' | 'highlighted' | 'practical';
const TABS: ReadonlyArray<{ id: Show; label: string; empty: string; has: (piece: WordPiece) => boolean }> = [
  { id: 'all', label: 'Everything', empty: 'Nothing here yet.', has: piece => !piece.practical },
  { id: 'unused', label: 'Not used yet', empty: 'All your words are used.', has: isUnused },
  { id: 'highlighted', label: 'Highlighted', empty: 'Select words anywhere in your notes and they stay highlighted, here too.', has: piece => piece.marks.length > 0 },
  { id: 'practical', label: 'Practical', empty: 'Nothing practical is waiting.', has: piece => piece.practical === true },
];
const HOW = { voice: 'Spoken', typed: 'Typed', tasting: 'Tasting', page: 'Written' } as const;

/** The day of the newest words. A subject is not kept in date order. */
const lastDay = (tea: TeaWords) => {
  const at = tea.pieces.flatMap(piece => piece.at ?? []).reduce((a, b) => Date.parse(b) > Date.parse(a) ? b : a, '');
  return at && noteDay(at);
};

/** Your words: everything you said or wrote about teas, to read, highlight and
 *  ask (Adrian, 2026-12-22 and 23). Opened from Stock's Notes button. */
export function YourWordsView() {
  const accountId = useAppStore(state => state.activeAccountId);
  const userId = useAppStore(state => state.activeUserId);
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const queryKey = useMemo(() => ['your-words', accountId, userId], [accountId, userId]);
  const read = useQuery({ queryKey, enabled: !!accountId && !!userId, queryFn: async () => {
    await syncNotes().catch(() => {}); // a note left a moment ago has to be on the server first
    return yourWordsApi.read();
  } });
  const teas = read.data?.teas;

  const [, setParams] = useSearchParams();
  const [showParam, setShow] = useStepParam('show', 'all');
  const [teaParam, setTea] = useStepParam('tea');
  const [asking, setAsking] = useStepParam('ask');
  const [search, setSearch] = useInputParam('q');
  const tab = TABS.find(item => item.id === showParam) ?? TABS[0];
  const listed = useMemo(() => {
    const words = search.trim().toLowerCase();
    return (teas ?? []).filter(tea => {
      const pieces = tea.pieces.filter(tab.has);
      return pieces.length > 0 && (!words || tea.name.toLowerCase().includes(words) || pieces.some(piece => piece.text.toLowerCase().includes(words)));
    });
  }, [teas, tab, search]);
  // A filter can hide the open tea. Never substitute another tea's notes or
  // point the writing tools at it while the address names the original.
  const tea = teaParam ? teas?.find(item => item.id === teaParam) : listed[0];
  const leave = useAdminBack('/admin/stock');
  const backToList = useAdminBack('/admin/stock/words');

  const change = useCallback((pieceId: string, patch: Partial<WordPiece>) => queryClient.setQueryData<{ teas: TeaWords[] }>(queryKey, held => held && ({
    teas: held.teas.map(item => item.pieces.some(piece => piece.id === pieceId) ? { ...item, pieces: item.pieces.map(piece => piece.id === pieceId ? { ...piece, ...patch } : piece) } : item),
  })), [queryClient, queryKey]);

  // One save after another, so the last selection is the one that stays.
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const highlight = (piece: WordPiece, marks: WordMark[], removed?: WordMark) => {
    change(piece.id, { marks });
    saving.current = saving.current.then(() => yourWordsApi.highlight(piece.id, marks)).catch(() => {
      showToast('That highlight did not save. Try again.', 'error');
      void queryClient.invalidateQueries({ queryKey });
    });
    // Undo puts back only the one taken off, beside whatever has been highlighted since.
    if (removed) showToast('Highlight taken off', 'success', { action: { label: 'Undo', onClick: () => {
      const held = queryClient.getQueryData<{ teas: TeaWords[] }>(queryKey)?.teas.flatMap(item => item.pieces).find(item => item.id === piece.id);
      if (held) highlight(held, marksOn(held.text, [...held.marks, removed]));
    } } });
  };
  // On desktop the first tea can be open without a selection in the address.
  // Keep it in place when changing the last note visible in this filter.
  const keepOpen = () => {
    if (tea && !teaParam) setTea(tea.id, { refine: true }); // history: refine
  };
  const setPractical = async (piece: WordPiece, practical: boolean) => {
    if (!piece.noteId) return;
    keepOpen();
    change(piece.id, { practical });
    try { await yourWordsApi.setPractical(piece.noteId, practical); showNotesPractical([piece.noteId], practical); }
    catch { change(piece.id, { practical: piece.practical }); showToast('That did not save. Try again.', 'error'); }
  };

  const [sought, setSought] = useState<{ tea: string; quote: string } | null>(null);
  const reading = useRef<HTMLDivElement>(null);
  const openLine = (teaId: string, quote: string) => {
    setSought({ tea: teaId, quote });
    // Everything leaves practical notes out, so a line from one opens its own tab.
    const from = teas?.find(item => item.id === teaId)?.pieces.find(piece => piece.text.includes(quote));
    setParams(current => withParam(withParam(withParam(withParam(current, 'tea', teaId), 'show', from?.practical ? 'practical' : null), 'ask', null), 'q', null));
  };
  useEffect(() => { reading.current?.scrollTo({ top: 0 }); }, [tea?.id]);
  useEffect(() => {
    if (!sought || tea?.id !== sought.tea) return;
    const piece = tea.pieces.find(item => item.text.includes(sought.quote));
    if (piece) document.getElementById(`words-${piece.id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    setSought(null);
  }, [sought, tea]);

  const pieces = tea && listed.includes(tea) ? tea.pieces.filter(tab.has) : [];
  const points = [...new Set(pieces.flatMap(piece => piece.point ?? []))];
  const practicalCount = tea?.pieces.filter(piece => piece.practical).length ?? 0;
  const onlyPractical = practicalCount > 0 && practicalCount === tea?.pieces.length;
  const kind = tea && isSubject(tea) ? 'subject' : 'tea';
  const emptyTea = tab.id === 'all' && onlyPractical
    ? (practicalCount === 1 ? '1 note in Practical.' : `${practicalCount} notes in Practical.`)
    : search.trim() ? `No matching entries for this ${kind}.` : {
      all: `No entries for this ${kind}.`,
      highlighted: `No highlights for this ${kind} yet.`,
      unused: `No unused entries for this ${kind}.`,
      practical: `No practical notes for this ${kind}.`,
    }[tab.id];
  const unavailable = read.isError ? 'Your words did not load.' : !teas ? 'Loading your words…' : null;
  const retry = read.isError && <button type="button" className="tap-target" onClick={() => void read.refetch()}>Try again</button>;
  // Reading a tea never sends it to a provider. Only the batch counted beside
  // the button can be sorted, even if more notes arrive before the request.
  const [sortingTea, setSortingTea] = useState<string | null>(null);
  const toSort = !unavailable && tab.id === 'all' && (tea?.productId || tea?.sampleId)
    ? pieces.flatMap(piece => piece.noteId && piece.practical === null ? [piece.noteId] : []).slice(0, 100)
    : [];
  const sortNotes = async () => {
    if (!tea || !accountId || !userId || sortingTea || !toSort.length) return;
    const stillHere = () => {
      const state = useAppStore.getState();
      return state.activeAccountId === accountId && state.activeUserId === userId;
    };
    keepOpen();
    setSortingTea(tea.id);
    try {
      const { sorted, practical } = await yourWordsApi.sort(tea.id, toSort, { accountId, userId });
      if (!stillHere()) return;
      if (practical.length) showNotesPractical(practical, true);
      await queryClient.invalidateQueries({ queryKey });
      if (!stillHere()) return;
      if (!sorted.length) showToast('These notes changed. Check the updated list.');
      else if (practical.length) showToast(`Moved ${practical.length} ${practical.length === 1 ? 'note' : 'notes'} to Practical.`, 'success');
      else showToast(sorted.length === 1 ? '1 note sorted.' : `${sorted.length} notes sorted.`, 'success');
    } catch {
      if (stillHere()) showToast('Could not sort these notes. Try again.', 'error');
    } finally {
      setSortingTea(null);
    }
  };

  const anyPractical = teas?.some(item => item.pieces.some(piece => piece.practical));
  const tabs = <CapsTabs compact ariaLabel="Which words" active={tab.id} onChange={id => setShow(id === 'all' ? null : id)}
    tabs={TABS.filter(({ id }) => id !== 'practical' || anyPractical || tab.id === id).map(({ id, label }) => ({ id, label }))} />;

  return <div className="your-words h-full" data-open={teaParam ? true : undefined}>
    {!tea && <h1 className="sr-only">Your words</h1>}
    <section className="your-words__teas" aria-label="Teas with your words">
      <div className="your-words__find">
        <button type="button" className="your-words__back tap-target" aria-label="Back" onClick={leave}><ChevronLeft size={20} aria-hidden="true" /></button>
        <input type="search" className="input-field" aria-label="Search your words" placeholder="Search your words" value={search} onChange={event => setSearch(event.target.value)} />
      </div>
      <div className="your-words__tabs your-words__tabs--list">{tabs}</div>
      <ul>{listed.map(item => <li key={item.id}>
        <button type="button" aria-current={item.id === tea?.id || undefined} onClick={() => setTea(item.id)}>
          <span className="your-words__photo">{item.image && <ThumbImage src={item.image} size={46} alt="" className="h-full w-full" />}</span>
          <span className="your-words__name"><b>{item.name}</b><span>{lastDay(item)}</span></span>
          {item.pieces.some(isUnused) && <span className="your-words__dot" role="img" aria-label="Words not used yet" title="Words not used yet" />}
        </button>
      </li>)}</ul>
      {!listed.length && <p className="your-words__none" role="status">
        {unavailable ?? (search.trim() ? 'No words match.' : tab.id === 'all' && anyPractical ? 'Your notes are in Practical.' : tab.empty)}{retry}
      </p>}
    </section>

    <div className="your-words__read" ref={reading}>
      <div className="your-words__tabs">
        <button type="button" className="your-words__back your-words__back--tea tap-target" aria-label="Back to your teas" onClick={backToList}><ChevronLeft size={20} aria-hidden="true" /></button>
        {tabs}
      </div>
      {!tea && teaParam && <p className={`your-words__none ${listed.length ? '' : 'md:hidden'}`} role="status">
        {unavailable ?? 'No notes are available for this tea.'}{retry}
      </p>}
      {tea && <article className="your-words__body">
        <h1>{tea.productId ? <Link to={`/admin/stock?panel=${encodeURIComponent(tea.productId)}`}>{tea.name}</Link> : tea.name}</h1>
        <p className="your-words__count" role="status">{!pieces.length ? emptyTea : pieces.length === 1 ? '1 entry' : `${pieces.length} entries`}</p>
        {toSort.length > 0 && <div className="your-words__sort mb-4">
          <Button variant="quiet" size="sm" type="button" className="tap-target" aria-describedby="sort-notes-info"
            disabled={sortingTea !== null} onClick={() => void sortNotes()}>
            {sortingTea === tea.id ? 'Sorting…' : 'Sort notes with AI'}
          </Button>
          <p id="sort-notes-info" className="mt-1 text-balance text-ui-13 text-tea-text-sec">
            Sends {toSort.length} {toSort.length === 1 ? 'note excerpt' : 'note excerpts'} from this tea to Anthropic.
          </p>
        </div>}
        {points.length > 0 && <nav className="your-words__points" aria-label="Claude's points, each leading to your words">
          <h2>In Claude's wording</h2>
          {points.map((point, n) => <button type="button" key={point} className="tap-target" onClick={() => document.getElementById(`point-${n}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })}>{point}</button>)}
        </nav>}
        {pieces.map((piece, index) => <section key={piece.id} id={`words-${piece.id}`}>
          {piece.point && piece.point !== pieces[index - 1]?.point && <h2 id={`point-${points.indexOf(piece.point)}`} className="your-words__point"><span>Claude: </span>{piece.point}</h2>}
          <div className="your-words__meta">
            <span>{[piece.at && noteDay(piece.at), HOW[piece.how]].filter(Boolean).join(' · ')}</span>
            <span className="your-words__state">
              {piece.noteId && <button type="button" className="tap-target" onClick={() => void setPractical(piece, !piece.practical)}>{piece.practical ? 'Not practical' : 'Practical'}</button>}
              {!piece.practical && (piece.onPage ? <span>On the shop page</span>
                : piece.noteId ? <NoteUse note={{ id: piece.noteId, usedAt: piece.usedAt ?? undefined }} onChanged={used => change(piece.id, { usedAt: used ? new Date().toISOString() : null })} />
                : <span>Not used yet</span>)}
            </span>
          </div>
          <HighlightText text={piece.text} marks={piece.marks} onMarks={(marks, removed) => highlight(piece, marks, removed)} className="your-words__text" />
        </section>)}
      </article>}
    </div>

    <div className="your-words__ask"><AskWords key={tea?.id ? 'desk' : 'none'} tea={tea} onOpen={openLine} /></div>
    <button type="button" className="your-words__askbar" onClick={() => setAsking('1')}>Ask your words</button>
    <BottomSheet open={asking === '1'} onOpenChange={open => { if (!open) setAsking(null); }} title="Ask your words" large>
      <AskWords tea={teaParam ? tea : undefined} onOpen={openLine} focus />
    </BottomSheet>
  </div>;
}
