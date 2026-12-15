import { Fragment, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { TYPOGRAPHY_CLASSES } from '../designTokens';
import { useStepParam } from '../hooks/useStepParam';
import { useAuth } from '../hooks/useAuth';
import { authPagePath } from '../lib/authNavigation';
import { familyApi } from '../lib/familyApi';
import { TEA_TABLE_MINE_KEY, teaTableApi, useTeaTableMine } from '../lib/teaTableApi';
import {
  TEA_TABLE_SHOWS, teaTableKey,
  type TeaTableItem, type TeaTableShow, type TeaTableStreamItem, type TeaTableTasting,
} from '../lib/teaTableContract';
import { knowThisTeaOpen } from '../lib/knowThisTea';
import { PART_QUERY, partView } from '../lib/closedPart';
import { SiteNotFound } from '../components/SiteNotFound';
import { LoadFailed } from '../components/shared/LoadFailed';
import { Button } from '../components/shared/Button';
import { AskAboutATea, AskForm, QuestionPage, QuestionPiece } from '../components/teaTable/KnowThisTea';
import { useHeldTitle } from '../hooks/useHeldTitle';
import { HOST_TABLE_PATH, hostedTablesOpen } from '../hooks/useMayHost';
import { TeaSpaceRoot } from '../components/teaSpace/TeaSpaceBands';
import { useTeaSpaceRooms } from '../components/teaSpace/useTeaSpaceRooms';
import { teaSpacesDoor } from '../components/navSections';
import { TEA_SPACES_TITLE } from '../lib/teaHouses';
import { INSTAGRAM_HANDLE, INSTAGRAM_URL } from '../lib/siteMeta';
import { useContributors } from '../hooks/useContributor';
import { PeoplePiece, SitPiece, SpacePiece, TastingPiece, quietLink } from '../components/teaTable/TablePieces';

// The Tea Table (https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/tea-table.md; the rule is "The Tea Table" in
// CLAUDE.md). What people chose to put on the table, newest first: sits their
// hosts put on the table and tastings in people's own words. A host, or
// Adrian, may hold a piece at the top for a while; it sits above the rest
// without a word about why. Anyone signed in may keep a piece; nobody sees how
// many did. No likes, replies, follows, counts or scores, and "Earlier" is a
// step in the address, never an endless scroll.
//
// Adrian, 2026-12-15 ("having multiple tabs first thing that are not engaging
// is not a good way to go"), round three "Four across": no tab row and no
// cover. A short title, then straight into what people made, each piece a
// contact sheet of photographs with nothing written on them, one line of
// words and the teas in the shop's own rows. People, spaces, sessions and
// hosting are words at the foot. While the table is quiet, the tea spaces and
// the people fill it as pieces of their own, so it never opens empty.
//
// While "Does anyone know this tea?" is open (src/lib/knowThisTea.ts), a
// question sits in the same time order, asking is a step (?ask=1) and each
// question has its own page as a step (?question=<id>). What people tell the
// asker shows on that page to the asker alone.

const SHOW_LABEL: Record<TeaTableShow, string> = { all: 'All', tastings: 'Tastings', sessions: 'Sessions' };
/** Below this many pieces there is nothing to sort, so the show chips wait. */
const SORT_FROM = 12;
/** Below this many pieces the table is quiet, and the rooms and the people fill it. */
const QUIET_BELOW = 4;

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

function Piece({ item, kept, mine, onOpenQuestion }: {
  item: TeaTableStreamItem; kept: Set<string>; mine: Set<string>; onOpenQuestion?: (id: string) => void;
}) {
  const key = teaTableKey(item);
  if (item.kind === 'question') return <QuestionPiece item={item} mine={mine.has(key)} onOpen={() => onOpenQuestion?.(item.id)} />;
  // A sit carries no Keep of its own (Adrian, 2026-12-15): its teas are saved one by one.
  if (item.kind === 'recap') return <SitPiece item={item} />;
  const keep = <KeepControl item={item} kept={kept.has(key)} />;
  return <TastingPiece item={item} actions={<>{keep}{mine.has(key) ? <TakeOffControl item={item} /> : <ReportControl item={item} />}</>} />;
}

/** The words at the foot: the rest of the section, and Teajia on Instagram. */
function TableFoot({ questions, onAsk }: { questions: boolean; onAsk: () => void }) {
  const spacesPath = teaSpacesDoor();
  const doors: Array<[string, string]> = [
    ['/people', 'The people'],
    ...(spacesPath ? [[spacesPath, TEA_SPACES_TITLE] as [string, string]] : []),
    ['/events', 'Sessions'],
    ...(hostedTablesOpen() ? [[HOST_TABLE_PATH, 'Host a table'] as [string, string]] : []),
  ];
  return (
    <footer className="mt-16 border-t border-tea-border pt-10 text-center" data-testid="tea-table-foot">
      <nav aria-label="Around the table" className="flex flex-wrap justify-center gap-x-6 gap-y-3">
        {doors.map(([to, label]) => <Link key={to} to={to} className="tap-target font-display text-ui-24 text-tea-text hover:text-tea-gold">{label}</Link>)}
      </nav>
      <p className="mt-6 flex flex-wrap justify-center gap-x-5 gap-y-2 font-body text-ui-15">
        {questions && <AskAboutATea onAsk={onAsk} />}
        <Link to="/account/sits" className={quietLink}>Your sits</Link>
        <Link to="/account/journal" className={quietLink}>Your own tastings</Link>
        <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className={quietLink}>@{INSTAGRAM_HANDLE} on Instagram</a>
      </p>
    </footer>
  );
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
  const pieces = (data?.held.length ?? 0) + (data?.items.length ?? 0);
  const sorting = show !== 'all' || !!before || !!data?.earlier || pieces >= SORT_FROM;
  const { rooms } = useTeaSpaceRooms();
  const people = useContributors().data ?? [];
  const asideOpen = questions && (questionId || asking);
  // While the table is quiet, the rooms and the people fill it, on its front only.
  const quiet = !!data && !before && show === 'all' && pieces < QUIET_BELOW && !asideOpen;

  // Open on the site, not yet on the worker: the address is what it was before
  // the Tea Table, the site's not-found page (A10-3).
  if (view.state === 'closed') return <SiteNotFound />;

  return (
    <TeaSpaceRoot testId="tea-table-page" revealDeps={[pieces, rooms.length, people.length]} padNav>
      <div className="mx-auto max-w-3xl px-4 pt-10 md:px-6 lg:pt-16">
        <header>
          <h1 className="font-display text-ui-48 leading-none text-tea-text">The Tea Table</h1>
          <p className={`${TYPOGRAPHY_CLASSES.body} mt-3 text-tea-text-sec`}>What people made here, over tea.</p>
        </header>

        {questions && questionId ? <QuestionPage id={questionId} onBack={() => setQuestion(null)} /> : questions && asking ? (
          <AskForm onCancel={() => setAsking(null)} onAsked={question => setQuestion(question.id, { only: true })} />
        ) : <>

        {sorting && <div role="group" aria-label="Show" className="mb-2 flex flex-wrap items-center gap-2" data-testid="tea-table-show">
          {TEA_TABLE_SHOWS.map(option => (
            <button key={option} type="button" className="btn-chip tap-target" aria-pressed={show === option}
              // history: refine
              onClick={() => setShow(option === 'all' ? null : option, { refine: true })}>
              {SHOW_LABEL[option]}
            </button>
          ))}
        </div>}

        {page.isPending && <p role="status" className="mt-8 text-ui-14 text-tea-text-sec">Opening the table…</p>}
        {view.state === 'failed' && <LoadFailed className="mt-8" sentence="Could not open the Tea Table." onRetry={view.retry} />}
        {data && pieces === 0 && (before || show !== 'all') && (
          <p className={`${TYPOGRAPHY_CLASSES.body} mt-8 text-tea-text-sec`} data-testid="tea-table-empty">Nothing {before ? 'earlier ' : ''}on the table.</p>
        )}

        {data && data.held.length > 0 && (
          <section aria-label="Held at the top for now" data-testid="tea-table-held">
            {data.held.map(item => <Piece key={teaTableKey(item)} item={item} kept={kept} mine={mine} />)}
          </section>
        )}

        {data && data.items.length > 0 && (
          <section aria-label="On the table">
            {data.items.map(item => <Piece key={teaTableKey(item)} item={item} kept={kept} mine={mine} onOpenQuestion={setQuestion} />)}
          </section>
        )}

        {quiet && (
          <section aria-label="Where tables are set, and who pours" data-testid="tea-table-quiet">
            {rooms.filter(space => space.photos.length > 0).map((space, index) => (
              <Fragment key={space.id}>
                <SpacePiece space={space} />
                {index === 0 && <PeoplePiece people={people.slice(0, 3)} />}
              </Fragment>
            ))}
            {rooms.length === 0 && <PeoplePiece people={people.slice(0, 3)} />}
          </section>
        )}

        {data && (data.earlier || before) && (
          <div className="mt-10 flex flex-wrap items-center justify-between gap-3">
            {before ? <Button variant="quiet" size="sm" type="button" className="tap-target" onClick={() => setBefore(null)}>The newest</Button> : <span />}
            {data.earlier && <Button variant="secondary" size="sm" type="button" className="tap-target" onClick={() => setBefore(data.earlier)} data-testid="tea-table-earlier">Earlier</Button>}
          </div>
        )}
        </>}

        <TableFoot questions={questions && !asideOpen} onAsk={() => setAsking('1')} />
      </div>
    </TeaSpaceRoot>
  );
}
