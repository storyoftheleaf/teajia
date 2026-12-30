/**
 * /wisdom/producer/:id. One factory, house or brand, in public.
 *
 * Shows what the record states about who made the tea and where, and the
 * marks it is known for. A mark we also hold links to its own page; one named
 * only in this producer's own record is shown as text.
 */
import React, { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { WisdomNext } from './WisdomNext';
import { Helmet } from 'react-helmet-async';
import { findProducerById, marksOf, markNamesOf, type Producer } from '../../wisdom';
import {
  AXIS_INDENT,
  EntryAuthorship,
  InBrief,
  FACT_CLASS,
  GROUND,
  HoldingNotFound,
  Invitation,
  MEASURE,
  PAGE,
  PageHead,
  QUIET_LINK,
  SectionHead,
  SPACE,
  WisdomSubNav,
} from './wisdomShared';
import { ReferenceFacts, useOpening } from './ReferenceFactSections';
import { usePageStatements } from './pageStatements';
import { publicWisdomData } from './wisdomPilotData';
import { EntryResearchSection } from './EntryResearchSection';
import { WisdomPublicStateGate, WisdomRelatedMaterial } from './WisdomRelatedMaterial';

const KIND_LABEL: Record<Producer['kind'], string> = {
  factory: 'Factory',
  house: 'House (pre-1950 family firm)',
  brand: 'Brand',
  cooperative: 'Cooperative',
  unknown: 'Not recorded',
};

const ProducerPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const producer = findProducerById(id);

  const heldMarks = useMemo(() => (producer ? marksOf(producer) : []), [producer]);
  const heldByName = useMemo(() => new Map(heldMarks.map(mark => [mark.name, mark])), [heldMarks]);
  const markNames = useMemo(() => (producer ? markNamesOf(producer) : []), [producer]);

  // A factory researched as a written page reads in full, in the page's own section order.
  const data = publicWisdomData();
  const sourced = data.pages.find(page => page.kind === 'producer' && page.id === producer?.id);
  const { statements, factDetail } = usePageStatements(sourced, data);
  const { line, story, rest } = useOpening(sourced?.id, statements, factDetail);

  const structuredData = useMemo(() => {
    if (!producer) return null;
    const origin = typeof window === 'undefined' ? '' : window.location.origin;
    const pageUrl = `${origin}/wisdom/producer/${producer.id}`;
    return {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Organization',
          '@id': `${pageUrl}#org`,
          name: producer.name,
          alternateName: [producer.chineseName, ...producer.altNames].filter(Boolean),
          ...(producer.description ? { description: producer.description } : {}),
          ...(producer.country ? { areaServed: producer.country } : {}),
        },
        {
          '@type': 'WebPage',
          '@id': pageUrl,
          url: pageUrl,
          name: `${producer.name} · Tea producer reference`,
          inLanguage: 'en',
          about: { '@id': `${pageUrl}#org` },
          isPartOf: { '@type': 'CollectionPage', name: 'Producers', url: `${origin}/wisdom/producers` },
        },
      ],
    };
  }, [producer]);

  if (!producer) {
    return (
      <HoldingNotFound
        section="producers"
        heading="Not a producer we hold"
        backTo="/wisdom/producers"
        backLabel="All producers"
        subject="A producer that is missing"
      />
    );
  }

  return (
    <WisdomPublicStateGate identity={{ nodeType: 'producer', nodeId: producer.id }}>
    <article className={PAGE}>
      <Helmet>
        <title>{`${producer.name} · Producers · Teajia`}</title>
        <meta
          name="description"
          content={(producer.description || `${producer.name}, a tea producer read out of the wisdom base.`).slice(0, 160)}
        />
        {structuredData && <script type="application/ld+json">{JSON.stringify(structuredData)}</script>}
      </Helmet>

      <WisdomSubNav active="producers" />

      <div className="mt-7">
        <PageHead
          kind="Producer"
          title={producer.name}
          chineseName={producer.chineseName}
          aka={producer.altNames.length > 0 ? `Also written ${producer.altNames.join(', ')}` : undefined}
          rungFor={producer.id}
          line={line}
          story={story}
        />
      </div>

      <InBrief rows={[
        ['Kind', KIND_LABEL[producer.kind]],
        ['Operates in', [producer.region, producer.country].filter(Boolean).join(', ')],
        ['Founded', producer.founded],
      ]} />

      {sourced && <ReferenceFacts facts={rest} factDetail={factDetail} />}

      {!sourced && producer.description && (
        <section className={`${SPACE.section} ${GROUND} py-6`}>
          <SectionHead label="Record" />
          <p className={`${FACT_CLASS} text-tea-text ${MEASURE} ${AXIS_INDENT}`}>{producer.description}</p>
        </section>
      )}

      {markNames.length > 0 && (
        <section className={`${SPACE.section} ${GROUND} py-6`}>
          <SectionHead label="Known for" count={markNames.length} />
          <ul className={`list-none m-0 p-0 ${AXIS_INDENT}`}>
            {markNames.map(name => {
              const held = heldByName.get(name);
              return (
                <li key={name} className="py-1.5 min-h-tap flex items-center">
                  {held ? (
                    <Link to={`/wisdom/mark/${held.id}`} className={`${FACT_CLASS} ${QUIET_LINK}`}>
                      {name}
                    </Link>
                  ) : (
                    <span className={`${FACT_CLASS} text-tea-text`}>{name}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <EntryResearchSection entryKind="producer" entryId={producer.id} entry={producer} />

      <WisdomRelatedMaterial identity={{ nodeType: 'producer', nodeId: producer.id }} />
      <EntryAuthorship id={producer.id} />

      <Invitation subject={`Producer: ${producer.name}`} />
    </article>
    <WisdomNext id={producer.id} />
    </WisdomPublicStateGate>
  );
};

export default ProducerPage;
