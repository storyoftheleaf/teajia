import { useEffect, useMemo, useState } from 'react';
import { couldNotLoad } from '../lib/keepTrying';
import { ApiError } from '../lib/api';
import { authPagePath } from '../lib/authNavigation';
import { LoadFailed } from '../components/shared/LoadFailed';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, Check, Send } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useTeajiaWhatsApp } from '../hooks/useTeajiaWhatsApp';
import { api, getTokenClaims } from '../lib/api';
import { TastingSession } from '../components/tasting/TastingSession';
import { tastingNoteText } from '../components/tasting/tastingNoteText';
import { buildTastingPicksMessage, buildWhatsAppUrl } from '../lib/whatsapp';
import type { TastingData } from '../types';
import { PageOutline } from '../components/shared/SectionSkeleton';
import { romanShort } from '../lib/roman';

interface TeaMetadata {
  name?: string;
  type?: string;
  form?: string;
  year?: string | number;
  originRegion?: string;
  photo?: string;
}

interface SessionTea {
  id: string;
  product_id?: string | null;
  tea_name: string;
  position: number;
  tea_metadata: TeaMetadata;
}

interface SessionMember {
  user_id: string;
  name?: string | null;
  username?: string | null;
}

interface MyVerdict {
  session_tea_id: string;
  verdict?: string;
  notes?: string;
  tasting_data?: string | (TastingData & { wouldBuy?: boolean }) | null;
}

interface SessionData {
  session: {
    id: string;
    title?: string | null;
    status: 'active' | 'completed';
    created_by_user_id: string;
    account_id: string;
  };
  teas: SessionTea[];
  members: SessionMember[];
  my_verdicts: MyVerdict[];
}


function sessionTasting(row: MyVerdict | undefined): (TastingData & { wouldBuy?: boolean }) | undefined {
  if (!row) return undefined;
  let value = row.tasting_data;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      value = null;
    }
  }
  const data = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const impression = row.verdict === 'love' || row.verdict === 'like' || row.verdict === 'neutral' || row.verdict === 'pass'
    ? row.verdict
    : data.impression;
  return { ...data, impression, wantToPurchase: data.wantToPurchase ?? data.wouldBuy };
}

function teaPhoto(t: SessionTea): string | null {
  return t.tea_metadata?.photo ?? null;
}

function teaDisplayName(t: SessionTea): string {
  return t.tea_metadata?.name || t.tea_name || 'Tea';
}

export default function SessionPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const hostWhatsApp = useTeajiaWhatsApp();
  const queryClient = useQueryClient();
  const [activeTeaId, setActiveTeaId] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery<SessionData>({
    queryKey: ['session', id],
    queryFn: () => api.sessions.get(id!),
    // Offline is a failed read with Try again, never a paused one that reads as not found.
    networkMode: 'always',
    enabled: !!id,
    staleTime: 5_000,
  });

  // Tighten guest poll to 20s, pause while a tasting modal is open (matches plan).
  useEffect(() => {
    if (!id || activeTeaId) return;
    const interval = setInterval(() => {
      queryClient.invalidateQueries({ queryKey: ['session', id] });
    }, 20_000);
    return () => clearInterval(interval);
  }, [id, activeTeaId, queryClient]);

  const sortedTeas = useMemo(
    () => (data?.teas ?? []).slice().sort((a, b) => a.position - b.position),
    [data?.teas]
  );

  const verdictByTea = useMemo(() => {
    const map = new Map<string, MyVerdict>();
    (data?.my_verdicts ?? []).forEach(v => map.set(v.session_tea_id, v));
    return map;
  }, [data?.my_verdicts]);

  const tastedCount = sortedTeas.filter(t => verdictByTea.get(t.id)).length;

  if (isLoading) {
    return <PageOutline />;
  }

  // A missed check on a weak connection keeps the session already on screen.
  // A 401 is a real answer here: the session is read signed in.
  const status = error instanceof ApiError ? error.status : 0;
  const passing = status !== 401 && couldNotLoad(error);
  if (!data || (isError && !passing)) {
    return (
      <div className="min-h-dvh bg-tea-bg flex flex-col items-center justify-center px-6 text-center">
        {isError && passing
          ? <LoadFailed centred className="mb-3" sentence="Could not open this session just now." onRetry={() => void refetch()} />
          : status === 401
            ? <Link to={authPagePath('signin', `/session/${id}`)} className="btn-primary mb-3">Sign in to open this session</Link>
            : <p className="text-tea-text mb-3">{status === 403 ? 'This session is open to the people at its table.' : 'Session not found'}</p>}
        <button
          type="button"
          onClick={() => navigate('/')}
          className="text-ui-13 text-tea-text-sec hover:text-tea-text underline"
        >
          Back to home
        </button>
      </div>
    );
  }

  const session = data.session;
  const claims = getTokenClaims();
  const guestName = (user?.name?.split(' ')[0] || claims?.name || '').trim() || 'Guest';
  const guestEmail = user?.email || claims?.email || '';

  const activeTea = activeTeaId ? sortedTeas.find(t => t.id === activeTeaId) ?? null : null;

  const handleSendPicks = () => {
    const picks = sortedTeas.flatMap(t => {
      const v = verdictByTea.get(t.id);
      if (!v) return [];
      const wouldBuy = sessionTasting(v)?.wantToPurchase === true;
      return [{ teaName: teaDisplayName(t), verdict: v.verdict ?? undefined, wouldBuy }];
    });
    if (picks.length === 0) return;
    const msg = buildTastingPicksMessage({
      guestName,
      guestEmail,
      sessionTitle: session.title,
      picks,
    });
    window.open(buildWhatsAppUrl(hostWhatsApp, msg), '_blank');
  };

  return (
    <div className="min-h-dvh bg-tea-bg text-tea-text flex flex-col">
      <header className="sticky top-[env(safe-area-inset-top)] z-10 bg-tea-bg/95 backdrop-blur border-b border-tea-border">
        <div className="flex items-center px-4 py-3">
          <button
            type="button"
            onClick={() => navigate('/')}
            aria-label="Leave"
            className="text-tea-text-sec hover:text-tea-text flex items-center gap-1 tap-target"
          >
            <ChevronLeft className="w-4 h-4" />
            <span className="text-ui-13">Leave</span>
          </button>
          <div className="flex-1 text-center min-w-0 px-2">
            <p className="font-display font-normal text-ui-17 text-tea-text truncate">
              {session.title || 'Tasting'}
            </p>
            <p className="text-ui-11 text-tea-text-sec mt-0.5 tracking-wide">
              with Teajia · {sortedTeas.length} tea{sortedTeas.length !== 1 ? 's' : ''}
            </p>
          </div>
          <div className="w-[68px]" aria-hidden />
        </div>

        <div className="px-5 pb-3">
          <div className="flex items-center gap-3">
            <div className="flex-1 h-px bg-tea-border overflow-hidden rounded-full">
              <div
                className="h-full bg-tea-gold transition-all duration-500"
                style={{ width: sortedTeas.length ? `${(tastedCount / sortedTeas.length) * 100}%` : '0%' }}
              />
            </div>
            <span className="text-ui-11 text-tea-text-sec tracking-wide">
              {tastedCount} of {sortedTeas.length} tasted
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 px-4 py-4 pb-32">
        <ul className="space-y-3">
          {sortedTeas.map((tea, i) => {
            const v = verdictByTea.get(tea.id);
            const tasted = !!v;
            return (
              <li key={tea.id}>
                <button
                  type="button"
                  onClick={() => setActiveTeaId(tea.id)}
                  className="w-full flex items-center gap-4 bg-tea-elevated px-4 py-3 text-left hover:bg-tea-surface transition-colors"
                >
                  <div className="w-14 h-14 rounded-xl bg-tea-surface overflow-hidden flex-shrink-0 flex items-center justify-center">
                    {teaPhoto(tea) ? (
                      <img src={teaPhoto(tea)!} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <span className="font-display text-tea-text-sec text-ui-13">
                        {romanShort(i)}
                      </span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-ui-15 text-tea-text leading-tight truncate">
                      {teaDisplayName(tea)}
                    </p>
                    <p className="text-ui-11 text-tea-text-sec mt-1 tracking-wide truncate">
                      {[tea.tea_metadata?.type, tea.tea_metadata?.year, tea.tea_metadata?.originRegion]
                        .filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <span
                    className={[
                      'flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center transition-colors',
                      tasted ? 'solid-mark' : 'border border-tea-border',
                    ].join(' ')}
                    aria-label={tasted ? 'Tasted' : 'Not yet'}
                  >
                    {tasted && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {/* Once the session is over, the way on: nothing is added while people are sitting. */}
        {session.status === 'completed' ? (
          <p className="mt-6 text-center">
            <Link to="/account/journal" className="tap-target text-ui-13 text-tea-text-sec underline hover:text-tea-text">Your tastings</Link>
          </p>
        ) : (
          <p className="mt-6 text-center text-ui-11 text-tea-text-sec">
            Stay on this screen until you save.
          </p>
        )}
      </main>

      {tastedCount > 0 && (
        <div className="fixed left-0 right-0 bottom-0 px-4 pt-3 pb-nav-gap bg-gradient-to-t from-tea-bg via-tea-bg to-tea-bg/0">
          <button
            type="button"
            onClick={handleSendPicks}
            className="btn-primary btn-primary-lg w-full flex"
          >
            <Send className="w-4 h-4" />
            Send my picks
          </button>
        </div>
      )}

      {activeTea && (
        <TastingSession
          key={activeTea.id}
          sequence={{
            index: sortedTeas.findIndex(tea => tea.id === activeTea.id),
            count: sortedTeas.length,
            onSelect: index => setActiveTeaId(sortedTeas[index].id),
          }}
          item={{
            id: activeTea.product_id || activeTea.id,
            name: teaDisplayName(activeTea),
            type: activeTea.tea_metadata?.type,
            image: teaPhoto(activeTea) ?? undefined,
            sourceType: 'session',
            eventId: session.id,
            eventTitle: session.title ?? undefined,
          }}
          initialData={sessionTasting(verdictByTea.get(activeTea.id))}
          showVerdict
          onClose={() => setActiveTeaId(null)}
          onAfterSave={async (td, verdict, wouldBuy) => {
            await api.sessions.submitVerdict(session.id, activeTea.id, {
              verdict: verdict ?? undefined,
              would_buy: wouldBuy ?? undefined,
              tasting_data: { ...td, wouldBuy: wouldBuy ?? false },
              notes: tastingNoteText(td) || undefined,
            });
            await queryClient.invalidateQueries({ queryKey: ['session', session.id] });
          }}
        />
      )}
    </div>
  );
}
