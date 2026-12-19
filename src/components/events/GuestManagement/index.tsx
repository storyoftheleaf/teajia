import React, { useState, useRef, useEffect, Suspense, lazy } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button } from '../../shared/Button';
import { TYPOGRAPHY_CLASSES } from '../../../designTokens';
import {
  useGuestManagement,
  useCancelRSVP,
  useAskHostAgain, useClaimSeat,
  useMarkBriefed,
  useUpdateRSVPNotes,
  useUpdateApprovedGuests,
  useUpdateGuestListVisibility,
} from '../../../hooks/useEventPolling';
import { api, ApiError } from '../../../lib/api';
import StoryCardsBriefing from '../StoryCardsBriefing';
import { formatDay, isGuestEventCompleted } from './helpers';
import RequestedView from './RequestedView';
import DeniedView from './DeniedView';
import WaitlistView from './WaitlistView';
import CancelledView from './CancelledView';
import PostEventView from './PostEventView';
import ConfirmedView from './ConfirmedView';
import { afterSitFromSeat } from '../../../lib/afterSitAccess';
import type { InventoryItem } from '../../../types';
import { forgetWay, readKeptWay, sweepEndedWays, type KeptWay } from '../../../lib/keptWay';
import { sessionCancelled, sessionMoment, type SessionMoment } from '../../../../shared/sessionEnd';

const VenueGuide = lazy(() => import('../VenueGuide'));
const AfterSitContent = lazy(() => import('../../../pages/AfterSitPage').then(page => ({ default: page.AfterSitContent })));

// ----------------------------------------------------------------
// GuestManagement - thin status router.
// Owns all state + hooks; per-status views are presentational and
// receive data + mutation callbacks as props.
// ----------------------------------------------------------------
const GuestManagement: React.FC<{ onAddToCart?: (item: InventoryItem, grams: number, totalUsd: number) => void }> = ({ onAddToCart }) => {
  const { magicToken } = useParams<{ magicToken: string }>();
  const navigate = useNavigate();

  const { data, isLoading, isError, error, fetchStatus } = useGuestManagement(magicToken || '');
  const cancelRSVP = useCancelRSVP(magicToken || '');
  const claimSeat = useClaimSeat(magicToken || '');
  const askAgain = useAskHostAgain(magicToken || '');
  const markBriefed = useMarkBriefed(magicToken || '');
  const updateNotes = useUpdateRSVPNotes(magicToken || '');
  const updateGuests = useUpdateApprovedGuests(magicToken || '');
  const updateGuestListVisibility = useUpdateGuestListVisibility(magicToken || '');
  const isCompleted = isGuestEventCompleted(data?.event);

  // Post-session archive data (gallery, session notes, aggregated tasting
  // impressions). Fetched lazily for the post-event recap view. Returns
  // null silently if the host hasn't published post-session data yet.
  const { data: postSession } = useQuery({
    queryKey: ['guest-post-session', magicToken],
    queryFn: async () => {
      if (!magicToken) throw new Error('Missing reservation token');
      try {
        return await api.rsvp.getPostSession(magicToken);
      } catch {
        return null;
      }
    },
    enabled: !!magicToken && isCompleted,
    staleTime: 60_000,
  });

  // After the sit, a guest the host marked as come opens the same after-sit
  // page as a thank-you link: the teas to keep, a note, the Guest Book.
  const { data: afterSitCredential, isPending: afterSitPending, isError: afterSitError, refetch: retryAfterSit } = useQuery({
    queryKey: ['guest-after-sit', magicToken],
    queryFn: ({ signal }) => afterSitFromSeat(magicToken!, signal),
    enabled: !!magicToken && isCompleted,
    // The POST issues a link. A failed request can be retried by the guest.
    retry: false,
    refetchOnReconnect: false,
    staleTime: 10 * 60_000,
  });

  // The way in kept on this phone (H8). Opening any guest page removes what
  // was kept for a session that has ended; this page's own copy is read once,
  // for when there is no signal, and removed as soon as the server stops
  // giving this page the way.
  const [keptWay, setKeptWay] = useState<KeptWay | null>(() => (magicToken ? readKeptWay(magicToken) : null));
  useEffect(() => { void sweepEndedWays(); }, []);
  const wayGiven = Boolean(data && data.attendee.status === 'confirmed' && data.event.venueGuide);
  useEffect(() => {
    if (!data || !magicToken || wayGiven) return;
    void forgetWay(magicToken);
    setKeptWay(null);
  }, [data, magicToken, wayGiven]);

  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [guidelinesExpanded, setGuidelinesExpanded] = useState(false);
  const [showBriefing, setShowBriefing] = useState(false);
  const [showTasting, setShowTasting] = useState(true);
  const [notesValue, setNotesValue] = useState<string | null>(null);
  const [notesSaved, setNotesSaved] = useState(false);
  const [transitionBanner, setTransitionBanner] = useState<string | null>(null);
  const prevStatusRef = useRef<string | null>(null);
  const hasTriggeredBriefingRef = useRef(false);

  useEffect(() => {
    if (!data) return;
    const prev = prevStatusRef.current;
    const next = data.attendee.status;
    if ((prev === 'requested' || prev === 'waitlist') && next === 'confirmed') {
      setTransitionBanner('confirmed');
    } else if (prev === 'requested' && next === 'denied') {
      setTransitionBanner('denied');
    }
    prevStatusRef.current = next;
  }, [data?.attendee.status]);

  // Where the table stands now (shared/sessionEnd.ts): the page asks the
  // guest for nothing from the start on, and says plainly when the host
  // cancelled (review A9-3, A9-5, A9-6). Read again on each answer.
  const sessionTimes = data ? {
    event_date: data.event.eventDate, event_end_date: data.event.eventEndDate, timezone: data.event.timezone,
    lifecycle_status: data.event.lifecycleStatus, status: data.event.status,
  } : null;
  const moment: SessionMoment = sessionTimes ? sessionMoment(sessionTimes) : 'before';
  const tableCancelled = sessionTimes ? sessionCancelled(sessionTimes) : false;

  // ---- STORY CARDS BRIEFING ----
  // Show on first visit after confirmation if briefing cards exist, and only
  // before tea: nothing opens over the page while people are sitting.
  const hasBriefing = Array.isArray(data?.briefingCards) && data.briefingCards.length > 0;
  const canShowBriefing = moment === 'before' && !tableCancelled && data?.attendee.status === 'confirmed';
  const shouldShowBriefing = canShowBriefing && !data?.attendee.firstVisitBriefed && hasBriefing && !showBriefing;

  // Trigger briefing exactly once when the condition first becomes true.
  // Data is undefined on first mount, so this must re-evaluate when
  // `shouldShowBriefing` flips - the ref guards against re-showing.
  useEffect(() => {
    if (shouldShowBriefing && !hasTriggeredBriefingRef.current) {
      hasTriggeredBriefingRef.current = true;
      setShowBriefing(true);
    }
  }, [shouldShowBriefing]);

  // ---- No signal, with the way in kept on this phone ----
  // Only when there is truly no signal: the phone says it is offline, the
  // request is waiting for a connection, or it failed without any answer. An
  // answer from the server (a 4xx or 5xx) is not a lost signal, so the kept
  // way is not shown for it (audit A2 F7).
  const offline = fetchStatus === 'paused'
    || (typeof navigator !== 'undefined' && navigator.onLine === false)
    || (isError && !(error instanceof ApiError));
  if (!data && keptWay && offline) {
    return (
      <main className="page-bleed min-h-screen bg-tea-bg px-4 pt-8 pb-nav" data-kept-way>
        <div className="mx-auto max-w-lg">
          {keptWay.title && <h1 className="h1 mb-2">{keptWay.title}</h1>}
          <p className="body-light mb-6" role="status">No signal. This is the way in, kept on this phone.</p>
          {keptWay.address && <p className="mb-6 text-sm text-tea-text">{keptWay.address}</p>}
          <Suspense fallback={null}>
            <VenueGuide venueGuide={keptWay.guide} mapLink={keptWay.map_link ?? undefined} fromKept={magicToken} />
          </Suspense>
        </div>
      </main>
    );
  }

  // ---- Loading ----
  if (isLoading) {
    return (
      <div className="page-bleed min-h-screen bg-tea-bg flex items-center justify-center">
        <div className="text-center animate-pulse">
          <div className="w-12 h-12 rounded-full bg-tea-gold/10 mx-auto mb-4" />
          <div className="h-3 w-40 bg-tea-text-sec/10 rounded-md mx-auto" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="page-bleed min-h-screen bg-tea-bg flex items-center justify-center px-6">
        <div className="text-center max-w-md">
          <h1 className="h1 mb-4">Reservation not found</h1>
          <p className="body-light mb-8">
            {(error as Error)?.message || 'This link may be invalid or expired.'}
          </p>
          <button
            onClick={() => navigate('/')}
            className="btn-primary btn-primary-lg"
          >
            Return home
          </button>
        </div>
      </div>
    );
  }

  const { attendee, event, briefingCards } = data;
  const status = attendee.status;

  // Initialize local notes/guest state from attendee data on first load
  const currentNotes = notesValue ?? (attendee.notes || '');
  const currentPlusOne = attendee.plusOne ?? false;

  const handleCancel = () => {
    cancelRSVP.mutate(undefined, {
      onSuccess: () => setShowCancelConfirm(false),
    });
  };

  const dismissCancellation = () => {
    if (cancelRSVP.isPending) return;
    cancelRSVP.reset();
    setShowCancelConfirm(false);
  };

  const handleBriefingComplete = () => {
    setShowBriefing(false);
    markBriefed.mutate();
  };

  // ---- STORY CARDS BRIEFING ----
  if (canShowBriefing && showBriefing && briefingCards) {
    return (
      <StoryCardsBriefing
        cards={briefingCards}
        onComplete={handleBriefingComplete}
        eventTitle={event.title}
        eventDay={formatDay(event.eventDate, event.timezone)}
        flyerUrl={event.flyerImageUrl}
      />
    );
  }

  // ---- THE HOST CANCELLED THE TABLE ----
  // Whatever the seat said, the table is not happening: no ticket, no
  // calendar entry, nothing to claim (review A9-3).
  if (tableCancelled) {
    return <CancelledView attendee={attendee} event={event} tableCancelled />;
  }

  // ---- POST-EVENT ----
  if (isCompleted && afterSitPending) {
    return <div className="page-bleed min-h-screen bg-tea-bg" aria-busy="true" />;
  }
  if (isCompleted && afterSitCredential) {
    return (
      <main className="page-bleed min-h-screen bg-tea-bg pb-nav">
        <Suspense fallback={null}><AfterSitContent credential={afterSitCredential} onAddToCart={onAddToCart} /></Suspense>
      </main>
    );
  }
  if (isCompleted && afterSitError) {
    return (
      <div className="page-bleed min-h-screen bg-tea-bg px-6 py-6 pb-nav">
        <div className="mx-auto flex max-w-xl flex-wrap items-center gap-2">
          <p role="alert" className={TYPOGRAPHY_CLASSES.body}>Couldn’t open your recap.</p>
          <Button variant="secondary" type="button" className="tap-target" onClick={() => void retryAfterSit()}>Try again</Button>
        </div>
      </div>
    );
  }
  if (isCompleted) {
    return (
      <PostEventView
        data={data}
        magicToken={magicToken!}
        postSession={postSession as Record<string, unknown> | null | undefined}
        showTasting={showTasting}
        onShowTasting={() => setShowTasting(true)}
        onHideTasting={() => setShowTasting(false)}
      />
    );
  }

  // ---- STATUS-TRANSITION BANNER (injected at top of any status screen) ----
  const statusBanner = transitionBanner ? (
    <div
      role="status"
      aria-live="polite"
      className={`sticky top-[env(safe-area-inset-top)] z-10 px-4 py-3 text-center text-xs font-medium animate-[fadeIn_0.4s_ease-out] border-b border-tea-border ${
        transitionBanner === 'confirmed'
          ? 'bg-tea-gold/10 text-tea-text'
          : 'bg-tea-elevated text-tea-text-sec'
      }`}
    >
      {transitionBanner === 'confirmed'
        ? "You've been approved. Your seat is confirmed."
        : "Your request wasn't approved this time."}
    </div>
  ) : null;

  // ---- REQUESTED (pending approval) ----
  if (status === 'requested') {
    return <RequestedView attendee={attendee} event={event} />;
  }

  // ---- DENIED ----
  if (status === 'denied') {
    return (
      <DeniedView attendee={attendee} event={event} statusBanner={statusBanner}
        askAgain={{
          send: note => askAgain.mutate(note),
          sending: askAgain.isPending,
          failed: askAgain.isError ? 'That did not go through. Try again in a moment.' : null,
        }} />
    );
  }

  // ---- WAITLISTED ----
  if (status === 'waitlist') {
    return (
      <WaitlistView
        attendee={attendee}
        event={event}
        moment={moment}
        onClaimSeat={() => claimSeat.mutate()}
        claimPending={claimSeat.isPending}
        claimIsError={claimSeat.isError}
        claimError={claimSeat.error}
        showCancelConfirm={showCancelConfirm}
        onOpenCancelConfirm={() => setShowCancelConfirm(true)}
        onCloseCancelConfirm={dismissCancellation}
        onConfirmCancel={handleCancel}
        cancelPending={cancelRSVP.isPending}
        cancelFailed={cancelRSVP.isError}
      />
    );
  }

  // ---- CANCELLED ----
  if (status === 'cancelled') {
    return <CancelledView attendee={attendee} event={event} />;
  }

  // ---- CONFIRMED ----
  return (
    <ConfirmedView
      data={data}
      moment={moment}
      statusBanner={statusBanner}
      guidelinesExpanded={guidelinesExpanded}
      onToggleGuidelines={() => setGuidelinesExpanded(!guidelinesExpanded)}
      currentPlusOne={currentPlusOne}
      onTogglePlusOne={() => updateGuests.mutate({ plusOne: !currentPlusOne })}
      updateGuestsPending={updateGuests.isPending}
      updateGuestsIsError={updateGuests.isError}
      updateGuestsError={updateGuests.error}
      currentNotes={currentNotes}
      onChangeNotes={(value) => { setNotesValue(value); setNotesSaved(false); }}
      onSaveNotes={() => {
        updateNotes.mutate(currentNotes, {
          onSuccess: () => setNotesSaved(true),
        });
      }}
      notesSaved={notesSaved}
      updateNotesPending={updateNotes.isPending}
      updateNotesIsError={updateNotes.isError}
      updateNotesError={updateNotes.error}
      onToggleGuestListVisibility={(checked) => updateGuestListVisibility.mutate(checked)}
      updateVisibilityPending={updateGuestListVisibility.isPending}
      updateVisibilityIsError={updateGuestListVisibility.isError}
      updateVisibilityError={updateGuestListVisibility.error}
      showCancelConfirm={showCancelConfirm}
      onOpenCancelConfirm={() => setShowCancelConfirm(true)}
      onCloseCancelConfirm={dismissCancellation}
      onConfirmCancel={handleCancel}
      cancelPending={cancelRSVP.isPending}
      cancelFailed={cancelRSVP.isError}
    />
  );
};

export default GuestManagement;
