import React from 'react';
import { Link } from 'react-router-dom';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { LogoEmblem } from '../Logos/LogoEmblem';
import { PhotoCard } from './PhotoCard';
import { ShimmerBar } from './ShimmerBar';
import { ArticleOutline } from './SectionSkeleton';
import { ReadShelves } from './ReadShelves';
import { BAR_WORDS } from '../navSections';
import { CoverBand, TeaSpaceGround } from '../teaSpace/CoverBand';
import {
  ImmersiveRoot, READ_ROOMS, READ_ROOM_GRID, READ_ROOM_LABEL, ReadRoomBar, ReadRoomMasthead, readRoomCollapse,
  type ReadRoomId,
} from '../../pages/read/readRoomFrame';
import {
  OFFERINGS_FRONT, ROMAN_LOWER, START_WAYS, WAY_COVER_PHOTO, wayCardHeight, wayCardSpan,
} from '../../pages/start/startWays';
import { TEA_SPACES_LINE, TEA_SPACES_TITLE } from '../../lib/teaHouses';
import { OFFERINGS_PATH } from '../../lib/routes';
import { TEA_TABLE_FRONT } from '../../lib/teaTable';
import { useRememberTitleWhenDrawn } from '../../lib/pageTitles';

/**
 * Each section front while its code or its words are on their way, drawn on
 * the section's own frame (Adrian, 2026-12-19: "what comes up is something
 * completely different than the offerings ... it feels like the loading is
 * completely disconnected from the actual thing that comes out afterwards").
 *
 * The rule, the same as the tea page's (TeaPageOutline): an outline is the
 * real page with only what it cannot know yet held back. The frame, the
 * cover, the titles, the words the page always says and the cards it always
 * shows are the page's own parts with the page's own words (CoverBand,
 * ReadRoomBar, ReadRoomMasthead, ReadShelves, PhotoCard, START_WAYS,
 * READ_ROOMS), so each lands in its real place and nothing moves when the
 * page arrives. Only photographs and lists that come from the server
 * shimmer, after a moment (`.outline-in`), so a fast open shows no cue at all.
 *
 * Every shape here is in the first download; their parts are kept light for
 * that (readRoomFrame.tsx, CoverBand.tsx, teaSpaceCover.css).
 */

const Shape: React.FC<{ className?: string; style?: React.CSSProperties }> = ({ className = '', style }) => (
  <ShimmerBar className={`outline-in ${className}`} style={style} />
);

/** A photograph on its way: fills its box, shimmering. */
const PhotoShape: React.FC = () => <Shape className="absolute inset-0 h-full w-full" />;

/** Marks an outline for assistive tech and the tests, and remembers the page's title for next time. */
const Outline: React.FC<{ label: string; children: React.ReactNode; testId: string }> = ({ label, children, testId }) => {
  useRememberTitleWhenDrawn(typeof window === 'undefined' ? '/' : window.location.pathname);
  return (
    <div data-page-outline="" data-section-outline={testId} role="status" aria-busy="true" aria-label={`Opening ${label}`}>
      {children}
    </div>
  );
};

const wayFromAddress = () => {
  if (typeof window === 'undefined') return null;
  const id = new URLSearchParams(window.location.search).get('way');
  return START_WAYS.find(way => way.id === id) ?? null;
};

/** Offerings (StartHerePage): the short cover, the emblem, the question and every way's card. */
export const OfferingsOutline: React.FC = () => {
  const way = wayFromAddress();
  if (way) {
    const index = START_WAYS.indexOf(way);
    return (
      <Outline label={way.title} testId="offerings">
        <TeaSpaceGround padNav>
          <section className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
            <span className={`relative block overflow-hidden ${WAY_COVER_PHOTO}`}><PhotoShape /></span>
            <div className="flex flex-col justify-center px-6 py-8 sm:px-10 lg:px-16 lg:py-10">
              <Link to={OFFERINGS_PATH} className="label-caps tap-target !justify-start inline-flex items-center gap-3 text-tea-text-sec before:h-px before:w-6 before:bg-current">All ways in</Link>
              <p className="label-caps mt-5 text-tea-gold">{BAR_WORDS.offerings} · {ROMAN_LOWER[index]}</p>
              <h1 className="type-door-title mt-3 text-tea-text" style={{ textWrap: 'balance' }}>{way.title}</h1>
              <p className={`${TYPOGRAPHY_CLASSES.body} mt-3 max-w-[46ch] text-tea-text-sec`}>{way.lede}</p>
              <div className="mt-6"><span className="btn-secondary" aria-hidden="true">{way.action}</span></div>
            </div>
          </section>
        </TeaSpaceGround>
      </Outline>
    );
  }
  return (
    <Outline label={BAR_WORDS.offerings} testId="offerings">
      <TeaSpaceGround padNav>
        <CoverBand
          short
          kicker={OFFERINGS_FRONT.kicker}
          title={BAR_WORDS.offerings}
          lede={OFFERINGS_FRONT.lede}
          media={<PhotoShape />}
          credit={<span className="inline-flex min-h-tap items-center"><Shape className="h-3 w-48" /></span>}
        />
        <div className="mx-auto flex max-w-[1180px] flex-col items-center px-5 pt-10 sm:px-10 lg:pt-14">
          <LogoEmblem size={44} color="var(--tea-gold)" />
          <h2 className="type-door-title mt-5 text-center text-tea-text" style={{ textWrap: 'balance' }}>{OFFERINGS_FRONT.ask}</h2>
          <nav aria-label="Ways in" className="mt-8 grid w-full grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {START_WAYS.map((each, index) => (
              <div key={each.id} className={wayCardSpan(index)}>
                <PhotoCard
                  to={`${OFFERINGS_PATH}?way=${each.id}`}
                  heightClass={wayCardHeight(index)}
                  photo={<span className="absolute inset-0 -z-20"><PhotoShape /></span>}
                  numeral={ROMAN_LOWER[index]}
                  title={each.title}
                  line={each.line}
                />
              </div>
            ))}
          </nav>
        </div>
      </TeaSpaceGround>
    </Outline>
  );
};

/** Tea spaces (TeaHousesOverviewPage): its full cover, then the first room's band on its way. */
export const TeaSpacesOutline: React.FC = () => {
  const cut = TEA_SPACES_TITLE.lastIndexOf(' ');
  return (
    <Outline label={TEA_SPACES_TITLE} testId="tea-spaces">
      <TeaSpaceGround padNav>
        <CoverBand
          title={cut > 0 ? TEA_SPACES_TITLE.slice(0, cut) : TEA_SPACES_TITLE}
          italic={cut > 0 ? TEA_SPACES_TITLE.slice(cut + 1) : undefined}
          lede={TEA_SPACES_LINE}
          media={<PhotoShape />}
        />
        <div className="relative h-[var(--band-photo-h)]"><PhotoShape /></div>
      </TeaSpaceGround>
    </Outline>
  );
};

/** A Read room's front (Stories, Lessons): its bar, shelves and masthead, then the contents and the cover rail. */
export const ReadRoomOutline: React.FC<{ room: ReadRoomId }> = ({ room }) => {
  const words = READ_ROOMS[room];
  return (
    <Outline label={words.room} testId={`read-${room}`}>
      <ImmersiveRoot>
        <style>{readRoomCollapse('tj-room-outline', 'tj-rail-outline')}</style>
        <ReadRoomBar room={words.room} progress={0} />
        <article style={{ position: 'relative', zIndex: 1 }}>
          <ReadShelves here={room} />
          <ReadRoomMasthead
            eyebrow={<>{words.eyebrow} · <Shape className="inline-block h-2 w-16 align-middle" /></>}
            title={words.title}
            italic={words.italic}
            lede={words.lede}
          />
          <div className="tj-room-outline" style={READ_ROOM_GRID}>
            <section>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 16, marginBottom: 8 }}>
                <span style={READ_ROOM_LABEL}>Contents</span>
                <span className="h-px flex-1" style={{ background: 'rgb(var(--tj-read-gold-rgb) / 0.18)' }} />
              </div>
              {[0, 1].map(group => (
                <div key={group} style={{ marginTop: 38 }}>
                  <Shape className="h-3 w-32 mb-5" />
                  {[0, 1, 2].map(row => (
                    <div key={row} className="py-4" style={{ borderBottom: '1px solid rgb(var(--tj-read-gold-rgb) / 0.1)' }}>
                      <Shape className="h-5 w-3/5 mb-3" />
                      <Shape className="h-3 w-4/5" />
                    </div>
                  ))}
                </div>
              ))}
            </section>
            <aside className="tj-rail-outline">
              <div style={{ ...READ_ROOM_LABEL, marginBottom: 18 }}>{words.rail}</div>
              <Shape className="w-full" style={{ aspectRatio: '4/5' }} />
            </aside>
          </div>
        </article>
      </ImmersiveRoot>
    </Outline>
  );
};

/** One piece on the Tea Table while the table's words are on their way: the card's frame, its picture, its lines. */
export const TeaTablePieceOutline: React.FC = () => (
  <div className="pt-12" aria-hidden="true">
    <div className="overflow-hidden rounded-md border border-tea-border bg-tea-surface">
      <Shape className="aspect-[3/2] w-full rounded-none" />
      <div className="mt-0.5 grid grid-cols-3 gap-0.5">
        {[0, 1, 2].map(n => <Shape key={n} className="aspect-square w-full rounded-none" />)}
      </div>
      <div className="flex flex-col gap-3 p-4">
        <Shape className="h-2 w-28" />
        <Shape className="h-6 w-3/5" />
        <Shape className="h-4 w-4/5" />
      </div>
    </div>
  </div>
);

/** The Tea Table (TeaTablePage): its title and line, then its first piece on its way. */
export const TeaTableOutline: React.FC = () => (
  <Outline label={TEA_TABLE_FRONT.title} testId="tea-table">
    <TeaSpaceGround padNav>
      <div className="mx-auto max-w-3xl px-4 pt-10 md:px-6 lg:pt-16">
        <header>
          <h1 className="font-display text-ui-48 leading-none text-tea-text">{TEA_TABLE_FRONT.title}</h1>
          <p className={`${TYPOGRAPHY_CLASSES.body} mt-3 text-tea-text-sec`}>{TEA_TABLE_FRONT.line}</p>
        </header>
        <TeaTablePieceOutline />
      </div>
    </TeaSpaceGround>
  </Outline>
);

/** Read's Stories front (ReadIndex). */
export const ReadStoriesOutline: React.FC = () => <ReadRoomOutline room="stories" />;

/** Lessons (LessonsHub): its front, or a lesson's own page when the address names one. */
export const LessonsOutline: React.FC = () => {
  const lesson = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('v');
  return lesson ? <ArticleOutline /> : <ReadRoomOutline room="lessons" />;
};

/** One tea row on its way, in the shop ledger's own row (TeaLedgerRow): its tile, name and place, price and amount. */
const ShopRowShape: React.FC = () => (
  <div className="tea-ledger-row -mx-4 px-4 border-b border-tea-border" data-photo-look="" data-has-photo="false"
    style={{ '--tea-row-tint': 'var(--tea-elevated)' } as React.CSSProperties} aria-hidden="true">
    <div className="tea-ledger-row-inner flex items-center gap-2 py-3 sm:gap-2.5">
      <span className="tea-ledger-underlay" />
      <Shape className="h-[var(--row-hold)] w-[var(--row-hold)] shrink-0 rounded-md" />
      <div className="flex min-w-0 flex-1 flex-col gap-2 pl-2">
        <Shape className="h-5 w-3/5 max-w-[16rem]" />
        <Shape className="h-3 w-2/5 max-w-[10rem]" />
      </div>
      <div className="flex shrink-0 flex-col items-end gap-2">
        <Shape className="h-7 w-24 rounded-md" />
        <Shape className="h-4 w-12" />
      </div>
    </div>
  </div>
);

/** The shop's shelf while its teas are on their way: a kind's heading, then its rows. */
export const ShopRowsOutline: React.FC = () => (
  <div className="md:px-4" role="status" aria-busy="true" aria-label="Opening the shop">
    {[4, 3].map((rows, group) => (
      <section key={group} className="pt-3">
        <div className="flex items-baseline justify-between border-b border-tea-border pb-3 pt-2">
          <Shape className="h-7 w-28" />
          <Shape className="h-3 w-6" />
        </div>
        {Array.from({ length: rows }).map((_, n) => <ShopRowShape key={n} />)}
      </section>
    ))}
  </div>
);

/** The shop (Shop) while its code is on its way: the top bar's place, then the shelf. */
export const ShopOutline: React.FC = () => (
  <Outline label="Shop" testId="shop">
    <div className="flex flex-1 flex-col bg-tea-bg">
      <div className="mx-auto w-full max-w-[1400px] flex-1">
        <div className="flex h-12 items-center gap-3 border-b border-tea-border">
          <Shape className="h-8 w-40 rounded-md lg:w-64" />
          <span className="flex-1" />
          <Shape className="h-8 w-24 rounded-md" />
        </div>
        <ShopRowsOutline />
      </div>
    </div>
  </Outline>
);
