/**
 * /wisdom. The front door to the public tea reference.
 *
 * Names every holding the wisdom base carries, with a count and a link, and
 * carries the one search that reaches across all of them. A reader who knows
 * "Rou Gui" but not that it is a plant should not have to guess a holding
 * before the reference will let them look; the hit says which holding it came
 * out of, so the guess is answered rather than demanded.
 *
 * This is the one index whose rows carry a sentence, because six rows each
 * need saying what they hold. It is set as prose in sentence case, not as the
 * 10px caps the reference used to run under every row on every page.
 */
import React, { useMemo } from 'react';
import { LoadFailed } from '../../components/shared/LoadFailed';
import { useTeaReferenceCatalogue } from '../../wisdom/reference/client';
import { ReadRoomMasthead } from '../read/immersive';
import { usePublicWisdomVisibility, type PublicWisdomNodeState } from './publicIndexVisibility';
import { ChipKindRow } from './ChipKindRow';
import { Helmet } from 'react-helmet-async';
import { CULTIVARS, MARKS, NAMED_TEAS, PRODUCERS, REGIONS, STYLES } from '../../wisdom';
import {
  AXIS_INDENT,
  FACT,
  FOOTNOTE,
  HoldingRow,
  IndexList,
  Invitation,
  MEASURE,
  PAGE,
  NoMatch,
  useWisdomQuery,
  QUIET_LINK,
  SPACE,
  SectionHead,
  WisdomSubNav,
  WisdomToolbar,
  searchHoldings,
  type HoldingHit,
} from './wisdomShared';

export interface Holding {
  label: string;
  to: string;
  count: number;
  description: string;
}

export const PUBLISHED_WISDOM_HOLDINGS: Holding[] = [
  {
    label: 'The Tea Plants',
    to: '/wisdom/cultivars',
    count: CULTIVARS.length,
    description: 'Cultivars: breeding lineage, origin, and the teas made from each plant.',
  },
  {
    label: 'Growing Regions',
    to: '/wisdom/regions',
    count: REGIONS.length,
    description: 'The ground itself: country, province, altitude and climate, and what grows there.',
  },
  {
    label: 'Producers',
    to: '/wisdom/producers',
    count: PRODUCERS.length,
    description: 'Factories, houses and brands. Who made the tea, not who a shop bought it from.',
  },
  {
    label: 'Marks',
    to: '/wisdom/marks',
    count: MARKS.length,
    description: 'Recipe numbers, seals and labels, most tied to a producer and an era.',
  },
  {
    label: 'Styles',
    to: '/wisdom/styles',
    count: STYLES.length,
    description: 'Ways of making or pressing that are neither a plant variety nor a basic form.',
  },
  {
    label: 'Named Teas',
    to: '/wisdom/named',
    count: NAMED_TEAS.length,
    description: 'Tea names and their histories, from private collections to the export trade.',
  },
];

/**
 * The entries that have a page here. Exported so a test can hold it against
 * DATASET_PAGES, the count the download carries: the page and the download
 * must never say different things.
 */
export const TOTAL_ENTRIES = PUBLISHED_WISDOM_HOLDINGS.reduce((sum, holding) => sum + holding.count, 0);

/** Enough to answer a name and the records around it, short enough that the list is still readable. */
export const HIT_LIMIT = 40;

export const WisdomHomeContent: React.FC<{
  holdings?: Holding[];
  search?: (query: string, limit: number, states?: readonly PublicWisdomNodeState[]) => HoldingHit[];
  visibility?: ReturnType<typeof usePublicWisdomVisibility>;
  previewDiagnostic?: string;
  previewDataset?: boolean;
  pageClassName?: string;
  /** Rows listed above the holdings that are not part of the static dataset's count, such as Tea Types. */
  leading?: Holding[];
  /** Rows listed after them, also outside the count: the stories, which are told rather than looked up. */
  trailing?: Holding[];
}> = ({
  holdings = PUBLISHED_WISDOM_HOLDINGS,
  leading = [],
  trailing = [],
  search = searchHoldings,
  visibility,
  previewDiagnostic,
  previewDataset = false,
  pageClassName = PAGE,
}) => {
  // Every index carries a line across to this search, and it carries the words
  // already typed. Arriving here with the field empty would have made the trip
  // cost the reader their own question.
  const { query, setQuery } = useWisdomQuery();
  const searching = query.trim().length > 0;
  const searchReady = !visibility || visibility.status === 'ready';
  const hits = useMemo(() => searchReady ? search(query, HIT_LIMIT, visibility?.states) : [],
    [query, search, searchReady, visibility?.states]);
  const totalEntries = holdings.reduce((sum, holding) => sum + holding.count, 0);

  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'The Tea Wisdom Base',
    description: "A public reference of what a tea is, held once and true for everyone: plants, growing regions, producers, marks, styles, and teas known only by name.",
    inLanguage: 'en',
    isPartOf: { '@type': 'WebSite', name: 'Teajia' },
    hasPart: holdings.map(holding => ({
      '@type': 'CollectionPage',
      name: holding.label,
      url: holding.to,
    })),
  };

  return (
    <article className={pageClassName}>
      <Helmet>
        <title>The Tea Wisdom Base · Teajia</title>
        <meta
          name="description"
          content="A public reference of what a tea is: tea plants, growing regions, producers, marks, styles, and teas known only by the name they were given."
        />
        <meta property="og:title" content="The Tea Wisdom Base · Teajia" />
        <meta
          property="og:description"
          content="Plants, places, producers, marks, styles, and named teas, held once and true for everyone who reads them."
        />
        <script type="application/ld+json">{JSON.stringify(structuredData)}</script>
      </Helmet>

      {/* The same masthead as Stories and Lessons, so Wisdom's front page reads as one of Read's rooms. */}
      <ReadRoomMasthead
        eyebrow={<>The reference · {totalEntries} entries</>}
        title="The Tea"
        italic="Wisdom Base"
        lede="What a tea is, held once, true regardless of who stocks it. Not a product catalog."
        flush
      />
      <WisdomSubNav active="overview" />

      <div className={SPACE.section}>
        {/* The five chip kinds, each to every section of its kind (Adrian, 2026-12-15). */}
        <div className="mb-6"><ChipKindRow /></div>
        <WisdomToolbar
          query={query}
          onQueryChange={setQuery}
          placeholder="Search every holding"
          searchLabel="Search every holding by name, Chinese name, alias, or the place and maker a record names"
          visible={searching && searchReady ? hits.length : totalEntries}
          total={totalEntries}
          noun="entries"
        />

        {!searching && (
          <IndexList>
            {[...leading, ...holdings, ...trailing].map(holding => (
              <HoldingRow
                key={holding.to}
                to={holding.to}
                name={holding.label}
                cells={holding.count > 0 ? [`${holding.count} entries`] : []}
                note={holding.description}
              />
            ))}
          </IndexList>
        )}

        {previewDiagnostic && !searching && (
          <p role="status" className={`${FOOTNOTE} ${MEASURE} ${AXIS_INDENT} mt-4`}>
            {previewDiagnostic}
          </p>
        )}

        {searching && visibility?.status === 'loading' && <p role="status" className={FACT}>Searching…</p>}
        {searching && visibility?.status === 'error' && (
          <LoadFailed sentence="Search results could not be loaded." onRetry={visibility.retry} />
        )}
        {searching && searchReady && hits.length === 0 && <NoMatch noun="entry" query={query} allHoldings />}

        {searching && hits.length > 0 && (
          <IndexList>
            {hits.map(hit => (
              <HoldingRow
                key={hit.to}
                to={hit.to}
                name={hit.name}
                chineseName={hit.chineseName}
                cells={[hit.holding, hit.where]}
              />
            ))}
          </IndexList>
        )}
      </div>

      {searching && hits.length === HIT_LIMIT && (
        <p className={`${FOOTNOTE} ${AXIS_INDENT} mt-4`}>
          The closest {HIT_LIMIT} records. Narrow the search, or open the holding itself.
        </p>
      )}

      <section className={SPACE.section}>
        <SectionHead label="The open dataset" />
        <p className={`${FACT} ${MEASURE} ${AXIS_INDENT}`}>
          {previewDataset
            ? 'The published Wisdom holdings are exported as a downloadable public good. Local cited preview entries are additional to the published open dataset and are not included in its static page count. '
            : 'Everything above is free to download and use. '}
          One file,{' '}
          <a href="/wisdom/tea-wisdom.json" className={QUIET_LINK}>
            tea-wisdom.json
          </a>
          {previewDataset ? ', holds every published entry' : ', holds every entry'}, with spreadsheets, a guide and the
          licence beside it. Share it with credit to Teajia (CC BY 4.0). Teajia&rsquo;s own tea write-ups and tasting
          notes are not part of it.
        </p>
      </section>

      <Invitation subject="The wisdom base" />
    </article>
  );
};

/**
 * Tea Types (families, then the types they hold) opens the list, because it is
 * the top of the hierarchy a tea sits in. Its rows come from the live catalogue
 * (the written pages joined to the shop's teas), so it is counted apart from the
 * static dataset's total below.
 */
export function teaTypesHolding(catalogue: { families: unknown[]; types: unknown[] } | null): Holding {
  return {
    label: 'Tea Types',
    to: '/wisdom/types',
    count: catalogue ? catalogue.families.length + catalogue.types.length : 0,
    description: 'Tea families and the types they hold, connected to teas in the shop.',
  };
}

const OLD_YIXING_TEAPOTS: Holding = {
  label: 'Old Yixing Teapots',
  to: '/wisdom/yixing-pots',
  count: 0,
  description: 'Where they were found, how far they traveled, who copied them, and what they sell for now.',
};

const WisdomHomePage: React.FC = () => {
  const { catalogue } = useTeaReferenceCatalogue();
  const visibility = usePublicWisdomVisibility();
  return <WisdomHomeContent leading={[teaTypesHolding(catalogue)]} trailing={[OLD_YIXING_TEAPOTS]} visibility={visibility} />;
};

export default WisdomHomePage;
