/**
 * /wisdom/cultivar/:id. One tea plant, in public.
 *
 * The header and the lineage tree render from the lean index the moment the
 * route opens. The prose (sensory footprint, named teas, growing and making)
 * arrives from the code-split corpus a beat later. Structured data is emitted
 * as a Taxon so an agent reading this page gets the same lineage a person does.
 */
import React, { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { WisdomNext } from './WisdomNext';
import { Helmet } from 'react-helmet-async';
import { findCultivarById, type Cultivar, type CultivarStory } from '../../wisdom';
import {
  AXIS,
  AXIS_INDENT,
  CELL_CLASS,
  EntryAuthorship,
  FACT,
  Fact,
  FACT_CLASS,
  GROUND,
  growingPlace,
  HoldingNotFound,
  Invitation,
  LABEL,
  MEASURE,
  NAME_CLASS,
  PAGE,
  PageHead,
  Passage,
  ProseSkeleton,
  QUIET_LINK,
  SectionHead,
  SPACE,
  useCultivarStory,
  WisdomSubNav,
} from './wisdomShared';
import { WisdomPublicStateGate, WisdomRelatedMaterial } from './WisdomRelatedMaterial';
import { LineageTree, isCultivar, nameOf, readLineage } from './LineageTree';
import { EntryResearchSection } from './EntryResearchSection';
import { ReferenceFacts, ReferenceTeas, useOpening } from './ReferenceFactSections';
import { usePageStatements } from './pageStatements';
import { publicWisdomData } from './wisdomPilotData';
import { useWebData } from './WisdomWeb';
import { useTeasOfRecord } from './useTeasOfRecord';

const titleCase = (value: string) =>
  value.replace(/\b[a-z]/g, letter => letter.toUpperCase()).replace(/\bAnd\b/g, 'and');

/** The record's own prose, for a plant with no researched page yet. */
const RecordProse: React.FC<{
  cultivar: Cultivar;
  place: ReturnType<typeof growingPlace>;
  story: CultivarStory | null;
  loading: boolean;
}> = ({ cultivar, place, story, loading }) => {
  const distribution = story?.distribution ? Object.entries(story.distribution) : [];
  const expressions = story?.expressions ? Object.entries(story.expressions) : [];

  return (
    <>
      {/* The account. Prose, so it waits for the corpus. A plant with no
          account written has no such section: the page goes straight on to
          where it grows (Adrian, 2026-12-16: a page never announces what it
          lacks). */}
      {(loading || story) && <section className={`${SPACE.section} ${GROUND} py-6`}>
        <SectionHead label="The plant" />
        <div className={AXIS_INDENT}>
          {loading && <ProseSkeleton lines={4} />}
          {story && <p className={`${FACT_CLASS} text-tea-text ${MEASURE}`}>{story.description}</p>}
        </div>
        {story && (
          <div className="mt-5">
            <Fact label="Habit">{story.plantType}</Fact>
            <Fact label="Versatility">{story.versatility}</Fact>
          </div>
        )}
      </section>}

      {/* Where it grows.

          This section used to print the same place three times: once as the
          recorded origin, once again as the place that origin was matched to,
          and a third time under "grown in". The header line above printed it a
          fourth. It now says the place once, as the place, linked to the page
          that holds its altitude and its climate, with the grower's own wording
          kept underneath only where the two differ. The developed year went the
          same way: the header line already carries it. */}
      <section className={`${SPACE.section} ${GROUND} py-6`}>
        <SectionHead label="Where it grows" />
        <Fact label="Place">
          {place ? (
            <>
              <Link to={`/wisdom/region/${place.id}`} className={QUIET_LINK}>
                {place.name}
              </Link>
              {cultivar.originRegion && place.name !== cultivar.originRegion && (
                <span className={`${CELL_CLASS} text-tea-text-dim block mt-1.5`}>
                  Written on the record as {cultivar.originRegion}.
                </span>
              )}
            </>
          ) : (
            cultivar.originRegion || cultivar.originCountry
          )}
        </Fact>
        <Fact label="Altitude">
          <span className="figures-tab">{place?.altitude}</span>
        </Fact>

        {/* Climate is research prose, not a fact, and is set as prose. Same
            field, same source, same treatment as on the place's own page. */}
        <Passage label="Climate" text={place?.climate} className="mt-5" />

        {loading && (
          <div className={`mt-5 ${AXIS_INDENT}`}>
            <ProseSkeleton lines={2} />
          </div>
        )}

        {distribution.length > 0 && (
          <div className="mt-6">
            <p className={`${LABEL} ${SPACE.label}`}>Grown in</p>
            <ul className="list-none m-0 p-0">
              {distribution.map(([country, areas]) => (
                <li key={country} className={`py-1 ${AXIS}`}>
                  <span className={`${LABEL} block`}>{titleCase(country)}</span>
                  <span className={`${FACT_CLASS} text-tea-text ${MEASURE} block mt-1 sm:mt-0`}>
                    {areas.join(', ')}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {story?.environment && <p className={`${FACT} ${MEASURE} ${AXIS_INDENT} mt-6`}>{story.environment}</p>}
      </section>

      {/* The sensory footprint, when one is written. */}
      {(loading || story?.sensory) && <section className={`${SPACE.section} ${GROUND} py-6`}>
        <SectionHead label="In the cup" />
        {loading && (
          <div className={AXIS_INDENT}>
            <ProseSkeleton lines={3} />
          </div>
        )}
        {story?.sensory && (
          <>
            <Fact label="Aroma">{story.sensory.aroma}</Fact>
            <Fact label="Flavour">{story.sensory.flavor}</Fact>
            <Fact label="Mouthfeel and liquor">{story.sensory.mouthfeel_liquor}</Fact>
          </>
        )}
      </section>}

      {/* The named teas made from this plant. An expression family is a proper
          name of four or five words, so it is set as a name, never as caps.
          A family is its own object: the name sits on the page and the teas
          under it sit in a panel, the same shape a section takes. */}
      {(loading || expressions.length > 0) && (
        <section className={`${SPACE.section} ${GROUND} py-6`}>
          <SectionHead label="The teas" />
          {loading && (
            <div className={AXIS_INDENT}>
              <ProseSkeleton lines={3} />
            </div>
          )}
          {expressions.map(([family, teas]) => (
            /* The family name hangs in the label margin, like every other
               label in the reference, and its teas sit on the value axis.
               Italic rather than caps, because a family is a proper name of
               four or five words and the caps rule stops at three. */
            <div key={family} className={`mt-6 first:mt-0 ${AXIS}`}>
              <p className={`${NAME_CLASS} italic text-tea-text-dim mb-1.5 sm:mb-0`}>{family}</p>
              <ul className="list-none m-0 p-0">
                {Object.entries(teas).map(([tea, note]) => (
                  <li key={tea} className="py-1.5 first:pt-0">
                    <p className={`${NAME_CLASS} text-tea-text`}>{tea}</p>
                    <p className={`${FACT} ${MEASURE} mt-0.5`}>{note}</p>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      {/* Growing and making. */}
      {(loading || (story && (story.processing || story.oxidation || story.roasting))) && (
        <section className={`${SPACE.section} ${GROUND} py-6`}>
          <SectionHead label="Grown and made" />
          {loading && (
            <div className={AXIS_INDENT}>
              <ProseSkeleton lines={5} />
            </div>
          )}
          {story && (
            <>
              <Passage label="Processing" text={story.processing} />
              <Passage label="Oxidation" text={story.oxidation} />
              <Passage label="Roasting" text={story.roasting} />
            </>
          )}
        </section>
      )}
    </>
  );
};

// ─── Page ────────────────────────────────────────────────────────────────────

const CultivarPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const cultivar = findCultivarById(id);
  const teas = useTeasOfRecord('cultivar', cultivar?.id);
  const web = useWebData();
  const { story, loading } = useCultivarStory(cultivar ? id : undefined);

  // A plant with a researched page (data/tea-reference/pages, kind `cultivar`) reads from its sourced
  // statements; the older record prose below stays only for plants not yet researched.
  const data = publicWisdomData();
  const sourced = data.pages.find(page => page.kind === 'cultivar' && page.id === cultivar?.id);
  const { statements, factDetail } = usePageStatements(sourced, data);
  const { line, story: opening, rest } = useOpening(sourced?.id, statements, factDetail);
  // What search and link previews are told matches the page: a researched plant drops the old record prose.
  const prose = sourced ? null : story;
  const lead = sourced ? statements[0]?.text : story?.description;

  const lineage = useMemo(() => (cultivar ? readLineage(cultivar) : null), [cultivar]);
  const place = useMemo(() => growingPlace(cultivar?.originRegion), [cultivar]);

  const structuredData = useMemo(() => {
    if (!cultivar || !lineage) return null;
    const origin = typeof window === 'undefined' ? '' : window.location.origin;
    const pageUrl = `${origin}/wisdom/cultivar/${cultivar.id}`;
    const taxonRef = (node: Parameters<typeof nameOf>[0]) => ({
      '@type': 'Taxon',
      name: nameOf(node),
      taxonRank: 'cultivar',
      ...(isCultivar(node) ? { url: `${origin}/wisdom/cultivar/${node.id}` } : {}),
    });

    const properties: Array<{ '@type': 'PropertyValue'; name: string; value: string }> = [];
    const addProperty = (name: string, value?: string | null) => {
      if (value) properties.push({ '@type': 'PropertyValue', name, value });
    };
    addProperty('Origin country', cultivar.originCountry);
    addProperty('Origin region', cultivar.originRegion);
    addProperty('Recorded parentage', cultivar.parentage);
    addProperty('Altitude', place?.altitude);
    addProperty('Climate', place?.climate);
    addProperty('Aroma', prose?.sensory?.aroma);
    addProperty('Flavour', prose?.sensory?.flavor);
    addProperty('Mouthfeel and liquor', prose?.sensory?.mouthfeel_liquor);
    addProperty('Plant', prose?.plantType);
    addProperty('Oxidation', prose?.oxidation);
    addProperty('Roasting', prose?.roasting);
    addProperty('Processing', prose?.processing);

    return {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Taxon',
          '@id': `${pageUrl}#taxon`,
          name: cultivar.name,
          alternateName: [cultivar.chineseName, ...cultivar.altNames].filter(Boolean),
          taxonRank: 'cultivar',
          ...(lead ? { description: lead } : {}),
          ...(cultivar.developedYear ? { dateCreated: String(cultivar.developedYear) } : {}),
          ...(lineage.parents.length ? { parentTaxon: lineage.parents.map(taxonRef) } : {}),
          ...(lineage.children.length ? { childTaxon: lineage.children.map(taxonRef) } : {}),
          ...(properties.length ? { additionalProperty: properties } : {}),
        },
        {
          '@type': 'WebPage',
          '@id': pageUrl,
          url: pageUrl,
          name: `${cultivar.name} · Tea plant reference`,
          inLanguage: 'en',
          about: { '@id': `${pageUrl}#taxon` },
          isPartOf: { '@type': 'CollectionPage', name: 'The Tea Plants', url: `${origin}/wisdom/cultivars` },
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'The Tea Plants', item: `${origin}/wisdom/cultivars` },
            { '@type': 'ListItem', position: 2, name: cultivar.name, item: pageUrl },
          ],
        },
      ],
    };
  }, [cultivar, lineage, place, prose, lead]);

  if (!cultivar) {
    return (
      <HoldingNotFound
        section="cultivars"
        heading="Not a plant we hold"
        backTo="/wisdom/cultivars"
        backLabel="All tea plants"
        subject="A plant that is missing"
      />
    );
  }

  return (
    <WisdomPublicStateGate identity={{ nodeType: 'cultivar', nodeId: cultivar.id }}>
    <article className={PAGE}>
      <Helmet>
        <title>{`${cultivar.name} · The Tea Plants · Teajia`}</title>
        <meta
          name="description"
          content={(
            lead ||
            `${cultivar.name}, a tea cultivar from ${cultivar.originRegion || cultivar.originCountry || 'the record'}. Lineage, growing region and sensory footprint.`
          ).slice(0, 160)}
        />
        <meta property="og:title" content={`${cultivar.name} · Teajia`} />
        <meta property="og:type" content="article" />
        {structuredData && <script type="application/ld+json">{JSON.stringify(structuredData)}</script>}
      </Helmet>

      <WisdomSubNav active="cultivars" />

      <div className="mt-7">
        <PageHead
          kind="Tea plant"
          title={cultivar.name}
          chineseName={cultivar.chineseName}
          aka={cultivar.altNames.length > 0 ? `Also written ${cultivar.altNames.join(', ')}` : undefined}
          rungFor={cultivar.id}
          at={cultivar.id}
          line={line}
          story={opening}
        />
        {!sourced && (
          <p className={`${CELL_CLASS} text-tea-text-dim figures-tab ${AXIS_INDENT} mt-4`}>
            {[cultivar.originCountry, cultivar.developedYear ? `recorded ${cultivar.developedYear}` : null]
              .filter(Boolean)
              .join(' · ')}
          </p>
        )}
      </div>

      {/* The rail is the largest block on a plant's page, so leaving it on the
          page tone left the top half of the entry reading as one flat field
          however many bands sat under it. */}
      {/* A plant with no recorded parentage and no descendants has no rail to draw. */}
      {lineage && (lineage.kind !== 'none' || lineage.children.length > 0) && (
        <div className={`${SPACE.section} ${GROUND} py-6`}>
          <LineageTree cultivar={cultivar} />
        </div>
      )}

      {sourced ? (
        <>
          {/* The plate says where a plant grows; one whose home has no page of its own says it here. */}
          {!web.N.get(cultivar.id)?.parent && cultivar.originRegion && (
            <div className="mt-8"><Fact label="Place">{[cultivar.originRegion, cultivar.originCountry].filter(Boolean).join(', ')}</Fact></div>
          )}
          <ReferenceFacts facts={rest} factDetail={factDetail} />
        </>
      ) : (
        <RecordProse cultivar={cultivar} place={place} story={story} loading={loading} />
      )}

      {/* The teas made from this plant, read the way the tea's own page reads its plant. */}
      <ReferenceTeas products={teas} />

      <EntryResearchSection
        entryKind="cultivar"
        entryId={cultivar.id}
        entry={story ? { ...cultivar, story } : cultivar}
        verificationReady={!loading}
      />

      <WisdomRelatedMaterial identity={{ nodeType: 'cultivar', nodeId: cultivar.id }} />
      <EntryAuthorship id={cultivar.id} />

      <Invitation subject={`Cultivar: ${cultivar.name}`} />
    </article>
    <WisdomNext id={cultivar.id} />
    </WisdomPublicStateGate>
  );
};

export default CultivarPage;
