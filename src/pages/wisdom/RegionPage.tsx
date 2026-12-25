/**
 * /wisdom/region/:id. One growing place, in public.
 *
 * The facts are short, so the page earns its keep on the reverse link: the
 * plants whose recorded origin walks back to here. That is read out of the base
 * with `plantsGrownIn`, never stored, so a plant added tomorrow appears here
 * without anyone editing a list.
 */
import React, { useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import {
  REGIONS,
  findRegion,
  regionElevationPresentation,
  regionsWithin,
} from '../../wisdom';
import {
  AXIS_INDENT,
  EntryAuthorship,
  Fact,
  FACT_CLASS,
  GROUND,
  HoldingRow,
  IndexList,
  Invitation,
  MEASURE,
  PAGE,
  PREVIEW_PAGE,
  PageHead,
  Passage,
  plantsGrownIn,
  QUIET_LINK,
  SectionHead,
  SPACE,
  WisdomSubNav,
  WisdomFallback,
} from './wisdomShared';
import { EntryResearchSection } from './EntryResearchSection';
import { WisdomPublicStateGate, WisdomRelatedMaterial } from './WisdomRelatedMaterial';
import { mapSearchLink } from './mapLinks';
import { ReferenceFacts } from './ReferenceFactSections';
import { usePageStatements } from './pageStatements';
import { publicWisdomData } from './wisdomPilotData';
import { GENERATED_TEA_REFERENCE_REGISTRY } from '../../wisdom/reference/generatedPages';
import { TEA_REFERENCE_PREVIEW_ENABLED } from '../../wisdom/reference/previewMode';
// Fills the Wisdom data before this screen draws (wisdomData.ts).
import '../../wisdom/reference/wisdomDataEager';

const ReferenceOriginPage = React.lazy(() => import('./PreviewOriginPage'));
const REGION_PAGE = import.meta.env.MODE === 'tea-reference-preview' ? PREVIEW_PAGE : PAGE;
const GENERATED_ORIGIN_IDS = new Set<string>(
  GENERATED_TEA_REFERENCE_REGISTRY.pages
    .filter(page => page.kind !== 'tea_family' && page.kind !== 'tea_type')
    .map(page => page.id),
);

const RegionPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  // The id first, exactly. `findRegion` normalises away the hyphens, which
  // happens to work today because every id is a slug of its own name, and
  // would quietly resolve to a neighbour the day one is not.
  const region = useMemo(() => REGIONS.find(entry => entry.id === id) ?? findRegion(id), [id]);

  const plants = useMemo(() => (region ? plantsGrownIn(region) : []), [region]);
  const placesWithin = useMemo(() => regionsWithin(region), [region]);
  const plantsWithin = useMemo(() => {
    const seen = new Set<string>();
    return placesWithin.flatMap(place => plantsGrownIn(place).map(plant => ({ plant, place })))
      .filter(({ plant }) => {
        if (seen.has(plant.id)) return false;
        seen.add(plant.id);
        return true;
      });
  }, [placesWithin]);

  // The researched statements stand on their own: a place reads in full whether or not the shop has a tea from it.
  const data = publicWisdomData();
  const sourced = data.pages.find(page => page.id === region?.id && GENERATED_ORIGIN_IDS.has(page.id));
  const { statements, factDetail } = usePageStatements(sourced, data);

  const structuredData = useMemo(() => {
    if (!region) return null;
    const origin = typeof window === 'undefined' ? '' : window.location.origin;
    const pageUrl = `${origin}/wisdom/region/${region.id}`;
    return {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Place',
          '@id': `${pageUrl}#place`,
          name: region.name,
          ...(region.climate ? { description: region.climate } : {}),
          address: {
            '@type': 'PostalAddress',
            addressCountry: region.country,
            ...(region.province ? { addressRegion: region.province } : {}),
          },
          ...(regionElevationPresentation(region)
            ? {
                additionalProperty: [{
                  '@type': 'PropertyValue',
                  name: regionElevationPresentation(region)!.label,
                  value: regionElevationPresentation(region)!.value,
                }],
              }
            : {}),
        },
        {
          '@type': 'WebPage',
          '@id': pageUrl,
          url: pageUrl,
          name: `${region.name} · Tea growing region reference`,
          inLanguage: 'en',
          about: { '@id': `${pageUrl}#place` },
          isPartOf: { '@type': 'CollectionPage', name: 'Growing Regions', url: `${origin}/wisdom/regions` },
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Growing Regions', item: `${origin}/wisdom/regions` },
            { '@type': 'ListItem', position: 2, name: region.name, item: pageUrl },
          ],
        },
      ],
    };
  }, [region]);

  if (!region) {
    return (
      <React.Suspense fallback={<WisdomFallback />}>
        <ReferenceOriginPage id={id ?? ''} />
      </React.Suspense>
    );
  }

  const map = mapSearchLink([region.name, region.province], region.country);
  const elevation = regionElevationPresentation(region);
  const directOrNestedPlants = plants.length > 0
    ? plants.map(plant => ({ plant, place: null }))
    : plantsWithin;

  const legacyPage = (
    <article className={REGION_PAGE} data-wisdom-region-page="true">
      <Helmet>
        <title>{`${region.name} · Growing Regions · Teajia`}</title>
        <meta
          name="description"
          content={(
            region.climate || `${region.name}, a tea growing place in ${region.country}.`
          ).slice(0, 160)}
        />
        <meta property="og:title" content={`${region.name} · Teajia`} />
        {structuredData && <script type="application/ld+json">{JSON.stringify(structuredData)}</script>}
      </Helmet>

      <WisdomSubNav active="regions" />

      {/* No dateline under the title. It printed the province and the country,
          which are the first two rows of the panel below it: the same two facts
          twice, eight pixels apart. */}
      <div className="mt-7">
        <PageHead
          kind="Growing place"
          title={region.name}
          rungFor={region.id}
          at={region.id}
        />
      </div>

      <div className="mt-8">
        <Fact label="Country">{region.country}</Fact>
        <Fact label="Province">{region.province}</Fact>
        {elevation && (
          <Fact label={elevation.label}>
            <span>{elevation.value.charAt(0).toUpperCase() + elevation.value.slice(1)}</span>
          </Fact>
        )}
        {elevation?.note && (
          <p className={`${FACT_CLASS} text-tea-text-dim ${MEASURE} ${AXIS_INDENT} mt-1.5`}>
            {elevation.note}
          </p>
        )}
        {elevation?.source && (
          <p className={`${FACT_CLASS} text-tea-text-dim ${MEASURE} ${AXIS_INDENT} mt-1.5`}>
            Source:{' '}
            <a
              href={elevation.source.url}
              target="_blank"
              rel="noreferrer"
              className={`${QUIET_LINK} tap-target`}
            >
              {elevation.source.label}
            </a>
          </p>
        )}
        <p className={`${FACT_CLASS} ${AXIS_INDENT} mt-1.5`}>
          <a href={map.url} target="_blank" rel="noreferrer" className={`${QUIET_LINK} tap-target`}>
            {map.label}
          </a>
        </p>

        {/* Climate is the one field here that is research prose, not a fact:
            the longest runs to 239 characters, four lines of body type. Set on
            a value line it broke the baseline the three facts above it agree
            on. It keeps the same hung label and drops clear of it. */}
        {!sourced && <Passage label="Climate" text={region.climate} className="mt-5" />}
      </div>

      {sourced && <ReferenceFacts facts={statements} factDetail={factDetail} />}

      {placesWithin.length > 0 && (
        <section className={SPACE.section}>
          <SectionHead label={`Places within ${region.name}`} count={placesWithin.length} />
          <IndexList>
            {placesWithin.map(place => (
              <HoldingRow
                key={place.id}
                to={`/wisdom/region/${place.id}`}
                name={place.name}
                cells={[regionElevationPresentation(place)?.value]}
              />
            ))}
          </IndexList>
        </section>
      )}

      {directOrNestedPlants.length > 0 && (
        <section className={`${SPACE.section} ${GROUND} py-6`}>
          <SectionHead
            label={plants.length > 0 ? 'Plants from here' : `Plants recorded within ${region.name}`}
            count={directOrNestedPlants.length}
          />
          <IndexList plain>
            {directOrNestedPlants.map(({ plant, place }) => (
              <HoldingRow
                key={plant.id}
                to={`/wisdom/cultivar/${plant.id}`}
                name={plant.name}
                chineseName={plant.chineseName}
                cells={[
                  place ? { text: place.name, to: `/wisdom/region/${place.id}` } : undefined,
                  plant.developedYear ? `recorded ${plant.developedYear}` : undefined,
                ]}
              />
            ))}
          </IndexList>
        </section>
      )}

      <EntryResearchSection entryKind="region" entryId={region.id} entry={region} />

      <WisdomRelatedMaterial identity={{ nodeType: 'region', nodeId: region.id }} />
      <EntryAuthorship id={region.id} />

      <Invitation subject={`Growing place: ${region.name}`} />
    </article>
  );

  // A matching shop tea can switch a region to the generated layout. Both
  // presentations of a registered place share the same publication decision.
  return (
    <WisdomPublicStateGate identity={{ nodeType: 'region', nodeId: region.id }}>
      {!TEA_REFERENCE_PREVIEW_ENABLED && GENERATED_ORIGIN_IDS.has(id ?? '') ? (
        <React.Suspense fallback={<WisdomFallback />}>
          <ReferenceOriginPage id={id ?? ''} fallback={legacyPage} />
        </React.Suspense>
      ) : legacyPage}
    </WisdomPublicStateGate>
  );
};

export default RegionPage;
