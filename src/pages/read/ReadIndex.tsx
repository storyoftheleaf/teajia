/**
 * @color-literals. The Read section is one always-dark editorial surface.
 * Rationale, and the conditions on this exception, in read/immersive.tsx.
 */
/**
 * The Art of Tea: Read-section index.
 * "The Reading Room", magazine layout ported from the Claude Design mockup
 * (saved at docs/design/tea-article-redesign/).
 *
 * Two-column layout: LEFT = curated 14-piece contents index (4 themed groups);
 * RIGHT = sticky cover rail (lead cover + 2 secondary covers).
 * OWNER-ONLY: Templates Room section (dashed border, grid background, 4 draft
 * placeholder cards), gated by real login, never a demo toggle.
 */
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { EmblemLoader } from '../../components/shared/EmblemLoader';
import { LoadFailed } from '../../components/shared/LoadFailed';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { hostArticlesOpen } from '../../lib/hostArticles';
import { OFFER_A_PIECE_PATH } from '../start/startWays';
import {
  C, F, ImmersiveRoot, ReadRoomBar, ReadRoomMasthead, ROOM_WIDTH,
  useReadingProgress, useImmersiveChrome, useReveals,
  ACCENTS,
} from './immersive';
import { READ_ROOMS, READ_ROOM_GRID, READ_ROOM_LABEL, readRoomCollapse } from './readRoomFrame';

const ROOM = READ_ROOMS.stories;
import { isArticleVisible, useIsReadOwner, useReadPublishState } from './publishGate';
import type { ReadPublishOverrides } from './articleLive';
import { loadReadPublishState } from './readPublishState';
import { usePublicationResume } from './PublicationCheck';

// Spell small counts as words for the editorial masthead ("Three pieces"),
// falling back to digits past the curated set. Exported so the Craft index
// (built in this same frame) spells its own piece count the same way rather
// than keeping a second copy of the word list.
const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen'];
export function numberWord(n: number): string {
  const w = NUMBER_WORDS[n];
  return w ? w.charAt(0).toUpperCase() + w.slice(1) : String(n);
}

// ── Curated contents index data ──────────────────────────────────────────────
// Faithfully converted from the design's groups() controller method.
// Hrefs repointed to real /read/* routes (all design-file refs removed).
// The publish gate itself (which hrefs are live) moved to articleLive.ts, and
// every surface that names an article asks it the same question through
// `isArticleVisible`: this index's contents list and its feature covers, the
// article's own route, the rail at the foot of each piece, and the crawler
// meta the Pages function writes. A visitor sees only a piece marked live; the
// owner sees every piece (drafts dimmed and tagged). Flip a piece live there,
// and it publishes everywhere in one edit.
// `listed: false` keeps a row off a visitor's contents while its route stays
// open: From Leaf to Liquor sits outside the publish map (articleLive.ts), so
// this is how it waits until it is written (Adrian, 2026-12-04).
type IndexItem = { rubric: string; title: string; dek: string; href: string; listed?: false };

// May this audience see this row in the contents.
const rowVisible = (item: IndexItem, isAdmin: boolean, states?: ReadPublishOverrides): boolean =>
  (isAdmin || item.listed !== false) && isArticleVisible(item.href, isAdmin, states);
type IndexGroup = { label: string; glyph: string; items: IndexItem[] };

const INDEX_GROUPS: IndexGroup[] = [
  {
    label: 'Conversations over tea',
    glyph: '¶',
    items: [
      // The featured article leads the contents (Adrian, 2026-12-04).
      { rubric: 'The Craft',    title: 'Porcelain and Tea',  dek: 'The world is tattered, but we are still mending it.', href: '/read/porcelain-and-tea' },
      { rubric: 'Conversation', title: 'The Rock Remembers', dek: 'A Wuyi roaster on fire, patience and lineage.',               href: '/read/rock-remembers' },
      { rubric: 'Conversation', title: 'Earth, Water, Fire', dek: 'A Jingdezhen potter on the vessels that hold tea.',           href: '/read/earth-water-fire' },
      { rubric: 'A Tea House',  title: 'Quiet Hours',        dek: 'Building a Melbourne tea house, told in two voices.',         href: '/read/tea-house' },
    ],
  },
  {
    label: 'The interactive issue',
    glyph: '◇',
    items: [
      { rubric: 'The Art of Tea', title: 'From Leaf to Liquor', dek: 'How a single leaf becomes the six colours of tea.',            href: '/read/leaf-to-liquor', listed: false },
      { rubric: 'Ritual',    title: 'Seven Steeps',           dek: 'The same leaves, brewed seven ways, scroll to pour.',          href: '/read/ritual' },
      { rubric: 'Geography', title: 'A Map of Mountains',     dek: 'An interactive atlas of China’s tea terroir.',             href: '/read/atlas' },
      { rubric: 'History',   title: 'Ten Thousand Mornings',  dek: 'Five thousand years of tea, along one moving line.',           href: '/read/history' },
      { rubric: 'Tasting',   title: 'The Vocabulary of Taste',dek: 'A turning flavour wheel and a tasting radar.',                 href: '/read/tasting' },
    ],
  },
  {
    label: 'Journeys & field notes',
    glyph: '∞',
    items: [
      { rubric: 'Field Notes', title: 'Before the Mist',          dek: 'A photo essay from a Yunnan spring dawn.',              href: '/read/before-the-mist' },
      { rubric: 'First Person', title: 'Just Leaf and Water',  dek: 'What tea teaches, from a father’s morning pu’er to a stained tea table.', href: '/read/essay' },
      { rubric: 'Field Notes', title: 'Two Rooms in Bali',         dek: 'Jackfruit wood, charcoal and bonsai light.',            href: '/read/field-notes' },
    ],
  },
  {
    label: 'Long reads',
    glyph: '◊',
    items: [
      { rubric: 'Field Study', title: 'The Water Before the Leaf', dek: 'The overlooked half of every cup, water.',             href: '/read/field-study' },
      { rubric: 'Legend',      title: 'The Immortals’ Cliff', dek: 'The Da Hong Pao mother trees of Wuyi.',                href: '/read/legend' },
      { rubric: 'The Craft',   title: 'The Pot That Remembers',    dek: 'Yixing purple clay, and pots that age with you.',      href: '/read/craft' },
    ],
  },
];

// ── Index row component ──────────────────────────────────────────────────────
// Mirrors the design's inline onmouseover/onmouseout handlers with React state.
// `draft` = shown to the owner but not yet live: dimmed, carries a Draft tag.
const IndexRow: React.FC<{ item: IndexItem; draft?: boolean }> = ({ item, draft }) => {
  const [hovered, setHovered] = useState(false);
  return (
    <Link
      to={item.href}
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr) auto',
        alignItems: 'baseline',
        gap: 16,
        padding: hovered ? '15px 6px 15px 14px' : '15px 6px',
        borderBottom: '1px solid rgb(var(--tj-read-gold-rgb) / 0.10)',
        textDecoration: 'none',
        color: 'inherit',
        opacity: draft ? 0.5 : 1,
        transition: 'padding-left 240ms, opacity 240ms',
      }}
      className="tj-index-row"
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
    >
      <span style={{ minWidth: 0 }}>
        <span style={{ display: 'block', fontFamily: F.display, fontSize: 'clamp(22px,2.4vw,27px)', lineHeight: 1.08, color: hovered ? 'var(--tj-read-hover-ink)' : 'var(--tj-read-ink)', transition: 'color 240ms' }}>
          {item.title}
        </span>
        <span style={{ display: 'block', fontFamily: F.body, fontStyle: 'italic', fontSize: 13, lineHeight: 1.45, color: C.dim, marginTop: 4 }}>
          {item.dek}
        </span>
      </span>
      <span className="tj-index-rubric" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 5, paddingTop: 6 }}>
        <span style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 500, letterSpacing: '0.18em', textTransform: 'uppercase', color: C.dim, whiteSpace: 'nowrap' }}>
          {item.rubric}
        </span>
        {draft && (
          <span style={{ fontFamily: F.mono, fontSize: 'var(--fs-ui-8)', letterSpacing: '0.16em', textTransform: 'uppercase', color: C.gold, border: '1px solid rgb(var(--tj-read-gold-rgb) / 0.4)', borderRadius: 2, padding: '1px 5px', whiteSpace: 'nowrap' }}>
            Draft
          </span>
        )}
      </span>
    </Link>
  );
};

// ── Group block component ────────────────────────────────────────────────────
// `isAdmin` decides the audience: the owner sees every row (drafts dimmed +
// tagged); a visitor sees only live rows. A group with no visible rows for the
// current audience renders nothing. `states` is what Adrian set from the page
// (Publish / Unpublish), which overrides the map; a draft is whatever a
// visitor would not be shown under it.
const GroupBlock: React.FC<{ group: IndexGroup; isAdmin: boolean; states: ReadPublishOverrides }> = ({ group, isAdmin, states }) => {
  const visible = group.items.filter((it) => rowVisible(it, isAdmin, states));
  if (visible.length === 0) return null;
  return (
    <div style={{ marginTop: 38 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 6 }}>
        <span style={{ fontFamily: F.display, fontStyle: 'italic', fontSize: 24, color: C.gold, lineHeight: 1 }}>
          {group.glyph}
        </span>
        <span style={{ fontFamily: F.ui, fontSize: 11, fontWeight: 500, letterSpacing: '0.24em', textTransform: 'uppercase', color: 'var(--tj-read-dim)' }}>
          {group.label}
        </span>
        <span style={{ flex: 1, height: 1, background: 'rgb(var(--tj-read-gold-rgb) / 0.14)' }} />
        <span style={{ fontFamily: F.mono, fontSize: 11, color: C.dim }}>
          {String(visible.length).padStart(2, '0')}
        </span>
      </div>
      {visible.map((item) => (
        <IndexRow key={item.href} item={item} draft={isAdmin && !rowVisible(item, false, states)} />
      ))}
    </div>
  );
};

// ── Lead cover (hover handled inline via React state) ────────────────────────
const LeadCover: React.FC = () => {
  const [hovered, setHovered] = useState(false);
  // A photograph from the piece sits above the words, never under them:
  // words go on a photograph only where it has empty space, not over a person
  // or the work.
  return (
    <Link
      to="/read/porcelain-and-tea"
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        border: `1px solid ${hovered ? 'rgb(var(--tj-read-gold-rgb) / 0.5)' : 'rgb(var(--tj-read-gold-rgb) / 0.24)'}`,
        overflow: 'hidden',
        textDecoration: 'none',
        color: 'inherit',
        background: 'linear-gradient(160deg,var(--tj-read-card-from),var(--tj-read-card-to))',
        transition: 'border-color 240ms',
      }}
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
    >
      <div style={{ position: 'relative', aspectRatio: '4/5', overflow: 'hidden', background: 'var(--tj-read-bg)' }}>
        <img
          src="/read/porcelain-and-tea/gold-mended-bowl.jpg"
          alt="A dark tea bowl mended with gold, alone on a pale ground"
          loading="eager"
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 88%', transform: hovered ? 'scale(1.02)' : 'none', transition: 'transform 600ms cubic-bezier(0.22,0.61,0.36,1)' }}
        />
      </div>
      <div style={{ position: 'relative', padding: 'clamp(22px,3vw,30px)' }}>
        <div style={{ fontFamily: F.mono, fontSize: 11, letterSpacing: '0.26em', textTransform: 'uppercase', color: C.gold, marginBottom: 14 }}>
          The Lead · Conversations over tea
        </div>
        <div style={{ fontFamily: F.display, fontWeight: 400, fontSize: 'clamp(34px,4.4vw,46px)', lineHeight: 0.98, color: 'var(--tj-read-cream)' }}>
          Porcelain{' '}
          <span className="font-display-italic" style={{ fontStyle: 'italic', color: C.gold }}>and Tea</span>
        </div>
        <div style={{ fontFamily: F.body, fontStyle: 'italic', fontSize: 14, lineHeight: 1.5, color: 'var(--tj-read-taupe)', marginTop: 14, maxWidth: 330 }}>
          When we repair objects, we are also repairing ourselves.
        </div>
      </div>
    </Link>
  );
};

// ── Secondary cover (reusable for both secondary slots) ─────────────────────
const SecondaryCover: React.FC<{
  to: string;
  kicker: string;
  title: React.ReactNode;
  svgPaths: React.ReactNode;
  svgOpacity: number;
  bgGradient: string;
  strokeColor: string;
}> = ({ to, kicker, title, svgPaths, svgOpacity, bgGradient, strokeColor: _strokeColor }) => {
  const [hovered, setHovered] = useState(false);
  return (
    <Link
      to={to}
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
        minHeight: 128,
        border: `1px solid ${hovered ? 'rgb(var(--tj-read-gold-rgb) / 0.45)' : 'rgb(var(--tj-read-gold-rgb) / 0.18)'}`,
        overflow: 'hidden',
        textDecoration: 'none',
        color: 'inherit',
        background: bgGradient,
        transition: 'border-color 240ms',
      }}
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
    >
      <svg viewBox="0 0 420 128" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: svgOpacity }}>
        {svgPaths}
      </svg>
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: 'linear-gradient(0deg, rgb(var(--tj-read-bg-rgb) / 0.86), transparent 64%)' }} />
      <div style={{ position: 'relative', padding: '16px 18px' }}>
        <div style={{ fontFamily: F.mono, fontSize: 'var(--fs-ui-8)', letterSpacing: '0.22em', textTransform: 'uppercase', color: C.gold, marginBottom: 7 }}>
          {kicker}
        </div>
        <div style={{ fontFamily: F.display, fontSize: 25, lineHeight: 1, color: 'var(--tj-read-cream)' }}>
          {title}
        </div>
      </div>
    </Link>
  );
};

// ── Draft placeholder card (Templates Room) ──────────────────────────────────
const DraftCard: React.FC<{ label: string; title: string; dek: string }> = ({ label, title, dek }) => (
  <div style={{ position: 'relative', border: '1px dashed rgb(var(--tj-read-gold-rgb) / 0.35)', padding: 22, opacity: 0.78, overflow: 'hidden' }}>
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: 'repeating-linear-gradient(135deg, rgb(var(--tj-read-gold-rgb) / 0.05) 0 7px, transparent 7px 14px)' }} />
    <div style={{ position: 'relative' }}>
      <div style={{ fontFamily: F.mono, fontSize: 'var(--fs-ui-8)', letterSpacing: '0.2em', textTransform: 'uppercase', color: C.dim, marginBottom: 18 }}>
        {label}
      </div>
      <div style={{ fontFamily: F.display, fontSize: 23, lineHeight: 1.05, color: 'var(--tj-read-taupe)', marginBottom: 8 }}>
        {title}
      </div>
      <div style={{ fontFamily: F.body, fontStyle: 'italic', fontSize: 12.5, lineHeight: 1.5, color: C.dim }}>
        {dek}
      </div>
    </div>
  </div>
);

// ── Responsive media query for the two-column room layout ────────────────────
// Inline styles can't express media queries, so we inject a scoped <style> tag.
const ROOM_RESPONSIVE_STYLE = readRoomCollapse('tj-room', 'tj-rail');

// ── Main component ────────────────────────────────────────────────────────────
const ReadIndex: React.FC = () => {
  useImmersiveChrome(ACCENTS[0]);

  // Owner login gate, real auth, never a toggle. Shared with the article
  // routes themselves in publishGate.ts, so the index and the direct URL
  // agree on who counts as the owner.
  const isAdmin = useIsReadOwner();

  const { data: issue, isFetchedAfterMount, isError: issueUnavailable, refetch: refetchIssue } = useQuery({
    queryKey: ['read-editorial-issue'],
    queryFn: api.articles.readIssue,
    staleTime: 0,
    networkMode: 'always',
    refetchOnReconnect: false,
    retry: false,
  });
  const recheck = useCallback(() => Promise.all([loadReadPublishState(true), refetchIssue()]), [refetchIssue]);
  const checking = usePublicationResume(recheck);
  const placedStory = isFetchedAfterMount && !issueUnavailable && !checking ? issue?.story : null;

  // How many pieces the current audience can see. A visitor counts only live
  // pieces; the owner counts all of them. Drives the masthead + contents labels.
  //
  // What Adrian set from a story's own page (Publish / Unpublish) overrides
  // the map, so every count and filter below reads `states`. A visitor's list
  // waits for current publication state before showing the curated pieces.
  const { states, settled, verified } = useReadPublishState('/read');
  const [retrying, setRetrying] = useState(false);
  const retryContents = async () => {
    setRetrying(true);
    try { await loadReadPublishState(true); } finally { setRetrying(false); }
  };
  const ready = isAdmin || (settled && verified && !checking);
  // Say so when the wait is long enough to read as an empty page.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setSlow(true), 1500);
    return () => { clearTimeout(timer); setSlow(false); };
  }, [ready]);
  const room = useRef<HTMLDivElement>(null);
  const lastRoomHeight = useRef(0);
  useLayoutEffect(() => {
    const index = room.current;
    if (!index || !ready) return;
    const measure = () => { lastRoomHeight.current = index.getBoundingClientRect().height; };
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(index);
    return () => resize.disconnect();
  }, [ready]);

  const allItems = INDEX_GROUPS.flatMap((g) => g.items);
  const liveCount = allItems.filter((it) => rowVisible(it, false, states)).length;
  const shownCount = isAdmin ? allItems.length : liveCount;
  const piecesLabel = `${numberWord(shownCount)} ${shownCount === 1 ? 'piece' : 'pieces'}`;
  // May the current audience see the piece at this route. Used to gate the
  // feature covers, so a visitor is never shown a cover for something they
  // cannot open while the owner always sees the full designed rail. It is the
  // same call the route, the rail at the foot of each article and the crawler
  // meta make, rather than a fourth spelling of one question.
  const canSee = (href: string) => ready && isArticleVisible(href, isAdmin, states);

  const rootRef = useReveals([isAdmin, ready, states]);
  const progress = useReadingProgress();

  return (
    <ImmersiveRoot rootRef={rootRef}>
      <Helmet><title>The Art of Tea · Read · Teajia</title></Helmet>

      {/* Responsive rule for two-column → one-column room collapse */}
      <style>{ROOM_RESPONSIVE_STYLE}</style>

      {/* NAV, index variant: no back arrow, no owner toggle */}
      <ReadRoomBar here="stories" progress={progress} />
      {!ready && checking && <EmblemLoader className="fixed inset-0 z-popover pointer-events-none" />}

      <article style={{ position: 'relative', zIndex: 1 }}>

        {/* MASTHEAD */}
        <ReadRoomMasthead
          eyebrow={<>{ROOM.eyebrow}{ready ? ' · ' + piecesLabel.toLowerCase() : ''}</>}
          title={ROOM.title}
          italic={ROOM.italic}
          lede={ROOM.lede}
        />

        {/* READING ROOM: two-column index + cover rail */}
        <div
          ref={room}
          className="tj-room"
          data-reveal
          aria-busy={!ready && checking ? true : undefined}
          style={{
            ...READ_ROOM_GRID,
            // The verified list can return at the same scroll offset without
            // retaining old titles or links in the pending DOM.
            minHeight: !ready && checking ? lastRoomHeight.current : undefined,
          }}
        >
          {/* LEFT: CONTENTS INDEX */}
          <section>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 16, marginBottom: 8 }}>
              <span style={READ_ROOM_LABEL}>Contents</span>
              <span style={{ flex: 1, height: 1, background: 'rgb(var(--tj-read-gold-rgb) / 0.18)' }} />
              {ready && <span style={{ fontFamily: F.mono, fontSize: 11, letterSpacing: '0.1em', color: C.dim }}>{piecesLabel}</span>}
            </div>
            {ready && INDEX_GROUPS.map((group) => (
              <GroupBlock key={group.label} group={group} isAdmin={isAdmin} states={states} />
            ))}
            {!ready && !settled && !checking && slow && (
              <p role="status" className="text-ui-14 text-tea-text-sec">Loading stories…</p>
            )}
            {!isAdmin && !checking && settled && !verified && (
              retrying ? <p role="status" className="text-ui-14 text-tea-text-sec">Loading stories…</p>
                : <LoadFailed sentence="The stories could not be loaded." onRetry={retryContents} />
            )}
            {/* Public empty state, only when a visitor has no live pieces yet. */}
            {!isAdmin && ready && liveCount === 0 && (
              <p style={{ fontFamily: F.display, fontStyle: 'italic', fontSize: 18, lineHeight: 1.55, color: C.dim, margin: '38px 2px 0', maxWidth: 460 }}>
                The first pieces are being set in type. Come back soon, the kettle is on.
              </p>
            )}
          </section>

          {/* RIGHT: COVER RAIL (sticky). The featured covers are the owner's
              "This Issue" picks. A visitor only sees a featured cover if its
              piece is live; the owner always sees the full designed rail. When
              a visitor has no live featured pieces, the rail hides entirely so
              the page never shows a broken or empty feature. */}
          <section aria-label={ROOM.rail} className="tj-rail" style={{ position: 'sticky', top: 88, display: (placedStory || canSee('/read/porcelain-and-tea') || canSee('/read/legend') || canSee('/read/tea-house')) ? 'block' : 'none' }}>
            <div style={{ ...READ_ROOM_LABEL, marginBottom: 18 }}>
              {ROOM.rail}
            </div>

            {placedStory && <Link to={`/article/${encodeURIComponent(placedStory.slug)}`}
              className="mb-4 block border border-tea-border bg-tea-surface p-3 text-tea-text">
              {placedStory.cover_image_url && <img src={placedStory.cover_image_url} alt="" className="mb-2 aspect-video w-full rounded-md object-cover" />}
              <span className="block font-semibold">{placedStory.title}</span>
              {placedStory.author_name && <span className="block text-ui-13 text-tea-text-sec">By {placedStory.author_name}</span>}
            </Link>}
            {canSee('/read/porcelain-and-tea') && <LeadCover />}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 14 }}>
              {canSee('/read/legend') && (
              <SecondaryCover
                to="/read/legend"
                kicker="Legend"
                title={<>The Immortals&rsquo; <span className="font-display-italic" style={{ fontStyle: 'italic', color: C.gold }}>Cliff</span></>}
                svgOpacity={0.5}
                bgGradient="linear-gradient(150deg,#3a2418,#181009)"
                strokeColor="rgba(190,110,60,0.3)"
                svgPaths={
                  <g fill="none" stroke="rgba(190,110,60,0.3)" strokeWidth="1">
                    <path d="M-20 48 C 120 34, 240 42, 460 18" />
                    <path d="M-20 84 C 120 66, 260 74, 460 48" />
                  </g>
                }
              />
              )}
              {canSee('/read/tea-house') && (
              <SecondaryCover
                to="/read/tea-house"
                kicker="A Tea House"
                title={<>Quiet <span className="font-display-italic" style={{ fontStyle: 'italic', color: C.gold }}>Hours</span></>}
                svgOpacity={0.45}
                bgGradient="linear-gradient(150deg,#22271a,#13120b)"
                strokeColor="rgb(var(--tj-read-gold-rgb) / 0.26)"
                svgPaths={
                  <g fill="none" stroke="rgb(var(--tj-read-gold-rgb) / 0.26)" strokeWidth="1">
                    <path d="M-20 54 C 120 40, 240 48, 460 24" />
                    <path d="M-20 90 C 120 72, 260 80, 460 54" />
                  </g>
                }
              />
              )}
            </div>

            {/* Home board, read-2: the contribute the magazine promises. */}
            {hostArticlesOpen() && (
              <Link to={OFFER_A_PIECE_PATH} className="tap-target" style={{ display: 'inline-block', fontFamily: F.display, fontStyle: 'italic', fontSize: 16, color: C.gold, margin: '22px 2px 0', textDecoration: 'none' }}>
                Offer a piece
              </Link>
            )}
          </section>
        </div>

        {/* TEMPLATES ROOM, owner only, real login gate */}
        {isAdmin && (
          <section style={{ position: 'relative', borderTop: '1px dashed rgb(var(--tj-read-gold-rgb) / 0.4)', background: 'var(--tj-read-bg)', backgroundImage: 'linear-gradient(rgb(var(--tj-read-gold-rgb) / 0.04) 1px, transparent 1px), linear-gradient(90deg, rgb(var(--tj-read-gold-rgb) / 0.04) 1px, transparent 1px)', backgroundSize: '26px 26px' }}>
            <div style={{ maxWidth: ROOM_WIDTH, margin: '0 auto', padding: 'clamp(40px,6vw,72px) clamp(24px,5vw,56px) clamp(48px,7vw,88px)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 8 }}>
                <span style={{ fontFamily: F.mono, fontSize: 11, letterSpacing: '0.26em', textTransform: 'uppercase', color: C.gold }}>Owner only · Unpublished</span>
                <span style={{ flex: 1, borderTop: '1px dashed rgb(var(--tj-read-gold-rgb) / 0.3)' }} />
                <span style={{ fontFamily: F.mono, fontSize: 11, letterSpacing: '0.1em', color: C.dim }}>Not on the public page</span>
              </div>
              <h2 style={{ fontFamily: F.display, fontWeight: 400, fontStyle: 'italic', fontSize: 'clamp(28px,4vw,42px)', lineHeight: 1, color: 'var(--tj-read-dim)', margin: '0 0 8px' }}>
                The Templates Room
              </h2>
              <p style={{ fontFamily: F.body, fontStyle: 'italic', fontSize: 15, lineHeight: 1.55, color: C.dim, margin: '0 0 32px', maxWidth: 520 }}>
                Unpublished article layouts, kept behind the curtain. Only you can see these. Duplicate one to begin a new piece.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,220px),1fr))', gap: 16 }}>
                <DraftCard label="Draft · T1" title="Interview layout"    dek="Two voices, pull quotes, a single portrait plate." />
                <DraftCard label="Draft · T2" title="Photo essay layout"  dek="Full bleed plates, minimal caption furniture." />
                <DraftCard label="Draft · T3" title="Interactive timeline" dek="Scroll driven, the whole story on one moving line." />
                <DraftCard label="Draft · T4" title="Tasting &amp; radar"  dek="A flavour wheel and a tasting radar, side by side." />
              </div>
            </div>
          </section>
        )}

        {/* Footer is rendered globally by App.tsx for all browse pages, no
            page-local footer here, or it double-renders. */}

      </article>
    </ImmersiveRoot>
  );
};

export default ReadIndex;
