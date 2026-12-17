import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { lazyWithRetry } from '../../lib/lazyWithRetry';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { buildPublicProductHref, DEFAULT_PUBLIC_STORE_SLUG } from '../../lib/publicProductNavigation';
import type { ProductImpression } from '../../components/shop/ProductImpressions';
import { useShopPrice } from '../../components/shop/shopPrice';
import { quoteForDisplay } from '../../lib/teaPricing';
import { usePublicProducts } from '../../hooks/usePublicProducts';
import { HOST_TABLE_PATH, useMayHost, useSignedIn } from '../../hooks/useMayHost';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { StoryEditProvider, useStoryEditOptional, type PhotoVal } from '../read/storyEdit';
import EditablePhoto from '../read/EditablePhoto';
// The editor bar is the owner's; visitors never download it.
const StoryEditorBar = lazyWithRetry(() => import('../read/StoryEditorBar'));
// Below the fold: its table pieces stay out of the first load (loading budget).
// The closing section is far below the fold: its code, styles and photographs load only as it comes near.
const HangingScroll = lazyWithRetry(() => import('./HangingScroll'));
// PREVIEW, local only: ?homeSections=1|2|3 swaps the full tea space plates for one of three compact ways (HomeTeaSpaces).
const HomeTeaSpaces = import.meta.env.DEV ? lazyWithRetry(() => import('./HomeTeaSpaces')) : null;
const previewLook = (): 1 | 2 | 3 | null => {
  if (!import.meta.env.DEV || typeof window === 'undefined') return null;
  const asked = Number(new URLSearchParams(window.location.search).get('homeSections'));
  return asked === 1 || asked === 2 || asked === 3 ? asked : null;
};
const WhatThereIs = lazyWithRetry(() => import('../../components/teaTable/WhatThereIs').then(m => ({ default: m.WhatThereIs })));
import type { PublicProduct } from '../../types';
import { homeBarOpen } from '../../lib/homeBar';
import { ComeToATable, FromTheTeaTable, HOME_LINES_TODAY, HOME_PHOTO, HomeFourDoors, TABLE_DOOR, TableDoorArrow, TeaHousesStrip } from './HomeLaunchFour';
import { useTeaSpaceRooms } from '../../components/teaSpace/useTeaSpaceRooms';
import { mediaUrl } from '../../lib/mediaUrl';
import { OFFERINGS_PATH } from '../../lib/routes';
import { BAR_WORDS } from '../../components/navSections';
import { HomeFind } from './HomeFind';
import { HomeYourTeas, type AddToOrder } from './HomeWelcomeBack';
import { PORCELAIN_PIECE } from './magazinePiece';
import { SITE_DESCRIPTION, SITE_TITLE } from '../../lib/siteMeta';

function OwnerEditorBar() {
  if (!useStoryEditOptional()?.isOwner) return null;
  return <Suspense fallback={null}><StoryEditorBar corner /></Suspense>;
}

/**
 * The home page. Cover C from the 2026-09-20 round, built beside the old page
 * at /v2, swapped in on 2026-09-22, and the page it replaced deleted the same
 * day.
 *
 * The cover and its contents (Adrian chose this direction, 2026-11-29):
 *
 *   The opener: the statement, three lines at every width, beside the
 *   photograph of the table on desktop and above it on a phone.
 *
 *   The contents: the four doors, one row a door, each with its few words
 *   and a small picture (HomeFourDoors).
 *
 *   The table: three plates of equal width, the piece to read, the tea on
 *   the table, the consult. Each is a photograph with its words under it.
 *
 *   The house: a hanging scroll on a night wall (Adrian approved it,
 *   2026-12-16). The three characters are written stroke by stroke as the
 *   reader comes to them, each with its meaning; the scroll ends in the motto,
 *   the invitation and the ways on (src/pages/home/HangingScroll.tsx).
 *
 * Every line of text starts at the same left edge, four rems past the
 * sidebar. Three sizes of type: display for titles, body for sentences and
 * for the grounding lines (which keep the live page's face exactly), meta
 * for the facts under them. The opener alone is bigger.
 *
 * STAND-IN PHOTOGRAPHS: the plates carry Unsplash pictures until the real
 * ones exist, so the structure can be judged with imagery in it. They are
 * named in TEMPLATE below and nowhere else; each is replaced by the real
 * photograph the moment one is published (the piece's portrait on its story
 * page, the tea's image in the admin, the table photograph in the opener's
 * own frame).
 */

/** The gold-mended bowl from Porcelain and Tea, chosen by Adrian 2026-09-28
 *  over the restorer's portrait. The file itself is cropped with the bowl
 *  dead centre, so it stays centred at every plate shape. */
const PIECE_PORTRAIT: PhotoVal = { url: HOME_PHOTO.bowl, crop: { scale: 1, x: 0.5, y: 0.5 } };

/** The opener: the teapots laid out on the old wood, shot from above, cropped
 *  in to the pots and cups, with a light sepia and faded blacks baked into the
 *  file. No grain: Adrian chose it without (2026-09-28), since every grain
 *  tried read as a low-quality photo on screen. A site file under
 *  public/home, so it ships with the build and never waits on the API. */
const TABLE_PHOTO = HOME_PHOTO.pots;
// A phone shows the opener about 390 px wide: it gets the 640 px copy, not the
// 1496 px original (280 KB, the largest thing on a first visit, 2026-12-15).
// index.html preloads the same choice before any script runs.
const TABLE_SRCSET = '/home/teapots-sepia-640.webp 640w, /home/teapots-sepia-960.webp 960w, /home/teapots-sepia-1200.webp 1200w, /home/teapots-sepia.webp 1496w';
const TABLE_SIZES = '(min-width: 1024px) 40vw, 100vw';

/** The consult plate: Adrian pouring at the table, from his own library,
 *  cropped below the face to the hands, the pour and the cups. His call
 *  (2026-09-28): the plate is about the practice, not about him. */
const CONSULT_PHOTO = HOME_PHOTO.pour;

/** Stand-ins until the real photographs exist, served from this site rather
 *  than hot-linked: the china-dependency scan refuses stock hosts under src/
 *  and public/, because a customer in China cannot load one. See
 *  public/home/README.md; they go when the real photographs arrive. */
const TEMPLATE = {
  tea: '/photos/home/featured-fallback.webp',
};

/** The home page's own slug in the story-content store, for the frames it carries. */
const HOME_SLUG = 'home';

/** The left edge every line of text on the page starts from, on desktop, and
 *  the same four rems kept clear on the right, so the column sits evenly
 *  between the rail and the window's edge (Adrian, 2026-11-29). */
const EDGE = 'lg:pl-[calc(var(--teajia-sidebar-w)+4rem)] lg:pr-16';

/** The sizes. */
/** A plate's title: one step up from display, since a plate is a cover. */
const TITLE = 'font-display font-normal text-[clamp(28px,2.9vw,42px)] leading-[1.06] tracking-[0.005em]';
const BODY = 'font-body text-ui-16 leading-[1.65]';
const META = 'font-sans text-ui-12 leading-[1.5] tracking-[0.02em]';
/** The opener's line above the headline. */
const KICKER = `${META} uppercase tracking-[0.14em] text-tea-gold`;

/** One treatment on every photograph, so stand-ins and the night shot read as one set. Applies to the frame, so an owner's own upload gets it too. */
const PHOTO = '[&_img]:saturate-[.85]';

/** The one spacing unit between movements. */
const MOVEMENT = 'mt-16 sm:mt-20 lg:mt-24';

/**
 * The tea on the table.
 *
 * Several teas are featured at once, since Featured is the shop's own strip, so
 * "the first featured one" would be whichever the catalogue happened to return
 * first. It is the one Adrian put at the top of the shop-published collection:
 * reorder the collection and this tea changes with it. If none is featured, the
 * oldest lot on the shelf stands in.
 */
const pickTea = (products: PublicProduct[]): PublicProduct | null => {
  const teas = products.filter(p => p.type !== 'Teaware' && !p.teawareCategory && p.status === 'Active' && p.stockGrams > 0);
  if (teas.length === 0) return null;
  const featured = teas
    .filter(p => p.isFeatured)
    .sort((a, b) => (a.featuredPosition ?? Number.MAX_SAFE_INTEGER) - (b.featuredPosition ?? Number.MAX_SAFE_INTEGER))[0];
  if (featured) return featured;
  const dated = teas.filter(p => typeof p.year === 'number');
  if (dated.length > 0) return dated.slice().sort((a, b) => (a.year as number) - (b.year as number))[0];
  return teas[0];
};

const HomePage: React.FC<{ onAddToCart?: AddToOrder }> = ({ onAddToCart }) => {
  // The shop's own hook, so the rows arrive normalised. A raw fetch under the
  // same key showed the tea only when another page had filled the cache first.
  const { data: products } = usePublicProducts();
  const { data: excerpts = [] } = useQuery<ProductImpression[]>({
    queryKey: ['main-tasting-excerpts', DEFAULT_PUBLIC_STORE_SLUG],
    queryFn: () => api.productImpressions.mainPage(DEFAULT_PUBLIC_STORE_SLUG),
    staleTime: 0,
    refetchOnWindowFocus: true,
    retry: false,
  });
  // Launch 4's Home (HOME_BAR_OPEN): new opening lines, "Come to a table",
  // and the two strips. Closed, the page is exactly as it was.
  const launchFour = homeBarOpen();
  const look = previewLook();
  const workSpace = useTeaSpaceRooms().work.find(space => space.photos[0]);
  // A signed-in person is already connected: no sign-up, sign-in or email ask (W4-1).
  const signedIn = useSignedIn();
  const tea = useMemo(() => pickTea(Array.isArray(products) ? products : []), [products]);
  // The same quote the shop row and the product page read for 50 g, handling
  // fee and whole-unit rounding included. Multiplying the price per gram by 50
  // here printed $83 on the homepage for a tea the shop sold at $85.
  const teaQuote = tea && tea.pricePerGramUSD !== null
    ? quoteForDisplay(tea.pricePerGramUSD, 50, {
        form: tea.form,
        pieceWeightG: tea.pieceWeightG,
        soldInWholeUnits: tea.soldInWholeUnits,
        stockG: tea.stockGrams,
      })
    : null;
  const shopPrice = useShopPrice();

  // The plate's piece: Porcelain and Tea, the featured article (magazinePiece.ts).
  const piece = PORCELAIN_PIECE;
  // Porcelain and Tea's own cover portrait, the one Adrian drops onto the
  // story page and publishes there. The moment it is live there it is live here.
  const { data: pieceContent } = useQuery({
    queryKey: ['story-content', PORCELAIN_PIECE.slug, 'published'],
    queryFn: () => api.storyContent.get(PORCELAIN_PIECE.slug) as Promise<{ photos?: Record<string, PhotoVal> }>,
    staleTime: 5 * 60 * 1000,
  });
  // A portrait dropped onto the story page and published still wins; until
  // then the plate shows the portrait the story itself was built with.
  const portrait: PhotoVal = pieceContent?.photos?.portrait ?? PIECE_PORTRAIT;


  // The page breaks out of the main column's gutter, and on desktop out of the
  // column itself, so the photographs run from the left edge of the window,
  // behind the floating sidebar, to the right edge. The text pads itself back
  // past the sidebar so nothing readable sits under it. --teajia-sidebar-w is
  // what the sidebar sets as it expands and collapses, so the page follows it.
  return (
    <StoryEditProvider slug={HOME_SLUG}>
    <div className="-mx-4 md:-mx-6 lg:-mr-10 lg:ml-[calc(-2.5rem-var(--teajia-sidebar-w))] lg:-mb-8 bg-tea-bg text-tea-text">
      <Helmet>
        <title>{SITE_TITLE}</title>
        <meta name="description" content={SITE_DESCRIPTION} />
        <meta property="og:title" content={SITE_TITLE} />
        <meta property="og:description" content={SITE_DESCRIPTION} />
        <meta property="og:type" content="website" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={SITE_TITLE} />
        <meta name="twitter:description" content={SITE_DESCRIPTION} />
      </Helmet>

      {/* The opener: the statement beside the photograph of the table, the
          height of the first screen. The frame is the Read pages' own: signed
          in as owner, the editor bar turns editing on, a photograph drops,
          pastes or is chosen into it, and Publish makes it live. Until one is
          published the table photograph stands in. */}
      <section aria-label="Teajia" className="grid grid-cols-1 lg:grid-cols-[var(--teajia-sidebar-w)_minmax(0,1.45fr)_minmax(0,1fr)] lg:min-h-[88vh]">
        <div className={`lg:col-start-2 px-6 sm:px-10 lg:pl-[4rem] lg:pr-16 ${launchFour ? 'pt-10' : 'pt-14'} sm:pt-20 lg:pt-0 ${launchFour ? 'pb-7' : 'pb-10'} lg:pb-0 relative flex flex-col justify-center`}>
          {/* Placeholder words until Adrian names the line above the sentence (asked 2026-11-29). */}
          {launchFour && <p className={`${KICKER} mb-3`}>A home for tea</p>}
          {/* Three lines at every width (Adrian, 2026-11-29: never so big it runs to six). */}
          <h1
            className={`font-display font-light text-tea-text ${launchFour ? 'max-w-[22ch] text-[clamp(26px,6.9vw,34px)] lg:text-[clamp(38px,3.5vw,54px)]' : 'max-w-[26ch] text-[clamp(38px,3.9vw,66px)]'} leading-[1.1] tracking-[0.005em]`}
            style={{ textWrap: 'balance' }}
          >
            Tea deepens with what you bring to the table and what you leave behind.
          </h1>
          {!launchFour && <p className={`${BODY} mt-5 max-w-[52ch] text-tea-text-sec`}>{SITE_DESCRIPTION}</p>}
          {/* No tap-target here: it sets a 44px floor per line, which read as a blank line between each. The 26px line box clears the 24px AA target size on its own. */}
          {!launchFour && (
          <nav aria-label="Homepage destinations" className="mt-8 flex flex-col items-start gap-0">
            {HOME_LINES_TODAY.map(item => (
              <Link
                key={item.to}
                to={item.to}
                className={`group inline-flex items-baseline gap-1 whitespace-nowrap rounded-md py-1.5 ${BODY} tracking-[0.015em] text-tea-text-sec transition-colors duration-300 hover:text-tea-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/40 focus-visible:ring-offset-2 focus-visible:ring-offset-tea-bg`}
              >
                <span className="font-medium text-tea-gold">{item.accent}</span>
                <span className="underline decoration-tea-gold/0 underline-offset-[4px] transition-all duration-300 group-hover:decoration-tea-gold/30">{item.rest}</span>
              </Link>
            ))}
          </nav>
          )}
          {/* The opener's way in: the Start Here page, six paths into the
              practice, shown to everyone (Adrian, 2026-11-30: "one of the most
              important things"). */}
          {/* The cover's one way forward reads as a link, not a caption: the
              question stays quiet, the action stands upright and underlined. */}
          <p className={`${BODY} mt-6 text-tea-text-sec`}>
            <Link to={OFFERINGS_PATH} className="group inline-flex flex-wrap items-baseline gap-x-2 py-2.5 -my-2.5">
              <span className="italic">New to Teajia?</span>{' '}
              <span className="font-medium text-tea-text underline decoration-tea-gold/60 underline-offset-[6px] transition-colors duration-300 group-hover:text-tea-gold-lt group-hover:decoration-tea-gold-lt">Get Started</span>
            </Link>
          </p>
        </div>
        <div className={`relative lg:col-start-3 min-h-[88vw] sm:min-h-[60vh] lg:min-h-0 overflow-hidden bg-tea-surface ${PHOTO}`}>
          <EditablePhoto
            slot="table"
            alt="At the table"
            fill
            placeholderBg="var(--tea-surface)"
            placeholder={<img src={TABLE_PHOTO} srcSet={TABLE_SRCSET} sizes={TABLE_SIZES} alt="" fetchPriority="high" className="absolute inset-0 w-full h-full object-cover object-center lg:object-[50%_8%]" />}
          />
        </div>
      </section>

      {/* Your teas, for a returning buyer: right under the cover, full width (Adrian, 2026-11-29). */}
      {launchFour && <HomeYourTeas className={`${EDGE} px-6 sm:px-10 mt-4 lg:mt-10`} onAddToOrder={onAddToCart} />}

      {/* The contents: the four doors, each a row with its picture. */}
      {launchFour && <HomeFourDoors className={`${EDGE} px-6 sm:px-10 mt-2 lg:mt-12`} />}
      {launchFour && <HomeFind className={`${EDGE} px-6 sm:px-10 mt-2`} />}

      {/* The table: three plates of equal width, in the order the line under
          the headline names them: the magazine, the shelf, tea house design. */}
      <section
        aria-label="On the table"
        className={`mt-8 sm:mt-10 lg:mt-16 ${EDGE} grid grid-cols-1 md:grid-cols-3 gap-y-8 md:gap-y-0 md:gap-x-[2px] ${PHOTO}`}
      >
        <Plate
          label="From the magazine"
          to={piece.to}
          title={<>Porcelain <span className="italic text-tea-gold">and Tea</span></>}
          body={piece.dek}
          src={portrait.url}
          crop={portrait.crop}
        />
        <Plate
          label="On the shelf"
          to={tea ? `/shop/product/${tea.slug ?? tea.id}` : '/shop'}
          title={tea ? (tea.givenName || tea.productName) : 'Fine tea, old and new'}
          body={tea ? teaLine(tea) : 'Twenty teas, chosen one lot at a time.'}
          meta={teaQuote ? <>{teaQuote.grams} g · <span className="text-tea-gold">{shopPrice.total(teaQuote.totalUsd)}</span></> : null}
          src={tea ? tea.imageUrl || undefined : TEMPLATE.tea}
        />
        {/* The offer, shown by the work: the photograph is a space Teajia set up (Intaaya first), read from its record. */}
        <Plate
          label="Tea house design"
          to={OFFERINGS_PATH}
          title="Twenty years in tea culture."
          body="Taiwan, China, Japan, Bali, and beyond. Tea for your practice, your collection, your space."
          meta={workSpace ? [workSpace.name, workSpace.area].filter(Boolean).join(' · ') : null}
          links={[
            { to: OFFERINGS_PATH, label: BAR_WORDS.offerings },
            { to: '/tea-houses/ideas', label: 'Ideas for your own space' },
          ]}
          src={workSpace ? mediaUrl(workSpace.photos[0]) : CONSULT_PHOTO}
          crop={workSpace ? undefined : { scale: 1, x: 0.62, y: 0.45 }}
        />
      </section>

      {/* Below the table: the houses Adrian has worked on, then the tables. */}
      {launchFour && <TeaHousesStrip edge={EDGE} />}
      {look && HomeTeaSpaces ? (
        <Suspense fallback={null}><HomeTeaSpaces look={look} edge={EDGE} tables={<>{launchFour && <ComeToATable />}<HostTablePlate /></>} /></Suspense>
      ) : (<>
      {/* The two ways to a table sit side by side on one hairline. */}
      <div className={`${EDGE} mt-10 grid gap-x-10 px-6 sm:grid-cols-2 sm:px-10`}>
        {launchFour && <ComeToATable />}
        <HostTablePlate />
      </div>
      {/* The rooms where tables are set, and the newest sit, so Home shows the places themselves (Adrian, 2026-12-16). */}
      {launchFour && <Suspense fallback={null}><WhatThereIs sits={1} rooms={3} people={false} label="Tea spaces" testId="home-rooms" className={`${EDGE} mt-10 px-6 sm:px-10`} /></Suspense>}
      </>)}
      {launchFour && <FromTheTeaTable edge={EDGE} />}

      {excerpts.length > 0 && (
        <section id="featured-tasting-excerpts" aria-labelledby="featured-tasting-heading" className={`${EDGE} mt-[var(--space-8)] px-[var(--space-6)]`}>
          <h2 id="featured-tasting-heading" className={TYPOGRAPHY_CLASSES.h3}>From the tasting journal</h2>
          <div className="mt-[var(--space-3)] grid gap-[var(--space-4)] md:grid-cols-2">
            {excerpts.map(excerpt => {
              const product = products?.find(row => row.id === excerpt.productId);
              return (
                <blockquote key={excerpt.id} className="min-w-0 break-words border-l border-tea-border pl-[var(--space-3)]">
                  <p className={TYPOGRAPHY_CLASSES.bodyLight}>“{excerpt.text}”</p>
                  <footer className={`${TYPOGRAPHY_CLASSES.accountMeta} mt-[var(--space-1)] flex flex-wrap items-center gap-[var(--space-2)]`}>
                    <span>{excerpt.attributionName}</span>
                    <Link className="btn-quiet btn-sm" to={buildPublicProductHref({ id: excerpt.productId, slug: product?.slug }, DEFAULT_PUBLIC_STORE_SLUG)}>
                      {product?.givenName || product?.productName || 'View this tea'}
                    </Link>
                  </footer>
                </blockquote>
              );
            })}
          </div>
        </section>
      )}

      {/* The house: the hanging scroll, the page's closing section (HangingScroll). */}
      <TheHouse signedIn={signedIn} />
      {/* The trigger sits tucked in the window's corner here, off the opener photograph. */}
      <OwnerEditorBar />
    </div>
    </StoryEditProvider>
  );
};

/**
 * The house, at the page's end: the hanging scroll (src/pages/home/HangingScroll.tsx). Until the reader is about
 * two screens away it is an empty stretch of the scroll's own night wall, so a first visit downloads none of it.
 */
function TheHouse({ signedIn }: { signedIn: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return undefined;
    if (typeof IntersectionObserver === 'undefined') { setNear(true); return undefined; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: '200% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  const wall = <div aria-hidden className="min-h-screen" style={{ background: 'rgb(var(--hs-wall-rgb))' }} />;
  return (
    <div ref={ref} className={MOVEMENT}>
      {near ? <Suspense fallback={wall}><HangingScroll signedIn={signedIn} /></Suspense> : wall}
    </div>
  );
}

function HostTablePlate() {
  const { mayHost, showSignIn } = useMayHost();
  if (!mayHost && !showSignIn) return null;

  return (
    <Link
      // Signed out, the host page first says what hosting is, then offers sign-in.
      to={HOST_TABLE_PATH}
      className={TABLE_DOOR}
    >
      <div className="min-w-0">
        <h2 className={`${TYPOGRAPHY_CLASSES.h3} text-tea-text group-hover:text-tea-gold-lt`}>Host a table</h2>
        <p className={`${TYPOGRAPHY_CLASSES.bodyLight} mt-1 italic text-tea-text-sec`}>A table of your own, in a space you choose.</p>
        <p className={`${TYPOGRAPHY_CLASSES.bodyLight} italic text-tea-text-sec`}>Keep your tasting journal and tea chest here too.</p>
      </div>
      <TableDoorArrow />
    </Link>
  );
}

/** Origin, year and the last-of-the-lot note, in one line under the tea's name. */
const teaLine = (tea: PublicProduct): string => {
  const where = [tea.originRegion, tea.originCountry].filter(Boolean).join(', ');
  const when = tea.year ? String(tea.year) : '';
  const origin = where ? `From ${where}${when ? `, ${when}` : ''}.` : (when ? `From ${when}.` : '');
  const scarce = tea.isOneOfAKind || tea.stockGrams <= 150 ? ` ${tea.stockGrams} grams left, the last of the lot.` : '';
  return `${origin}${scarce}`.trim();
};

interface PlateProps {
  /** The small word above the title that says which part of the site this is. */
  label: string;
  to: string;
  title: React.ReactNode;
  body: React.ReactNode;
  meta?: React.ReactNode;
  /** Two or more ways on, side by side, in place of the whole plate being one link. */
  links?: { to: string; label: string }[];
  /** Left out when the thing has no photograph of its own: the plate is its words, never a stand-in beside a price. */
  src?: string;
  /** The focal point and zoom saved with a story photograph, when it is one. */
  crop?: { scale: number; x: number; y: number };
}

/**
 * One plate on the table: a photograph with its words under it, a gutter
 * from its neighbour, never a card. Nothing here animates on entry: the
 * page's one authored entrance is the characters in the house.
 */
const Plate: React.FC<PlateProps> = ({ label, to, title, body, meta, links, src, crop }) => {
  const [hover, setHover] = useState(false);
  const focal = crop ? `${crop.x * 100}% ${crop.y * 100}%` : undefined;
  const photo = src ? (
    <div className="relative shrink-0 aspect-[4/3] overflow-hidden bg-tea-surface">
      <img
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        className="absolute inset-0 w-full h-full object-cover transition-transform duration-[600ms] ease-out group-hover:scale-[1.02] motion-reduce:transform-none"
        style={crop ? { objectPosition: focal, transform: `scale(${crop.scale})`, transformOrigin: focal } : undefined}
      />
    </div>
  ) : null;
  const words = (
    <>
      <p className={`${META} mb-2 uppercase tracking-[0.14em] text-tea-gold`}>{label}</p>
      <h2 className={`${TITLE} transition-colors duration-300 ${hover ? 'text-tea-gold' : 'text-tea-text'}`} style={{ textWrap: 'balance' }}>
        {title}
      </h2>
      <p className={`${BODY} mt-3 max-w-[44ch] text-tea-text-sec`}>{body}</p>
    </>
  );
  const shell = `group flex flex-col ${src ? '' : 'md:justify-end'} text-tea-text-sec`;
  const column = `${src ? 'flex-1' : 'md:flex-none'} min-w-0 flex flex-col px-6 py-6 sm:px-10 sm:py-8 md:pl-0 md:pr-8 md:py-8`;
  if (links?.length) {
    return (
      <div className={shell}>
        <Link to={to} tabIndex={-1} aria-hidden="true" className="contents">{photo}</Link>
        <div className={column}>
          {words}
          {meta && <p className={`${META} pt-4 text-tea-text-sec`}>{meta}</p>}
          <nav aria-label={label} className={`${BODY} mt-auto pt-4 flex flex-wrap gap-x-6 gap-y-1`}>
            {links.map(link => (
              <Link key={link.to} to={link.to} className="tap-target !justify-start text-tea-gold hover:text-tea-text transition-colors duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/40">
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
      </div>
    );
  }
  return (
    <Link
      to={to}
      data-glide
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      className={`${shell} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-tea-gold/40`}
    >
      {photo}
      <div className={column}>
        {words}
        {meta && <p className={`${META} mt-auto pt-4 text-tea-text-sec`}>{meta}</p>}
      </div>
    </Link>
  );
};

export default HomePage;
