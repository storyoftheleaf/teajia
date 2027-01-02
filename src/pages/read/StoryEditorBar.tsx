/**
 * @color-literals. The Read section is one always-dark editorial surface.
 * Rationale, and the conditions on this exception, in read/immersive.tsx.
 */
/**
 * StoryEditorBar, the floating owner toolbar for a hand-built Read story.
 *
 * Shown only to the owner. One switch turns edit mode on (every editable zone
 * lights up). While editing: a live saved/saving indicator, a "view as visitor"
 * toggle, Publish (go live), and an Undo panel listing past published versions
 * to roll back to. Text-only labels, no icons, matches the brand.
 */
import React, { useEffect, useState } from 'react';
import { ApiError } from '../../lib/api';
import { useStoryEdit } from './storyEdit';

const IS_TOUCH = typeof window !== 'undefined' && (('ontouchstart' in window) || (navigator.maxTouchPoints ?? 0) > 0);

// Desktop: a faint top-right pill that expands downward when editing.
// Touch: the toolbar anchors to the BOTTOM (thumb reach), above the safe area,
// and the not-editing trigger sits bottom-right clear of the site nav.
const barWrap = (editing: boolean): React.CSSProperties => {
  if (IS_TOUCH) {
    // Anchor TOP (under the article header), not bottom: the site's bottom nav
    // bar is tall and the edit pill must never land on it.
    return {
      position: 'fixed',
      left: editing ? 8 : 'auto',
      right: 8,
      top: 'calc(var(--bar-top) + 52px)',
      zIndex: 200,
      display: 'flex',
      flexDirection: 'column',
      alignItems: editing ? 'stretch' : 'flex-end',
      gap: 8,
      maxHeight: '76vh',
      overflowY: 'auto',
      padding: editing ? '10px 10px' : 0,
      background: editing ? 'rgb(var(--tj-read-bg-rgb) / 0.96)' : 'transparent',
      border: editing ? '1px solid rgb(var(--tj-read-gold-rgb) / 0.3)' : 'none',
      borderRadius: 10,
      backdropFilter: editing ? 'blur(10px)' : 'none',
      WebkitBackdropFilter: editing ? 'blur(10px)' : 'none',
      fontFamily: 'var(--font-sans)',
    };
  }
  return {
    position: 'fixed',
    right: 'clamp(10px,2.5vw,20px)',
    top: 'calc(var(--site-header-h) + clamp(64px,9vh,84px))',
    zIndex: 200,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: 8,
    maxWidth: 'min(94vw, 720px)',
    padding: editing ? '10px 12px' : 0,
    background: editing ? 'rgb(var(--tj-read-bg-rgb) / 0.94)' : 'transparent',
    border: editing ? '1px solid rgb(var(--tj-read-gold-rgb) / 0.3)' : 'none',
    borderRadius: 6,
    backdropFilter: editing ? 'blur(10px)' : 'none',
    WebkitBackdropFilter: editing ? 'blur(10px)' : 'none',
    fontFamily: 'var(--font-sans)',
  };
};

const pill = (active = false): React.CSSProperties => ({
  fontFamily: 'var(--font-sans)',
  fontSize: IS_TOUCH ? 12 : 11,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  padding: IS_TOUCH ? '11px 16px' : '8px 14px',
  minHeight: IS_TOUCH ? 44 : undefined,
  borderRadius: 3,
  border: '1px solid rgb(var(--tj-read-gold-rgb) / 0.4)',
  background: active ? 'var(--tj-gold, var(--tj-read-gold-default))' : 'rgb(var(--tj-read-bg-rgb) / 0.92)',
  color: active ? 'var(--tj-read-bg)' : 'var(--tj-read-taupe)',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
});

interface StoryEditorBarProps {
  /** Tuck the not-editing trigger into the window's top-right corner, tiny,
   *  for a page whose photograph runs to that edge (the home page). */
  corner?: boolean;
  /** The page's top bar carries the trigger as a word (EditWord), so the bar
   *  shows nothing until editing starts. */
  inBar?: boolean;
}

/**
 * The owner's way into editing, as a word in a Read piece's top bar beside
 * Share and set exactly like it: no pill, no border, no blur. It replaced a
 * floating pill that sat just under Share and read as a second control
 * fighting the first. Nothing shows to a visitor, or once editing starts
 * (the toolbar's "done editing" takes over).
 */
export const EditWord: React.FC = () => {
  const { isOwner, editing, setEditing, draftAccess, retryDraft } = useStoryEdit();
  if (!isOwner || editing) return null;
  return (
    <button
      type="button"
      onClick={draftAccess === 'unavailable' ? retryDraft : () => setEditing(true)}
      disabled={draftAccess === 'loading'}
      className="tj-share"
      data-testid="read-edit-bar"
      title={draftAccess === 'unavailable' ? 'Retry loading the draft' : 'Owner editing'}
      aria-label={draftAccess === 'unavailable' ? 'Retry loading the draft' : undefined}
      style={{ flexShrink: 0, background: 'none', border: 0, cursor: 'pointer', padding: '12px 4px', margin: '-12px 0', fontFamily: 'var(--font-masthead)', fontWeight: 500, fontSize: 14, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--tj-read-taupe)' }}
    >
      {draftAccess === 'unavailable' ? 'Retry draft' : 'Edit'}
    </button>
  );
};

const StoryEditorBar: React.FC<StoryEditorBarProps> = ({ corner = false, inBar = false }) => {
  const {
    isOwner, editing, setEditing, draftAccess, retryDraft, previewVisitor, setPreviewVisitor,
    dirty, saving, restoring, canPublish, publish, versions, refreshVersions, restore,
    frames, photos, photoOpen,
  } = useStoryEdit();
  const [showHistory, setShowHistory] = useState(false);
  const [showGaps, setShowGaps] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  if (!isOwner || photoOpen) return null;

  const status = restoring ? 'restoring…' : saving ? 'saving…' : dirty ? 'unsaved draft' : 'draft saved';
  const emptyFrames = frames.filter((f) => !photos[f.slot]);

  const jumpTo = (slot: string) => {
    // the frame's drop-zone has a stable label rendered; scroll the nearest
    // figure containing this slot into view by finding its registered element.
    const el = document.querySelector(`[data-frame-slot="${slot}"]`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setShowGaps(false);
  };

  // Not editing: just a faint, low-key trigger that stays out of the way,
  // unless the page's top bar already carries it.
  if (!editing && inBar) return null;
  if (!editing) {
    return (
      // The chip stays as small as it looks; the button around it is a transparent
      // margin, so a thumb that lands near it still counts. The corner wrapper sits
      // back by that margin, so the chip itself does not move. Only 6px in the
      // corner: it floats over every page, and more would cover the controls
      // under it (Your Table's light/dark switch is right there).
      <div style={corner ? { ...barWrap(false), top: 'calc(env(safe-area-inset-top, 0px) - 2px)', right: -2 } : barWrap(false)}>
        <button
          type="button"
          onClick={draftAccess === 'unavailable' ? retryDraft : () => setEditing(true)}
          disabled={draftAccess === 'loading'}
          aria-label={draftAccess === 'unavailable' ? 'Retry loading the draft' : undefined}
          style={{ padding: 6, margin: corner ? 0 : -6, background: 'none', border: 0, cursor: 'pointer' }}
          onMouseOver={(e) => { const chip = e.currentTarget.firstElementChild as HTMLElement; chip.style.color = 'var(--tj-read-cream)'; chip.style.borderColor = 'rgb(var(--tj-read-gold-rgb) / 0.6)'; }}
          onMouseOut={(e) => { const chip = e.currentTarget.firstElementChild as HTMLElement; chip.style.color = 'rgb(var(--tj-read-taupe-rgb) / 0.75)'; chip.style.borderColor = corner ? 'transparent' : 'rgb(var(--tj-read-gold-rgb) / 0.25)'; }}
          title={draftAccess === 'unavailable' ? 'Retry loading the draft' : 'Owner editing'}
        >
          <span
            style={{
              display: 'block',
              fontFamily: 'var(--font-sans)',
              fontSize: corner ? 8 : 10,
              letterSpacing: '0.14em',
              textTransform: 'uppercase',
              padding: corner ? '2px 5px' : '7px 12px',
              borderRadius: 3,
              border: corner ? '1px solid transparent' : '1px solid rgb(var(--tj-read-gold-rgb) / 0.25)',
              background: 'rgb(var(--tj-read-bg-rgb) / 0.55)',
              color: 'rgb(var(--tj-read-taupe-rgb) / 0.75)',
              backdropFilter: 'blur(6px)',
              WebkitBackdropFilter: 'blur(6px)',
            }}
          >
            {draftAccess === 'unavailable' ? 'Retry draft' : 'edit'}
          </span>
        </button>
      </div>
    );
  }

  return (
    <div style={barWrap(true)}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-start' }}>
        <span style={{ fontSize: 'var(--fs-ui-10)', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--tj-gold, var(--tj-read-gold-default))', marginRight: 4 }}>
          Owner ·
        </span>
        {editing && (
          <span role="status" style={{ fontSize: 'var(--fs-ui-10)', letterSpacing: '0.06em', color: dirty || saving ? 'var(--tj-gold-lt, var(--tj-read-gold-lt-default))' : 'var(--tj-read-dim)', background: 'rgb(var(--tj-read-bg-rgb) / 0.92)', padding: '6px 10px', borderRadius: 3, border: '1px solid rgb(var(--tj-read-gold-rgb) / 0.2)' }}>
            {status}
          </span>
        )}

        {editing && emptyFrames.length > 0 && (
          <button type="button" style={pill(showGaps)} onClick={() => setShowGaps(!showGaps)}>
            {emptyFrames.length} photo{emptyFrames.length === 1 ? '' : 's'} needed
          </button>
        )}

        {editing && (
          <button type="button" style={pill(previewVisitor)} onClick={() => setPreviewVisitor(!previewVisitor)}>
            {previewVisitor ? 'editing view' : 'view as visitor'}
          </button>
        )}

        {editing && (
          <button
            type="button"
            style={pill(showHistory)}
            onClick={async () => { if (!showHistory) await refreshVersions(); setShowHistory(!showHistory); }}
          >
            undo
          </button>
        )}

        {editing && (
          <button
            type="button"
            style={{ ...pill(false), borderColor: 'rgb(var(--tj-read-gold-rgb) / 0.7)', color: 'var(--tj-read-cream)' }}
            disabled={publishing || !canPublish}
            onClick={async () => {
              setPublishing(true);
              try {
                await publish();
                setToast('Published. Live now.');
              } catch (error) {
                setToast(error instanceof ApiError && error.data?.code === 'stale_story_review'
                  ? 'The draft changed. Reload to review it before publishing.'
                  : 'Publish failed. Try again.');
              } finally {
                setPublishing(false);
              }
            }}
          >
            {publishing ? 'publishing…' : 'publish'}
          </button>
        )}

        <button
          type="button"
          style={pill(editing)}
          onClick={() => { setEditing(!editing); if (editing) setPreviewVisitor(false); }}
        >
          {editing ? 'done editing' : 'edit story'}
        </button>
      </div>

      {showHistory && (
        <div style={{ width: 280, maxHeight: 320, overflowY: 'auto', padding: 12, border: '1px solid rgb(var(--tj-read-gold-rgb) / 0.4)', borderRadius: 4, background: 'rgb(var(--tj-read-bg-rgb) / 0.97)' }}>
          <div style={{ fontSize: 'var(--fs-ui-10)', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--tj-gold, var(--tj-read-gold-default))', marginBottom: 10 }}>Undo to a past version</div>
          {versions.length === 0 && (
            <div style={{ fontSize: 11, color: 'var(--tj-read-dim)', lineHeight: 1.5 }}>No past versions yet. They appear here each time you publish.</div>
          )}
          {versions.map((v) => (
            <button
              key={v.id}
              type="button"
              disabled={restoring}
              onClick={async () => {
                try {
                  await restore(v.id);
                  setShowHistory(false);
                } catch {
                  setToast('Restore failed. Try again.');
                }
              }}
              style={{ display: 'block', width: '100%', textAlign: 'left', padding: '8px 6px', background: 'transparent', border: 'none', borderBottom: '1px solid rgb(var(--tj-read-gold-rgb) / 0.12)', color: 'var(--tj-read-taupe)', cursor: 'pointer', fontFamily: 'var(--font-sans)', fontSize: 11 }}
            >
              {new Date(v.created_at + 'Z').toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
              <span style={{ color: 'var(--tj-read-dim)' }}> · restore</span>
            </button>
          ))}
        </div>
      )}

      {showGaps && editing && (
        <div style={{ width: 280, padding: 12, border: '1px solid rgb(var(--tj-read-gold-rgb) / 0.4)', borderRadius: 4, background: 'rgb(var(--tj-read-bg-rgb) / 0.97)' }}>
          <div style={{ fontSize: 'var(--fs-ui-10)', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--tj-gold, var(--tj-read-gold-default))', marginBottom: 10 }}>What still needs a photo</div>
          {emptyFrames.length === 0 ? (
            <div style={{ fontSize: 11, color: 'var(--tj-read-dim)' }}>Every frame has a photo. Nicely done.</div>
          ) : emptyFrames.map((f) => (
            <button key={f.slot} type="button" onClick={() => jumpTo(f.slot)}
              style={{ display: 'block', width: '100%', textAlign: 'left', padding: '7px 6px', background: 'transparent', border: 'none', borderBottom: '1px solid rgb(var(--tj-read-gold-rgb) / 0.12)', color: 'var(--tj-read-taupe)', cursor: 'pointer', fontFamily: 'var(--font-sans)', fontSize: 11 }}>
              {f.label}<span style={{ color: 'var(--tj-read-dim)' }}> · jump</span>
            </button>
          ))}
        </div>
      )}

      {toast && (
        <div role="status" style={{ alignSelf: IS_TOUCH ? 'stretch' : 'flex-end', textAlign: 'center', padding: '10px 14px', borderRadius: 4, background: 'rgb(var(--tj-read-gold-rgb) / 0.95)', color: 'var(--tj-read-bg)', fontFamily: 'var(--font-sans)', fontSize: 12, letterSpacing: '0.06em' }}>
          {toast}
        </div>
      )}
    </div>
  );
};

export default StoryEditorBar;
