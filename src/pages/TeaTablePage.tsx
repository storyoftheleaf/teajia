import { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { TYPOGRAPHY_CLASSES } from '../designTokens';
import { useStepParam } from '../hooks/useStepParam';
import { useAuth } from '../hooks/useAuth';
import { authPagePath } from '../lib/authNavigation';
import { familyApi } from '../lib/familyApi';
import { mediaUrl } from '../lib/mediaUrl';
import { recapPath } from '../lib/publicSitConnections';
import { TEA_TABLE_MINE_KEY, teaTableApi, useTeaTableMine } from '../lib/teaTableApi';
import {
  TEA_TABLE_SHOWS, teaTableKey, teaTableMoment,
  type TeaTableItem, type TeaTableRecap, type TeaTableShow, type TeaTableStreamItem, type TeaTableTasting,
} from '../lib/teaTableContract';
import { knowThisTeaOpen } from '../lib/knowThisTea';
import { PART_QUERY, partView } from '../lib/closedPart';
import { SiteNotFound } from '../components/SiteNotFound';
import { LoadFailed } from '../components/shared/LoadFailed';
import { Button } from '../components/shared/Button';
import { PhotographThumb, PhotographZoom, type ZoomPhotograph } from '../components/shared/Photographs';
import { SessionPhoto } from '../components/sessions/SessionPhoto';
import { TeaCard, TeaCardMeta, TeaCardTitle } from '../components/tea/TeaCard';
import { AskAboutATea, AskForm, QuestionPage, QuestionPiece } from '../components/teaTable/KnowThisTea';
import { useHeldTitle } from '../hooks/useHeldTitle';
import { HOST_TABLE_PATH, hostedTablesOpen } from '../hooks/useMayHost';
import { ActionBand, CoverBand, TeaSpaceRoot } from '../components/teaSpace/TeaSpaceBands';
import { TeaSpaceRoomCards } from '../components/teaSpace/TeaSpaceRooms';
import { useTeaSpaceRooms } from '../components/teaSpace/useTeaSpaceRooms';
import { teaSpacesDoor } from '../components/navSections';
import { TEA_SPACES_TITLE } from '../lib/teaHouses';

// The Tea Table (https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/tea-table.md; the rule is "The Tea Table" in
// CLAUDE.md). What people chose to put on the table, newest first, grouped by
// the day it was put there: shared tastings in their own words and
// photographs, and sessions their hosts put on the table. A host, or Adrian,
// may hold a piece at the top for a while; it sits above the days without a
// word about why. Anyone signed in may keep a piece; nobody sees how many did.
//
// What a piece offers is the plan's short list: open the tea, open the person,
// open the session, keep it. The author can take their own piece off. There
// are no likes, replies, follows, counts or scores anywhere on this page, and
// "Earlier" is a step in the address, never an endless scroll.
//
// Dressed as a table that is set (2026-12-04, option 1 "The table, set"): a
// cover, the pieces as today, the rooms where tables are set, and a closing
// "Take a seat" to the sessions. The show chips wait until there is enough on
// the table to sort.
//
// The rooms are the tea spaces, in photographs (Adrian, 2026-12-07: "Tea table
// could be designed in a way where you can see the pictures and the spaces
// that they're happening"): the shared room cards (TeaSpaceRoomCards), one per
// shown space, edge to edge under the pieces. Tea spaces left the bar that
// day and sits here, a word in the row of views. A table with nothing on it
// yet opens straight onto the rooms, with no empty sentence.
//
// While "Does anyone know this tea?" is open (src/lib/knowThisTea.ts), a
// question sits in the same time order, asking is a step (?ask=1) and each
// question has its own page as a step (?question=<id>). What people tell the
// asker shows on that page to the asker alone.

const SHOW_LABEL: Record<TeaTableShow, string> = { all: 'All', tastings: 'Tastings', sessions: 'Sessions' };
/** Below this many pieces there is nothing to sort, so the show chips wait. */
const SORT_FROM = 12;

const CHINESE_FONT_STACK = "'Noto Serif SC','Cormorant Garamond',serif";
const quietLink = 'tap-target text-tea-text underline decoration-tea-border underline-offset-4 hover:text-tea-gold-lt';

function dayOf(at: string): string {
  const date = teaTableMoment(at);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

function calendarDay(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** The day heading: a spaced caps date and a hairline. */
function DayRule({ label }: { label: string }) {
  return (
    <div className="mb-3 mt-8 flex items-center gap-3.5">
      <h2 className="font-sans text-ui-10 font-medium uppercase tracking-[0.24em] text-tea-text-dim">{label}</h2>
      <span aria-hidden="true" className="h-px flex-1 bg-tea-border" />
    </div>
  );
}

/** "Keep" and "Kept": the private keep. Signed out, it leads to sign in and back. */
function KeepControl({ item, kept }: { item: TeaTableItem; kept: boolean }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  const client = useQueryClient();
  const keep = useMutation({
    mutationFn: () => teaTableApi.keep(item.kind, item.id, !kept),
    onSuccess: () => client.invalidateQueries({ queryKey: TEA_TABLE_MINE_KEY }),
  });
  if (!isAuthenticated) {
    return <Link to={authPagePath('signin', `${location.pathname}${location.search}`)} className="btn-quiet btn-sm tap-target" data-testid="tea-table-keep">Keep</Link>;
  }
  return (
    <Button variant="quiet" size="sm" type="button" className="tap-target" aria-pressed={kept} disabled={keep.isPending}
      onClick={() => keep.mutate()} data-testid="tea-table-keep">
      {kept ? 'Kept' : 'Keep'}
    </Button>
  );
}

/**
 * The author's own way off the table. Their page keeps the tasting only when
 * they had put it on their page by itself before; when the table was the only
 * reason it was public, it goes private everywhere (worker/src/teaTable.ts).
 */
function TakeOffControl({ item }: { item: TeaTableTasting }) {
  const client = useQueryClient();
  const takeOff = useMutation({
    mutationFn: () => teaTableApi.takeOff(item.id),
    onSuccess: () => Promise.all([
      client.invalidateQueries({ queryKey: ['tea-table', 'page'] }),
      client.invalidateQueries({ queryKey: TEA_TABLE_MINE_KEY }),
      client.invalidateQueries({ queryKey: ['contributor'] }),
      client.invalidateQueries({ queryKey: ['family'] }),
    ]),
  });
  // One "are you sure?" first (Adrian, 2026-11-27): taking it off can make the tasting private everywhere.
  const [asking, setAsking] = useState(false);
  if (asking) {
    return (
      <span className="inline-flex flex-wrap items-center gap-2" role="group" aria-label="Take this tasting off the table?" data-testid="tea-table-take-off-confirm">
        <span className="font-sans text-ui-13 text-tea-text-sec">Take it off the table?</span>
        <Button variant="quiet" size="sm" type="button" className="tap-target" onClick={() => setAsking(false)}>Keep it</Button>
        <Button variant="secondary" size="sm" type="button" className="tap-target" disabled={takeOff.isPending}
          onClick={() => takeOff.mutate()} data-testid="tea-table-take-off-yes">
          {takeOff.isPending ? 'Taking off…' : 'Yes, take it off'}
        </Button>
      </span>
    );
  }
  return (
    <Button variant="quiet" size="sm" type="button" className="tap-target"
      onClick={() => setAsking(true)} data-testid="tea-table-take-off">
      Take off the table
    </Button>
  );
}

/** The one report line, as on a person's page: one tap tells Teajia. */
function ReportControl({ item }: { item: TeaTableTasting }) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  if (state === 'sent') return <span className="text-ui-12 text-tea-text-sec" role="status">Teajia has been told.</span>;
  return (
    <Button variant="plain" type="button" className="tap-target text-ui-12 text-tea-text-sec underline decoration-tea-border underline-offset-4 hover:text-tea-text"
      disabled={state === 'sending'} data-testid="tea-table-report"
      onClick={async () => {
        setState('sending');
        try { await familyApi.report({ target_kind: 'tasting', target_id: item.id }); setState('sent'); } catch { setState('failed'); }
      }}>
      {state === 'failed' ? 'Report did not go through. Try again' : 'Report'}
    </Button>
  );
}

function TastingPhotographs({ item }: { item: TeaTableTasting }) {
  const [openId, setOpenId] = useState<string | null>(null);
  if (!item.photographs.length) return null;
  const toZoom = (photo: TeaTableTasting['photographs'][number]): ZoomPhotograph => ({
    id: photo.id, smallSrc: mediaUrl(photo.small_url), fullSrc: mediaUrl(photo.full_url),
    width: photo.small_width, height: photo.small_height, shape: photo.shape, frame: photo.frame,
    alt: `${item.tea.name}, photographed by ${item.person.name}`,
  });
  const open = item.photographs.find(photo => photo.id === openId) ?? null;
  return (
    <>
      <ul className="photo-row px-3 pt-3" aria-label={`Photographs of ${item.tea.name}`} data-testid="tea-table-photographs">
        {item.photographs.map(photo => <li key={photo.id}><PhotographThumb photo={toZoom(photo)} size="page" onOpen={setOpenId} /></li>)}
      </ul>
      <PhotographZoom photo={open ? toZoom(open) : null} onClose={() => setOpenId(null)}>
        Photograph by {item.person.name}
      </PhotographZoom>
    </>
  );
}

function TastingPiece({ item, kept, mine }: { item: TeaTableTasting; kept: boolean; mine: boolean }) {
  const words = item.words.slice(-3);
  return (
    <TeaCard teaType={item.tea.type ?? undefined} testId="tea-table-piece"
      title={<TeaCardTitle as="h3">
        <Link to={item.tea.path} className="tap-target flex flex-wrap items-baseline gap-x-2 hover:text-tea-gold">
          <span className="min-w-0 break-words">{item.tea.name}</span>
          {item.tea.chinese_name && <span className="text-ui-14 text-tea-text-sec" style={{ fontFamily: CHINESE_FONT_STACK }}>{item.tea.chinese_name}</span>}
        </Link>
      </TeaCardTitle>}
      meta={<TeaCardMeta primary={<>Tasted by <Link to={item.person.path} className={quietLink}>{item.person.name}</Link></>} />}
      actions={<div className="flex flex-wrap items-center gap-2">
        <KeepControl item={item} kept={kept} />
        {mine ? <TakeOffControl item={item} /> : <ReportControl item={item} />}
      </div>}>
      {words.length > 0 && (
        <div className="space-y-3 px-3 pt-3" data-testid="tea-table-words">
          {words.map((word, index) => <p key={`${word.date ?? ''}-${index}`} className="whitespace-pre-line break-words font-body text-ui-15 leading-[1.65] text-tea-text">{word.text}</p>)}
        </div>
      )}
      <TastingPhotographs item={item} />
      <div className="h-3" />
    </TeaCard>
  );
}

function RecapPiece({ item, kept }: { item: TeaTableRecap; kept: boolean }) {
  const href = recapPath(item.slug);
  return (
    <TeaCard teaType={item.tea_type ?? undefined} testId="tea-table-piece"
      title={<TeaCardTitle as="h3">
        <Link to={href} className="tap-target flex items-center gap-2 hover:text-tea-gold">
          <span className="min-w-0 break-words">{item.title}</span>
          <ArrowUpRight aria-hidden="true" className="h-4 w-4 shrink-0" />
        </Link>
      </TeaCardTitle>}
      meta={<TeaCardMeta primary={[calendarDay(item.session_date), item.host ? `Hosted by ${item.host}` : null].filter(Boolean).join(' · ')} />}
      actions={<div className="flex flex-wrap items-center gap-2"><KeepControl item={item} kept={kept} /></div>}>
      <SessionPhoto source={{ kind: 'formal', slug: item.slug, placement: 'brewing' }} />
      {(item.writing || item.teas.length > 0) && (
        <div className="space-y-2 px-3 py-3">
          {item.writing && <p className="line-clamp-3 break-words text-ui-14 text-tea-text-sec">{item.writing}</p>}
          {item.teas.length > 0 && <p className="break-words text-ui-13 text-tea-text">{item.teas.join(' · ')}</p>}
        </div>
      )}
    </TeaCard>
  );
}

function Piece({ item, kept, mine, onOpenQuestion }: {
  item: TeaTableStreamItem; kept: Set<string>; mine: Set<string>; onOpenQuestion?: (id: string) => void;
}) {
  const key = teaTableKey(item);
  if (item.kind === 'question') return <QuestionPiece item={item} mine={mine.has(key)} onOpen={() => onOpenQuestion?.(item.id)} />;
  return item.kind === 'tasting'
    ? <TastingPiece item={item} kept={kept.has(key)} mine={mine.has(key)} />
    : <RecapPiece item={item} kept={kept.has(key)} />;
}

function groupByDay(items: TeaTableStreamItem[]) {
  const days: Array<{ day: string; items: TeaTableStreamItem[] }> = [];
  for (const item of items) {
    const day = dayOf(item.at);
    const last = days[days.length - 1];
    if (last && last.day === day) last.items.push(item);
    else days.push({ day, items: [item] });
  }
  return days;
}

export default function TeaTablePage() {
  useHeldTitle('The Tea Table · Teajia');
  const [showParam, setShow] = useStepParam('show', 'all');
  const [before, setBefore] = useStepParam('before');
  const [questionId, setQuestion] = useStepParam('question');
  const [asking, setAsking] = useStepParam('ask');
  const questions = knowThisTeaOpen();
  const show: TeaTableShow = (TEA_TABLE_SHOWS as readonly string[]).includes(showParam) ? showParam as TeaTableShow : 'all';
  const page = useQuery({
    queryKey: ['tea-table', 'page', show, before || null],
    queryFn: ({ signal }) => teaTableApi.page(show, before || null, signal),
    staleTime: 0,
    gcTime: 0,
    ...PART_QUERY,
    refetchOnWindowFocus: 'always',
  });
  const view = partView(page);
  const mineQuery = useTeaTableMine();
  const kept = useMemo(() => new Set((mineQuery.data?.kept ?? []).map(teaTableKey)), [mineQuery.data]);
  const mine = useMemo(() => new Set(mineQuery.data?.mine ?? []), [mineQuery.data]);
  const data = page.data;
  const empty = !!data && data.held.length === 0 && data.items.length === 0;
  const pieces = (data?.held.length ?? 0) + (data?.items.length ?? 0);
  const sorting = show !== 'all' || !!before || !!data?.earlier || pieces >= SORT_FROM;
  const { rooms } = useTeaSpaceRooms();
  const spacesPath = teaSpacesDoor();
  // The rooms show on the table's front: not on an earlier page, a question or the ask form.
  const showRooms = rooms.length > 0 && !before && !(questions && (questionId || asking));

  // Open on the site, not yet on the worker: the address is what it was before
  // the Tea Table, the site's not-found page (A10-3).
  if (view.state === 'closed') return <SiteNotFound />;

  return (
    <TeaSpaceRoot testId="tea-table-page" revealDeps={[pieces, rooms.length, showRooms]} padNav>
      <CoverBand
        src="/photos/tea-spaces/shadow-pot.webp"
        position="50% 55%"
        title="The Tea"
        italic="Table"
        lede="What people shared after they sat: tastings in their own words, and sessions poured. Newest first."
      />
      <div className="mx-auto max-w-3xl px-4 pt-2 md:px-6">
        <p className={`${TYPOGRAPHY_CLASSES.bodyLight} text-tea-text-sec`}>Your own tastings live in <Link to="/account/journal" className={quietLink}>your journal</Link>.</p>

        <div role="group" aria-label="The Tea Table and around it" className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-tea-border sm:gap-x-5" data-testid="tea-table-views">
          <span aria-current="page" className="btn-tab">On the table</span>
          <Link to="/events" className="btn-tab">Sessions</Link>
          <Link to="/people" className="btn-tab">People</Link>
          {/* The rooms' own page sits under Tea table since it left the bar (Adrian, 2026-12-07). */}
          {spacesPath && <Link to={spacesPath} className="btn-tab" aria-label={TEA_SPACES_TITLE} data-testid="tea-table-spaces-tab">Spaces</Link>}
          {/* Hosting belongs with the table (site map, 2026-12-02); before, only Home led here. */}
          {hostedTablesOpen() && <Link to={HOST_TABLE_PATH} className="btn-tab">Host a table</Link>}
        </div>

        {questions && questionId ? <QuestionPage id={questionId} onBack={() => setQuestion(null)} /> : questions && asking ? (
          <AskForm onCancel={() => setAsking(null)} onAsked={question => setQuestion(question.id, { only: true })} />
        ) : <>

        {sorting && <div role="group" aria-label="Show" className="mt-4 flex flex-wrap items-center gap-2" data-testid="tea-table-show">
          {TEA_TABLE_SHOWS.map(option => (
            <button key={option} type="button" className="btn-chip tap-target" aria-pressed={show === option}
              // history: refine
              onClick={() => setShow(option === 'all' ? null : option, { refine: true })}>
              {SHOW_LABEL[option]}
            </button>
          ))}
        </div>}
        {questions && <div className="mt-3 flex flex-wrap items-center gap-2"><AskAboutATea onAsk={() => setAsking('1')} /></div>}

        {page.isPending && <p role="status" className="mt-8 text-ui-14 text-tea-text-sec">Opening the table…</p>}
        {view.state === 'failed' && <LoadFailed className="mt-8" sentence="Could not open the Tea Table." onRetry={view.retry} />}
        {empty && !showRooms && (
          <p className={`${TYPOGRAPHY_CLASSES.body} mt-8 text-tea-text-sec`} data-testid="tea-table-empty">
            {before ? 'Nothing earlier on the table.' : 'Nothing is on the table yet.'} Meet <Link to="/people" className={quietLink}>the people</Link>, or find <Link to="/events" className={quietLink}>a session</Link>.
          </p>
        )}

        {data && data.held.length > 0 && (
          <section aria-label="Held at the top for now" className="mt-8 grid gap-4" data-testid="tea-table-held">
            {data.held.map(item => <Piece key={teaTableKey(item)} item={item} kept={kept} mine={mine} />)}
          </section>
        )}

        {data && groupByDay(data.items).map(group => (
          <section key={group.day} aria-label={group.day} data-testid="tea-table-day">
            <DayRule label={group.day} />
            <div className="grid gap-4">
              {group.items.map(item => <Piece key={teaTableKey(item)} item={item} kept={kept} mine={mine} onOpenQuestion={setQuestion} />)}
            </div>
          </section>
        ))}

        {data && (data.earlier || before) && (
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
            {before ? <Button variant="quiet" size="sm" type="button" className="tap-target" onClick={() => setBefore(null)}>The newest</Button> : <span />}
            {data.earlier && <Button variant="secondary" size="sm" type="button" className="tap-target" onClick={() => setBefore(data.earlier)} data-testid="tea-table-earlier">Earlier</Button>}
          </div>
        )}
        </>}
      </div>
      {showRooms && (
        <section aria-labelledby="tea-table-spaces-heading" className="mt-12 mb-12 lg:mb-16" data-testid="tea-table-spaces">
          <TeaSpaceRoomCards
            spaces={rooms}
            kicker="Where tables are set"
            heading={TEA_SPACES_TITLE}
            headingId="tea-table-spaces-heading"
            line="Rooms made for sitting with tea, in homes and in tea houses."
          />
        </section>
      )}
      <div className={showRooms ? undefined : 'mt-12'}>
        <ActionBand
          src="/photos/tea-spaces/hands-cup.webp"
          position="50% 50%"
          title="Take a"
          italic="seat"
          line="The next sits, and how to ask for one."
          to="/events"
          testId="tea-table-take-a-seat"
        />
      </div>
    </TeaSpaceRoot>
  );
}
