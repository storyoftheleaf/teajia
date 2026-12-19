import React, { useState, useEffect, useRef } from 'react';
import { PrintCardButton } from '../../components/events/PrintCardButton';
import { SessionPourLink } from '../../components/host/PourLink';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { useAdminBack } from '../hooks/useAdminBack';
import { useStepParam } from '../../hooks/useStepParam';
import { ArrowLeft, Check, Lock, Edit3, Loader2, Users, Clock, MapPin, Share2, Bell, Star, Upload, MoreHorizontal, X, ChevronDown, Save, ExternalLink } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useEvent, useAttendees, useTastingNotes } from '../hooks/useEventData';
import { Modal } from '../../components/shared/Modal';
import { Button } from '../../components/shared/Button';
import { useToast } from './Toast';
import { EventForm } from './EventForm';
import { AttendeeTable } from './AttendeeTable';
import { TeaMenuEditor } from './TeaMenuEditor';
import { NotificationPanel } from './NotificationPanel';
import { PostSessionEditor } from './PostSessionEditor';
import { GuestBookReview } from './GuestBookReview';
import { RecapPhotoReview } from './RecapPhotoReview';
import { TeaTableRecapControl } from './TeaTableRecapControl';
import { ApprovalCard } from './ApprovalCard';
import { BriefingCardsEditor } from './BriefingCardsEditor';
import { ReminderTimeline } from './ReminderTimeline';
import { ShareSheet } from './ShareSheet';
import { EventStatus, BriefingCard, TastingNote, Venue } from '../../types/events';
import { VenueManager } from './VenueManager';
import { STATUS_PILL_BASE, STATUS_PILL_VARIANTS, type StatusPillVariant } from '../constants';
import { AnchoredMenu } from '../../components/shared/AnchoredMenu';
import { ArticleEditorModal } from './ArticleEditorModal';
import type { ReviewedDbArticle } from '../../types';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';

const statusToVariant = (status: EventStatus): StatusPillVariant => {
  switch (status) {
    case 'active': return 'active';
    case 'archived': return 'archived';
    case 'completed': return 'success';
    case 'closed': return 'archived';
    case 'draft':
    default: return 'draft';
  }
};

type TabKey = 'requests' | 'attendees' | 'briefing' | 'tea-menu' | 'tasting-notes' | 'reminders' | 'notifications' | 'post-session' | 'venue' | 'interest';

// ── Feature 1: Promote event tasting note to tea review ──────────────────────

type VisibilityOption = 'private' | 'account' | 'network';

interface TastingNotesTabProps {
  notes: TastingNote[];
  eventId: string;
}

const TastingNotesTab: React.FC<TastingNotesTabProps> = ({ notes }) => {
  const { showToast } = useToast();
  const [promoting, setPromoting] = useState<string | null>(null);
  const [promoted, setPromoted] = useState<Set<string>>(new Set());
  const [confirmNote, setConfirmNote] = useState<TastingNote | null>(null);
  const [selectedVisibility, setSelectedVisibility] = useState<VisibilityOption>('account');
  const [batchPromoting, setBatchPromoting] = useState(false);

  if (notes.length === 0) {
    return (
      <div className="text-center py-12 text-tea-text-sec text-sm">
        <Star className="mx-auto mb-3 text-tea-text-dim" size={24} />
        <p>No tasting notes yet</p>
        <p className="text-xs text-tea-text-dim mt-1">Notes from guests appear here after they submit post-session feedback.</p>
      </div>
    );
  }

  const handlePromoteAll = async () => {
    const unpublished = notes.filter(n => !promoted.has(n.id) && !!n.teaName);
    if (unpublished.length === 0) return;
    setBatchPromoting(true);
    let successCount = 0;
    let failureCount = 0;
    for (const note of unpublished) {
      try {
        const teaKey = note.teaName!.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-');
        // The guest's words travel; their score is their own.
        await api.teaReviews.create({ tea_key: teaKey, visibility: 'account', notes: note.impression, status: 'submitted' });
        setPromoted(prev => new Set(prev).add(note.id));
        successCount++;
      } catch {
        failureCount++;
      }
    }
    setBatchPromoting(false);
    if (successCount > 0) showToast(`Published ${successCount} review${successCount > 1 ? 's' : ''}`, 'success');
    if (failureCount > 0) showToast(`${failureCount} attendee${failureCount > 1 ? 's' : ''} could not be promoted`, 'error');
    else if (successCount === 0) showToast('Failed to publish reviews', 'error');
  };

  const handlePromote = async (note: TastingNote, visibility: VisibilityOption) => {
    if (!note.teaName) {
      showToast('This note has no associated tea, cannot promote', 'error');
      return;
    }
    setPromoting(note.id);
    try {
      const teaKey = note.teaName
        .toLowerCase()
        .replace(/\s+/g, '-')
        .replace(/[^a-z0-9-]/g, '')
        .replace(/-+/g, '-');
      await api.teaReviews.create({
        tea_key: teaKey,
        visibility,
        notes: note.impression,
        status: 'submitted',
      });
      setPromoted(prev => new Set(prev).add(note.id));
      showToast('Published as tea review', 'success');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to publish';
      showToast(msg, 'error');
    } finally {
      setPromoting(null);
      setConfirmNote(null);
    }
  };

  return (
    <div className="space-y-3 max-w-2xl">
      {(() => {
        const unpublishedCount = notes.filter(n => !promoted.has(n.id) && !!n.teaName).length;
        return unpublishedCount > 1 ? (
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs text-tea-text-dim">{unpublishedCount} publishable notes</span>
            <button
              type="button"
              onClick={handlePromoteAll}
              disabled={batchPromoting}
              className="flex items-center gap-1.5 text-xs text-tea-text-sec hover:text-tea-gold transition-colors disabled:opacity-40"
            >
              {batchPromoting ? <Loader2 size={11} className="animate-spin" /> : <Upload size={11} />}
              Publish all as reviews
            </button>
          </div>
        ) : null;
      })()}
      {notes.map(note => {
        const isDone = promoted.has(note.id);
        return (
          <div
            key={note.id}
            className="py-4 border-b border-tea-border flex items-start gap-3"
          >
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <span className="text-xs font-medium text-tea-text">{note.attendeeName || 'Guest'}</span>
                {note.teaName && (
                  <span className="text-ui-10 text-tea-text-dim">· {note.teaName}</span>
                )}
                {note.isFavorite && (
                  <span className="text-ui-9 text-tea-gold/70 uppercase tracking-[0.1em]">Favorite</span>
                )}
              </div>
              {note.impression && (
                <p className="text-xs text-tea-text-sec italic leading-relaxed">{note.impression}</p>
              )}
            </div>

            {/* Promote action */}
            <div className="shrink-0">
              {isDone ? (
                <span className="flex items-center gap-1 text-ui-10 text-tea-gold">
                  <Check size={10} /> Published
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmNote(note)}
                  disabled={promoting === note.id || !note.teaName}
                  title={!note.teaName ? 'No tea linked, cannot publish' : 'Publish as tea review'}
                  className="flex items-center gap-1 text-ui-10 text-tea-text-sec hover:text-tea-gold transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {promoting === note.id
                    ? <Loader2 size={10} className="animate-spin" />
                    : <Upload size={10} />
                  }
                  Publish as review
                </button>
              )}
            </div>
          </div>
        );
      })}

      {/* Visibility confirmation modal */}
      <AnimatePresence>
        {confirmNote && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-modal flex items-center justify-center p-4"
          >
            <button type="button" aria-hidden onClick={() => setConfirmNote(null)} className="absolute inset-0 bg-tea-bg/70 backdrop-blur-[2px]" />
            <motion.div
              initial={{ scale: 0.95, y: 8 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 8 }}
              className="relative bg-tea-surface border border-tea-border rounded-xl shadow-2xl w-full max-w-sm"
            >
              <button
                onClick={() => setConfirmNote(null)}
                aria-label="Close"
                className="absolute top-4 right-4 text-tea-text-sec hover:text-tea-text transition-colors rounded-md p-1.5 tap-target"
              >
                <X size={16} />
              </button>
              <div className="px-6 pt-6 pb-3">
                <h3 className="h3 text-tea-text">Publish as tea review</h3>
                <p className="text-ui-13 text-tea-text-sec mt-1">
                  This will create a tea review from {confirmNote.attendeeName || 'Guest'}'s note
                  {confirmNote.teaName ? ` for ${confirmNote.teaName}` : ''}.
                </p>
              </div>

              <div className="px-6 pb-4 space-y-2">
                {(['private', 'account', 'network'] as VisibilityOption[]).map(v => (
                  <label key={v} className="flex items-center gap-3 cursor-pointer group">
                    <input
                      type="radio"
                      name="visibility"
                      value={v}
                      checked={selectedVisibility === v}
                      onChange={() => setSelectedVisibility(v)}
                      className="accent-tea-gold"
                    />
                    <span className="text-ui-13 text-tea-text capitalize">{v}</span>
                    <span className="text-ui-11 text-tea-text-dim">
                      {v === 'private' ? '(only you)' : v === 'account' ? '(your store only)' : '(visible across network)'}
                    </span>
                  </label>
                ))}
              </div>

              <div className="flex justify-between gap-2 px-6 py-4 border-t border-tea-border">
                <button
                  type="button"
                  onClick={() => setConfirmNote(null)}
                  className="px-2 py-1 text-xs text-tea-text-sec hover:text-tea-text transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handlePromote(confirmNote, selectedVisibility)}
                  disabled={!!promoting}
                  className="btn-primary"
                >
                  {promoting ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                  Publish
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

// ── End Feature 1 ────────────────────────────────────────────────────────────

function formatEventDate(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) +
      ' at ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  } catch {
    return dateStr;
  }
}

function FinishSessionAction({ eventId, refreshEvent }: {
  eventId: string;
  refreshEvent: () => Promise<unknown>;
}) {
  const { showToast } = useToast();
  const [confirming, setConfirming] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const close = () => { if (!finishing) setConfirming(false); };

  const finish = async () => {
    setFinishing(true);
    try {
      await api.events.update(eventId, { lifecycle_status: 'completed' });
      await refreshEvent();
      setConfirming(false);
      showToast('Session finished', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not finish session', 'error');
    } finally {
      setFinishing(false);
    }
  };

  return (
    <>
      <Button variant="plain"
        type="button"
        onClick={() => setConfirming(true)}
        className="tap-target flex items-center gap-1.5 text-ui-11 text-tea-text-sec hover:text-tea-text transition-colors"
      >
        <Check size={11} aria-hidden="true" />
        Finish session
      </Button>
      <Modal isOpen={confirming} onClose={close} title="Finish session?" initialFocus="container">
        <p className="px-6 pt-4 text-ui-13 text-tea-text-sec">Mark this session as completed.</p>
        <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4">
          <Button variant="plain" type="button" onClick={close} disabled={finishing} className="tap-target px-2 text-ui-13 text-tea-text-sec">
            Cancel
          </Button>
          <Button variant="plain"
            type="button"
            onClick={finish}
            disabled={finishing}
            className="tap-target inline-flex items-center gap-1.5 rounded-md cta-solid px-3 text-ui-13 font-semibold disabled:opacity-40"
          >
            {finishing && <Loader2 size={13} className="animate-spin" aria-hidden="true" />}
            Finish session
          </Button>
        </div>
      </Modal>
    </>
  );
}

export const EventDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  // A host sent here from their table's page goes back to it, not to the events list.
  const cameFrom = (useLocation().state as { backTo?: string } | null)?.backTo;
  const goBack = useAdminBack(cameFrom ?? '/admin/events');
  const { showToast } = useToast();
  const { data: event, isLoading, isPending, isFetching, isError, refetch: refetchEvent } = useEvent(id!);
  const { data: attendees = [], refetch: refetchAttendees } = useAttendees(id!);

  const [convertingInterest, setConvertingInterest] = useState(false);
  const { data: interestData, refetch: refetchInterest } = useQuery<{ signups: any[] }>({
    queryKey: ['event-interest', id],
    queryFn: () => api.events.getInterestSignups(id!),
    enabled: !!id,
    staleTime: 30_000,
  });
  const interestSignups = interestData?.signups ?? [];

  const handleConvertInterest = async () => {
    setConvertingInterest(true);
    try {
      const result: any = await api.events.convertInterestToRsvp(id!);
      showToast(`${result.converted ?? 0} signup${result.converted === 1 ? '' : 's'} converted to RSVPs`, 'success');
      refetchInterest();
      refetchAttendees();
    } catch (err: any) {
      showToast(err.message || 'Failed to convert', 'error');
    } finally {
      setConvertingInterest(false);
    }
  };

  const [tabParam, setTabParam] = useStepParam('tab');
  const VALID_TABS: TabKey[] = ['requests', 'attendees', 'tasting-notes', 'briefing', 'tea-menu', 'reminders', 'notifications', 'post-session', 'venue', 'interest'];
  const rawTab = tabParam as TabKey;
  const activeTab: TabKey = VALID_TABS.includes(rawTab) ? rawTab : 'requests';
  const setActiveTab = (key: TabKey) => { setTabParam(key); setOverflowOpen(false); };
  const [overflowOpen, setOverflowOpen] = useState(false);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [closingRsvp, setClosingRsvp] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [savingBriefing, setSavingBriefing] = useState(false);
  const [briefingCards, setBriefingCards] = useState<BriefingCard[] | null>(null);
  const [draftArticle, setDraftArticle] = useState<ReviewedDbArticle | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [draftExisting, setDraftExisting] = useState(false);
  const draftEventIdRef = useRef(id);

  useEffect(() => {
    draftEventIdRef.current = id;
    setDraftArticle(null);
    setDraftExisting(false);
    setDrafting(false);
  }, [id]);

  const handleCreateArticleDraft = async () => {
    if (!id) return;
    const eventId = id;
    setDrafting(true);
    try {
      const result = await api.events.createArticleDraft(eventId);
      if (draftEventIdRef.current !== eventId) return;
      setDraftExisting(result.existing);
      setDraftArticle(result.article);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not create the photo essay draft.', 'error');
    } finally {
      if (draftEventIdRef.current === eventId) setDrafting(false);
    }
  };

  // Venue tab state
  const [venues, setVenues] = useState<Venue[]>([]);
  const [selectedVenueId, setSelectedVenueId] = useState('');
  const [selectedSpaceIds, setSelectedSpaceIds] = useState<string[]>([]);
  const [savingVenue, setSavingVenue] = useState(false);
  const [isVenueManagerOpen, setIsVenueManagerOpen] = useState(false);
  const loadVenues = () => { api.venues.list().then(setVenues).catch(() => { showToast('Could not load venues', 'error'); }); };

  const { data: tastingNotes = [] } = useTastingNotes(id!);

  useEffect(() => {
    if (event) {
      setBriefingCards(event.briefingCards ?? []);
    }
  }, [event?.id]);

  useEffect(() => {
    loadVenues();
  }, []);

  useEffect(() => {
    if (event) {
      setSelectedVenueId(event.venueId ?? '');
      setSelectedSpaceIds(event.activeSpaceIds ?? []);
    }
  }, [event?.id]);


  if (isLoading || (isPending && !isError)) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="animate-spin text-tea-text-sec" size={24} />
      </div>
    );
  }
  if (isError || !event) {
    return (
      <div role="alert" className="mx-auto max-w-2xl p-6 pb-nav-gap">
        <div className="rounded-xl border border-tea-border bg-tea-surface p-6">
          <h2 className={`${TYPOGRAPHY_CLASSES.h3} text-tea-text`}>Event could not be loaded</h2>
          <p className={`${TYPOGRAPHY_CLASSES.bodyLight} mt-2 text-tea-text-sec`}>The event may have been removed, or the request failed. Try again or return to events.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" onClick={() => navigate('/admin/events')} className="tap-target rounded-md border border-tea-border px-4 py-2 text-tea-text-sec hover:text-tea-text">
              Back to events
            </button>
            <button type="button" onClick={() => { void refetchEvent(); }} disabled={isFetching} className="btn-primary tap-target">
              {isFetching ? 'Trying…' : 'Try again'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const localBriefingCards = briefingCards ?? event.briefingCards ?? [];

  const confirmedCount = attendees.filter(a => a.status === 'confirmed').length;
  const waitlistCount = attendees.filter(a => a.status === 'waitlist').length;
  const requestedCount = attendees.filter(a => a.status === 'requested').length;

  const selectedVenueObj = venues.find(v => v.id === selectedVenueId);

  const handleSaveVenue = async () => {
    setSavingVenue(true);
    try {
      await api.events.update(event.id, {
        venue_id: selectedVenueId || null,
        active_space_ids: selectedSpaceIds.length > 0 ? JSON.stringify(selectedSpaceIds) : null,
        location_name: selectedVenueObj?.name || null,
        address_text: selectedVenueObj?.address || null,
        map_link: selectedVenueObj?.mapLink || null,
        area_hint: selectedVenueObj?.areaHint || null,
      });
      showToast('Venue saved', 'success');
      refetchEvent();
    } catch (err: any) {
      showToast(err.message || 'Failed to save venue', 'error');
    } finally {
      setSavingVenue(false);
    }
  };

  const handleSaveBriefing = async () => {
    setSavingBriefing(true);
    try {
      await api.events.update(event.id, {
        briefing_cards: JSON.stringify(localBriefingCards),
      });
      showToast('Briefing cards saved', 'success');
      refetchEvent();
    } catch (err: any) {
      showToast(err.message || 'Failed to save', 'error');
    } finally {
      setSavingBriefing(false);
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent, index: number) => {
    const last = PRIMARY_TABS.length - 1;
    let next = -1;
    if (e.key === 'ArrowRight') next = index === last ? 0 : index + 1;
    else if (e.key === 'ArrowLeft') next = index === 0 ? last : index - 1;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = last;
    if (next < 0) return;
    e.preventDefault();
    setActiveTab(PRIMARY_TABS[next].key);
    tabRefs.current[next]?.focus();
  };

  const PRIMARY_TABS: { key: TabKey; label: string; badge?: number }[] = [
    { key: 'requests', label: 'Requests', badge: requestedCount },
    { key: 'attendees', label: 'Attendees' },
    { key: 'briefing', label: 'Briefing' },
    { key: 'tasting-notes', label: 'Tasting Notes', badge: tastingNotes.length || undefined },
  ];

  const OVERFLOW_TABS: { key: TabKey; label: string; badge?: number }[] = [
    { key: 'interest', label: 'Interest', badge: interestSignups.filter(s => !s.converted_at).length || undefined },
    { key: 'venue', label: 'Venue' },
    { key: 'tea-menu', label: 'Tea Menu' },
    { key: 'reminders', label: 'Reminders' },
    { key: 'notifications', label: 'Notifications' },
    { key: 'post-session', label: 'Post-Session' },
  ];

  const overflowActive = OVERFLOW_TABS.some(t => t.key === activeTab);

  return (
    <div className="min-w-0 p-6 pb-nav-gap max-w-3xl mx-auto">
      {/* Back button */}
      <button
        onClick={cameFrom ? goBack : () => navigate('/admin/events')}
        className="tap-target flex items-center gap-1.5 text-xs text-tea-text-sec hover:text-tea-text transition-colors mb-4"
      >
        <ArrowLeft size={14} /> <span>{cameFrom ? 'Your table' : 'Events'}</span>
      </button>

      {/* Hero block, surface card */}
      <div className="bg-tea-surface border border-tea-border rounded-xl p-5 mb-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex-1 min-w-0 basis-full sm:basis-auto">
            <div className="label-caps text-tea-text-dim mb-1">
              {new Date(event.eventDate).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase()}
            </div>
            <h1 className="h2 text-tea-text mb-1 break-words">{event.title}</h1>
            {event.subtitle && (
              <p className="font-body italic text-ui-15 text-tea-text-sec mb-2 leading-snug">{event.subtitle}</p>
            )}
            <div className="flex items-center gap-4 text-ui-12 text-tea-text-dim flex-wrap mt-2">
              <span className="flex items-center gap-1">
                <Clock size={12} />
                {formatEventDate(event.eventDate)}
              </span>
              {(event.areaHint || event.locationName) && (
                <span className="flex items-center gap-1">
                  <MapPin size={12} />
                  {event.areaHint ?? event.locationName}
                </span>
              )}
              {requestedCount > 0 && (
                <span className="flex items-center gap-1 text-tea-gold">
                  <Bell size={10} className="shrink-0" />
                  {requestedCount} pending
                </span>
              )}
            </div>
          </div>

          <div className="flex max-w-full flex-wrap items-center gap-3 sm:flex-col sm:items-end">
            <span className={`${STATUS_PILL_BASE} ${STATUS_PILL_VARIANTS[statusToVariant(event.status)]}`}>
              {event.status}
            </span>
            <div className="flex items-center gap-3 flex-wrap justify-end">
              {event.lifecycleStatus !== 'cancelled' && event.lifecycleStatus !== 'archived' && (
                <SessionPourLink sessionId={event.id} day={String(event.eventDate).slice(0, 10)} />
              )}
              <a
                href={`/event/${event.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="tap-target flex items-center gap-1.5 text-xs text-tea-text-sec hover:text-tea-text transition-colors"
              >
                <ExternalLink size={12} /> Preview
              </a>
              <button
                onClick={() => setIsShareOpen(true)}
                className="tap-target flex items-center gap-1.5 text-xs text-tea-text-sec hover:text-tea-text transition-colors"
              >
                <Share2 size={12} /> Share
              </button>
              {event.slug && event.publicVisibility === 'public' && event.status === 'active' && (
                <PrintCardButton slug={event.slug} />
              )}
              <button
                onClick={() => setIsEditOpen(true)}
                className="tap-target flex items-center gap-1.5 text-xs text-tea-text-sec hover:text-tea-text transition-colors"
              >
                <Edit3 size={12} /> Edit
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Header, capacity + quick actions */}
      <div className="mb-6">
        {/* Capacity bar */}
        <div className="mb-4 space-y-2">
          <div className="flex items-center gap-3">
            {/* Three-segment bar */}
            <div className="flex-1 max-w-[300px]">
              <div
                role="img"
                aria-label={`${confirmedCount} of ${event.totalCapacity} confirmed, ${requestedCount} pending, ${waitlistCount} waitlisted`}
                className="h-2 bg-tea-bg rounded-full overflow-hidden flex"
              >
                {/* Confirmed, solid gold */}
                <div
                  className="h-full bg-tea-gold transition-all duration-500 flex-shrink-0"
                  style={{ width: `${event.totalCapacity > 0 ? Math.min((confirmedCount / event.totalCapacity) * 100, 100) : 0}%` }}
                />
                {/* Pending approval: lighter, dashed-pattern via repeating gradient */}
                <div
                  className="h-full flex-shrink-0 transition-all duration-500"
                  style={{
                    width: `${event.totalCapacity > 0 ? Math.min((requestedCount / event.totalCapacity) * 100, 100 - Math.min((confirmedCount / event.totalCapacity) * 100, 100)) : 0}%`,
                    background: 'repeating-linear-gradient(90deg, var(--tea-gold) 0px, var(--tea-gold) 3px, transparent 3px, transparent 7px)',
                    opacity: 0.45,
                  }}
                />
                {/* Waitlist, dimmest */}
                <div
                  className="h-full bg-tea-text-sec/25 flex-shrink-0 transition-all duration-500"
                  style={{ width: `${event.totalCapacity > 0 ? Math.min((waitlistCount / event.totalCapacity) * 100, Math.max(0, 100 - Math.min(((confirmedCount + requestedCount) / event.totalCapacity) * 100, 100))) : 0}%` }}
                />
              </div>
            </div>
            <div className="flex items-center gap-3 text-xs text-tea-text-sec flex-wrap">
              <span className="flex items-center gap-1">
                <Users size={11} />
                {confirmedCount}/{event.totalCapacity}
              </span>
              {requestedCount > 0 && (
                <span className="text-tea-text-sec">+{requestedCount} pending</span>
              )}
              {waitlistCount > 0 && (
                <span className="text-tea-text-dim">+{waitlistCount} waitlist</span>
              )}
            </div>
          </div>
          {/* Legend */}
          <div className="flex flex-wrap items-center gap-4 text-ui-10 text-tea-text-dim font-mono">
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-6 h-1.5 rounded-md bg-tea-gold" />
              Confirmed
            </span>
            <span className="flex items-center gap-1.5">
              <span
                className="inline-block w-6 h-1.5 rounded-md"
                style={{ background: 'repeating-linear-gradient(90deg, var(--tea-gold) 0px, var(--tea-gold) 2px, transparent 2px, transparent 5px)', opacity: 0.7 }}
              />
              Pending
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-6 h-1.5 rounded-md bg-tea-text-sec/40" />
              Waitlist
            </span>
          </div>
        </div>

        {/* Quick Actions */}
        {event.status === 'active' && (
          <div className="flex flex-wrap gap-4 pt-1">
            <button
              onClick={() => setConfirmClose(true)}
              disabled={closingRsvp}
              className="tap-target flex items-center gap-1.5 text-ui-11 text-tea-text-sec hover:text-tea-text transition-colors"
            >
              {closingRsvp ? <Loader2 size={11} className="animate-spin" /> : <Lock size={11} />}
              Close RSVP
            </button>
          </div>
        )}
        {event.lifecycleStatus === 'registration_closed' && (
          <div className="flex flex-wrap gap-4 pt-1">
            <FinishSessionAction key={event.id} eventId={event.id} refreshEvent={refetchEvent} />
          </div>
        )}
      </div>

      {/* Hairline divider separating header from tabs */}
      <div className="w-full h-px bg-tea-border mb-6" />

      {/* Tab Navigation */}
      <div
        role="tablist"
        aria-label="Event sections"
        className="flex flex-wrap items-end gap-0.5 border-b border-tea-border mb-6"
      >
        {PRIMARY_TABS.map((tab, index) => (
          <Button variant="plain" type="button"
            key={tab.key}
            ref={el => { tabRefs.current[index] = el; }}
            role="tab"
            id={`event-tab-${tab.key}`}
            aria-selected={activeTab === tab.key}
            aria-controls="event-tabpanel"
            tabIndex={activeTab === tab.key ? 0 : -1}
            onClick={() => setActiveTab(tab.key)}
            onKeyDown={e => handleTabKeyDown(e, index)}
            className={`tap-target relative flex-shrink-0 items-center gap-1.5 px-3 md:px-4 py-2.5 text-xs md:text-sm transition-colors border-b-2 -mb-px whitespace-nowrap ${
              activeTab === tab.key
                ? 'border-tea-gold text-tea-gold'
                : 'border-transparent text-tea-text-sec hover:text-tea-text'
            }`}
          >
            {tab.label}
            {tab.badge !== undefined && tab.badge > 0 && (
              <span className={`text-ui-10 font-mono leading-none ${
                activeTab === tab.key ? 'text-tea-gold' : 'text-tea-text-sec'
              }`}>
                {tab.badge}
              </span>
            )}
          </Button>
        ))}

        {/* Overflow menu */}
        <div className="ml-auto">
          <AnchoredMenu
            align="right"
            width={140}
            open={overflowOpen}
            onOpenChange={setOverflowOpen}
            trigger={(props) => (
              <Button variant="plain" type="button"
                {...props}
                aria-label="More tabs"
                className={`tap-target flex-shrink-0 items-center gap-1 px-3 py-2.5 text-xs transition-colors border-b-2 -mb-px whitespace-nowrap ${
                  overflowActive
                    ? 'border-tea-gold text-tea-gold'
                    : 'border-transparent text-tea-text-sec hover:text-tea-text'
                }`}
              >
                <MoreHorizontal size={14} />
                {overflowActive && (
                  <span className="text-ui-10">
                    {OVERFLOW_TABS.find(t => t.key === activeTab)?.label}
                  </span>
                )}
              </Button>
            )}
          >
            {(close) => (
              <>
                {OVERFLOW_TABS.map(tab => (
                  <Button variant="plain" type="button"
                    key={tab.key}
                    role="menuitem"
                    onClick={() => { setActiveTab(tab.key); close(); }}
                    className={`tap-target w-full text-left px-4 py-2 text-xs transition-colors items-center justify-between gap-3 ${
                      activeTab === tab.key
                        ? 'text-tea-gold bg-tea-gold/10'
                        : 'text-tea-text-sec hover:text-tea-text hover:bg-tea-elevated'
                    }`}
                  >
                    {tab.label}
                    {(tab as any).badge > 0 && (
                      <span className="text-ui-10 font-mono text-tea-gold leading-none">
                        {(tab as any).badge}
                      </span>
                    )}
                  </Button>
                ))}
              </>
            )}
          </AnchoredMenu>
        </div>
      </div>

      {/* Tab Content */}
      <motion.div
        key={activeTab}
        role="tabpanel"
        id="event-tabpanel"
        tabIndex={0}
        aria-labelledby={`event-tab-${activeTab}`}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
      >
        {/* ── Requests tab ── */}
        {activeTab === 'requests' && (
          <div>
            {requestedCount === 0 ? (
              <div className="text-center py-12 text-tea-text-sec text-sm">
                <Bell className="mx-auto mb-3 text-tea-text-dim" size={24} />
                <p>No pending requests</p>
              </div>
            ) : (
              <div className="space-y-3 max-w-xl">
                {attendees
                  .filter(a => a.status === 'requested')
                  .map(attendee => (
                    <ApprovalCard
                      key={attendee.id}
                      attendee={attendee}
                      onRefresh={refetchAttendees}
                    />
                  ))
                }
              </div>
            )}
          </div>
        )}

        {/* ── Attendees tab ── */}
        {activeTab === 'attendees' && (
          attendees.length === 0 ? (
            <div className="text-center py-12 text-tea-text-sec text-sm">
              <Users className="mx-auto mb-3 text-tea-text-dim" size={24} />
              <p>No attendees yet</p>
              <p className="text-xs text-tea-text-dim mt-1">Confirmed and waitlisted guests will appear here.</p>
            </div>
          ) : (
            <AttendeeTable
              attendees={attendees}
              eventId={event.id}
              showGuestLinks={event.lifecycleStatus === 'completed'}
              onRefresh={refetchAttendees}
            />
          )
        )}

        {/* ── Briefing tab ── */}
        {activeTab === 'briefing' && (
          <div className="max-w-xl space-y-4">
            <BriefingCardsEditor
              cards={localBriefingCards}
              onChange={setBriefingCards}
              saving={savingBriefing}
            />
            {localBriefingCards.length > 0 && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveBriefing}
                  disabled={savingBriefing}
                  className="btn-primary tap-target"
                >
                  {savingBriefing ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                  Save Briefing Cards
                </button>
              </div>
            )}
          </div>
        )}

        {/* ── Reminders tab ── */}
        {activeTab === 'reminders' && (
          <div className="max-w-xl">
            <ReminderTimeline event={event} />
          </div>
        )}

        {/* ── Notifications tab ── */}
        {activeTab === 'notifications' && (
          <NotificationPanel eventId={event.id} event={event} />
        )}

        {/* ── Tea Menu tab ── */}
        {activeTab === 'tea-menu' && (
          <TeaMenuEditor eventId={event.id} />
        )}

        {/* ── Tasting Notes tab ── */}
        {activeTab === 'tasting-notes' && (
          <TastingNotesTab notes={tastingNotes} eventId={event.id} />
        )}

        {/* ── Post-Session tab ── */}
        {activeTab === 'post-session' && (
          <div className="space-y-6">
            <PostSessionEditor
              key={event.id}
              eventId={event.id}
              canShareAttendeeRecap={event.lifecycleStatus === 'completed' && event.recapStatus !== 'published'}
            />
            {event.recapStatus === 'published' && <TeaTableRecapControl eventId={event.id} />}
            <section aria-labelledby="photo-essay-draft-heading" className="rounded-md border border-tea-border bg-tea-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 id="photo-essay-draft-heading" className="text-ui-14 font-medium text-tea-text">Event photo essay</h3>
                  <p className="mt-1 text-ui-12 text-tea-text-sec">Turn the saved gallery and session notes into an editable draft.</p>
                </div>
                <button
                  type="button"
                  onClick={handleCreateArticleDraft}
                  disabled={drafting}
                  className="btn-primary tap-target"
                >
                  {drafting ? <Loader2 size={13} className="animate-spin" /> : <Edit3 size={13} />}
                  {draftExisting
                    ? draftArticle?.status === 'draft' ? 'Open existing draft' : 'Open existing article'
                    : 'Create photo essay draft'}
                </button>
              </div>
              {draftExisting && (
                <p className="mt-3 border-t border-tea-border pt-3 text-ui-12 text-tea-text-sec">
                  {draftArticle?.status === 'draft'
                    ? 'An article draft already exists for this event. Open existing draft.'
                    : 'An article already exists for this event. Open existing article.'}
                </p>
              )}
            </section>
            {(event.lifecycleStatus === 'completed' || event.lifecycleStatus === 'archived') && (
              <>
                <GuestBookReview eventId={event.id} />
                <RecapPhotoReview eventId={event.id} />
              </>
            )}
          </div>
        )}

        {/* ── Interest tab ── */}
        {activeTab === 'interest' && (
          <div className="max-w-xl">
            <div className="flex items-center justify-between mb-5">
              <div>
                <p className="text-sm text-tea-text font-medium">
                  {interestSignups.length} {interestSignups.length === 1 ? 'person' : 'people'} expressed interest
                </p>
                <p className="text-xs text-tea-text-sec mt-0.5">
                  {interestSignups.filter(s => s.converted_at).length} already converted · {interestSignups.filter(s => !s.converted_at).length} pending
                </p>
              </div>
              {interestSignups.filter(s => !s.converted_at).length > 0 && (
                <button
                  type="button"
                  onClick={handleConvertInterest}
                  disabled={convertingInterest}
                  className="flex items-center gap-1.5 text-xs text-tea-gold hover:text-tea-gold-lt transition-colors disabled:opacity-50"
                >
                  {convertingInterest ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />}
                  Convert to RSVPs
                </button>
              )}
            </div>

            {interestSignups.length === 0 ? (
              <div className="text-center py-12 text-tea-text-sec text-sm">
                <Bell className="mx-auto mb-3 text-tea-text-dim" size={24} />
                <p>No interest signups yet</p>
                <p className="text-xs text-tea-text-dim mt-1">People who submit the "notify me" form will appear here.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {interestSignups.map((s: any) => (
                  <div
                    key={s.id}
                    className={`flex items-center justify-between gap-3 py-3 border-b border-tea-border ${
                      s.converted_at ? 'opacity-50' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm text-tea-text truncate">{s.name || '—'}</p>
                      <p className="text-xs text-tea-text-sec mt-0.5">{s.phone || s.email || '—'}</p>
                    </div>
                    {s.converted_at ? (
                      <span className={`${STATUS_PILL_BASE} ${STATUS_PILL_VARIANTS.archived} shrink-0`}>Converted</span>
                    ) : (
                      <span className={`${STATUS_PILL_BASE} ${STATUS_PILL_VARIANTS.active} shrink-0`}>Pending</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── Venue tab ── */}
        {activeTab === 'venue' && (
          <div className="relative max-w-xl space-y-6">
            {/* Venue picker */}
            {venues.length === 0 ? (
              <div className="flex items-center justify-between py-2">
                <p className="text-xs text-tea-text-dim">No venues configured yet.</p>
                <button
                  type="button"
                  onClick={() => setIsVenueManagerOpen(true)}
                  className="flex items-center gap-1.5 text-xs text-tea-gold hover:text-tea-gold-lt transition-colors"
                >
                  <MapPin size={11} />
                  Add venue
                </button>
              </div>
            ) : (
              <>
                <div>
                  <label className="label-caps text-tea-text-sec block mb-1.5">Venue</label>
                  <div className="relative">
                    <MapPin size={12} className="absolute left-0 top-1/2 -translate-y-1/2 text-tea-text-sec" />
                    <select
                      value={selectedVenueId}
                      onChange={(e) => { setSelectedVenueId(e.target.value); setSelectedSpaceIds([]); }}
                      className="w-full border-b border-tea-border bg-transparent focus:border-tea-gold outline-none text-sm text-tea-text py-2 pl-5 appearance-none cursor-pointer [color-scheme:dark]"
                    >
                      <option value="">No venue assigned…</option>
                      {venues.map(v => (
                        <option key={v.id} value={v.id}>{v.name}</option>
                      ))}
                    </select>
                    <ChevronDown size={12} className="absolute right-0 top-1/2 -translate-y-1/2 text-tea-text-sec pointer-events-none" />
                  </div>
                </div>

                {/* Space picker */}
                {selectedVenueObj && selectedVenueObj.spaces.length > 0 && (
                  <div className="space-y-2">
                    <p className="label-caps text-tea-text-sec">Spaces</p>
                    {selectedSpaceIds.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {selectedVenueObj.spaces.filter(s => selectedSpaceIds.includes(s.id)).map(s => (
                          <span key={s.id} className="inline-flex items-center gap-1 text-ui-11 text-tea-gold">
                            {s.name} · {s.capacity}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="space-y-2">
                      {selectedVenueObj.spaces.map(space => {
                        const active = selectedSpaceIds.includes(space.id);
                        return (
                          <button
                            key={space.id}
                            type="button"
                            onClick={() => setSelectedSpaceIds(prev =>
                              prev.includes(space.id) ? prev.filter(id => id !== space.id) : [...prev, space.id]
                            )}
                            className={`w-full flex items-start gap-3 p-3 rounded-md border text-left transition-colors ${
                              active ? 'border-tea-gold/50 bg-tea-gold/5 text-tea-text' : 'border-tea-border text-tea-text-sec'
                            }`}
                          >
                            {space.photos[0] ? (
                              <div className="w-14 h-14 rounded overflow-hidden border border-tea-border flex-shrink-0">
                                <img src={space.photos[0]} alt={space.name} className="w-full h-full object-cover" loading="lazy" />
                              </div>
                            ) : (
                              <div className="w-14 h-14 rounded border border-dashed border-tea-border flex items-center justify-center flex-shrink-0">
                                <MapPin size={14} className="text-tea-text-dim" />
                              </div>
                            )}
                            <div className="flex-1 min-w-0">
                              <p className={`text-sm font-medium ${active ? 'text-tea-text' : 'text-tea-text-sec'}`}>{space.name}</p>
                              <p className="text-ui-11 text-tea-text-dim mt-0.5">{space.capacity} seats</p>
                              {space.description && (
                                <p className="text-ui-11 text-tea-text-dim mt-1 line-clamp-1">{space.description}</p>
                              )}
                            </div>
                            <div className={`w-4 h-4 rounded-md border flex-shrink-0 mt-0.5 flex items-center justify-center transition-colors ${
                              active ? 'bg-tea-gold border-tea-gold' : 'border-tea-border'
                            }`}>
                              {active && <span className="text-tea-bg text-ui-10 font-semibold leading-none">✓</span>}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {selectedVenueObj && selectedVenueObj.spaces.length === 0 && (
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-tea-text-dim">This venue has no spaces yet.</p>
                    <button
                      type="button"
                      onClick={() => setIsVenueManagerOpen(true)}
                      className="flex items-center gap-1.5 text-xs text-tea-gold hover:text-tea-gold-lt transition-colors"
                    >
                      <MapPin size={11} />
                      Add spaces
                    </button>
                  </div>
                )}
              </>
            )}

            {/* Venue profile: photos + links */}
            {selectedVenueObj && (selectedVenueObj.photos.length > 0 || selectedVenueObj.website || selectedVenueObj.instagram) && (
              <div className="space-y-3 pt-2">
                <p className="label-caps text-tea-text-sec">Venue Profile</p>
                {/* Profile links */}
                {(selectedVenueObj.website || selectedVenueObj.instagram) && (
                  <div className="flex items-center gap-4 flex-wrap">
                    {selectedVenueObj.website && (
                      <a href={selectedVenueObj.website} target="_blank" rel="noopener noreferrer" className="text-xs text-tea-gold hover:text-tea-gold-lt transition-colors">
                        {selectedVenueObj.website.replace(/^https?:\/\//, '')}
                      </a>
                    )}
                    {selectedVenueObj.instagram && (
                      <span className="text-xs text-tea-text-sec">
                        {selectedVenueObj.instagram.startsWith('@') ? selectedVenueObj.instagram : `@${selectedVenueObj.instagram}`}
                      </span>
                    )}
                  </div>
                )}
                {/* Photos: hero + gallery */}
                {selectedVenueObj.photos.length > 0 && (
                  <div className="space-y-2">
                    {/* Hero */}
                    <div className="w-full aspect-[16/9] rounded-md overflow-hidden border border-tea-border">
                      <img src={selectedVenueObj.photos[0]} alt={selectedVenueObj.name} className="w-full h-full object-cover" loading="lazy" />
                    </div>
                    {/* Event vibe thumbnails */}
                    {selectedVenueObj.photos.length > 1 && (
                      <div className="flex gap-2 flex-wrap">
                        {selectedVenueObj.photos.slice(1).map((url, i) => (
                          <div key={i} className="w-20 h-20 rounded overflow-hidden border border-tea-border flex-shrink-0">
                            <img src={url} alt="" className="w-full h-full object-cover" loading="lazy" />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Footer: manage venues + save */}
            <div className="flex items-center justify-between pt-2 border-t border-tea-border">
              <button
                type="button"
                onClick={() => setIsVenueManagerOpen(true)}
                className="text-xs text-tea-text-sec hover:text-tea-text transition-colors"
              >
                Manage venues
              </button>
              <button
                type="button"
                onClick={handleSaveVenue}
                disabled={savingVenue}
                className="btn-primary"
              >
                {savingVenue ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                Save Venue
              </button>
            </div>

            {/* Venue Manager overlay */}
            <Modal
              isOpen={isVenueManagerOpen}
              onClose={() => { setIsVenueManagerOpen(false); loadVenues(); }}
              title="Manage Venues"
              variant="panel"
            >
              <div className="flex-1 overflow-y-auto">
                <VenueManager />
              </div>
            </Modal>
          </div>
        )}
      </motion.div>

      {/* Close RSVP confirmation modal */}
      <AnimatePresence>
        {confirmClose && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-modal flex items-center justify-center p-4"
          >
            <button type="button" aria-hidden onClick={() => setConfirmClose(false)} className="absolute inset-0 bg-tea-bg/70 backdrop-blur-[2px]" />
            <motion.div
              initial={{ scale: 0.95, y: 8 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 8 }}
              className="relative bg-tea-surface border border-tea-border rounded-xl shadow-2xl w-full max-w-sm"
            >
              <button
                onClick={() => setConfirmClose(false)}
                aria-label="Close"
                className="absolute top-4 right-4 text-tea-text-sec hover:text-tea-text transition-colors rounded-md p-1.5 tap-target"
              >
                <X size={16} />
              </button>
              <div className="px-6 pt-6 pb-3">
                <h3 className="h3 text-tea-text">Close RSVPs?</h3>
                <p className="text-ui-13 text-tea-text-sec mt-1">Guests will no longer be able to register. Existing requests are unaffected.</p>
              </div>
              <div className="flex justify-between gap-2 px-6 py-4 border-t border-tea-border">
                <button
                  type="button"
                  onClick={() => setConfirmClose(false)}
                  className="px-2 py-1 text-xs text-tea-text-sec hover:text-tea-text transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setConfirmClose(false);
                    setClosingRsvp(true);
                    try {
                      await api.events.update(event.id, { status: 'closed' });
                      refetchEvent();
                      showToast('RSVPs closed', 'success');
                    } catch (err: any) {
                      showToast(err.message || 'Failed to close', 'error');
                    } finally {
                      setClosingRsvp(false);
                    }
                  }}
                  disabled={closingRsvp}
                  className="btn-primary"
                >
                  {closingRsvp ? <Loader2 size={13} className="animate-spin" /> : <Lock size={13} />}
                  Confirm
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Edit Event Modal */}
      <EventForm
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        initialData={event}
        onSuccess={() => {
          refetchEvent();
          setIsEditOpen(false);
        }}
      />

      {/* Share Sheet */}
      {isShareOpen && (
        <ShareSheet
          isOpen={isShareOpen}
          onClose={() => setIsShareOpen(false)}
          event={event}
        />
      )}

      <ArticleEditorModal
        isOpen={!!draftArticle}
        initialData={draftArticle ?? undefined}
        sessionPhotoSlug={draftArticle ? event.slug : undefined}
        onClose={() => setDraftArticle(null)}
      />
    </div>
  );
};
