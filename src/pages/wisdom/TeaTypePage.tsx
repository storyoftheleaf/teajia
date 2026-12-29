import React, { useEffect } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useTeaReferenceCatalogue } from '../../wisdom/reference/client';
import {
  AXIS_INDENT,
  FACT,
  Fact,
  HoldingNotFound,
  HoldingRow,
  IndexList,
  MEASURE,
  PREVIEW_PAGE,
  PageHead,
  ProseSkeleton,
  QUIET_LINK,
  SPACE,
  SectionHead,
  WisdomSubNav,
} from './wisdomShared';
import ReferenceFactSections from './ReferenceFactSections';
import StrainNames from './StrainNames';
import WisdomCitedIn from './WisdomCitedIn';
import { previewPlaceLevel } from './previewOriginMetadata';
import { ClaimPage } from './GradePage';
import { publicWisdomData, WISDOM_PILOT_PREVIEW, useWisdomPilotData } from './wisdomPilotData';

const TeaTypePage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { catalogue, products, isLoading, isError } = useTeaReferenceCatalogue();
  const type = catalogue?.types.find(entry => entry.id === id);
  const pilotData = useWisdomPilotData();
  // A link from a tea's entry names a section; land on it once the page has loaded.
  const location = useLocation();
  useEffect(() => {
    const target = decodeURIComponent(location.hash.replace(/^#/, ''));
    if (target && type) document.getElementById(target)?.scrollIntoView({ block: 'start' });
  }, [location.hash, type]);
  const isType = (page: { id: string; kind: string }) => page.id === id && page.kind === 'tea_type';
  const writtenTypePage = publicWisdomData().pages.some(isType)
    || (WISDOM_PILOT_PREVIEW && pilotData?.pages.some(page => isType(page) && page.visibility === 'draft'));
  const family = type ? catalogue?.families.find(entry => entry.id === type.familyId) : undefined;
  const connectedOrigins = type && catalogue
    ? catalogue.origins.filter(origin => origin.productIds.some(productId => type.productIds.includes(productId)))
    : [];
  const displayedOrigins = connectedOrigins.filter(origin => (
    !connectedOrigins.some(candidate => candidate.parentId === origin.id)
  ));

  // A type with a written page reads in full from its claims when the shop has no tea of it (in
  // preview, a draft page too).
  if (catalogue && !type?.productIds.length && writtenTypePage) return <ClaimPage kind="tea_type" />;

  if (catalogue && !type) {
    return (
      <HoldingNotFound
        section="types"
        heading="Tea type not found"
        backTo="/wisdom/types"
        backLabel="All tea types"
        subject="A tea type that is missing"
      />
    );
  }

  return (
    <article className={PREVIEW_PAGE}>
      <Helmet><title>{type ? `${type.name} · Tea Types · Teajia` : 'Tea type · Teajia'}</title></Helmet>
      <WisdomSubNav active="types" />
      <div className="mt-7">
        <PageHead kind="Tea type" title={type?.name ?? 'Tea type'} at={type?.id} />
      </div>
      {isLoading && !catalogue && <div className={`${SPACE.section} ${AXIS_INDENT}`}><ProseSkeleton /></div>}
      {isError && !catalogue && (
        <p role="status" className={`${FACT} ${MEASURE} ${AXIS_INDENT} ${SPACE.section}`}>
          This cited page could not be loaded. The rest of the Wisdom Base remains available.
        </p>
      )}
      {type && (
        <>
          <div className="mt-8">
            <Fact label="Family">
              {family ? <Link to={`/wisdom/family/${family.id}`} className={`${QUIET_LINK} tap-target`}>{family.name}</Link> : null}
            </Fact>
          </div>
          {displayedOrigins.length > 0 && (
            <section className={SPACE.section} aria-labelledby="type-origins-heading">
              <SectionHead
                id="type-origins-heading"
                label="Origins represented by available teas"
                count={displayedOrigins.length}
              />
              <IndexList>
                {displayedOrigins.map(origin => (
                  <HoldingRow
                    key={origin.id}
                    to={`/wisdom/region/${origin.id}`}
                    name={origin.name}
                    cells={[previewPlaceLevel(origin.level).singular]}
                  />
                ))}
              </IndexList>
            </section>
          )}
          <WisdomCitedIn pageId={type.id} />
          <ReferenceFactSections
            facts={type.facts}
            sources={catalogue?.sources ?? []}
            products={products.filter(product => type.productIds.includes(product.id))}
            reportIdentity={`Tea type: ${type.name}`}
            afterFacts={<StrainNames typeId={type.id} />}
            referencePage={catalogue?.pages.find(page => page.kind === 'tea_type' && page.id === type.id)}
          />
        </>
      )}
    </article>
  );
};

export default TeaTypePage;
