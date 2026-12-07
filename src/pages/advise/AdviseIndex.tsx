/**
 * Open a tea space (/advise), one of the four ways inside "Your tea space"
 * on Start here (Adrian, 2026-12-02). Built from the tea space bands
 * (src/components/teaSpace/, option 2, approved 2026-12-02): the stone garden
 * tea space as the cover with the title over it, the five-step path on a
 * drawn band, each step in its own band alternating photograph and drawing,
 * the spaces already made, Start a conversation as a full-bleed band, then
 * the business cover with the quote and the other three ways in.
 *
 * Sourcing lives on Tea for your business and sessions on Visit a tea space,
 * so each offer has one home. Every row answers to `adviseLive.ts`: `live` is
 * a real link, `soon` a title with no way in for a visitor, `draft` the
 * owner's alone.
 *
 * The row verb ("open") is drawn by CSS from `data-act`; a row that only
 * tells (a space already made) carries no verb.
 *
 * Photos: the cover is an inline-edit slot through StoryEditProvider
 * slug="advise"; every other photograph is a site file.
 */
import React, { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { C, F, useReadingProgress, ProgressTrack } from '../read/immersive';
import { useIsReadOwner } from '../read/publishGate';
import { StoryEditProvider } from '../read/storyEdit';
import EditablePhoto from '../read/EditablePhoto';
import StoryEditorBar from '../read/StoryEditorBar';
import { InquiryForm } from '../../components/advise/InquiryForm';
import {
  ActionBand, Band, BandDrawing, BandImage, BandLine, BandPhoto, BandRun, CoverBand, SplitBand, TeaSpaceRoot,
} from '../../components/teaSpace/TeaSpaceBands';
import {
  FiveStepsPath, RoomPlans, SpaceGlyph, TeaTableDrawing, TwoCupsDrawing, type SpaceGlyphKind,
} from '../../components/teaSpace/drawings';
import { adviseTestimonials } from '../../data/adviseTestimonials';
import { teaHousesOpen } from '../../lib/teaHouses';
import { ADVISE_STATE, type AdviseState } from './adviseLive';
import { TeajiaWorkBands } from '../../components/teaSpace/TeajiaWorkBands';
import { BAR_WORDS } from '../../components/navSections';
import { Icons } from '../../components/Icons';
import { useWwtOption, WWT_NAME } from '../../lib/wwtPreview';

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
  /** The small plan drawn at the start of a space already made. */
  glyph?: SpaceGlyphKind;
};

export const ADVISE_STEPS: { title: string; line: string }[] = [
  { title: 'We meet.', line: 'In person or online. You say what you hope for, and we listen before suggesting anything.' },
  { title: 'We find its purpose.', line: 'Many people coming and going, something social, something quiet and meditative, or a mixed-use tea house that holds several of these. The purpose shapes every choice after it.' },
  { title: 'We look at what you have.', line: 'Keep the room, the furniture, the teaware and the team you already have, or start fresh with a look chosen for you.' },
  { title: 'We bring what it needs to reach its goal.', line: 'The look and the teaware, a tea menu sourced for your guests, training your team to brew and serve, and training them to teach others.' },
  { title: 'We stay.', line: 'Through the opening and after it: support, reordering, deepening knowledge and growing the practice.' },
];

/** Each step's picture, photograph and drawing in turn (option 2). */
const STEP_MEDIA: React.ReactNode[] = [
  <BandPhoto key="meet" src="/start/discover-row-2.webp" position="50% 52%" />,
  <BandDrawing key="purpose">
    <RoomPlans plans={[
      { kind: 'many', label: 'Many people' },
      { kind: 'social', label: 'Social' },
      { kind: 'quiet', label: 'Quiet' },
      { kind: 'mixed', label: 'Mixed use' },
    ]} />
  </BandDrawing>,
  <BandPhoto key="have" src="/start/open-a-space-row-2.webp" />,
  <BandDrawing key="bring" wide><TeaTableDrawing /></BandDrawing>,
  <BandPhoto key="stay" src="/read/porcelain-and-tea/kettle-over-charcoal.jpg" position="40% 62%" />,
];

const SPACES_MADE: AdviseSubRowData[] = [
  { key: 'resort', title: 'A resort tea house', dek: 'Staff trained in brewing, ceremony and service.', glyph: 'resort' },
  { key: 'home-room', title: 'A home tea room', dek: 'Now host to monthly gatherings.', glyph: 'home' },
  { key: 'conversation-studio', title: 'A conversation studio', dek: 'Two people across a table: talks, podcasts, friendships.', glyph: 'studio' },
  { key: 'ceremonial-room', title: 'A ceremonial room', dek: 'Twelve seats on the floor, charcoal, sound, silence.', glyph: 'ceremonial' },
  { key: 'studio-shop', title: 'A studio that is also a shop', dek: 'Where most people first meet tea.', glyph: 'shop' },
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
  if (row.glyph) classNames.push('tj-advise-glyph');
  const className = classNames.join(' ');

  const content = (
    <>
      {row.glyph && <span className="tj-advise-row-glyph"><SpaceGlyph kind={row.glyph} /></span>}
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

// ── The rows of one group, the ones this reader may see. ─────────────────
const AdviseRows: React.FC<{
  rows: AdviseSubRowData[];
  rowStates: Record<string, AdviseState>;
  isOwner: boolean;
  onAsk: (preselect: string) => void;
}> = ({ rows, rowStates, isOwner, onAsk }) => {
  const visibleRows = rows.filter((r) => isOwner || (rowStates[r.key] ?? 'draft') !== 'draft');
  if (visibleRows.length === 0) return null;
  return (
    <div className="tj-advise-subs">
      {visibleRows.map((row) => (
        <AdviseSubRow key={row.key} row={row} state={rowStates[row.key] ?? 'draft'} isOwner={isOwner} onAsk={onAsk} />
      ))}
    </div>
  );
};

// The cover is the tea space by the stone garden Adrian chose for Create
// (2026-12-02: "it's not about me, it's about creating the tea space").
const COVER_PHOTO = { url: '/photos/tea-houses/cover.webp', x: 0.62, y: 0.5 };

// ── The business cover beside the quote: a photographed link. ────────────
const AdviseBusinessCover: React.FC = () => (
  <Link to="/for-your-space" className="tj-advise-frame tj-advise-business">
    <span className="tj-advise-business-photo" aria-hidden="true"><BandImage src="/start/business-cover.webp" /></span>
    <span aria-hidden="true" className="tj-advise-business-shade" />
    <span className="tj-advise-business-in">
      <span className="tsb-kicker">For a business</span>
      <span className="tj-advise-business-title">
        Tea for your <span style={{ fontStyle: 'italic', color: C.gold }}>business</span>
      </span>
    </span>
  </Link>
);

// ── The ledger's own hover/verb mechanics and the business cover. Scoped to
// this page. The verb text ("open" / "ask" / "coming soon") is CSS-generated
// content, never React text, so a visitor's markup carries the words
// "coming soon" exactly once per soon row (in that row's own aria-label),
// not twice. ─────────────────────────────────────────────────────────────
const ADVISE_ROW_STYLE = `
  .tj-advise-frame { transition: border-color 240ms; }
  .tj-advise-frame:hover { border-color: rgb(var(--tj-read-gold-rgb) / 0.5); }

  .tj-advise-subs { margin: 1.6em 0 0; padding: 0; border-top: 1px solid rgb(var(--tj-read-gold-rgb) / 0.14); }

  .tj-advise-row {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0,auto) minmax(0,1fr) auto;
    align-items: baseline;
    gap: 14px;
    padding: 13px 8px 13px 0;
    border-bottom: 1px solid rgb(var(--tj-read-gold-rgb) / 0.14);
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
    font-size: var(--fs-band-row);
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
    font-size: var(--fs-ui-13);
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

  @media (max-width: 520px) {
    .tj-advise-row { grid-template-columns: minmax(0,1fr) auto; row-gap: 2px; }
    .tj-advise-row-title { grid-row: 1; grid-column: 1; }
    .tj-advise-verb-wrap { grid-row: 1; grid-column: 2; }
    .tj-advise-row-sd { grid-row: 2; grid-column: 1 / -1; }
  }

  .tj-advise-row.tj-advise-glyph { grid-template-columns: 44px minmax(0,1fr) auto; row-gap: 3px; align-items: center; }
  .tj-advise-glyph .tj-advise-row-glyph { grid-row: 1 / 3; grid-column: 1; display: flex; align-items: center; }
  .tj-advise-glyph .tj-advise-row-title { grid-row: 1; grid-column: 2; white-space: normal; }
  .tj-advise-glyph .tj-advise-row-sd { grid-row: 2; grid-column: 2; }
  .tj-advise-glyph .tj-advise-verb-wrap { grid-row: 1 / 3; grid-column: 3; }

  .tj-advise-after { display: grid; grid-template-columns: minmax(0,1fr); gap: 2.4em; }
  .tj-advise-business {
    position: relative;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    min-height: var(--band-photo-h);
    border: 1px solid rgb(var(--tj-read-gold-rgb) / 0.18);
    overflow: hidden;
    text-decoration: none;
    color: inherit;
  }
  .tj-advise-business-photo { position: absolute; inset: 0; }
  .tj-advise-business-photo img { filter: saturate(0.85); }
  .tj-advise-business-shade { position: absolute; inset: 0; background: linear-gradient(0deg, rgb(var(--tj-read-bg-rgb) / 0.9), transparent 70%); }
  .tj-advise-business-in { position: relative; padding: 1.6em 1.8em; }
  .tj-advise-business-title { display: block; margin-top: 0.6em; font-family: var(--font-display); font-size: var(--fs-ui-30); line-height: 1em; color: var(--tj-read-cream); }
  .tj-advise-quote { font-family: var(--font-display); font-style: italic; font-size: var(--fs-band-lede); line-height: var(--lh-band-lede); color: var(--tj-read-dim); margin: 0; }
  .tj-advise-quote-by { display: block; font-family: var(--font-sans); font-style: normal; font-size: var(--fs-ui-9); letter-spacing: 0.24em; text-transform: uppercase; margin-top: 1.4em; }
  @media (min-width: 900px) {
    .tj-advise-after { grid-template-columns: 1fr 1fr; gap: 4em; align-items: center; }
    .tj-advise-business { min-height: 0; aspect-ratio: 16 / 7; }
  }
`;

/** The small word at the right of the page's own bar. */
const NAV_LABEL: React.CSSProperties = { fontFamily: F.mono, fontSize: 10, letterSpacing: '0.2em', textTransform: 'uppercase', color: C.dim, whiteSpace: 'nowrap' };

// ── Main component ───────────────────────────────────────────────────────
const AdviseIndex: React.FC = () => {
  const isOwner = useIsReadOwner();
  const rowStates: Record<string, AdviseState> = teaHousesOpen() ? { ...ADVISE_STATE, visit: 'live' } : ADVISE_STATE;

  const [inquiryOpen, setInquiryOpen] = useState(false);
  const [inquiryPreselect, setInquiryPreselect] = useState('');
  const openInquiry = useCallback((preselect: string) => {
    setInquiryPreselect(preselect);
    setInquiryOpen(true);
  }, []);

  const testimonial = adviseTestimonials[0];
  const progress = useReadingProgress();
  // Preview (?wwt=1|2|3, src/lib/wwtPreview.ts): the page is named as its doors
  // are, and the work at Intaaya is shown in photographs.
  const wwt = useWwtOption();
  const kicker = wwt ? WWT_NAME : 'Your tea space';

  return (
    <StoryEditProvider slug="advise">
    <TeaSpaceRoot revealDeps={[isOwner]}>
      <Helmet>
        <title>Open a tea space · Teajia</title>
        <meta name="description" content="Open a tea space, from a corner of a home to a room inside a resort. Every tea space starts with a conversation about who it is for." />
      </Helmet>

      <style>{ADVISE_ROW_STYLE}</style>

      <nav style={{ position: 'sticky', top: 'env(safe-area-inset-top, 0px)', zIndex: 20, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: '13px clamp(18px,4vw,44px)', background: 'rgb(var(--tj-read-bg-rgb) / 0.72)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', borderBottom: '1px solid rgb(var(--tj-read-gold-rgb) / 0.12)' }}>
        <span style={{ fontFamily: F.display, fontWeight: 600, fontSize: 18, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.ink }}>Teajia</span>
        {wwt === 2 ? (
          // Option 2: the page is the second half of Tea spaces, so the bar leads back to the front page.
          <Link to="/tea-houses" className="tap-target" style={{ ...NAV_LABEL, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Icons.ChevronLeft className="h-3 w-3" aria-hidden="true" />
            {BAR_WORDS.houses}
          </Link>
        ) : (
          <span style={NAV_LABEL}>{kicker}</span>
        )}
        <ProgressTrack progress={progress} />
      </nav>

      <article>
        <CoverBand
          underBar
          media={<EditablePhoto slot="cover-conversation" alt="" fill placeholderBg="var(--tj-read-bg)" defaultPhoto={COVER_PHOTO} />}
          kicker={kicker}
          title="Open a"
          italic="tea space"
          lede="Every tea space starts with a conversation about who it is for. Bring a sketch, a room you already have, or only the wish."
        />

        {/* Option 3: the work first, straight under the cover. */}
        {wwt === 3 && <TeajiaWorkBands />}

        <Band drawn centered kicker="Five steps" heading="How a space comes together">
          <FiveStepsPath />
        </Band>

        <BandRun>
          {ADVISE_STEPS.map((step, i) => (
            <SplitBand key={step.title} numeral={i + 1} title={step.title} media={STEP_MEDIA[i]}>
              <BandLine>{step.line}</BandLine>
            </SplitBand>
          ))}
          {/* Options 1 and 2: the work above the spaces made. */}
          {(wwt === 1 || wwt === 2) && <TeajiaWorkBands />}
          <SplitBand
            kicker="Made this way"
            title="Spaces made this way"
            level={2}
            media={<BandPhoto src="/start/open-a-space-cover.webp" position="50% 45%" />}
          >
            <AdviseRows rows={SPACES_MADE} rowStates={rowStates} isOwner={isOwner} onAsk={openInquiry} />
          </SplitBand>
        </BandRun>

        {/* Start here: a button, not a link, since it opens the inquiry form
            rather than navigating. Its accessible name is fixed at "Start a
            conversation", matched exactly by tests/inquiry-delivery.spec.ts. */}
        <ActionBand
          src="/read/porcelain-and-tea/setting-cups.jpg"
          kicker="Start here"
          title="Start a"
          italic="conversation"
          line="Where you are, what the space is for, and what you have already. The rest is for the meeting."
          ariaLabel="Start a conversation"
          onClick={() => openInquiry('Space design or tea integration')}
          corner={<TwoCupsDrawing />}
        />

        <Band>
          <div className="tj-advise-after">
            <AdviseBusinessCover />
            <p className="tj-advise-quote">
              “{testimonial.quote}”
              <span className="tj-advise-quote-by">{testimonial.name} · {testimonial.title}</span>
            </p>
          </div>
        </Band>

        <Band drawn kicker="Also inside" heading="Your tea space">
          <AdviseRows rows={INSIDE_YOUR_TEA_SPACE} rowStates={rowStates} isOwner={isOwner} onAsk={openInquiry} />
        </Band>

        {/* Footer is rendered globally by App.tsx for all browse pages, no
            page-local footer here, or it double-renders. */}
      </article>
    </TeaSpaceRoot>
    <InquiryForm isOpen={inquiryOpen} onClose={() => setInquiryOpen(false)} preselect={inquiryPreselect} />
    <StoryEditorBar />
    </StoryEditProvider>
  );
};

export default AdviseIndex;
