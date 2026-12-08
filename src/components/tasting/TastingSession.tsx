import { useCurateRedesign } from '../curate/curateRedesign';
import React, { useState, useCallback, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  Check, Leaf, Sparkles, Mic, Loader2,
  Heart, ThumbsUp, Minus, ThumbsDown, ShoppingCart,
  X, ChevronLeft, ChevronRight,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import type { TastingData, CustomerTasting, TastingRecord } from '../../types';
import { TastingNavigation } from './TastingNavigation';
import { TastingFlow, ALL_SECTIONS, type SectionId } from './TastingFlow';
import { useAppStore } from '../../lib/store';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { TastingExcerptOffer } from './TastingExcerptOffer';
import { persistTastingJournalEntry, syncTastingJournal } from '../../lib/tastingJournalSync';
import { injectTastingNote } from '../shared/NoteThread';
import { useNotesStore } from '../../lib/notesStore';
import { syncNotes } from '../../lib/notesSync';
import { api, hasToken } from '../../lib/api';
import { resolveTermLabel, resolveTermIcon } from '../../data/tastingTaxonomy';
import { CuratorNotesChoice } from './CuratorNotesChoice';
import { YourImpression, appendImpressionTranscript, sealEarlierDraft, updateImpressionNote } from './YourImpression';
import { TastingPhotographRow, NOTES_NOTICE } from './TastingPhotographRow';
import { TastingSequenceNav, type TastingSequence } from './TastingSequenceNav';
import { TastingShareStep } from './TastingShareStep';
import { useTastingPhotographs } from './useTastingPhotographs';
import { tastingNoteText } from './tastingNoteText';
import { hasJournalItemId } from './journalItemId';
import { tastingRecap } from './tastingRecap';
import { normalizeNotes, notesAsStrings } from '../../lib/noteEntries';
import { useScrollLock } from '../../hooks/useScrollLock';
import { useVoiceCapture } from '../../hooks/useVoiceCapture';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useAuth } from '../../hooks/useAuth';
import { discardReviewDraft, emptyReviewDraft, startReviewDraft, submitReviewDraft, type ReviewDraft } from './reviewDraft';

export interface TastingItem {
  id: string;
  name: string;
  type?: string;
  image?: string;
  /** Stamps sourceType on every journal entry automatically */
  sourceType?: TastingRecord['sourceType'];
  /** Exact shop product used for private photographs on a separate Journal subject. */
  photoProductId?: string;
  compassEntryId?: string;
  eventId?: string;
  eventTitle?: string;
  /** When set in adminMode, writes a live draft tea_review as the session progresses */
  teaKey?: string;
  /** Links the review back to the originating sample */
  sourceSampleId?: string;
  /**
   * When set, this is a fresh tasting on a tea that already has an entry. The
   * session opens with a blank profile (not pre-filled), and on save appends a
   * new TastingRecord to the entry instead of editing the note in place. The
   * string is the user-supplied reason ("different vessel", "aged a year", etc).
   */
  freshReason?: string;
  /** A specific journal tasting opened for editing. */
  journalRecord?: TastingRecord;
  collectionUnavailable?: boolean;
}

type Verdict = 'love' | 'like' | 'neutral' | 'pass';

const VERDICT_OPTIONS: {
  id: Verdict;
  label: string;
  icon: React.ComponentType<{ size?: number }>;
}[] = [
  { id: 'love',    label: 'Love it',  icon: Heart },
  { id: 'like',    label: 'Like it',  icon: ThumbsUp },
  { id: 'neutral', label: 'Neutral',  icon: Minus },
  { id: 'pass',    label: 'Dislike',     icon: ThumbsDown },
];


interface TastingSessionProps {
  /** Isolated design preview: save through onAfterSave only; no journal or API writes. */
  previewOnly?: boolean;
  item: TastingItem;
  onClose: () => void;
  /**
   * ADMIN ONLY: bypasses the journal entirely and writes to the product record.
   * When provided with adminMode=true, the journal is never touched.
   * Supports async saves. Errors are caught and surface in saveState.
   */
  onSave?: (data: TastingData, verdict?: Verdict, wouldBuy?: boolean) => void | Promise<void>;
  /**
   * CUSTOMER: fires after the journal write for domain-specific side effects
   * (e.g. updating the compass store entry, sample store).
   * Receives verdict + wouldBuy when set (sourcing flows).
   */
  onAfterSave?: (data: TastingData, verdict: Verdict | undefined, wouldBuy: boolean | undefined, record: Pick<TastingRecord, 'id' | 'createdAt'>) => void | Promise<void>;
  /** When true, onSave is the only write, and no journal entry is created */
  adminMode?: boolean;
  /** Pre-populate with existing tasting data (admin edit flows) */
  initialData?: TastingData;
  showVerdict?: boolean;
  onOrderTea?: (item: TastingItem) => void;
  /** Admin: opens the PO creation modal after a love/like verdict */
  onCreatePO?: () => void;
  /** Admin: receives generated description text for saving to product record */
  onWriteDescription?: (text: string) => void | Promise<void>;
  /** When true, creates a live draft tea_review even in non-adminMode (for admin co-tasting on SamplePage) */
  writeDraftReview?: boolean;
  /**
   * ADMIN ONLY: the form for editing the tea's own details (its name, year,
   * the words on its page). Passed in rather than built here so the customer
   * bundle never carries the admin editor. When present, the header offers a
   * way across to it.
   */
  detailsPanel?: React.ReactNode;
  /** Open straight on the details form instead of the tasting questions. */
  startOnDetails?: boolean;
  /**
   * Open straight on the notes workspace, mic ready. The product page uses this
   * so speaking about a tea is one tap from the tea, rather than an edit and
   * then a hunt along the taskbar for the NOTE word.
   */
  startOnNotes?: boolean;
  startOnWheel?: boolean;
  sequence?: TastingSequence;
  /** Private photographs on the exact tea from a saved sit. */
  privatePhotographs?: React.ReactNode;
  /**
   * Extra class on the overlay root. The session is portalled to the body, so a
   * surface that dresses it (Curate's `curate-v2`) cannot reach it by ancestry;
   * it passes its scope here. With none, the session is exactly as before.
   */
  className?: string;
  /**
   * Optional: one row under the top bar once the tasting is saved, where
   * "Saved" shows (Curate's "Do you want it?"). Nothing shows during the
   * tasting. `wantToPurchase` is the impression's "Want to purchase this".
   */
  endQuestion?: (context: { wantToPurchase: boolean }) => React.ReactNode;
  /**
   * Optional: each new number asks the session to close, as its X does, so
   * a browser Back that left the tasting still asks to save changes.
   */
  closeRequest?: number;
}

const TeaLeafRating: React.FC<{ rating: number }> = ({ rating }) => (
  <div className="flex items-center gap-0.5">
    {Array.from({ length: 5 }, (_, i) => (
      <Leaf key={i} size={14}
        className={i < rating ? 'text-tea-gold fill-tea-gold' : 'text-tea-text-dim'}
        style={{ opacity: i < rating ? 1 : 0.25 }}
      />
    ))}
  </div>
);

function generateDescription(data: TastingData): string {
  const parts: string[] = [];
  if (data.body?.length) parts.push(data.body.slice(0, 2).map(resolveTermLabel).filter(Boolean).join(', ') + ' body');
  if (data.flavor?.length) parts.push('notes of ' + data.flavor.slice(0, 3).map(resolveTermLabel).filter(Boolean).join(', '));
  if (data.cleanliness) parts.push(data.cleanliness + ' finish');
  if (data.huiGan) parts.push('hui gan');
  if (data.feeling?.length) parts.push(data.feeling.slice(0, 2).map(resolveTermLabel).filter(Boolean).join(', ') + ' effect');
  // A score is the taster's own. A description is read by shoppers, so it never carries one.
  return parts.length ? parts.join('. ') + '.' : '';
}

/**
 * A comparable fingerprint of a tasting, used only to answer "has anything
 * actually changed since this panel opened?".
 *
 * Key order and empty values are normalised away, because a zone that hands
 * back `{ flavor: [] }` on mount has changed nothing a person would recognise
 * as an edit. Without that, opening a tea you have already tasted and closing
 * it again would ask you to save work you never did, and a prompt that fires
 * when nothing changed teaches people to dismiss it without reading.
 */
function tastingFingerprint(value: unknown): string {
  const norm = (v: unknown): unknown => {
    if (v === null || v === undefined) return undefined;
    if (Array.isArray(v)) {
      const items = v.map(norm).filter(x => x !== undefined);
      return items.length ? items : undefined;
    }
    if (typeof v === 'object') {
      const out: Record<string, unknown> = {};
      for (const key of Object.keys(v as Record<string, unknown>).sort()) {
        const nv = norm((v as Record<string, unknown>)[key]);
        if (nv !== undefined) out[key] = nv;
      }
      return Object.keys(out).length ? out : undefined;
    }
    if (typeof v === 'string' && v.trim() === '') return undefined;
    return v;
  };
  return JSON.stringify(norm(value) ?? null);
}

export const TastingSession: React.FC<TastingSessionProps> = ({
  item, onClose, onSave, onAfterSave, adminMode = false, initialData, showVerdict = false, onOrderTea, onCreatePO, onWriteDescription, writeDraftReview = false,
  detailsPanel, startOnDetails = false, startOnWheel = false, sequence, className, privatePhotographs, previewOnly = false, endQuestion, closeRequest,
}) => {
  const { updateTasting, upsertTastingByProductId, activeAccountId, activeUserId, activeAccount, tastingJournal, favoriteTeas, toggleFavoriteTea } = useAppStore();
  const { addNote } = useNotesStore();
  const isGuest = !hasToken();

  // Existing entry for this product, if any. In the new model, opening
  // TastingSession on a tea you've tasted before edits the entry's note in
  // place (default) instead of creating a new journal row. A freshReason on
  // the item bypasses the pre-fill: this is the friction path for a fully
  // new tasting (different vessel, aged tea, etc.) that nests under the
  // same entry as a new TastingRecord.
  const existingEntry = React.useMemo(() => {
    if (previewOnly || adminMode || !item.id || initialData || item.journalRecord || item.sourceType === 'session' || (item.sourceType !== 'compass' && item.freshReason)) return null;
    const entry = tastingJournal.find(e => e.productId === item.id && !e.archived);
    const previousSource = entry?.tastings.at(-1)?.sourceType;
    return previousSource === 'session' || previousSource === 'event' ? null : entry ?? null;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- only on mount

  // One tasting per tea with notes as a dated list: a draft left from an earlier day is sealed as that day's note.
  const personalProductTasting = item.sourceType === 'product' && !adminMode && !previewOnly;
  const memberTeaTasting = (item.sourceType ?? item.journalRecord?.sourceType) === 'memberTea' && !adminMode && !previewOnly;
  const personalTasting = personalProductTasting || memberTeaTasting;
  const priorTasting = item.journalRecord?.tasting ?? initialData ?? existingEntry?.note.tasting ?? {};
  const legacyNote = personalTasting && existingEntry?.note.personalNote;
  const openedWith = sealEarlierDraft(legacyNote && !tastingNoteText(priorTasting).trim()
    ? updateImpressionNote(priorTasting, legacyNote) : priorTasting);
  const [tastingData, setTastingData] = useState<TastingData>(openedWith);
  // The opened or most recently saved state. Closing compares against this, not against
  // "is there any data at all", so a tea you have tasted before closes on the
  // first tap instead of asking about work you did in an earlier session.
  const baselineRef = useRef<string>(tastingFingerprint(openedWith));
  const [closePrompt, setClosePrompt] = useState(false);
  const pendingExit = useRef<{ action: () => void; continues: boolean } | null>(null);
  const closePromptRef = useFocusTrap<HTMLDivElement>(closePrompt, { initialFocus: '[data-close-prompt-save]' });
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  /*
   * A tasting written without an account lives in this browser and nowhere
   * else: it does not reach the shop, it does not survive a new phone, and it
   * is gone the day the browser is cleared. So the confirmation says that
   * plainly and offers the account, at the one moment the account is worth
   * something to them. Their work is already saved locally before they are
   * asked, and signing in merges it up, so nobody loses a tasting by saying no.
   */
  const guestTasting = !adminMode && !isAuthenticated;

  // Photographs belong to the signed-in person and to a shop tea. The same
  // camera, row and Share step serve every place this screen is opened.
  // A tasting opened on a Curate entry, a session, an event or a sample is not on a
  // shop tea, so the shop is not even asked: asking only earned a refusal.
  const onShopTea = !memberTeaTasting && (item.sourceType === undefined || item.sourceType === 'product');
  const photoProductId = item.photoProductId ?? item.journalRecord?.photoProductId ?? (onShopTea ? item.id : '');
  const familyAsked = isAuthenticated && !previewOnly && hasJournalItemId(photoProductId);
  const photographs = useTastingPhotographs({ productId: photoProductId, enabled: familyAsked });
  // Only a shop tea takes photographs and can be shared (plan decision 8). The
  // worker says which teas those are; until it has, nothing of the family shows.
  const familyEnabled = familyAsked && photographs.inShop;
  const [shareOpen, setShareOpen] = useState(false);
  const shareAskedRef = useRef(false);

  const [phase, setPhase] = useState<'tasting' | 'saved' | 'details'>(
    detailsPanel && startOnDetails ? 'details' : 'tasting',
  );

  useScrollLock(true);

  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const hasSavedReview = !!(guestTasting || onOrderTea || onCreatePO || onWriteDescription);
  // New Curate (Adrian, 2026-11-29): "Saved" itself opens the saved tasting, no extra row.
  const savedOpensReview = !!useCurateRedesign() && hasSavedReview;
  const [savedEntryId, setSavedEntryId] = useState<string | null>(null);

  // Live draft review (admin + teaKey only): Mode 3 async collaborative tasting
  const draftReviewRef = useRef<ReviewDraft>(emptyReviewDraft());
  // What the last successful store of this tasting held (see handleSave).
  const storedSaveKeyRef = useRef<string | null>(null);
  const recordIdentity = useRef<Pick<TastingRecord, 'id' | 'createdAt'> | null>(null);
  const draftDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedStateRef = useRef(saveState);
  useEffect(() => { savedStateRef.current = saveState; }, [saveState]);

  const [verdict, setVerdict] = useState<Verdict | null>(openedWith.impression ?? existingEntry?.note.verdict ?? null);
  const [wouldBuy, setWouldBuy] = useState(openedWith.wantToPurchase ?? existingEntry?.note.wouldBuy ?? false);

  // A reason supplied by the caller starts a separate record under the same tea.
  const freshReason = item.sourceType === 'compass' ? '' : item.freshReason?.trim() ?? '';

  const eventTasting = item.sourceType === 'event' || item.journalRecord?.sourceType === 'event';
  const journalForOffer = personalProductTasting && isAuthenticated
    ? tastingJournal.find(entry => entry.productId === item.id && !entry.archived && entry.synced)
    : undefined;
  const structuredTasting = item.sourceType === 'session';
  const privateJournalNotes = personalTasting || (item.journalRecord != null && !structuredTasting);
  const sessionRecord = item.journalRecord?.sourceType === 'session';
  const returnToQuick = eventTasting && startOnWheel;
  const eventTitle = item.eventTitle ?? item.journalRecord?.eventTitle;
  const [activeSectionId, setActiveSectionId] = useState<SectionId>(startOnWheel ? 'flavor' : 'body');
  const [showNote, setShowNote] = useState(!startOnWheel);
  const activeNavSection = showNote ? null : activeSectionId;
  const [contentReady, setContentReady] = useState(false);
  useEffect(() => {
    let nextFrame = 0;
    const firstFrame = requestAnimationFrame(() => {
      // Give the shell a paint before constructing the editing workspace.
      nextFrame = requestAnimationFrame(() => setContentReady(true));
    });
    return () => { cancelAnimationFrame(firstFrame); cancelAnimationFrame(nextFrame); };
  }, []);
  const [descriptionDraft, setDescriptionDraft] = useState('');
  const [savingDescription, setSavingDescription] = useState(false);
  const [sectionCounts, setSectionCounts] = useState<Record<SectionId, number>>({
    body: 0, state: 0, flavor: 0, appearance: 0,
  });

  const [reveal, setReveal] = useState<{word: string; sense?: 'taste' | 'aroma'; stamp: number}>();
  const latestData = useRef(tastingData);
  latestData.current = tastingData;
  const changeRef = useRef<(data: TastingData) => void>(() => {});
  const [voiceError, setVoiceError] = useState('');
  const [showSaveGuidance, setShowSaveGuidance] = useState(false);
  const silentVoice = useVoiceCapture({
    onTranscribed: text => {
      changeRef.current(appendImpressionTranscript(latestData.current, text));
      setShowNote(true);
    },
    onError: setVoiceError,
  });


  // Cleanup draft on unmount if session was abandoned (not saved)
  useEffect(() => {
    return () => {
      // Closing under the tasting (a route change, browser back) keeps it.
      const keeping = autosaveRef.current();
      if (!keeping && savedStateRef.current !== 'saved') {
        discardReviewDraft(draftReviewRef.current, id => api.teaReviews.remove(id));
      }
      if (draftDebounceRef.current) clearTimeout(draftDebounceRef.current);
    };
  }, []);

  // Draft-aware onChange: writes live state to tea_reviews when adminMode (or writeDraftReview) + teaKey
  const handleTastingChange = useCallback((data: TastingData) => {
    setTastingData(data);
    if (previewOnly || (!adminMode && !writeDraftReview) || !item.teaKey) return;

    const draft = draftReviewRef.current;
    const teaKey = item.teaKey;
    if (!draft.id && !draft.creating) {
      startReviewDraft(draft, () => api.teaReviews.create({
        tea_key: teaKey,
        source_sample_id: item.sourceSampleId,
        tasting: data as Record<string, unknown>,
        voice_notes: notesAsStrings(data),
        status: 'draft',
        visibility: 'network',
      }));
    } else if (draft.id) {
      if (draftDebounceRef.current) clearTimeout(draftDebounceRef.current);
      draftDebounceRef.current = setTimeout(() => {
        if (draft.id) {
          api.teaReviews.update(draft.id, {
            tasting: data as Record<string, unknown>,
            voice_notes: notesAsStrings(data),
          }).catch(() => {});
        }
      }, 2000);
    }
  }, [previewOnly, adminMode, writeDraftReview, item.teaKey, item.sourceSampleId]);

  changeRef.current = handleTastingChange;

  const hasArrayNotes = Object.values(tastingData).some(arr => Array.isArray(arr) && arr.length > 0);
  const hasCaptureData =
    Object.values(tastingData.sensoryCustom ?? {}).some(words => words.length > 0) ||
    tastingData.storageCharacter != null ||
    tastingData.impression != null || tastingData.wantToPurchase != null || tastingData.inCollection != null ||
    tastingData.quality != null ||
    item.journalRecord?.sessionFavorite === true || !!item.journalRecord?.sessionSharedNote?.trim() ||
    tastingData.cleanliness != null ||
    tastingData.clarity != null ||
    tastingData.huiGan != null ||
    tastingData.tangGan != null ||
    (tastingData.notes?.length ?? 0) > 0;
  const hasNotes = hasArrayNotes || hasCaptureData;

  // In sourcing mode (showVerdict + !adminMode), verdict is required before saving
  const verdictRequired = showVerdict && !adminMode;
  const changedExisting = baselineRef.current !== tastingFingerprint({}) && tastingFingerprint(tastingData) !== baselineRef.current;
  const canSave = (hasNotes || changedExisting) && (saveState === 'idle' || saveState === 'error') && (!verdictRequired || verdict !== null);

  useEffect(() => {
    if (saveState === 'saved' && tastingFingerprint(tastingData) !== baselineRef.current) setSaveState('idle');
  }, [tastingData, saveState]);

  // Dirty means "different from the last saved state", which is the question the
  // close button needs answered.
  const isDirty =
    phase === 'tasting' &&
    tastingFingerprint(tastingData) !== baselineRef.current;

  // Leaving saves (Adrian, 2026-12-08: "When you leave the tasting page it
  // should auto save rather than ask"). The prompt is kept for the one case a
  // save cannot happen by itself: a sourcing tasting still waiting on its
  // verdict, or a save that just failed.
  const requestExit = useCallback((action: () => void, continues = false) => {
    if (saveState === 'saving') return;
    if (!isDirty) { action(); return; }
    pendingExit.current = { action, continues };
    if (canSave) { void saveAndCloseRef.current(); return; }
    // Nothing worth keeping (no notes, nothing changed from an empty start).
    if (!(verdictRequired && verdict === null) && !hasNotes && !changedExisting) { finishExitRef.current(); return; }
    setClosePrompt(true);
  }, [isDirty, saveState, canSave, verdictRequired, verdict, hasNotes, changedExisting]);
  const saveAndCloseRef = useRef<() => Promise<void>>(async () => {});
  const finishExitRef = useRef<() => void>(() => {});

  const handleCloseRequest = useCallback(() => requestExit(onClose), [requestExit, onClose]);
  const lastCloseRequest = useRef(closeRequest);
  useEffect(() => {
    if (closeRequest === lastCloseRequest.current) return;
    lastCloseRequest.current = closeRequest;
    handleCloseRequest();
  }, [closeRequest, handleCloseRequest]);
  const cancelExit = useCallback(() => {
    pendingExit.current = null;
    setClosePrompt(false);
  }, []);
  const finishExit = useCallback(() => {
    const action = pendingExit.current?.action ?? onClose;
    cancelExit();
    action();
  }, [cancelExit, onClose]);
  finishExitRef.current = finishExit;
  // The prompt's Discard is the one way to leave without keeping the work.
  const discardedRef = useRef(false);
  const discardAndExit = useCallback(() => {
    discardedRef.current = true;
    finishExit();
  }, [finishExit]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // Escape backs out of the prompt first, so it can never be the key that
      // throws away the work it is asking about.
      if (closePrompt) { cancelExit(); return; }
      handleCloseRequest();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [handleCloseRequest, closePrompt, cancelExit]);

  const handleSave = useCallback(async (): Promise<boolean> => {
    if (!canSave) return false;
    const identity = item.journalRecord ?? (recordIdentity.current ??= {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
    });
    if (previewOnly) {
      await onAfterSave?.(tastingData, verdict ?? undefined, wouldBuy, identity);
      baselineRef.current = tastingFingerprint(tastingData);
      setSaveState('saved');
      return true;
    }
    setSaveState('saving');

    try {
      if (draftDebounceRef.current) clearTimeout(draftDebounceRef.current);
      // The tasting itself is stored first, and once per distinct save: a
      // Retry after only the review submit failed must not write the journal
      // a second time (a fresh tasting would be appended twice).
      const saveKey = JSON.stringify([tastingData, verdict ?? null, wouldBuy ?? null, freshReason]);
      if (storedSaveKeyRef.current !== saveKey) {
        if (adminMode) await onSave?.(tastingData, verdict ?? undefined, wouldBuy);

        if (!adminMode && hasJournalItemId(item.id)) {
          if (!item.collectionUnavailable && tastingData.inCollection != null && favoriteTeas.includes(item.id) !== tastingData.inCollection) {
            toggleFavoriteTea(item.id);
          }
          const record: TastingRecord = item.journalRecord
            ? { ...item.journalRecord, tasting: tastingData }
            : {
                ...identity,
                tasting: tastingData,
                reason: freshReason || undefined,
                sourceType: item.sourceType,
                ...(item.photoProductId && { photoProductId: item.photoProductId }),
                eventId: item.eventId,
                eventTitle: item.eventTitle,
              };
          const entryId = upsertTastingByProductId(item.id, item.name, item.type || '', item.image, record, {
            personalNote: tastingNoteText(tastingData).trim() || tastingData.voiceNote?.trim() || record.sessionSharedNote?.trim() || undefined,
            rating: tastingData.quality ?? tastingData.rating,
            verdict: verdict ?? undefined,
            wouldBuy,
          }, activeAccountId ?? undefined);
          setSavedEntryId(entryId);
          const latestRecord = useAppStore.getState().tastingJournal.find(entry => entry.id === entryId)?.tastings.at(-1);
          const editingHistory = item.journalRecord && item.journalRecord.id !== latestRecord?.id;
          if (!editingHistory && (item.compassEntryId || item.teaKey)) {
            injectTastingNote({
              teaKey: item.teaKey,
              compassEntryId: item.compassEntryId,
              tastingId: entryId,
              tastingData,
              authorId: activeUserId ?? 'guest',
              authorName: activeAccount?.name ?? 'You',
              accountId: activeAccountId ?? 'guest',
            });
          }
          if (personalTasting && isAuthenticated) {
            const savedEntry = useAppStore.getState().tastingJournal.find(entry => entry.id === entryId);
            if (!savedEntry) throw new Error('Could not find the saved tasting.');
            await persistTastingJournalEntry(savedEntry);
          } else {
            syncTastingJournal().catch(() => {});
          }
        }
        await onAfterSave?.(tastingData, verdict ?? undefined, wouldBuy, identity);
        storedSaveKeyRef.current = saveKey;
      }

      // Last, submit the draft review if one was created during this session,
      // waiting for its create if that is still in flight. It comes after the
      // tasting is stored so a failed submit can never cost the tasting. A
      // failed submit throws into the catch below, the same error line and
      // Retry as any failed save, and keeps the draft so Retry submits it.
      await submitReviewDraft(draftReviewRef.current, id => api.teaReviews.update(id, {
        tasting: tastingData as Record<string, unknown>,
        voice_notes: notesAsStrings(tastingData),
        status: 'submitted',
      }));
    } catch {
      setSaveState('error');
      return false;
    }

    baselineRef.current = tastingFingerprint(tastingData);
    setSaveState(tastingFingerprint(latestData.current) === baselineRef.current ? 'saved' : 'idle');
    if (onWriteDescription) setDescriptionDraft(generateDescription(tastingData));
    return true;
  }, [previewOnly, personalTasting, isAuthenticated, item, tastingData, verdict, wouldBuy, onSave, onAfterSave, adminMode, activeAccountId, activeUserId, activeAccount, canSave, onWriteDescription, freshReason, upsertTastingByProductId, favoriteTeas, toggleFavoriteTea]);

  // After an explicit Save, a signed-in person is offered the Share step once. Keep private is its default.
  const handleSaveThenShare = useCallback(async () => {
    const saved = await handleSave();
    if (saved && familyEnabled && onShopTea && !adminMode && !shareAskedRef.current) {
      shareAskedRef.current = true;
      setShareOpen(true);
    }
  }, [handleSave, familyEnabled, onShopTea, adminMode]);

  // The prompt's Save is a way OUT, so a successful write closes rather than
  // landing on the confirmation screen the person was already trying to leave.
  const handleSaveAndClose = useCallback(async () => {
    const saved = await handleSave();
    // A failed save stays on the tasting with the prompt open, so nothing is lost.
    if (!saved) { setClosePrompt(true); return; }
    finishExit();
  }, [handleSave, finishExit]);
  saveAndCloseRef.current = handleSaveAndClose;

  // Leaving without a tap saves too: the tab closing, the app going to the
  // background, browser back or forward, or the screen closing under it.
  const autosaveRef = useRef<() => boolean>(() => false);
  const autosavingRef = useRef(false);
  autosaveRef.current = () => {
    if (autosavingRef.current) return true;
    // Read live, not from this render: a Save that just finished has moved the baseline.
    const dirty = phase === 'tasting' && tastingFingerprint(latestData.current) !== baselineRef.current;
    if (discardedRef.current || !dirty || !canSave || savedStateRef.current === 'saving') return false;
    autosavingRef.current = true;
    void handleSave().finally(() => { autosavingRef.current = false; });
    return true;
  };
  useEffect(() => {
    const save = () => autosaveRef.current();
    const onHidden = () => { if (document.visibilityState === 'hidden') save(); };
    window.addEventListener('pagehide', save);
    window.addEventListener('popstate', save);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.removeEventListener('pagehide', save);
      window.removeEventListener('popstate', save);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, []);

  // Account, Search, and Menu use the same save path as the tasting controls.
  const dismissHandlerRef = useRef<() => void>(null!);
  dismissHandlerRef.current = () => {
    if (saveState === 'saving' || closePrompt) return;
    if (!isDirty || !canSave) { handleCloseRequest(); return; }
    void handleSaveAndClose();
  };
  useEffect(() => {
    const handler = () => dismissHandlerRef.current();
    window.addEventListener('dismiss-tasting-overlay', handler);
    return () => window.removeEventListener('dismiss-tasting-overlay', handler);
  }, []);

  const updateNoteFields = useCallback((updates: { verdict?: Verdict; wouldBuy?: boolean }) => {
    if (!savedEntryId) return;
    const current = useAppStore.getState().tastingJournal.find(t => t.id === savedEntryId);
    if (!current) return;
    updateTasting(savedEntryId, {
      note: {
        ...current.note,
        ...updates,
        tasting: {
          ...current.note.tasting,
          ...('verdict' in updates ? { impression: updates.verdict } : {}),
          ...('wouldBuy' in updates ? { wantToPurchase: updates.wouldBuy } : {}),
        },
        updatedAt: new Date().toISOString(),
      },
    });
  }, [savedEntryId, updateTasting]);

  const handleVerdictSelect = useCallback((v: Verdict) => {
    const nextData = { ...tastingData, impression: v };
    setTastingData(nextData);
    setVerdict(v);
    if (adminMode && onSave) {
      onSave(nextData, v, wouldBuy);
    }
    updateNoteFields({ verdict: v, wouldBuy });
  }, [updateNoteFields, wouldBuy, onSave, adminMode, tastingData]);

  const handleWouldBuyToggle = useCallback(() => {
    const next = !wouldBuy;
    const nextData = { ...tastingData, wantToPurchase: next };
    setTastingData(nextData);
    setWouldBuy(next);
    if (adminMode && onSave) {
      onSave(nextData, verdict ?? undefined, next);
    }
    updateNoteFields({ wouldBuy: next });
  }, [wouldBuy, updateNoteFields, onSave, adminMode, tastingData, verdict]);

  const selectSection = (id: SectionId) => {
    setActiveSectionId(id);
    setReveal(undefined);
    setShowNote(false);
  };

  const resumeSelection = (section: string, word?: string) => {
    const target: SectionId = section === 'aroma' || section === 'flavor-families' ? 'flavor' : section === 'storage' ? 'appearance' : section as SectionId;
    selectSection(target);
    setReveal(word ? { word, sense: section === 'aroma' ? 'aroma' : 'taste', stamp: Date.now() } : undefined);
  };

  return createPortal(
    <div data-tasting-session-overlay className={`fixed inset-0 z-takeover${className ? ` ${className}` : ''}`}>
    <motion.div
      initial={false}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25, ease: [0.32, 0.72, 0, 1] }}
      data-writing={phase === 'tasting' && showNote || undefined}
      className="tasting-session-surface fixed inset-0 bg-tea-bg flex flex-col overflow-hidden"
      style={{
        paddingLeft: 'env(safe-area-inset-left, 0px)',
        paddingRight: 'env(safe-area-inset-right, 0px)',
      }}
    >
      <div className="tasting-session-header">
        <div className="tasting-header-controls">
        <button type="button" className="tasting-heading-close tap-target" onClick={handleCloseRequest} aria-label={returnToQuick ? 'Back to quick tasting' : 'Close'}>
          {returnToQuick ? <ChevronLeft size={18} aria-hidden="true" /> : <X size={18} aria-hidden="true" />}
        </button>
        <div className="tasting-impression-control" role="group" aria-label="Tea impression and voice notes">
        <button type="button" className="tasting-heading-trigger" aria-label="Open your impression" aria-description={item.name} title={item.name} onClick={() => { setPhase('tasting'); setShowNote(true); }}>
          <span className="tasting-heading-name">{item.name}</span>
          <ChevronRight size={14} aria-hidden="true" />
        </button>
        {(adminMode || isAuthenticated) && <button type="button" className="tasting-heading-mic tap-target" disabled={silentVoice.state === 'transcribing'} aria-label={silentVoice.state === 'recording' ? 'Stop recording' : 'Record into your notes'} aria-pressed={silentVoice.state === 'recording'} onClick={() => { setVoiceError(''); setPhase('tasting'); setShowNote(true); if(silentVoice.state === 'recording') silentVoice.stop(); else void silentVoice.start(); }}>
          {silentVoice.state === 'transcribing' ? <Loader2 size={18} className="animate-spin"/> : <Mic size={18}/>}
        </button>}
        </div>
        <div className="tasting-save-control" role="group" aria-label="Save tasting controls" data-pending={isDirty && canSave && silentVoice.state === 'idle'}>
        <button type="button" className="tasting-heading-save tap-target" aria-label={saveState === 'saving' ? 'Saving tasting' : saveState === 'saved' ? (savedOpensReview ? 'Tasting saved, open it' : 'Tasting saved') : 'Save tasting'} disabled={saveState === 'saving' || (saveState === 'saved' && !savedOpensReview) || silentVoice.state !== 'idle'} onClick={() => {
          if (saveState === 'saved' && savedOpensReview) { setPhase('saved'); return; }
          if (canSave) { setShowSaveGuidance(false); void handleSaveThenShare(); }
          else { setPhase('tasting'); setShowNote(true); setShowSaveGuidance(true); }
        }}>{saveState === 'saving' ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : null}{saveState === 'saved' ? 'Saved' : saveState === 'saving' ? 'Saving' : saveState === 'error' ? 'Retry' : 'Save'}</button>
        </div>
        </div>
        {saveState === 'saved' && hasSavedReview && !savedOpensReview && <div className="tasting-heading-tools"><button type="button" className="tap-target" onClick={() => setPhase('saved')}>Review saved tasting</button></div>}
        {detailsPanel && <div className="tasting-heading-tools">
          <button type="button" className="tap-target" onClick={() => setPhase(phase === 'details' ? 'tasting' : 'details')}>{phase === 'details' ? 'Tasting' : 'Tea details'}</button>
        </div>}
      </div>
      {endQuestion && saveState === 'saved' && <div className="tasting-end-question mx-auto w-full max-w-xl px-4" data-testid="tasting-end-question">{endQuestion({ wantToPurchase: !!wouldBuy })}</div>}
      {sequence && sequence.count > 1 && (
        <div className="mx-auto w-full max-w-xl px-4">
          <TastingSequenceNav
            sequence={{ ...sequence, onSelect: index => requestExit(() => sequence.onSelect(index), true) }}
            disabled={saveState === 'saving' || silentVoice.state !== 'idle' || photographs.busy}
          />
        </div>
      )}
      {showSaveGuidance && !canSave && saveState === 'idle' && <p role="status" className="tasting-save-guidance">{verdictRequired && verdict === null ? 'Choose your impression to save this tasting.' : 'Add a note, rating or tasting observation to save.'}</p>}
      {photographs.error && <p role="alert" className="tasting-save-guidance">{photographs.error}</p>}
      {saveState === 'error' && <p role="alert" className="tasting-save-guidance">Could not save. Your edits are still here. Try Save again.</p>}

      {/* Details sits OUTSIDE the transition group below. Adding a third branch
          inside a mode="wait" group left the incoming tasting view stuck at
          opacity 0, because its enter animation never ran while the group was
          still resolving the outgoing one. */}
      {phase === 'details' && (
        <div className="flex-1 min-h-0 overflow-y-auto">
          {detailsPanel}
        </div>
      )}

      <AnimatePresence mode="wait">
        {phase === 'details' ? null : phase === 'tasting' ? (

          /* ── Tasting phase ── */
          <motion.div
            key="tasting"
            initial={false}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="tasting-desktop-workspace flex-1 min-h-0 flex flex-col"
          >
            {(eventTasting || structuredTasting || sessionRecord) && (
              <div className="shrink-0 px-4 pt-2">
                <p className={TYPOGRAPHY_CLASSES.accountMeta}>{eventTitle ? `${eventTitle} · Full tasting` : 'Full tasting'}</p>
                {structuredTasting && (
                  <p className={TYPOGRAPHY_CLASSES.accountMeta}>This tasting will be saved separately for this session.</p>
                )}
                <nav className="tasting-session-tools" aria-label="Session tasting tools">
                  <button type="button" aria-pressed={showNote} onClick={() => setShowNote(true)}>Ratings &amp; notes</button>
                  <button type="button" aria-pressed={!showNote && activeSectionId === 'flavor'} onClick={() => selectSection('flavor')}>Taste wheel</button>
                </nav>
              </div>
            )}
            {/* Keep all scrolling above the tasting navigation. */}
            <div className="flex-1 min-h-0 overflow-hidden relative tasting-mobile-content">
              {!contentReady ? <div role="status" className="tasting-loading-state">Opening tasting…</div> : showNote ? (
                <div className="h-full overflow-y-auto tasting-scroll pt-3">
                  <YourImpression value={tastingData} onChange={handleTastingChange}
                    ratingLabel={eventTasting ? 'Overall' : undefined} collectionUnavailable={item.collectionUnavailable}
                    sessionSharedNote={item.journalRecord?.sessionSharedNote}
                    notesLabel={eventTasting ? 'Personal notes' : structuredTasting ? 'Notes for the host' : personalProductTasting ? 'Your experience with this tea' : undefined}
                    voiceState={silentVoice.state} voiceError={voiceError}
                    photographRow={<>
                      {privatePhotographs}
                      {familyEnabled && (!privatePhotographs || photographs.photos.length > 0) && <TastingPhotographRow photos={photographs.photos} busy={photographs.busy}
                        onAdd={privatePhotographs ? undefined : files => { void photographs.add(files, 'impression'); }}
                        onRemove={id => { void photographs.remove(id); }}
                        onShape={(id, shape, frame) => photographs.reshape(id, shape, frame)} />}
                    </>}
                    notesNotice={isAuthenticated && !adminMode
                      ? privateJournalNotes ? 'Saved to your private tasting journal.' : NOTES_NOTICE
                      : undefined}
                    verdict={verdict} onVerdict={next => { setVerdict(next); handleTastingChange({...tastingData, impression:next ?? undefined}); }}
                    wouldBuy={wouldBuy} onWouldBuy={next => { setWouldBuy(next); handleTastingChange({...tastingData,wantToPurchase:next}); }}
                    inCollection={tastingData.inCollection ?? favoriteTeas.includes(item.id)}
                    onCollection={() => handleTastingChange({...tastingData,inCollection:!(tastingData.inCollection ?? favoriteTeas.includes(item.id))})}
                    selections={tastingRecap(tastingData)} onResume={resumeSelection}
                    onSaveNotes={() => { void handleSaveThenShare(); }} canSaveNotes={canSave && silentVoice.state === 'idle'}
                    savingNotes={saveState === 'saving'} notesSaveError={saveState === 'error'}
                    notesSaveHint={verdictRequired && verdict === null ? 'Choose an impression above to save.' : undefined}/>
                  {/* The shop's own notes on its own tea: which ones show on the tea page. */}
                  {adminMode && <CuratorNotesChoice value={tastingData} onChange={handleTastingChange} />}
                  {journalForOffer && <TastingExcerptOffer key={journalForOffer.id} productId={item.id}
                    entryId={journalForOffer.id} privateSentence={journalForOffer.note.personalNote ?? ''} />}
                </div>
              ) : (
                <TastingFlow
                  mode={adminMode ? 'admin' : 'customer'}
                  value={tastingData}
                  onChange={handleTastingChange}
                  activeSectionId={activeSectionId}
                  onSectionChange={setActiveSectionId}
                  onCountsChange={setSectionCounts}
                  simplified={false}
                  reveal={reveal}
                />
              )}
            </div>

            <TastingNavigation activeSection={activeNavSection}
              onSelect={selectSection} onClose={handleCloseRequest} />

            <nav className="tasting-desktop-nav hidden lg:flex" aria-label="Desktop tasting sections">
              {ALL_SECTIONS.map(section => {
                const active = section.id === activeNavSection;
                const Icon = section.icon;
                return <button type="button" key={section.id} aria-current={active ? 'page' : undefined}
                  onClick={() => selectSection(section.id)}>
                  <Icon size={18} /><span>{section.label}</span>
                  {sectionCounts[section.id] > 0 && <small>{sectionCounts[section.id]}</small>}
                </button>;
              })}
              <button type="button" className="tasting-desktop-impression" aria-current={showNote ? 'page' : undefined} onClick={() => setShowNote(true)}>Your impression</button>
            </nav>

          </motion.div>

        ) : (

          /* ── Confirmation phase ── */
          <motion.div
            key="saved"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex-1 overflow-auto px-4 py-8"
            style={{ paddingBottom: 'env(safe-area-inset-bottom, 32px)' }}
          >
            {/* Particles */}
            <div className="relative">
              <style>{`
                @keyframes goldParticleFall {
                  0% { opacity: 1; transform: translateY(0) scale(1); }
                  50% { opacity: 0.7; }
                  100% { opacity: 0; transform: translateY(28px) scale(0.3); }
                }
                .gold-particle {
                  position: absolute; width: 4px; height: 4px;
                  border-radius: 50%; background: var(--tea-gold);
                  animation: goldParticleFall 0.9s ease-out forwards;
                  pointer-events: none;
                }
              `}</style>
              <div className="gold-particle" style={{ top: '10px', left: 'calc(50% - 20px)', animationDelay: '0s' }} />
              <div className="gold-particle" style={{ top: '6px',  left: 'calc(50% + 14px)', animationDelay: '0.1s' }} />
              <div className="gold-particle" style={{ top: '12px', left: 'calc(50% - 8px)',  animationDelay: '0.2s' }} />
              <div className="gold-particle" style={{ top: '8px',  left: 'calc(50% + 24px)', animationDelay: '0.15s' }} />
            </div>

            <div className="text-center mb-6">
              <div className="w-16 h-16 rounded-full bg-tea-gold/15 flex items-center justify-center mx-auto mb-3">
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 300, damping: 20, delay: 0.1 }}
                >
                  <Check size={28} className="text-tea-gold" />
                </motion.div>
              </div>
              <div className="text-sm font-medium text-tea-text mb-1" style={{ fontFamily: 'var(--font-display)' }}>
                {adminMode ? 'Profile Saved' : 'Tasting Saved'}
              </div>
              <div className="text-xs text-tea-text-dim">
                {adminMode
                  ? 'Product tasting profile updated'
                  : guestTasting
                    ? 'Saved on this device only'
                    : 'Added to your journal'}
              </div>

              {tastingData.quality != null && (
                <div className="mt-2 flex justify-center">
                  <span className="text-tea-gold text-lg font-semibold" style={{ fontFamily: 'var(--font-mono)' }}>
                    {tastingData.quality}
                  </span>
                  <span className="text-tea-text-dim text-xs ml-1 self-end mb-0.5">/10</span>
                </div>
              )}
              {!tastingData.quality && tastingData.rating != null && tastingData.rating > 0 && (
                <div className="mt-2 flex justify-center">
                  <TeaLeafRating rating={tastingData.rating} />
                </div>
              )}


            </div>

            {/*
              The invitation, placed where the account first means something:
              they have just written about a tea and would like to keep it.
              Not a wall in front of the tasting, which would cost them the
              writing they came to do.
            */}
            {guestTasting && (
              <div className="mx-auto mb-4 max-w-[420px] rounded-xl border border-tea-border bg-tea-gold/6 p-4 text-center">
                <p className="m-0 font-display text-ui-16 leading-snug text-tea-text">
                  Keep your tastings
                </p>
                <p className="m-0 mt-1.5 font-body text-ui-12 leading-relaxed text-tea-text-sec">
                  An account keeps this tasting when you change device or clear
                  your browser, and gathers every tea you have sat with in one
                  journal.
                </p>
                <button
                  type="button"
                  onClick={() => navigate(`/signup?returnTo=${encodeURIComponent(window.location.pathname + window.location.search)}`)}
                  className="btn-primary tap-target mt-3"
                >
                  Create an account
                </button>
                <p className="m-0 mt-2 font-sans text-ui-10 uppercase tracking-[0.14em] text-tea-text-dim">
                  Your tasting comes with you
                </p>
              </div>
            )}

            {(tastingData.cleanliness || tastingData.clarity || tastingData.body?.length || tastingData.huiGan || tastingData.tangGan) && (
              <div className="rounded-xl p-4 mb-3 bg-tea-surface/50">
                <div className="flex flex-wrap gap-1.5">
                  {tastingData.cleanliness && <span className="tag" style={{ textTransform: 'capitalize' }}>{tastingData.cleanliness}</span>}
                  {tastingData.clarity && <span className="tag" style={{ textTransform: 'capitalize' }}>{tastingData.clarity}</span>}
                  {tastingData.body?.map(b => <span key={b} className="tag" style={{ textTransform: 'capitalize' }}>{b}</span>)}
                  {tastingData.huiGan && <span className="tag"><Sparkles size={10} className="shrink-0 text-tea-gold" />回甘 Hui Gan</span>}
                  {tastingData.tangGan && <span className="tag"><Sparkles size={10} className="shrink-0 text-tea-gold" />汤感 Tang Gan</span>}
                </div>
              </div>
            )}

            {(tastingData.flavor?.length ?? 0) > 0 && (
              <div className="rounded-xl p-4 mb-3 bg-tea-surface/50">
                <div className="text-ui-9 uppercase tracking-[0.12em] text-tea-text-dim font-medium mb-1.5" style={{ fontFamily: 'var(--font-display)' }}>
                  Taste
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {tastingData.flavor!.map(termId => {
                    const Icon = resolveTermIcon(termId);
                    return (
                      <span key={termId} className="tag">
                        <Icon size={11} className="shrink-0 text-tea-gold" style={{ opacity: 0.7 }} />
                        {resolveTermLabel(termId)}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {(tastingData.notes?.length ?? 0) > 0 && (
              <div className="flex flex-col gap-1.5 mb-4">
                {normalizeNotes(tastingData).map((note, i) => (
                  <div key={note.id || i} className="text-xs text-tea-text-dim italic px-1" style={{ fontFamily: 'var(--font-body)' }}>
                    &ldquo;{note.text}&rdquo;
                  </div>
                ))}
              </div>
            )}

            {/* Account nudge: shown to guests after 3+ tastings */}
            {isGuest && !adminMode && tastingJournal.length >= 3 && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="mb-4 rounded-xl border border-tea-border bg-tea-gold/5 px-4 py-3"
              >
                <div className="text-xs font-medium text-tea-text mb-0.5" style={{ fontFamily: 'var(--font-display)' }}>
                  Keep your tastings
                </div>
                <div className="text-ui-11 text-tea-text-dim mb-2.5" style={{ fontFamily: 'var(--font-body)' }}>
                  You have {tastingJournal.length} tastings saved locally. Create a free account to sync them across devices and never lose them.
                </div>
                <button
                  onClick={() => window.dispatchEvent(new Event('open-account-panel'))}
                  className="text-ui-11 font-semibold text-tea-gold hover:opacity-80 transition-opacity"
                  style={{ fontFamily: 'var(--font-display)', letterSpacing: '0.06em' }}
                >
                  Create account →
                </button>
              </motion.div>
            )}

            {/* Verdict: sourcing flows (post-save, only if not yet selected pre-save) */}
            {showVerdict && !adminMode && verdict === null && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 }}
                className="mt-2 mb-4"
              >
                <div
                  className="text-ui-10 uppercase tracking-[0.18em] text-tea-text-dim font-medium mb-3"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Would you stock this?
                </div>
                <div className="grid grid-cols-4 gap-2 mb-3">
                  {VERDICT_OPTIONS.map(({ id, label, icon: Icon }) => {
                    const isActive = verdict === id;
                    return (
                      <motion.button
                        key={id}
                        whileTap={{ scale: 0.95 }}
                        onClick={() => handleVerdictSelect(id)}
                        aria-pressed={isActive}
                        className={`flex flex-col items-center gap-1.5 py-3 rounded-xl border transition-all duration-150 ${
                          isActive
                            ? 'text-tea-gold border-tea-gold/40 bg-tea-gold/8'
                            : 'border-tea-border text-tea-text-dim hover:text-tea-text-sec hover:bg-tea-surface'
                        }`}
                      >
                        <Icon size={18} />
                        <span className="text-ui-11 font-medium" style={{ fontFamily: 'var(--font-display)' }}>
                          {label}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
                <button
                  onClick={handleWouldBuyToggle}
                  className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm transition-all border ${
                    wouldBuy
                      ? 'border-tea-gold/30 bg-tea-gold/8 text-tea-gold font-medium'
                      : 'border-tea-border text-tea-text-dim hover:text-tea-text-sec'
                  }`}
                >
                  <ShoppingCart size={15} />
                  {wouldBuy ? 'Would order this' : 'Would you order it?'}
                </button>
              </motion.div>
            )}

            {/* Admin: write description from tasting data */}
            {onWriteDescription && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="mt-3 mb-2"
              >
                <div
                  className="text-ui-10 uppercase tracking-[0.18em] text-tea-text-dim mb-2"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Product Description
                </div>
                <textarea
                  value={descriptionDraft}
                  onChange={(e) => setDescriptionDraft(e.target.value)}
                  rows={3}
                  className="w-full px-3 py-2 bg-tea-surface border border-tea-border rounded-md text-sm text-tea-text placeholder:text-tea-text-dim/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/50 focus:border-tea-gold/50 transition-colors resize-none"
                  style={{ fontFamily: 'var(--font-body)' }}
                  placeholder="Describe this tea…"
                />
                <button
                  onClick={async () => {
                    if (!descriptionDraft.trim()) return;
                    setSavingDescription(true);
                    try { await onWriteDescription(descriptionDraft.trim()); } catch { /* noop */ }
                    setSavingDescription(false);
                  }}
                  disabled={!descriptionDraft.trim() || savingDescription}
                  className="mt-2 w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold border border-tea-border text-tea-gold hover:border-tea-gold hover:bg-tea-gold/8 focus-visible:border-tea-gold disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  {savingDescription ? (
                    <span className="w-4 h-4 border-2 border-tea-gold/30 border-t-tea-gold rounded-full animate-spin" />
                  ) : (
                    <>
                      <Check size={14} />
                      Save Description
                    </>
                  )}
                </button>
              </motion.div>
            )}

            <div className="flex flex-col gap-2 mt-2">
              {/* Admin: create purchase order from verdict */}
              {onCreatePO && (verdict === 'love' || verdict === 'like') && (
                <button
                  onClick={() => { onCreatePO(); onClose(); }}
                  className="btn-primary btn-primary-lg w-full flex hover:opacity-90 active:scale-[0.98]"
                >
                  <ShoppingCart size={16} />
                  Create Purchase Order
                </button>
              )}
              {onOrderTea && (
                <button
                  onClick={() => { onOrderTea(item); onClose(); }}
                  className="btn-primary btn-primary-lg w-full flex hover:opacity-90 active:scale-[0.98]"
                >
                  <ShoppingCart size={16} />
                  Order This Tea
                </button>
              )}
              {(!adminMode || onCreatePO || onWriteDescription) && (
                <button
                  onClick={onClose}
                  className="w-full py-3 rounded-xl text-sm text-tea-text-sec hover:text-tea-text transition-colors"
                >
                  Done
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>

      {/* Leaving with unsaved work. Rendered inside the takeover's own stacking
          context rather than portalled to the body, so it cannot end up beneath
          the panel it belongs to. An explicit z-index is what actually
          guarantees that placement: the sibling panel above animates via
          `transform`, which gives it a stacking context of its own, and a
          same-level sibling with no z-index of its own is not reliably
          ordered against that just by coming later in the DOM. Without this,
          a control inside the panel (its own `z-[1]`) could still receive the
          click meant for this prompt's Save. */}
      <AnimatePresence>
        {closePrompt && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="absolute inset-0 z-10 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            onClick={cancelExit}
          >
            <motion.div
              ref={closePromptRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="tasting-close-prompt-title"
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
              className="w-full max-w-[360px] rounded-xl border border-tea-border bg-tea-surface p-5 shadow-lg"
              onClick={e => e.stopPropagation()}
            >
              <h2
                id="tasting-close-prompt-title"
                className="text-lg text-tea-text"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Save this tasting?
              </h2>
              <p className="mt-2 text-ui-13 leading-relaxed text-tea-text-sec">
                {saveState === 'error'
                  ? 'This tasting could not be saved just now.'
                  : canSave
                  ? 'You have changes that are not saved yet.'
                  : 'You have changes that are not saved yet, and this tasting still needs a verdict before it can be saved.'}
              </p>

              <div className="mt-5 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={cancelExit}
                  className="tap-target min-h-tap px-1 text-ui-13 font-medium text-tea-text-sec transition-colors hover:text-tea-text"
                >
                  Cancel
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={discardAndExit}
                    className="tap-target min-h-tap px-3 text-ui-13 font-medium text-tea-text-sec transition-colors hover:text-tea-text"
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveAndClose}
                    disabled={!canSave}
                    data-close-prompt-save
                    // Distinct from the toolbar's "Save" button, which this
                    // dialog sits in front of and does not unmount: without a
                    // name of its own, a person (and an exact-name locator)
                    // cannot tell the two apart while both are on screen.
                    aria-label={saveState === 'saving' ? 'Saving and closing' : pendingExit.current?.continues ? 'Save and continue' : 'Save and close'}
                    className="btn-primary tap-target hover:opacity-90"
                  >
                    {saveState === 'saving' ? 'Saving\u2026' : 'Save'}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {shareOpen && <TastingShareStep productId={item.id} photographCount={photographs.photos.length} onClose={() => setShareOpen(false)} />}
    </div>,
    document.body
  );
};
