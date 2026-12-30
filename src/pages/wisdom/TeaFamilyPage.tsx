import React from 'react';
import { Helmet } from 'react-helmet-async';
import { useParams } from 'react-router-dom';
import { WisdomNext } from './WisdomNext';
import { useTeaReferenceCatalogue } from '../../wisdom/reference/client';
import {
  AXIS_INDENT,
  FACT,
  HoldingNotFound,
  HoldingRow,
  IndexList,
  MEASURE,
  PREVIEW_PAGE,
  PageHead,
  ProseSkeleton,
  SPACE,
  SectionHead,
  WisdomSubNav,
} from './wisdomShared';
import ReferenceFactSections, { useOpening } from './ReferenceFactSections';
import WisdomCitedIn from './WisdomCitedIn';

const NO_FACTS: never[] = [];

const TeaFamilyPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { catalogue, products, isLoading, isError } = useTeaReferenceCatalogue();
  const family = catalogue?.families.find(entry => entry.id === id);
  const { line, story, rest } = useOpening(family?.id, family?.facts ?? NO_FACTS);
  const types = family ? catalogue?.types.filter(type => type.familyId === family.id) ?? [] : [];

  if (catalogue && !family) {
    return (
      <HoldingNotFound
        section="types"
        heading="Tea family not found"
        backTo="/wisdom/types"
        backLabel="All tea types"
        subject="A tea family that is missing"
      />
    );
  }

  return (
    <>
    <article className={PREVIEW_PAGE}>
      <Helmet><title>{family ? `${family.name} · Tea Types · Teajia` : 'Tea family · Teajia'}</title></Helmet>
      <WisdomSubNav active="types" />
      <div className="mt-7">
        <PageHead kind="Tea family" title={family?.name ?? 'Tea family'} at={family?.id} line={line} story={story} />
      </div>
      {isLoading && !catalogue && <div className={`${SPACE.section} ${AXIS_INDENT}`}><ProseSkeleton /></div>}
      {isError && !catalogue && (
        <p role="status" className={`${FACT} ${MEASURE} ${AXIS_INDENT} ${SPACE.section}`}>
          This cited page could not be loaded. The rest of the Wisdom Base remains available.
        </p>
      )}
      {family && (
        <>
          <ReferenceFactSections
            facts={rest}
            sources={catalogue?.sources ?? []}
            products={products.filter(product => family.productIds.includes(product.id))}
            reportIdentity={`Tea family: ${family.name}`}
            referencePage={catalogue?.pages.find(page => page.kind === 'tea_family' && page.id === family.id)}
          >
            {types.length > 0 && <section className={SPACE.section}>
              <SectionHead label="Types in this family" count={types.length || undefined} />
              <IndexList>
                {types.map(type => (
                  <HoldingRow
                    key={type.id}
                    to={`/wisdom/type/${type.id}`}
                    name={type.name}
                    cells={[type.productIds.length ? `${type.productIds.length} ${type.productIds.length === 1 ? 'tea' : 'teas'}` : undefined]}
                  />
                ))}
              </IndexList>
            </section>}
            <WisdomCitedIn pageId={family.id} />
          </ReferenceFactSections>
        </>
      )}
    </article>
    {family && <WisdomNext id={family.id} />}
    </>
  );
};

export default TeaFamilyPage;
