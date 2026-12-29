/**
 * /wisdom. The front door to the public tea reference, as Adrian picked it (2026-12-29,
 * "the cover"): one photograph, one line of one story, one button, then the search.
 * Below them the other stories, every holding with its count, and the quiet last rows.
 *
 * The search (`?q=`) takes the page over: WisdomSearch.tsx.
 */
import React, { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useTeaReferenceCatalogue } from '../../wisdom/reference/client';
import EditablePhoto from '../read/EditablePhoto';
import { usePublicWisdomVisibility, type PublicWisdomNodeState } from './publicIndexVisibility';
import { ChipKindRow } from './ChipKindRow';
import { CULTIVARS, MARKS, NAMED_TEAS, PRODUCERS, REGIONS, STYLES } from '../../wisdom';
import { FOOTNOTE, PAGE, QUIET_LINK, WisdomSectionWords, mailtoWisdom, searchHoldings, type HoldingHit } from './wisdomShared';
import { SayItYourWay, WisdomFound, WisdomSearchField, useWisdomIndex } from './WisdomSearch';
import { COVER_STORY, MORE_STORIES, storyHref } from './wisdomCover';
import './wisdomWeb.css';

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

const NO_STATES: readonly PublicWisdomNodeState[] = [];
const noRetry = () => undefined;

/** One photograph, one line, one button (Adrian picked "the cover", 2026-12-29). */
const WisdomCover: React.FC = () => (
  <>
    <div className="wisdom-cover-picture">
      <EditablePhoto slot="wisdom-cover" alt="Sunrise over the Wuyi mountains" fill eager placeholderBg="var(--tea-bg)" defaultPhoto={{ url: '/photos/wisdom/wuyi-mountains.webp', x: 0.5, y: 0.4 }} />
    </div>
    <p className="wisdom-cover-brush" lang="zh" aria-hidden>{COVER_STORY.native}</p>
    <p className="wisdom-kick is-gold">{COVER_STORY.kick}</p>
    <h1>{COVER_STORY.teaser}</h1>
    <Link to={storyHref(COVER_STORY)} className="btn-primary mt-4">{COVER_STORY.button}</Link>
  </>
);

/** Everything the reference holds, as a quiet contents list. */
const Shelves: React.FC<{ holdings: Holding[]; wide?: boolean }> = ({ holdings, wide }) => (
  <ul className={`wisdom-shelves${wide ? ' is-wide' : ''}`}>
    {holdings.map(holding => (
      <li key={holding.to}><Link to={holding.to}><b>{holding.label}</b>{holding.count > 0 && <span>{holding.count} entries</span>}</Link></li>
    ))}
  </ul>
);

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
  const [params, setParams] = useSearchParams();
  // The search is a screen of its own (?q=, empty before a word is typed): opening it is a step, typing refines it.
  const open = params.has('q');
  const query = params.get('q') ?? '';
  const searching = query.trim().length > 0;
  const goSearch = (text: string, refine: boolean) => {
    const next = new URLSearchParams(window.location.search);
    next.set('q', text);
    setParams(next, { replace: refine }); // history: refine
    if (!refine) window.scrollTo({ top: 0, behavior: 'instant' });
  };
  const status = visibility?.status ?? 'ready';
  const source = useWisdomIndex(open);
  const names = useMemo(() => (status === 'ready' && searching ? search(query, Number.MAX_SAFE_INTEGER, visibility?.states) : []),
    [query, search, searching, status, visibility?.states]);
  const shelves = [...leading, ...holdings, ...trailing];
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

      <div className={open ? 'wisdom-open' : 'wisdom-cover'}>
        {open ? <h1 className="sr-only">Search the Tea Wisdom Base</h1> : <WisdomCover />}
        <WisdomSearchField query={query} open={open} onOpen={() => goSearch('', false)} onType={text => goSearch(text, new URLSearchParams(window.location.search).has('q'))} />
      </div>

      {searching && <WisdomFound query={query} names={names} states={visibility?.states ?? NO_STATES} status={status} onRetry={visibility?.retry ?? noRetry} source={source} />}
      {open && !searching && (
        <div className="wisdom-answers is-split">
          <SayItYourWay />
          <div>
            <section><h2 className="wisdom-kick">Or open a shelf</h2><Shelves holdings={shelves} /></section>
            <section><h2 className="wisdom-kick">Readings</h2><ChipKindRow words /></section>
          </div>
        </div>
      )}

      {!open && (
        <div className="wisdom-lower">
          <section>
            <h2 className="wisdom-kick">More stories</h2>
            <ul className="wisdom-stories">
              {MORE_STORIES.map(story => (
                <li key={story.name}>
                  <Link to={storyHref(story)}>
                    <b>{story.name} <i lang="zh">{story.native}</i> <small>{story.meaning}</small></b>
                    <span>{story.teaser}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className="wisdom-kick">The reference · {totalEntries} entries</h2>
            <Shelves holdings={shelves} wide />
            {previewDiagnostic && <p role="status" className={`${FOOTNOTE} mt-4`}>{previewDiagnostic}</p>}
          </section>
          <div className="wisdom-pair">
            <section><h2 className="wisdom-kick">Sections</h2><WisdomSectionWords active="overview" /></section>
            <section><h2 className="wisdom-kick">Readings</h2><ChipKindRow words /></section>
          </div>
          <div className="wisdom-quiet">
            <section>
              <h2 className="wisdom-kick">The map</h2>
              <p>Every entry and its ties, drawn as one web. <Link to="/wisdom/map" className={`${QUIET_LINK} tap-target`}>Open the map</Link></p>
            </section>
            <section>
              <h2 className="wisdom-kick">The open dataset</h2>
              <p>
                {previewDataset
                  ? 'The published Wisdom holdings are exported as a downloadable public good. Local cited preview entries are additional to the published open dataset and are not included in its static page count. One file, carrying every published holding: '
                  : 'Everything above is free to download and use, with credit to Teajia (CC BY 4.0). '}
                <a href="/wisdom/tea-wisdom.json" className={`${QUIET_LINK} tap-target`}>tea-wisdom.json</a>
              </p>
            </section>
            <section role="note">
              <h2 className="wisdom-kick">Corrections</h2>
              <p>If you notice any inaccuracies, please <a href={mailtoWisdom('The wisdom base')} className={`${QUIET_LINK} tap-target`}>report them</a>.</p>
            </section>
          </div>
        </div>
      )}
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
