import { ProfileSessions } from '../components/sessions/ProfileSessions';
import { SaleTeaRow } from '../components/sessions/SessionTeaRow';
import { ProfileSitRecaps } from '../components/people/ProfileSitRecaps';
import { TopTeasSection } from '../components/people/TopTeasSection';
import { PracticeLines } from '../components/people/PracticeLines';
import { ServesAt, ShownTeaSpaces } from '../components/people/ServesAt';
import { topTeasOpen } from '../lib/topTeas';
import { teaTableOpen } from '../lib/teaTable';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { TYPOGRAPHY_CLASSES } from '../designTokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ContributorIdentityMark } from '../components/shared/ContributorIdentityMark';
import { PersonTastingsSection, SoldOutLine } from '../components/people/PersonTastings';
import { ReportPageLine } from '../components/people/ReportPageLine';
import { ReportLink } from '../components/shared/ReportLink';
import { PLATFORM_NAMES } from '../components/people/PlatformMark';
import {
  Cover,
  Dek,
  GroupHead,
  IndexRow,
  IndexRowButton,
  Kicker,
  HubCells,
  PeopleNav,
  PeopleRoot,
  SplitName,
  StickyChrome,
  useReadingProgress,
  useReveals,
} from '../components/people/immersive';
import {
  coverKicker,
  galleryPlacement,
  instagramHref,
  ownLine,
  wordsAfterCoverLine,
  websiteLabel,
} from '../components/people/profileFormat';
import { useContributor } from '../hooks/useContributor';
import { isNotHereYet } from '../lib/closedPart';
import { Button } from '../components/shared/Button';
import { usePublicShelf } from '../hooks/usePublicShelf';
import { publicShelfPath, shelfAmount, shelfPrice, shelfWhatsAppHref } from '../lib/publicShelf';
import { formatPersonalTeaMoney } from '../lib/personalTeaMoney';
import { buildPublicProductHref } from '../lib/publicProductNavigation';
import { fetchStoreProducts } from '../lib/storefrontApi';
import { teaPurchaseQuote } from '../lib/shopPurchase';
import type {
  ContributorArticleRef,
  ContributorFeaturedRef,
  ContributorLink,
  ContributorListItem,
  ContributorProfile,
  ContributorPullQuote,
  ContributorTeaSelectionRef,
} from '../types';
import { mediaUrl } from '../lib/mediaUrl';
import { FAMILY_PAGE_WORDS } from '../lib/familyContract';
import { isReadPathPublic, type ReadPublishOverrides } from './read/articleLive';
import { useKnownReadOverrides } from './read/publishGate';
import { ShippingWords, ShipToPicker } from '../components/shop/SellerPanel';
import storyPeople from './read/storyPeople.generated.json';

// /people/:slug. A creator's public page, phone first: the page that goes in
// an Instagram or WeChat bio. Built to the "Profile" board of the Creator
// Profiles canvas (version 14, 2026-09-20): the Read section's design and
// interaction, in the person's own words.
//
// The sticky block at the top is the Teajia nav with the gold reading-progress
// line, alone. The portrait is a lead cover: thin gold border, fade, kicker,
// the name with an italic gold surname, one first-person line. Directly under
// it, the hub: a row of equal bordered cells in the Cinema manner, exactly
// Words, Teas, Tastings, Contact and Pay, no counts, each only when the person
// has it (Pay for tea masters only), so fewer cells share the width. Then the groups, each fading and lifting in as
// it arrives: In my words, Hands on, Words, The teas, Hosting, My table, Reach
// me. Everything else is a plain row: title and italic dek. No row on this
// page carries a right column (canvas versions 20 to 23, 2026-09-20).
//
// Every word the tea master says is first person; the labels never speak
// about them in the third person. Every section is conditional except the
// cover; a sparse profile keeps only what it has. No arrows anywhere.

const SIDE = 'px-6';
const CHINESE_FONT_STACK = "'Noto Serif SC','Cormorant Garamond',serif";

// ── Words rows ────────────────────────────────────────────────────────────────

interface WordRow {
  key: string;
  href: string;
  title: string;
  dek: string | null;
}

function articleHref(slug: string, anchor?: string | null): string {
  return `/article/${encodeURIComponent(slug)}${anchor ? `#${anchor}` : ''}`;
}

function wordRows(data: ContributorProfile, readStates?: ReadPublishOverrides): WordRow[] {
  const authored = data.articles.map((article: ContributorArticleRef): WordRow => ({
    key: `wrote-${article.slug}`,
    href: articleHref(article.slug),
    title: article.title,
    dek: article.subtitle ?? null,
  }));
  const authoredSlugs = new Set(data.articles.map(article => article.slug));
  // A row carries no rubric and never repeats the quote: the article's
  // subtitle is the dek, and a piece where I am quoted rather than the author
  // says so inside that line, in my words, and lands on the passage.
  const passage = 'I am quoted in it; it opens at the passage.';
  const mention = 'I am in it.';
  const quoted = data.pull_quotes
    .filter((quote: ContributorPullQuote) => !authoredSlugs.has(quote.article_slug))
    .map((quote): WordRow => ({
      key: `quoted-${quote.article_slug}`,
      href: articleHref(quote.article_slug, quote.quote_anchor),
      title: quote.article_title,
      dek: [quote.article_subtitle, quote.quote_anchor ? passage : mention].filter(Boolean).join(' ') || null,
    }));
  const quotedSlugs = new Set(data.pull_quotes.map(quote => quote.article_slug));
  const featured = data.featured_in
    .filter((article: ContributorFeaturedRef) => !authoredSlugs.has(article.slug) && !quotedSlugs.has(article.slug))
    .map((article): WordRow => ({
      key: `featured-${article.slug}`,
      href: articleHref(article.slug, article.quote_anchor),
      title: article.title,
      dek: [article.subtitle, article.quote_anchor ? passage : mention].filter(Boolean).join(' ') || null,
    }));
  // The Read stories this person appears in, found from the stories' own
  // links to their page (scripts/read-story-people.mjs), so nobody has to tag
  // them by hand. Only stories a visitor can open are listed.
  const stories = (storyPeople as Array<{ href: string; title: string; dek: string | null; people: string[] }>)
    .filter(story => story.people.includes(data.id) && isReadPathPublic(story.href, readStates))
    .map((story): WordRow => ({ key: `read-${story.href}`, href: story.href, title: story.title, dek: story.dek }));
  return [...stories, ...authored, ...quoted, ...featured];
}

// ── The teas ──────────────────────────────────────────────────────────────────

/**
 * A plain row: the tea's name with its Chinese name inline, and my note as
 * the dek. No rubric. Adrian, canvas version 20 (2026-09-20): no type, no
 * year, no tinted word on the right; the collection cover above and the
 * "And N more" line below carry the context.
 */
function TeaRow({ tea }: { tea: ContributorTeaSelectionRef }) {
  const origin = (tea.origin ?? '').split(',').map(part => part.trim()).filter(Boolean).slice(0, 2).join(', ');
  return (
    <>
    <IndexRow
      to={tea.public_path}
      testId="profile-tea-row"
      title={(
        <>
          {tea.product_name || tea.name}
          {tea.chinese_name && <span className="ml-2 text-ui-15 text-tea-text-sec" style={{ fontFamily: CHINESE_FONT_STACK }}>{tea.chinese_name}</span>}
        </>
      )}
      dek={tea.why || origin || null}
    />
    {tea.sold_out && <SoldOutLine productId={tea.product_id} name={tea.product_name || tea.name} />}
    </>
  );
}

// ── Reach ─────────────────────────────────────────────────────────────────────

function linkHref(link: ContributorLink): string | null {
  if (link.platform === 'instagram') return instagramHref(link.value);
  if (link.platform === 'website') return link.value;
  if (link.platform === 'other') return /^https?:\/\//i.test(link.value) ? link.value : null;
  return null;
}

function linkLabel(link: ContributorLink): string {
  if (link.platform === 'website') return websiteLabel(link.value);
  if (link.platform === 'instagram') return link.value.startsWith('@') ? link.value : `@${link.value}`;
  if (link.platform === 'other' && link.label) return link.label;
  return link.value;
}

/** "On WeChat.", "On Instagram.", "My site.", or "On <label>." for a link with its own name. */
function reachDek(link: ContributorLink): string {
  if (link.platform === 'website') return 'My site.';
  if (link.platform === 'other' && link.label) return `On ${link.label}.`;
  return `On ${PLATFORM_NAMES[link.platform]}.`;
}

/**
 * One plain row per link: the handle as the title and a short first-person
 * dek naming the platform. No rubric (canvas version 23: the last right
 * column on the profile is gone). WeChat copies on tap, since it has no
 * address to open, and its dek says so.
 */
function ReachRow({ link }: { link: ContributorLink }) {
  const [copied, setCopied] = useState(false);
  const href = linkHref(link);
  const platform = link.platform === 'other' && link.label ? link.label : PLATFORM_NAMES[link.platform];
  if (link.platform === 'wechat' || !href) {
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(link.value);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      } catch {
        setCopied(false);
      }
    };
    return <IndexRowButton onClick={copy} title={copied ? 'Copied' : link.value} dek={`${reachDek(link)} Tap to copy my id.`} ariaLabel={`Copy ${platform} id ${link.value}`} testId="profile-reach-row" />;
  }
  return <IndexRow to={href} external title={linkLabel(link)} dek={reachDek(link)} ariaLabel={`${platform}: ${linkLabel(link)}`} testId="profile-reach-row" />;
}

function Section({ id, children, testId }: { id?: string; children: ReactNode; testId?: string }) {
  return <section id={id} data-reveal className="scroll-mt-[96px]" data-testid={testId}>{children}</section>;
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function ContributorProfilePage() {
  const { slug } = useParams<{ slug: string }>();
  const { data, isLoading, isError, error, refetch } = useContributor(slug);
  // The people list may already be in hand: its name paints at once while the page loads.
  const listed = useQueryClient().getQueryData<ContributorListItem[]>(['contributors', 'public'])?.find(person => person.id === slug);
  const storeSlug = data?.personal_store_slug;
  const storeOffers = useQuery({
    queryKey: ['storefront', 'products', storeSlug],
    queryFn: () => fetchStoreProducts(storeSlug!),
    enabled: Boolean(storeSlug),
    refetchOnMount: 'always',
    retry: false,
  });
  const { data: shelf, isError: shelfError, isFetchedAfterMount: shelfRead } = usePublicShelf(
    storeSlug ? null : data?.orderable_shelf_slug,
  );
  const legacyShelf = !shelfError && shelfRead && shelf && !shelf.store_slug && shelf.contributor_slug === data?.id
    && shelf.slug === data?.orderable_shelf_slug && shelf.seller_name?.trim() ? shelf : null;
  const sold = !storeOffers.isError && storeOffers.isFetchedAfterMount ? storeOffers.data ?? [] : [];
  // Someone with a shop of their own shows a first few here, and their store holds the rest.
  const seller = sold.find(item => item.seller)?.seller;
  const offers = seller
    ? sold.slice(0, 5).map(item => ({ id: item.id, name: item.name, href: buildPublicProductHref(item), detail: '', item }))
    : storeSlug
    ? sold.flatMap(item => {
      if (item.category !== 'tea' || item.exactPackPriceUsd == null) return [];
      const pack = teaPurchaseQuote(item);
      if (!pack) return [];
      return [{ id: item.id, name: item.name, href: buildPublicProductHref({ id: item.id }, storeSlug),
        detail: `${pack.grams} g · ${formatPersonalTeaMoney(pack.totalUsd, 'USD')}`, item }];
    }).slice(0, 2)
    : (legacyShelf?.items ?? []).filter(item => shelfWhatsAppHref(legacyShelf!, item)).slice(0, 2).map(item => ({
      id: item.id, name: item.name, href: publicShelfPath(legacyShelf!.slug, item.id),
      detail: `${shelfAmount(item.grams)} · ${shelfPrice(item)}`, item: null,
    }));
  const allOffersHref = storeSlug ? `/store/${encodeURIComponent(storeSlug)}`
    : legacyShelf ? publicShelfPath(legacyShelf.slug) : null;
  const showOffers = offers.length > 0;
  const rootRef = useReveals([data?.id, showOffers]);
  // A Read story published or taken down from its own page, once this browser knows.
  const readStates = useKnownReadOverrides();
  const progress = useReadingProgress();

  useEffect(() => {
    if (isError) {
      document.title = 'People · Teajia';
    } else if (data?.display_name) {
      document.title = `${data.display_name} · Teajia`;
    }
  }, [data?.display_name, isError]);

  if (isLoading) {
    return (
      <PeopleRoot>
        <div role="status" aria-label="Loading profile" className="mx-auto w-full max-w-2xl animate-pulse px-6 pt-6">
          <div className="h-[420px] w-full bg-tea-surface" />
          {listed && <p className={`mt-10 ${TYPOGRAPHY_CLASSES.h2}`}>{listed.display_name}</p>}
          <div className="mt-10 h-4 w-32 bg-tea-surface" />
          <div className="mt-6 h-40 bg-tea-surface" />
        </div>
      </PeopleRoot>
    );
  }

  if (isError || !data) {
    const missing = isNotHereYet(error);
    return (
      <PeopleRoot>
        <PeopleNav eyebrow="People" progress={0} backTo="/people" />
        <div className="mx-auto flex min-h-[60vh] w-full max-w-2xl items-center justify-center px-6 text-center">
          <div>
            <div role="alert" aria-live={missing ? 'polite' : 'assertive'}>
              <h1 className={TYPOGRAPHY_CLASSES.h2}>{missing ? 'Profile unavailable' : 'This page did not open.'}</h1>
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
              <Button type="button" variant="secondary" size="sm" className="tap-target" onClick={() => void refetch()}>Try again</Button>
              <Link to="/people" className="tap-target inline-flex items-center text-ui-13 text-tea-text-sec hover:text-tea-text">All the people</Link>
            </div>
          </div>
        </div>
      </PeopleRoot>
    );
  }

  // Stored as the canonical media host; rendered through the same-origin path (src/lib/mediaUrl.ts).
  const portrait = mediaUrl(data.portrait_url || data.avatar_url || null) ?? null;
  const portraitFocus = data.portrait_url ? data.portrait_focus : data.avatar_focus;
  const showTopTeas = topTeasOpen() && data.page_tier === 'master';
  // The granted word in place of the role is quiet acknowledgement, which opens
  // with the Tea Table; while it is closed the cover keeps the role.
  const acknowledged = teaTableOpen();
  const grantedWord = acknowledged && (data.page_tier === 'creator' || data.page_tier === 'master')
    ? FAMILY_PAGE_WORDS[data.page_tier] : null;
  const kicker = coverKicker(showTopTeas || grantedWord ? null : data.role, data.location_line);
  const coverLine = ownLine(data);

  // In my words: one passage in their own voice, with the sentence the cover
  // already said taken out. No pull quote and no second passage (Adrian,
  // 2026-09-29: "cut both"; one passage lands harder than three).
  const paragraphs = wordsAfterCoverLine(data).slice(0, 1);
  const hasWords = paragraphs.length > 0;

  const gallery = data.gallery_images;
  const rows = wordRows(data, readStates);
  const collection = data.collection;
  const teas = data.tea_selection;
  const shownTeas = teas.slice(0, 3);
  const teaCount = collection ? collection.item_count : teas.length;
  const teasHref = collection ? `/c/${encodeURIComponent(collection.slug)}` : `/people/${encodeURIComponent(data.id)}/favorites`;
  const moreTeas = Math.max(0, teaCount - shownTeas.length);
  const hasTeas = Boolean(collection) || teas.length > 0;
  const hosting = data.hosting;
  const house = data.host_account
    ?? (() => {
      const hostRow = (data.accounts ?? []).find(account => account.is_host) ?? null;
      return hostRow ? { id: hostRow.account_id ?? '', slug: hostRow.account_slug ?? hostRow.slug ?? '', name: hostRow.account_name ?? hostRow.name ?? '', location_city: hostRow.location_city, location_country: hostRow.location_country } : null;
    })();
  const canPay = data.has_payment_methods === true;
  const payHref = `/people/${encodeURIComponent(data.id)}/pay`;
  const links = data.links;
  const tastings = data.tastings ?? [];

  const cells = [
    rows.length > 0 ? { id: 'words', label: 'Words', href: '#words' } : null,
    hasTeas ? { id: 'teas', label: 'Teas', href: '#teas' } : null,
    tastings.length > 0 ? { id: 'tastings', label: 'Tastings', href: '#tastings' } : null,
    // Contact and Pay sit at the top so a visitor can reach or pay them without scrolling.
    data.links.length > 0 ? { id: 'contact', label: 'Contact', href: '#reach' } : null,
    canPay ? { id: 'pay', label: 'Pay', href: payHref, route: true } : null,
  ].filter((cell): cell is NonNullable<typeof cell> => cell !== null);

  const collectionTitle = collection?.title ?? '';
  const [collectionFirst, ...collectionRest] = collectionTitle.split(' ');

  const teasSection = hasTeas && (
    <Section id="teas" testId="profile-teas">
      <div className={SIDE}>
        <GroupHead label="The teas" />
        {collection && (
          <div className="mt-3.5">
            <Cover to={teasHref} image={collection.hero_image_url} imageOpacity={0.55} height={128} fadeFull testId="profile-collection" ariaLabel={`Open the collection ${collection.title}`}>
              <Kicker size={8.5} className="mb-[7px]">My collection</Kicker>
              <span className="block font-display text-[25px] leading-none text-tea-text">
                {collectionFirst}
                {collectionRest.length > 0 && <> <span className="italic text-tea-readgold">{collectionRest.join(' ')}</span></>}
              </span>
            </Cover>
          </div>
        )}
        {shownTeas.length > 0 && (
          <div>
            {shownTeas.map(tea => <TeaRow key={tea.tea_profile_id} tea={tea} />)}
          </div>
        )}
        {moreTeas > 0 && (
          <a href={teasHref} className="tap-target mt-1.5 inline-flex min-h-tap items-center font-sans text-ui-11 uppercase tracking-[0.26em] text-tea-readgold hover:text-tea-gold-lt">
            See the whole {collection ? 'collection' : 'selection'}
          </a>
        )}
      </div>
    </Section>
  );

  return (
    <PeopleRoot rootRef={rootRef} testId="creator-profile">
      <StickyChrome>
        {/* Canvas version 28: the person's name, small, in place of an issue number. Nothing on the page numbers them. */}
        <PeopleNav eyebrow={data.display_name} eyebrowTone="sec" progress={progress} backTo="/people" returns />
      </StickyChrome>
      <article className="relative z-[1] mx-auto w-full max-w-2xl lg:pb-8">

        {/* ── The cover ──────────────────────────────────────────────────── */}
        <header className={`${SIDE} pt-6`}>
          <Cover
            to={portrait ?? '#'}
            external={Boolean(portrait)}
            image={portrait}
            imagePosition={portraitFocus}
            imageAlt={`Portrait of ${data.display_name}`}
            fallback={<ContributorIdentityMark name={data.display_name} />}
            height={420}
            fadeTall
            testId="profile-cover"
            ariaLabel={`${data.display_name}, portrait`}
          >
            {kicker && <Kicker className="mb-3">{kicker}</Kicker>}
            <h1 className="font-display text-ui-40 leading-[0.98] text-tea-text"><SplitName name={data.display_name} /></h1>
            {grantedWord && <p className="mt-2 font-sans text-ui-13 text-tea-text-sec" data-testid="profile-granted-word">{grantedWord}</p>}
            {/* Adrian, 2026-11-26: the word stays, with his line beside it. */}
            {grantedWord && data.page_tier === 'master' && <p className="mt-1 font-sans text-ui-13 text-tea-text-dim" data-testid="profile-master-line">The true master is one who is forever learning.</p>}
            {data.chinese_name && <p className="mt-2 text-ui-22 leading-none tracking-[0.08em] text-tea-readgold" style={{ fontFamily: 'var(--font-brush)' }}>{data.chinese_name}</p>}
            {coverLine && <Dek className="mt-3 max-w-[30ch] text-ui-14">{coverLine}</Dek>}
          </Cover>
          {showOffers && allOffersHref && (
            <section aria-label="Teas for sale">
              <GroupHead label="Teas for sale" />
              {seller && <div className={"mb-3 flex flex-wrap items-center gap-x-5 gap-y-1"}><ShippingWords seller={seller} /><ShipToPicker id="profile-ship-to" /></div>}
              {offers.map(offer => offer.item ? (
                // The shop's own tea row; a personal offer counts by the pack.
                <SaleTeaRow key={offer.id} identity={offer.item} sale={offer.item} href={offer.href} count="pack" />
              ) : (
                <IndexRow
                  key={offer.id}
                  to={offer.href}
                  state={{ sellerProfile: data.id }}
                  title={<span className="break-words">{offer.name}</span>}
                  dek={offer.detail}
                />
              ))}
              <Link to={allOffersHref} state={{ sellerProfile: data.id }} className="btn-quiet mt-2">
                {seller && sold.length > offers.length ? `See all ${sold.length} at ${seller.name}` : 'View all teas for sale'}
              </Link>
            </section>
          )}
          {/* Where to find them, as one line under the name and only when there
              is something: the event they host next, and their own table.
              These were two whole sections further down until 2026-09-29. */}
          {house && (
            <p className={`${SIDE} mt-3 flex flex-wrap items-center gap-x-2 font-sans text-ui-13 leading-relaxed text-tea-text-sec`} data-testid="profile-where">
              {/* The next sit they host leads the Sessions section instead. */}
              {house && (
                <Link to={`/store/${encodeURIComponent(house.slug)}`} className="tap-target underline decoration-tea-border underline-offset-4 transition-colors hover:text-tea-text">
                  My table: {house.name}
                </Link>
              )}
            </p>
          )}
          {/* The hub: three cells at most, side by side, sharing the width. It
              stays: someone who came to pay should not have to scroll. */}
          {/* With tea since, what draws me, what I do: the practice, never a title. */}
          <PracticeLines slug={data.id} name={data.display_name} />
          {/* "Serves at tables", a tap that opens where they serve (tea spaces, step 4). */}
          <ServesAt slug={data.id} className={`${SIDE} mt-3`} />
          {/* Their shown tea spaces, each opening its own page. */}
          <ShownTeaSpaces slug={data.id} className={`${SIDE} mt-3`} />
          <HubCells cells={cells} testId="profile-hub" />
          <ProfileSitRecaps slug={data.id} />
        </header>

        {showOffers && teasSection}
        <ProfileSessions profile={data.id} name={data.display_name} next={hosting} />

        {/* ── In my words ────────────────────────────────────────────────── */}
        {hasWords && (
          <Section testId="profile-words-of-mine">
            <div className={SIDE}>
              <GroupHead label="In my words" />
              {paragraphs.map((paragraph, index) => (
                <p key={index} className={`font-body text-ui-15 leading-[1.65] text-tea-text ${index === 0 ? 'mt-[18px]' : 'mt-3.5'}`}>{paragraph}</p>
              ))}
            </div>
          </Section>
        )}

        {/* ── Hands on ───────────────────────────────────────────────────── */}
        {gallery.length > 0 && (
          <Section testId="profile-gallery">
            <div className={SIDE}>
              <GroupHead label="Hands on" />
              <ul className="mt-3.5 grid grid-cols-2 auto-rows-[108px] gap-1 md:auto-rows-[170px]" aria-label="Photos at work">
                {gallery.map((image, index) => {
                  const place = galleryPlacement(index);
                  return (
                    <li key={image.id ?? `${image.image_url}-${index}`} style={{ gridColumn: place.columnSpan === 2 ? 'span 2' : undefined, gridRow: place.rowSpan === 2 ? 'span 2' : undefined }}>
                      <img src={mediaUrl(image.image_url)} alt={image.caption ?? ''} loading="lazy" className="h-full w-full object-cover" style={{ objectPosition: image.focus ?? undefined }} />
                    </li>
                  );
                })}
              </ul>
            </div>
          </Section>
        )}

        {/* ── Words ──────────────────────────────────────────────────────── */}
        {rows.length > 0 && (
          <Section id="words" testId="profile-words">
            <div className={SIDE}>
              <GroupHead label="Words" />
              {rows.map(row => (
                <IndexRow key={row.key} to={row.href} title={row.title} dek={row.dek} testId="profile-word-row" />
              ))}
            </div>
          </Section>
        )}

        {showTopTeas && <TopTeasSection key={data.id} slug={data.id} />}
        {!showOffers && teasSection}

        {/* ── Tastings ───────────────────────────────────────────────────── */}
        <PersonTastingsSection tastings={tastings} />

        {/* ── Reach me ───────────────────────────────────────────────────── */}
        {links.length > 0 && (
          <Section id="reach" testId="profile-reach">
            <div className={SIDE}>
              <GroupHead label="Reach me" />
              {links.map((link, index) => <ReachRow key={`${link.platform}-${index}`} link={link} />)}
            </div>
          </Section>
        )}

        {/* ── Closing ────────────────────────────────────────────────────── */}
        <footer data-reveal className={`${SIDE} pt-14 text-center lg:pb-16`}>
          {data.closing && <Dek className="text-ui-16">{data.closing}</Dek>}
          <a href="/people" className={`tap-target inline-flex min-h-tap items-center font-sans text-ui-11 uppercase tracking-[0.22em] text-tea-text-dim hover:text-tea-text ${data.closing ? 'mt-5' : ''}`}>All people</a>
          {data.page_tier === 'family' && <ReportPageLine contributorId={data.id} />}
          <ReportLink targetKind="person" targetId={data.id} />
        </footer>
      </article>
    </PeopleRoot>
  );
}
