/**
 * Open a tea space (/advise), one of the four ways inside "Your tea space"
 * on Start here (Adrian, 2026-12-02). Built in the Read immersive frame
 * (ImmersiveRoot, masthead, two-column room + sticky cover rail).
 *
 * The page walks through how a build goes in five steps, lists spaces
 * already made this way, and links the other three ways in (Tea for your
 * business, Open a tea shop, Visit a tea space). Sourcing lives on Tea for
 * your business and sessions on Visit a tea space, so each offer has one
 * home. Every row answers to `adviseLive.ts`: `live` is a real link, `soon`
 * a title with no way in for a visitor, `draft` the owner's alone.
 *
 * The row verb ("open") is drawn by CSS from `data-act`; a row that only
 * tells (a space already made) carries no verb.
 *
 * Photos: inline-edit slots through StoryEditProvider slug="advise".
 */
import React, { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import {
  C, F, ImmersiveRoot, useImmersiveChrome, useReveals, useReadingProgress,
  ProgressTrack, ACCENTS,
} from '../read/immersive';
import { useIsReadOwner } from '../read/publishGate';
import { StoryEditProvider } from '../read/storyEdit';
import EditablePhoto from '../read/EditablePhoto';
import StoryEditorBar from '../read/StoryEditorBar';
import { InquiryForm } from '../../components/advise/InquiryForm';
import { adviseTestimonials } from '../../data/adviseTestimonials';
import { teaHousesOpen } from '../../lib/teaHouses';
import { ADVISE_STATE, type AdviseState } from './adviseLive';

// ── Data ──────────────────────────────────────────────────────────────────
// Open a tea space (Adrian, 2026-12-02): how a build goes in five steps, the
// spaces already made this way, and the other three ways inside "Your tea
// space". Sourcing lives on Tea for your business and sessions on Visit a tea
// space, so each offer has one home.
type AdviseSubRowData = {
  key: string;
  title: string;
  dek: string;
  /** No verb: a row that only tells (a space already made). */
  verb?: 'open' | 'ask';
  /** Real navigation target when live-linked, or the owner-reachable
   *  destination when this row is `soon`. */
  href?: string;
  /** Preselect this row opens the inquiry form with, when it has no href. */
  ask?: string;
};

export const ADVISE_STEPS: { title: string; line: string }[] = [
  { title: 'We meet.', line: 'In person or online. You say what you hope for, and we listen before suggesting anything.' },
  { title: 'We find its purpose.', line: 'Many people coming and going, something social, something quiet and meditative, or a mixed-use tea house that holds several of these. The purpose shapes every choice after it.' },
  { title: 'We look at what you have.', line: 'Keep the room, the furniture, the teaware and the team you already have, or start fresh with a look chosen for you.' },
  { title: 'We bring what it needs to reach its goal.', line: 'The look and the teaware, a tea menu sourced for your guests, training your team to brew and serve, and training them to teach others.' },
  { title: 'We stay.', line: 'Through the opening and after it: support, reordering, deepening knowledge and growing the practice.' },
];

const SPACES_MADE: AdviseSubRowData[] = [
  { key: 'resort', title: 'A resort tea house', dek: 'Staff trained in brewing, ceremony and service.' },
  { key: 'home-room', title: 'A home tea room', dek: 'Now host to monthly gatherings.' },
  { key: 'conversation-studio', title: 'A conversation studio', dek: 'Two people across a table: talks, podcasts, friendships.' },
  { key: 'ceremonial-room', title: 'A ceremonial room', dek: 'Twelve seats on the floor, charcoal, sound, silence.' },
  { key: 'studio-shop', title: 'A studio that is also a shop', dek: 'Where most people first meet tea.' },
];

const INSIDE_YOUR_TEA_SPACE: AdviseSubRowData[] = [
  { key: 'for-your-space', title: 'Tea for your business', dek: 'Hotels, studios and retreats: tea kept in stock, a team that can serve it.', verb: 'open', href: '/for-your-space' },
  { key: 'tea-shop', title: 'Open a tea shop', dek: 'From the first order to the shelf.', verb: 'open', href: '/store-launch-playbook' },
  { key: 'visit', title: 'Visit a tea space', dek: 'Come and sit: open sits, practice setup, private gatherings.', verb: 'open', href: '/tea-houses/visit' },
];

// Every key the page carries, so adviseLive.ts's map is checked against the
// real rows. Exported for AdviseIndex.test.tsx.
export const ADVISE_ROW_KEYS: string[] = [...SPACES_MADE, ...INSIDE_YOUR_TEA_SPACE].map((r) => r.key);

// ── Sub-ledger row. Three states: `live` is a real link or a real button
// that opens the inquiry form with its interest already ticked; `soon` is a
// title and a short line with no way in for a visitor, and, for the owner, a
// real link when the row carries one; `draft` is the owner's own workshop,
// filtered out for a visitor entirely before this ever renders. ───────────
const AdviseSubRow: React.FC<{
  row: AdviseSubRowData;
  state: AdviseState;
  isOwner: boolean;
  onAsk: (preselect: string) => void;
}> = ({ row, state, isOwner, onAsk }) => {
  const isSoon = state === 'soon';
  const isDraft = state === 'draft';
  const opensLink = isSoon ? (isOwner && !!row.href) : !!row.href;
  const opensForm = !isSoon && !opensLink && !!row.ask;
  const hoverable = (opensLink || opensForm) && !isSoon;

  const classNames = ['tj-advise-row'];
  if (hoverable) classNames.push('tj-advise-hoverable');
  if (isSoon) classNames.push('tj-advise-soon');
  if (isDraft) classNames.push('tj-advise-draft');
  const className = classNames.join(' ');

  const content = (
    <>
      <span className="tj-advise-row-title">{row.title}</span>
      <span className="tj-advise-row-sd">{row.dek}</span>
      <span className="tj-advise-verb-wrap">
        {row.verb && <span className="tj-advise-verb" data-act={row.verb} />}
        {isDraft && (
          <span style={{ fontFamily: F.mono, fontSize: 8.5, letterSpacing: '0.16em', textTransform: 'uppercase', color: C.gold, border: '1px solid rgb(var(--tj-read-gold-rgb) / 0.4)', borderRadius: 2, padding: '1px 5px', whiteSpace: 'nowrap' }}>
            Draft
          </span>
        )}
      </span>
    </>
  );

  if (opensLink && row.href) {
    return <Link to={row.href} className={className}>{content}</Link>;
  }
  if (opensForm && row.ask) {
    return (
      <button type="button" className={className} onClick={() => onAsk(row.ask as string)}>
        {content}
      </button>
    );
  }
  return (
    <div className={className} aria-label={isSoon ? `${row.title}, coming soon` : undefined}>
      {content}
    </div>
  );
};

// ── A titled group of rows, the shape the services ledger had. ───────────
const AdviseRowGroup: React.FC<{
  rubric: string;
  title: string;
  rows: AdviseSubRowData[];
  rowStates: Record<string, AdviseState>;
  isOwner: boolean;
  onAsk: (preselect: string) => void;
}> = ({ rubric, title, rows, rowStates, isOwner, onAsk }) => {
  const visibleRows = rows.filter((r) => isOwner || (rowStates[r.key] ?? 'draft') !== 'draft');
  if (visibleRows.length === 0) return null;
  return (
    <div className="tj-advise-svc" style={{ marginTop: 46 }}>
      <div style={{ fontFamily: F.ui, fontSize: 9, fontWeight: 500, letterSpacing: '0.22em', textTransform: 'uppercase', color: C.dim, marginBottom: 10 }}>
        {rubric}
      </div>
      <h2 style={{ fontFamily: F.display, fontWeight: 400, fontSize: 'clamp(26px,3vw,34px)', lineHeight: 1.04, color: 'var(--tj-read-ink)', margin: 0 }}>
        {title}
      </h2>
      <div className="tj-advise-subs">
        {visibleRows.map((row) => (
          <AdviseSubRow key={row.key} row={row} state={rowStates[row.key] ?? 'draft'} isOwner={isOwner} onAsk={onAsk} />
        ))}
      </div>
    </div>
  );
};

// ── The five steps, numbered. ─────────────────────────────────────────────
const AdviseSteps: React.FC = () => (
  <ol style={{ listStyle: 'none', margin: '18px 0 0', padding: 0, borderTop: '1px solid rgb(var(--tj-read-gold-rgb) / 0.10)' }}>
    {ADVISE_STEPS.map((step, i) => (
      <li key={step.title} style={{ display: 'grid', gridTemplateColumns: '28px minmax(0,1fr)', gap: 12, padding: '14px 0', borderBottom: '1px solid rgb(var(--tj-read-gold-rgb) / 0.10)' }}>
        <span style={{ fontFamily: F.display, fontStyle: 'italic', fontSize: 19, lineHeight: 1.2, color: C.gold }}>{i + 1}</span>
        <span>
          <span style={{ display: 'block', fontFamily: F.display, fontSize: 21, lineHeight: 1.15, color: 'var(--tj-read-warm)' }}>{step.title}</span>
          <span style={{ display: 'block', fontFamily: F.body, fontSize: 14, lineHeight: 1.6, color: 'var(--tj-read-taupe)', marginTop: 4 }}>{step.line}</span>
        </span>
      </li>
    ))}
  </ol>
);

// ── Lead cover: "Start here". A button, not a link, since it opens the
// inquiry form rather than navigating. Its accessible name is fixed at
// "Start a conversation" via aria-label, matched exactly by
// tests/inquiry-delivery.spec.ts. ───────────────────────────────────────────
const AdviseLeadCover: React.FC<{ onOpen: () => void }> = ({ onOpen }) => (
  <button
    type="button"
    aria-label="Start a conversation"
    onClick={onOpen}
    className="tj-advise-frame"
    style={{
      position: 'relative',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'flex-end',
      minHeight: 'clamp(320px,40vw,400px)',
      width: '100%',
      border: '1px solid rgb(var(--tj-read-gold-rgb) / 0.24)',
      overflow: 'hidden',
      textDecoration: 'none',
      color: 'inherit',
      background: 'linear-gradient(158deg,var(--tj-read-card-from) 0%,var(--tj-read-card-to) 56%,var(--tj-read-bg) 100%)',
      cursor: 'pointer',
      padding: 0,
      font: 'inherit',
      textAlign: 'left',
    }}
  >
    <div className="tj-advise-photo" style={{ position: 'absolute', inset: 0 }}>
      <EditablePhoto slot="cover-conversation" alt="" fill placeholderBg="var(--tj-read-bg)" defaultPhoto={advisePhoto('cover-conversation')} />
    </div>
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 64% 56% at 60% 28%, rgb(var(--tj-read-gold-rgb) / 0.10), transparent 64%)' }} />
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: 'linear-gradient(0deg, rgb(var(--tj-read-bg-rgb) / 0.97) 0%, rgb(var(--tj-read-bg-rgb) / 0.86) 42%, transparent 78%)' }} />
    <div style={{ position: 'relative', padding: 'clamp(24px,3vw,32px)' }}>
      <div style={{ fontFamily: F.mono, fontSize: 10, letterSpacing: '0.26em', textTransform: 'uppercase', color: C.gold, marginBottom: 14 }}>
        Start here
      </div>
      <div style={{ fontFamily: F.display, fontWeight: 400, fontSize: 'clamp(34px,4.4vw,46px)', lineHeight: 0.98, color: 'var(--tj-read-cream)' }}>
        Start a <span style={{ fontStyle: 'italic', color: C.gold }}>conversation</span>
      </div>
      <div style={{ fontFamily: F.body, fontStyle: 'italic', fontSize: 14, lineHeight: 1.5, color: 'var(--tj-read-taupe)', marginTop: 14, maxWidth: 330 }}>
        Where you are, what the space is for, and what you have already. The rest is for the meeting.
      </div>
    </div>
  </button>
);

/** Adrian's own photographs, shipped as site files, under each Advise frame until he drops another in (2026-11-29). */
// The conversation cover is the tea space by the stone garden Adrian chose
// for Create (2026-12-02: "it's not about me, it's about creating the tea space").
const ADVISE_PHOTO_FILES: Record<string, string> = { 'cover-conversation': '/photos/tea-houses/cover.webp' };
const ADVISE_PHOTOS: Record<string, number> = { 'cover-conversation': 0.5, 'cover-design': 0.5, 'cover-sourcing': 0.6, 'soon-projects': 0.55, 'soon-journeys': 0.5 };
const advisePhoto = (slot: string) => (slot in ADVISE_PHOTOS ? { url: ADVISE_PHOTO_FILES[slot] ?? `/photos/advise/${slot}.webp`, x: 0.5, y: ADVISE_PHOTOS[slot] } : undefined);


// ── Secondary cover, reused for the Design / Sourcing / Projects slots.
// Renders a Link when `to` is given (Projects, once live), a button opening
// the form otherwise. ───────────────────────────────────────────────────────
const AdviseSecondaryCover: React.FC<{
  kicker: string;
  title: React.ReactNode;
  slot: string;
  to?: string;
  onClick?: () => void;
}> = ({ kicker, title, slot, to, onClick }) => {
  const inner = (
    <>
      <div className="tj-advise-photo" style={{ position: 'absolute', inset: 0 }}>
        <EditablePhoto slot={slot} alt="" fill placeholderBg="var(--tj-read-bg)" defaultPhoto={advisePhoto(slot)} />
      </div>
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: 'linear-gradient(0deg, rgb(var(--tj-read-bg-rgb) / 0.86), transparent 64%)' }} />
      <div style={{ position: 'relative', padding: '16px 18px' }}>
        <div style={{ fontFamily: F.mono, fontSize: 8.5, letterSpacing: '0.22em', textTransform: 'uppercase', color: C.gold, marginBottom: 7 }}>
          {kicker}
        </div>
        <div style={{ fontFamily: F.display, fontSize: 25, lineHeight: 1, color: 'var(--tj-read-cream)' }}>
          {title}
        </div>
      </div>
    </>
  );
  const sharedStyle: React.CSSProperties = {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'flex-end',
    minHeight: 150,
    width: '100%',
    border: '1px solid rgb(var(--tj-read-gold-rgb) / 0.18)',
    overflow: 'hidden',
    textDecoration: 'none',
    color: 'inherit',
    background: 'linear-gradient(150deg,var(--tj-read-card-from),var(--tj-read-card-to))',
    cursor: 'pointer',
    padding: 0,
    font: 'inherit',
    textAlign: 'left',
  };
  if (to) {
    return <Link to={to} className="tj-advise-frame" style={sharedStyle}>{inner}</Link>;
  }
  return (
    <button type="button" className="tj-advise-frame" style={sharedStyle} onClick={onClick}>
      {inner}
    </button>
  );
};

// ── Responsive rule for the two-column room collapse, and the ledger's own
// hover/verb mechanics. Scoped to this page so it never fights the
// identically-shaped rules ReadIndex and CraftIndex inject for their own
// pages. The verb text ("open" / "ask" / "coming soon") is CSS-generated
// content, never React text, so a visitor's markup carries the words
// "coming soon" exactly once per soon row (in that row's own aria-label),
// not twice. ─────────────────────────────────────────────────────────────
const ADVISE_ROOM_RESPONSIVE_STYLE = `
  @media (max-width: 900px) {
    .tj-advise-room { grid-template-columns: minmax(0,1fr) !important; gap: 48px !important; }
    .tj-advise-rail { position: static !important; order: -1; }
  }
  .tj-advise-photo img { filter: saturate(0.85); }

  .tj-advise-frame { transition: border-color 240ms; }
  .tj-advise-frame:hover { border-color: rgb(var(--tj-read-gold-rgb) / 0.5); }

  .tj-advise-svc-title { transition: color 240ms; }
  .tj-advise-svc-title:hover { color: var(--tj-read-hover-ink); }

  .tj-advise-subs { margin: 18px 0 0; padding: 0; border-top: 1px solid rgb(var(--tj-read-gold-rgb) / 0.10); }

  .tj-advise-row {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0,auto) minmax(0,1fr) auto;
    align-items: baseline;
    gap: 14px;
    padding: 11px 8px 11px 0;
    border-bottom: 1px solid rgb(var(--tj-read-gold-rgb) / 0.10);
    text-decoration: none;
    color: inherit;
    background: none;
    border-left: none;
    border-right: none;
    border-top: none;
    font: inherit;
    text-align: left;
    width: 100%;
    cursor: default;
  }
  .tj-advise-row.tj-advise-hoverable {
    cursor: pointer;
    transition: padding-left 260ms cubic-bezier(.22,1,.36,1);
  }
  .tj-advise-row.tj-advise-hoverable:hover { padding-left: 10px; }
  .tj-advise-row::before {
    content: "";
    position: absolute;
    left: 0;
    top: 0;
    bottom: -1px;
    width: 1px;
    background: var(--tj-gold, var(--tj-read-gold-default));
    transform: scaleY(0);
    transform-origin: top;
    transition: transform 260ms cubic-bezier(.22,1,.36,1);
  }
  .tj-advise-row.tj-advise-hoverable:hover::before { transform: scaleY(1); }
  .tj-advise-row-title {
    position: relative;
    font-family: var(--font-display);
    font-size: 19px;
    line-height: 1.1;
    color: var(--tj-read-warm);
    white-space: nowrap;
    background: linear-gradient(var(--tj-gold, var(--tj-read-gold-default)), var(--tj-gold, var(--tj-read-gold-default))) no-repeat left 100% / 0 1px;
    transition: color 240ms, background-size 320ms cubic-bezier(.22,1,.36,1);
    padding-bottom: 1px;
  }
  .tj-advise-row.tj-advise-hoverable:hover .tj-advise-row-title {
    color: var(--tj-read-hover-ink);
    background-size: 100% 1px;
  }
  .tj-advise-row-sd {
    font-family: var(--font-body);
    font-style: italic;
    font-size: 12.5px;
    line-height: 1.4;
    color: var(--tj-read-dim);
  }
  .tj-advise-verb-wrap { display: flex; align-items: center; gap: 6px; justify-self: end; }
  .tj-advise-verb {
    display: inline-flex;
    align-items: baseline;
    gap: 6px;
    font-family: var(--font-sans);
    font-size: 8.5px;
    font-weight: 500;
    letter-spacing: 0.22em;
    text-transform: uppercase;
    color: var(--tj-gold, var(--tj-read-gold-default));
    white-space: nowrap;
  }
  .tj-advise-verb::before { content: attr(data-act); }
  .tj-advise-verb::after {
    content: "→";
    font-family: var(--font-body);
    font-size: 12px;
    letter-spacing: 0;
    color: var(--tj-gold-lt, var(--tj-read-gold-lt-default));
    opacity: 0;
    transform: translateX(-6px);
    transition: opacity 240ms, transform 260ms cubic-bezier(.22,1,.36,1);
  }
  .tj-advise-row.tj-advise-hoverable:hover .tj-advise-verb::after {
    opacity: 1;
    transform: translateX(0);
  }

  .tj-advise-row.tj-advise-soon { opacity: 0.62; }
  .tj-advise-row.tj-advise-soon .tj-advise-row-title {
    color: var(--tj-read-dim);
    background-size: 0 1px !important;
  }
  .tj-advise-row.tj-advise-soon .tj-advise-verb { color: var(--tj-read-dim); }
  .tj-advise-row.tj-advise-soon .tj-advise-verb::before { content: "coming soon"; }
  .tj-advise-row.tj-advise-soon .tj-advise-verb::after { display: none; }

  .tj-advise-row.tj-advise-draft { opacity: 0.5; }

  .tj-advise-quiet .tj-advise-row-title { font-size: 17px; }

  @media (max-width: 520px) {
    .tj-advise-row { grid-template-columns: minmax(0,1fr) auto; row-gap: 2px; }
    .tj-advise-row-title { grid-row: 1; grid-column: 1; }
    .tj-advise-verb-wrap { grid-row: 1; grid-column: 2; }
    .tj-advise-row-sd { grid-row: 2; grid-column: 1 / -1; }
  }
`;

// ── Main component ───────────────────────────────────────────────────────
const AdviseIndex: React.FC = () => {
  useImmersiveChrome(ACCENTS[0]);

  const isOwner = useIsReadOwner();
  const rowStates: Record<string, AdviseState> = teaHousesOpen() ? { ...ADVISE_STATE, visit: 'live' } : ADVISE_STATE;

  const [inquiryOpen, setInquiryOpen] = useState(false);
  const [inquiryPreselect, setInquiryPreselect] = useState('');
  const openInquiry = useCallback((preselect: string) => {
    setInquiryPreselect(preselect);
    setInquiryOpen(true);
  }, []);

  const testimonial = adviseTestimonials[0];

  const rootRef = useReveals([isOwner]);
  const progress = useReadingProgress();

  return (
    <StoryEditProvider slug="advise">
    <ImmersiveRoot rootRef={rootRef}>
      <Helmet>
        <title>Open a tea space · Teajia</title>
        <meta name="description" content="Open a tea space, from a corner of a home to a room inside a resort. Every tea space starts with a conversation about who it is for." />
      </Helmet>

      <style>{ADVISE_ROOM_RESPONSIVE_STYLE}</style>

      <nav style={{ position: 'sticky', top: 'env(safe-area-inset-top, 0px)', zIndex: 20, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: '13px clamp(18px,4vw,44px)', background: 'rgb(var(--tj-read-bg-rgb) / 0.72)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', borderBottom: '1px solid rgb(var(--tj-read-gold-rgb) / 0.12)' }}>
        <span style={{ fontFamily: F.display, fontWeight: 600, fontSize: 18, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.ink }}>Teajia</span>
        <span style={{ fontFamily: F.mono, fontSize: 10, letterSpacing: '0.2em', textTransform: 'uppercase', color: C.dim, whiteSpace: 'nowrap' }}>Your tea space</span>
        <ProgressTrack progress={progress} />
      </nav>

      <article style={{ position: 'relative', zIndex: 1 }}>

        {/* MASTHEAD */}
        <header style={{ position: 'relative', maxWidth: 1240, margin: '0 auto', padding: 'clamp(54px,9vw,118px) clamp(24px,5vw,56px) clamp(34px,5vw,56px)', overflow: 'hidden' }}>
          <div aria-hidden="true" style={{ position: 'absolute', top: '-12%', right: '-2%', fontFamily: F.cn, fontWeight: 200, fontSize: 'min(46vw,440px)', lineHeight: 1, color: 'rgb(var(--tj-read-gold-rgb) / 0.05)', pointerEvents: 'none', userSelect: 'none' }}>茶</div>
          <div style={{ position: 'relative', maxWidth: 760 }}>
            <div style={{ fontFamily: F.mono, fontSize: 11, letterSpacing: '0.42em', textTransform: 'uppercase', color: C.gold, marginBottom: 26 }}>
              Your tea space
            </div>
            <h1 style={{ fontFamily: F.display, fontWeight: 500, fontSize: 'clamp(54px,10vw,124px)', lineHeight: 0.92, letterSpacing: '0.01em', color: 'var(--tj-read-cream)', margin: 0 }}>
              Open a{' '}
              <span style={{ fontStyle: 'italic', color: C.gold, whiteSpace: 'nowrap' }}>tea space</span>
            </h1>
            <p style={{ fontFamily: F.display, fontStyle: 'italic', fontWeight: 400, fontSize: 'clamp(19px,2.4vw,27px)', lineHeight: 1.45, color: 'var(--tj-read-taupe)', margin: '26px 0 0', maxWidth: 560 }}>
              Every tea space starts with a conversation about who it is for. Bring a sketch, a room you already have, or only the wish.
            </p>
          </div>
        </header>

        {/* ROOM: the steps and rows + cover rail */}
        <div
          className="tj-advise-room"
          data-reveal
          style={{
            maxWidth: 1240,
            margin: '0 auto',
            padding: 'clamp(20px,3vw,40px) clamp(24px,5vw,56px) clamp(40px,6vw,80px)',
            display: 'grid',
            gridTemplateColumns: 'minmax(0,1.55fr) minmax(0,1fr)',
            gap: 'clamp(36px,5vw,76px)',
            alignItems: 'start',
          }}
        >
          <section>
            <div className="tj-advise-svc">
              <div style={{ fontFamily: F.ui, fontSize: 9, fontWeight: 500, letterSpacing: '0.22em', textTransform: 'uppercase', color: C.dim, marginBottom: 10 }}>
                Five steps
              </div>
              <h2 style={{ fontFamily: F.display, fontWeight: 400, fontSize: 'clamp(28px,3.2vw,38px)', lineHeight: 1.04, color: 'var(--tj-read-ink)', margin: 0 }}>
                How a space comes together
              </h2>
              <AdviseSteps />
            </div>

            <AdviseRowGroup rubric="Made this way" title="Spaces made this way" rows={SPACES_MADE} rowStates={rowStates} isOwner={isOwner} onAsk={openInquiry} />
            <AdviseRowGroup rubric="Also inside" title="Your tea space" rows={INSIDE_YOUR_TEA_SPACE} rowStates={rowStates} isOwner={isOwner} onAsk={openInquiry} />
          </section>

          {/* RIGHT: COVER RAIL (sticky) */}
          <aside className="tj-advise-rail" style={{ position: 'sticky', top: 88 }}>
            <div style={{ fontFamily: F.ui, fontSize: 10, fontWeight: 500, letterSpacing: '0.26em', textTransform: 'uppercase', color: C.dim, marginBottom: 18 }}>
              Start here
            </div>

            <AdviseLeadCover onOpen={() => openInquiry('Space design or tea integration')} />

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 14 }}>
              <AdviseSecondaryCover
                kicker="For a business"
                title={<>Tea for your <span style={{ fontStyle: 'italic', color: C.gold }}>business</span></>}
                slot="cover-sourcing"
                to="/for-your-space"
              />
            </div>

            <p style={{ fontFamily: F.display, fontStyle: 'italic', fontSize: 17, lineHeight: 1.5, color: C.dim, margin: '24px 2px 0' }}>
              “{testimonial.quote}”
              <span style={{ display: 'block', fontFamily: F.ui, fontStyle: 'normal', fontSize: 9, letterSpacing: '0.18em', textTransform: 'uppercase', color: C.dim, marginTop: 8 }}>
                {testimonial.name} · {testimonial.title}
              </span>
            </p>
          </aside>
        </div>

        {/* Footer is rendered globally by App.tsx for all browse pages, no
            page-local footer here, or it double-renders. */}

      </article>
    </ImmersiveRoot>
    <InquiryForm isOpen={inquiryOpen} onClose={() => setInquiryOpen(false)} preselect={inquiryPreselect} />
    <StoryEditorBar />
    </StoryEditProvider>
  );
};

export default AdviseIndex;
