/**
 * @color-literals. The Read section is one always-dark editorial surface.
 * Rationale, and the conditions on this exception, in read/immersive.tsx.
 */
/**
 * Story inline-editing engine for the hand-built Read pages.
 *
 * Wrap a story in <StoryEditProvider slug="..."> and use the primitives:
 *   <EditableText field="title" as="h1" ...>default text</EditableText>
 *   useStoryEdit()  -> { editing, isOwner, dirty, save, publish, ... }
 *   <StoryEditorBar /> -> the floating owner toolbar (toggle / preview / publish / undo)
 *
 * Model:
 *   - The page renders its CODED defaults as children. An edit override, when
 *     present, replaces the default. Nothing is duplicated; the page is the
 *     source of layout, the store holds only what the owner changed.
 *   - Owner edits land in a DRAFT (autosaved). Visitors and "preview as visitor"
 *     see PUBLISHED. Publishing promotes the draft and snapshots for undo.
 */
import React, {
  createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState,
} from 'react';
import { api } from '../../lib/api';
import type { SquarePhotoFrame } from '../../lib/cropImage';
import { useAppStore, selectIsOwnerTier } from '../../lib/store';
import { useFocusTrap } from '../../hooks/useFocusTrap';

// ── content shape ────────────────────────────────────────────────────────────
export interface PhotoVal {
  url: string;
  /** Where an older photo was centred and how far it was enlarged. A photo framed in the editor is stored already framed, so this rests at the middle. */
  crop: { scale: number; x: number; y: number };
  /** The untouched picture and the editor's settings on it, so the editor reopens where it was left. */
  original?: string;
  frame?: SquarePhotoFrame;
}
export interface StoryContent {
  text?: Record<string, string>;
  photos?: Record<string, PhotoVal>;
  plates?: string[]; // order + membership of the photo-row frames
}

const EMPTY_DRAFT: StoryContent = {};
type DraftAccess = 'loading' | 'ready' | 'unavailable';

interface Ctx {
  slug: string;
  isOwner: boolean;
  editing: boolean;
  setEditing: (v: boolean) => void;
  draftAccess: DraftAccess;
  retryDraft: () => void;
  previewVisitor: boolean; // owner is previewing as a visitor (published only)
  setPreviewVisitor: (v: boolean) => void;
  loaded: boolean;
  dirty: boolean;
  saving: boolean;
  restoring: boolean;
  canPublish: boolean;
  // effective content (draft when owner+editing, else published)
  text: (field: string, dflt: string) => string;
  setText: (field: string, value: string) => void;
  photos: Record<string, PhotoVal>;
  setPhoto: (slot: string, val: PhotoVal | null) => void;
  plates: string[] | null;
  setPlates: (p: string[]) => void;
  save: () => Promise<void>;
  publish: () => Promise<void>;
  versions: { id: string; label: string | null; created_at: string }[];
  refreshVersions: () => Promise<void>;
  restore: (versionId: string) => Promise<void>;
  // frame registry (for the "what needs a photo" checklist)
  registerFrame: (slot: string, label: string) => void;
  frames: { slot: string; label: string }[];
  // every image url ever used on this story, for reuse-from-library
  usedImages: string[];
  // mobile bottom edit-sheet: open it for a given field
  openSheet: (field: string, value: string, multiline: boolean, label?: string) => void;
  /** A photo's editor or focus is open: the owner bar steps aside so it never covers it. */
  photoOpen: boolean;
  setPhotoOpen: (open: boolean) => void;
}

const StoryEditCtx = createContext<Ctx | null>(null);

export function useStoryEdit(): Ctx {
  const c = useContext(StoryEditCtx);
  if (!c) throw new Error('useStoryEdit must be used inside <StoryEditProvider>');
  return c;
}

/** The story's edit state, or null on a page with no story around it. */
export function useStoryEditOptional(): Ctx | null {
  return useContext(StoryEditCtx);
}

/** True while the owner is editing this page's photos and words (not previewing as a visitor). */
export function useLiveStoryEdit(): boolean {
  const c = useContext(StoryEditCtx);
  return !!c && c.isOwner && c.editing && !c.previewVisitor && !c.restoring;
}

export const StoryEditProvider: React.FC<{
  slug: string; children: React.ReactNode; offline?: boolean; requireDraftReview?: boolean;
}> = ({ slug, children, offline = false, requireDraftReview = false }) => {
  // Use the app's authoritative top-admin selector (reads live store state:
  // platform_owner / platform_admin / active-account owner), plus the localhost
  // dev-admin flag. This is the same gate the rest of the admin surface uses.
  const isOwner = useAppStore(
    (s) => !offline && (selectIsOwnerTier(s) || s.isDevAdmin),
  );
  const editorScope = useMemo(() => ({ slug, isOwner }), [slug, isOwner]);
  const activeEditorScope = useRef(editorScope);
  activeEditorScope.current = editorScope;
  const ownsCurrentDraft = useCallback(
    () => !requireDraftReview || (isOwner && activeEditorScope.current === editorScope),
    [editorScope, isOwner, requireDraftReview],
  );
  const [editMode, setEditMode] = useState(false);
  const [draftState, setDraftState] = useState<DraftAccess>('loading');
  const [draftAttempt, setDraftAttempt] = useState(0);
  const draftAccess = requireDraftReview ? draftState : 'ready';
  const editing = isOwner && editMode && draftAccess === 'ready';
  const setEditing = (value: boolean) => {
    if (!value || (isOwner && draftAccess === 'ready')) setEditMode(value);
  };
  const retryDraft = () => {
    setDraftState('loading');
    setDraftAttempt(attempt => attempt + 1);
  };
  const [previewVisitor, setPreviewVisitor] = useState(false);
  const [published, setPublished] = useState<StoryContent>({});
  const [draft, setDraft] = useState<StoryContent>(EMPTY_DRAFT);
  const [reviewedDraft, setReviewedDraft] = useState<{ content: StoryContent; digest: string | null } | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [pendingWrites, setPendingWrites] = useState(0);
  const [restoring, setRestoring] = useState(false);
  const restorePending = useRef(false);
  const saving = pendingWrites > 0;
  const dirty = draft !== EMPTY_DRAFT && reviewedDraft?.content !== draft;
  const canPublish = editing && !previewVisitor && !dirty && !saving && !restoring && Boolean(reviewedDraft?.digest);
  const writeTail = useRef<Promise<unknown>>(Promise.resolve());
  const [versions, setVersions] = useState<{ id: string; label: string | null; created_at: string }[]>([]);
  const [frames, setFrames] = useState<{ slot: string; label: string }[]>([]);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [sheet, setSheet] = useState<{ field: string; value: string; multiline: boolean; label?: string } | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingDraft = useRef<{ content: StoryContent; saving: boolean; retryAfterFailure: boolean } | null>(null);

  const openSheet = useCallback((field: string, value: string, multiline: boolean, label?: string) => {
    setSheet({ field, value, multiline, label });
  }, []);

  // Guard against losing edits if the phone backgrounds or the tab closes while
  // there are unsaved changes (#19).
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const registerFrame = useCallback((slot: string, label: string) => {
    setFrames((f) => (f.some((x) => x.slot === slot) ? f.map((x) => (x.slot === slot ? { slot, label } : x)) : [...f, { slot, label }]));
  }, []);

  // Load published always; load draft too if owner.
  useEffect(() => {
    if (offline) {
      setPublished(EMPTY_DRAFT);
      setLoaded(true);
      return;
    }
    let alive = true;
    const publishedRequest = api.storyContent.get(slug, 'published');
    publishedRequest.then(c => {
      if (alive) setPublished(c || {});
    }).catch(() => {}).finally(() => { if (alive) setLoaded(true); });
    if (isOwner) {
      const draftRequest = api.storyContent.getDraftForReview<StoryContent>(slug);
      const review = requireDraftReview
        ? Promise.all([publishedRequest, draftRequest]).then(([, saved]) => saved)
        : draftRequest;
      review.then(({ content, review_digest }) => {
        if (!alive) return;
        const saved = content || EMPTY_DRAFT;
        setDraft(current => current === EMPTY_DRAFT ? saved : current);
        setReviewedDraft({ content: saved, digest: review_digest });
        if (requireDraftReview) setDraftState('ready');
      }).catch(() => { if (alive && requireDraftReview) setDraftState('unavailable'); });
    }
    return () => { alive = false; };
  }, [slug, isOwner, offline, requireDraftReview, draftAttempt]);

  const active = editing && !previewVisitor ? draft : published;
  // When the owner starts editing with an empty draft, seed it from published.
  useEffect(() => {
    if (editing && (!requireDraftReview || !reviewedDraft?.digest) &&
        Object.keys(draft).length === 0 && Object.keys(published).length > 0) {
      setDraft(JSON.parse(JSON.stringify(published)));
    }
  }, [editing, isOwner]); // eslint-disable-line react-hooks/exhaustive-deps

  const enqueueWrite = useCallback(<T,>(operation: () => Promise<T>) => {
    setPendingWrites(count => count + 1);
    const result = writeTail.current.then(operation).finally(() => setPendingWrites(count => count - 1));
    writeTail.current = result.catch(() => undefined);
    return result;
  }, []);

  const persistDraft = useCallback((content: StoryContent) => enqueueWrite(async () => {
    if (!ownsCurrentDraft()) return;
    const { review_digest } = await api.storyContent.saveDraft(slug, content);
    if (ownsCurrentDraft()) setReviewedDraft({ content, digest: review_digest });
  }), [enqueueWrite, ownsCurrentDraft, slug]);

  const cancelScheduledSave = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
  }, []);

  useEffect(() => {
    if (isOwner || !requireDraftReview) return;
    cancelScheduledSave();
    pendingDraft.current = null;
    restorePending.current = false;
    setRestoring(false);
    setEditMode(false);
    setPreviewVisitor(false);
    setSheet(null);
    setPhotoOpen(false);
    setDraft(EMPTY_DRAFT);
    setReviewedDraft(null);
    setDraftState('loading');
  }, [isOwner, requireDraftReview, cancelScheduledSave]);

  const flushDraft = useCallback(async () => {
    const next = pendingDraft.current;
    if (!next || next.saving || !ownsCurrentDraft()) return;
    cancelScheduledSave();
    next.saving = true;
    try {
      do {
        next.retryAfterFailure = false;
        try {
          await persistDraft(next.content);
          if (pendingDraft.current === next) pendingDraft.current = null;
          return;
        } catch { /* Keep the latest unsaved text for reconnect. */ }
      } while (next.retryAfterFailure && pendingDraft.current === next && ownsCurrentDraft());
    } finally {
      next.saving = false;
    }
  }, [cancelScheduledSave, ownsCurrentDraft, persistDraft]);

  const scheduleSave = useCallback((next: StoryContent) => {
    cancelScheduledSave();
    pendingDraft.current = { content: next, saving: false, retryAfterFailure: false };
    saveTimer.current = setTimeout(() => void flushDraft(), 900);
  }, [cancelScheduledSave, flushDraft]);

  useEffect(() => {
    if (!requireDraftReview || !isOwner) return;
    const reconnect = () => {
      const next = pendingDraft.current;
      if (next?.saving) next.retryAfterFailure = true;
      else void flushDraft();
    };
    const background = () => {
      if (document.visibilityState === 'hidden' && saveTimer.current !== null) void flushDraft();
    };
    window.addEventListener('online', reconnect);
    document.addEventListener('visibilitychange', background);
    return () => {
      window.removeEventListener('online', reconnect);
      document.removeEventListener('visibilitychange', background);
    };
  }, [flushDraft, isOwner, requireDraftReview]);

  const text = useCallback((field: string, dflt: string): string => {
    const v = active.text?.[field];
    return v !== undefined && v !== '' ? v : dflt;
  }, [active]);

  const setText = useCallback((field: string, value: string) => {
    if (restorePending.current || !ownsCurrentDraft()) return;
    setDraft((d) => {
      const next = { ...d, text: { ...(d.text || {}), [field]: value } };
      scheduleSave(next);
      return next;
    });
  }, [ownsCurrentDraft, scheduleSave]);

  const setPhoto = useCallback((slot: string, val: PhotoVal | null) => {
    if (restorePending.current || !ownsCurrentDraft()) return;
    setDraft((d) => {
      const photos = { ...(d.photos || {}) };
      if (val) photos[slot] = val; else delete photos[slot];
      const next = { ...d, photos };
      scheduleSave(next);
      return next;
    });
  }, [ownsCurrentDraft, scheduleSave]);

  const setPlates = useCallback((p: string[]) => {
    if (restorePending.current || !ownsCurrentDraft()) return;
    setDraft((d) => {
      const next = { ...d, plates: p };
      scheduleSave(next);
      return next;
    });
  }, [ownsCurrentDraft, scheduleSave]);

  const save = useCallback(async () => {
    const next = pendingDraft.current;
    cancelScheduledSave();
    await persistDraft(draft);
    if (pendingDraft.current === next) pendingDraft.current = null;
  }, [cancelScheduledSave, draft, persistDraft]);

  const publish = useCallback(async () => {
    if (!ownsCurrentDraft() || !canPublish || !reviewedDraft?.digest) {
      throw new Error('Wait for the reviewed draft to save before publishing.');
    }
    const { review_digest } = await api.storyContent.publish(slug, reviewedDraft.digest);
    if (!ownsCurrentDraft()) return;
    setPublished(reviewedDraft.content);
    setReviewedDraft(current => current === reviewedDraft ? { ...reviewedDraft, digest: review_digest } : current);
  }, [canPublish, ownsCurrentDraft, reviewedDraft, slug]);

  const refreshVersions = useCallback(async () => {
    try {
      const versions = await api.storyContent.versions(slug);
      if (ownsCurrentDraft()) setVersions(versions);
    } catch { /* none */ }
  }, [ownsCurrentDraft, slug]);

  const restore = useCallback(async (versionId: string) => {
    if (restorePending.current || !ownsCurrentDraft()) return;
    const deferred = pendingDraft.current;
    pendingDraft.current = null;
    if (requireDraftReview) {
      restorePending.current = true;
      setRestoring(true);
    }
    cancelScheduledSave();
    try {
      await enqueueWrite(async () => {
        if (!ownsCurrentDraft()) return;
        const { content, review_digest } = await api.storyContent.restore<StoryContent>(slug, versionId);
        if (!ownsCurrentDraft()) return;
        const restored = content || EMPTY_DRAFT;
        setDraft(restored);
        setReviewedDraft({ content: restored, digest: review_digest });
      });
    } catch (error) {
      if (requireDraftReview && ownsCurrentDraft() && deferred && !deferred.saving) scheduleSave(deferred.content);
      throw error;
    } finally {
      if (ownsCurrentDraft()) {
        restorePending.current = false;
        setRestoring(false);
      }
    }
  }, [cancelScheduledSave, enqueueWrite, ownsCurrentDraft, requireDraftReview, scheduleSave, slug]);

  const value: Ctx = {
    slug, isOwner, editing, setEditing, draftAccess, retryDraft, previewVisitor, setPreviewVisitor,
    loaded, dirty, saving, restoring, canPublish,
    text, setText,
    photos: active.photos || {},
    setPhoto,
    plates: active.plates ?? null,
    setPlates,
    save, publish, versions, refreshVersions, restore,
    registerFrame, frames,
    usedImages: Array.from(new Set([
      ...Object.values(published.photos || {}).map((p) => p.url),
      ...Object.values(draft.photos || {}).map((p) => p.url),
    ])),
    openSheet,
    photoOpen, setPhotoOpen,
  };

  return (
    <StoryEditCtx.Provider value={value}>
      {children}
      {editing && !restoring && sheet && (
        <EditSheet
          field={sheet.field}
          initial={sheet.value}
          multiline={sheet.multiline}
          label={sheet.label}
          onSave={(t) => { setText(sheet.field, t); setSheet(null); }}
          onClose={() => setSheet(null)}
        />
      )}
    </StoryEditCtx.Provider>
  );
};

// Touch-first device test (no hover; cramped inline editing). On these the
// bottom EditSheet replaces inline contentEditable.
const IS_TOUCH = typeof window !== 'undefined' && (('ontouchstart' in window) || (navigator.maxTouchPoints ?? 0) > 0);

// ── EditSheet ────────────────────────────────────────────────────────────────
// A roomy bottom sheet for editing one field on a phone: a large textarea above
// the keyboard with a Done bar. Avoids the cramped in-page caret and the
// keyboard hiding the text being edited.
const EditSheet: React.FC<{
  field: string;
  initial: string;
  multiline: boolean;
  label?: string;
  onSave: (t: string) => void;
  onClose: () => void;
}> = ({ initial, multiline, label, onSave, onClose }) => {
  const [val, setVal] = useState(initial);
  const labelId = useId();
  const dialog = useFocusTrap(true, { initialFocus: 'textarea' });
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 300, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
      <div aria-hidden="true" onClick={onClose} style={{ position: 'absolute', inset: 0, background: 'rgb(var(--tj-read-bg-rgb) / 0.55)' }} />
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelId}
        onKeyDown={event => {
          if (event.key !== 'Escape') return;
          event.stopPropagation();
          onClose();
        }}
        style={{ position: 'relative', background: 'var(--tj-read-card-to)', borderTop: '1px solid rgb(var(--tj-read-gold-rgb) / 0.35)', borderTopLeftRadius: 14, borderTopRightRadius: 14, padding: 14, paddingBottom: 'max(14px, env(safe-area-inset-bottom))', maxHeight: '72vh', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span id={labelId} style={{ fontFamily: 'var(--font-sans)', fontSize: 'var(--fs-ui-10)', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--tj-gold, var(--tj-read-gold-default))' }}>{label || 'Edit text'}</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={onClose} style={{ minHeight: 44, padding: '0 14px', background: 'transparent', border: '1px solid rgb(var(--tj-read-gold-rgb) / 0.3)', borderRadius: 4, color: 'var(--tj-read-taupe)', fontFamily: 'var(--font-sans)', fontSize: 12, cursor: 'pointer' }}>cancel</button>
            <button type="button" onClick={() => onSave(val.trimEnd())} style={{ minHeight: 44, padding: '0 18px', background: 'var(--tj-gold, var(--tj-read-gold-default))', border: 'none', borderRadius: 4, color: 'var(--tj-read-bg)', fontFamily: 'var(--font-sans)', fontSize: 12, letterSpacing: '0.06em', cursor: 'pointer' }}>done</button>
          </div>
        </div>
        <textarea
          aria-labelledby={labelId}
          value={val}
          onChange={(e) => setVal(e.target.value)}
          rows={multiline ? 6 : 2}
          style={{ width: '100%', resize: 'none', background: 'var(--tj-read-card-from)', border: '1px solid rgb(var(--tj-read-gold-rgb) / 0.25)', borderRadius: 6, color: 'var(--tj-read-cream)', fontFamily: "'Lora',Georgia,serif", fontSize: 17, lineHeight: 1.5, padding: 12, outline: 'none' }}
        />
      </div>
    </div>
  );
};

// ── EditableText ─────────────────────────────────────────────────────────────
// Renders the field's text. On desktop the owner edits in place (contentEditable);
// on touch, tapping opens the roomy bottom EditSheet instead.
export const EditableText: React.FC<{
  field: string;
  children: string; // the coded default
  as?: keyof React.JSX.IntrinsicElements;
  style?: React.CSSProperties;
  className?: string;
  multiline?: boolean;
}> = ({ field, children, as = 'span', style, className, multiline }) => {
  const { isOwner, editing, previewVisitor, restoring, text, setText, openSheet } = useStoryEdit();
  const Tag = as as any;
  const value = text(field, children);
  const liveEdit = isOwner && editing && !previewVisitor && !restoring;
  const ref = useRef<HTMLElement>(null);

  if (!liveEdit) {
    return <Tag style={style} className={className}>{value}</Tag>;
  }

  // Touch: tap opens the bottom sheet rather than cramped inline editing.
  if (IS_TOUCH) {
    const startEdit = () => openSheet(field, value, !!multiline, field);
    return (
      <Tag
        className={className}
        tabIndex={0}
        title="Edit text"
        onClick={(event: React.MouseEvent<HTMLElement>) => {
          event.currentTarget.focus({ preventScroll: true });
          startEdit();
        }}
        onKeyDown={(event: React.KeyboardEvent<HTMLElement>) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          startEdit();
        }}
        style={{ ...style, outline: '1px dashed rgb(var(--tj-read-gold-rgb) / 0.4)', outlineOffset: 3, borderRadius: 2, cursor: 'pointer', minWidth: 24 }}
      >
        {value}
      </Tag>
    );
  }

  return (
    <Tag
      ref={ref}
      className={className}
      contentEditable
      suppressContentEditableWarning
      onBlur={(e: React.FocusEvent) => {
        const t = (e.currentTarget as HTMLElement).innerText.replace(/ /g, ' ').trimEnd();
        if (t !== value) setText(field, t);
      }}
      onKeyDown={(e: React.KeyboardEvent) => {
        if (!multiline && e.key === 'Enter') { e.preventDefault(); (e.currentTarget as HTMLElement).blur(); }
      }}
      onFocus={(e: React.FocusEvent) => { (e.currentTarget as HTMLElement).style.outline = '1px dashed rgb(var(--tj-read-gold-rgb) / 0.7)'; }}
      onMouseOver={(e: React.MouseEvent) => { const el = e.currentTarget as HTMLElement; if (document.activeElement !== el) el.style.outline = '1px dashed rgb(var(--tj-read-gold-rgb) / 0.35)'; }}
      onMouseOut={(e: React.MouseEvent) => { const el = e.currentTarget as HTMLElement; if (document.activeElement !== el) el.style.outline = '1px dashed rgb(var(--tj-read-gold-rgb) / 0)'; }}
      style={{
        ...style,
        outline: '1px dashed rgb(var(--tj-read-gold-rgb) / 0)',
        outlineOffset: 4,
        borderRadius: 2,
        cursor: 'text',
        minWidth: 24,
        transition: 'outline-color 140ms',
      }}
      title="Click to edit"
    >
      {value}
    </Tag>
  );
};
// Its children are the field's coded default, a plain string it reads as a
// value, so the tea-term linker (src/lib/glossaryTerms.ts) must leave them be.
(EditableText as unknown as { noGlossaryTerms: boolean }).noGlossaryTerms = true;
