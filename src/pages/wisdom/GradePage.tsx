/**
 * /wisdom/grade/:id. One name word: a leaf grade, a kind of tea or a mark (Tea Wisdom pilot, plan Phase 3).
 *
 * Built from claims, not from a hand-written entry: every statement is one
 * claim shown with its scope and, where it has them, its Chinese terms
 * (original, pinyin, gloss) beside the English. The pattern is the region
 * page's: facts first, then where the grade connects, then the teas.
 *
 * Until a leaf_grade page is public, the page renders only in DEV or the
 * tea-reference-preview build, from the draft module or the pilot fixtures
 * (wisdomPilotData.ts). A production visitor gets the not-found page.
 *
 * Links out come from data, for any grade: the parent tea type when it is
 * public, the articles that cite the grade, and the other Wisdom pages those
 * articles cite (WisdomCitedIn). A signed-out reader gets published articles
 * and public pages only.
 */
import React, { useEffect, useMemo } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useLocation, useParams } from 'react-router-dom';
import { WisdomNext } from './WisdomNext';
import {
  AXIS_INDENT,
  FOOTNOTE,
  HoldingNotFound,
  InBrief,
  MEASURE,
  PREVIEW_PAGE,
  PageHead,
  ProseSkeleton,
  QUIET_LINK,
  SPACE,
  WisdomSubNav,
} from './wisdomShared';
import ReferenceFactSections, { useOpening } from './ReferenceFactSections';
import { usePageStatements } from './pageStatements';
import { wisdomDestinations } from './articleClaimUses';
import { useWisdomPilotData } from './wisdomPilotData';
import { useTeaReferenceCatalogue } from '../../wisdom/reference/client';
import { normalizeTeaType } from '../../wisdom/vocabulary';
import { nameWordKind } from '../../wisdom/reference/nameWordKind';
import { isPlantPage, plantPageId } from '../../lib/plantFacts';

/** A tea_type page id and the recorded type its teas carry. */
const TYPE_OF_PAGE: Record<string, string> = { shou: 'Shou', sheng: 'Sheng' };

import StrainNames from './StrainNames';
import WisdomCitedIn from './WisdomCitedIn';

type ClaimPageKind = 'leaf_grade' | 'tea_type';
const KIND_COPY: Record<ClaimPageKind, { label: string; plural: string; nav: 'marks' | 'types'; back: string; backLabel: string }> = {
  leaf_grade: { label: 'Mark', plural: 'Marks', nav: 'marks', back: '/wisdom/marks', backLabel: 'All marks' },
  tea_type: { label: 'Tea type', plural: 'Tea types', nav: 'types', back: '/wisdom/types', backLabel: 'All tea types' },
};

/**
 * A Wisdom page built from its claims. Leaf grades always render here; a tea
 * type renders here only in preview, while its Markdown page is still a draft
 * and the public type page has nothing to show.
 */
export const ClaimPage: React.FC<{ kind?: ClaimPageKind }> = ({ kind = 'leaf_grade' }) => {
  const copy = KIND_COPY[kind];
  const { id = '' } = useParams<{ id: string }>();
  const kindWord = kind === 'leaf_grade' ? nameWordKind(id) : copy.label;
  const location = useLocation();
  const data = useWisdomPilotData();
  const plantPage = kind === 'leaf_grade' && isPlantPage(id);
  const { products: publicProducts } = useTeaReferenceCatalogue(kind === 'tea_type' || plantPage);
  // A type page lists the shop's teas of that type, and a plant kind's page (mother tree, gushu)
  // the teas picked from that plant, so a reader can go from the Wisdom page back to a tea.
  const teas = useMemo(
    () => (kind === 'tea_type' && TYPE_OF_PAGE[id]
      ? publicProducts.filter(product => normalizeTeaType(product.type) === TYPE_OF_PAGE[id])
      : plantPage ? publicProducts.filter(product => plantPageId(product.plantKind) === id) : []),
    [kind, id, plantPage, publicProducts],
  );

  const page = data?.pages.find(candidate => candidate.id === id && candidate.kind === kind);
  const { statements, factDetail } = usePageStatements(page, data);
  const { line, story, brief, rest } = useOpening(page?.id, statements, factDetail);

  const parentType = useMemo(() => {
    if (!page?.parentId || !data) return undefined;
    // Public pages only: a signed-out reader is never sent to a draft.
    return wisdomDestinations([`${page.parentId}:page`], data.pages, false)[0];
  }, [data, page]);

  // A link from a tea's entry lands on the section it named.
  useEffect(() => {
    const target = decodeURIComponent(location.hash.replace(/^#/, ''));
    if (target && statements.length) document.getElementById(target)?.scrollIntoView({ block: 'start' });
  }, [location.hash, statements.length]);

  if (data && !page) {
    return (
      <HoldingNotFound
        section={copy.nav}
        heading={`${copy.label} not found`}
        backTo={copy.back}
        backLabel={copy.backLabel}
        subject={`A ${copy.label.toLowerCase()} that is missing`}
      />
    );
  }

  return (
    <>
    <article className={PREVIEW_PAGE} data-wisdom-grade-page="true">
      <Helmet>
        <title>{page ? `${page.label} · ${copy.plural} · Teajia` : `${copy.label} · Teajia`}</title>
        {page?.visibility === 'draft' && <meta name="robots" content="noindex" />}
      </Helmet>
      <WisdomSubNav active={copy.nav} />
      <div className="mt-7">
        <PageHead kind={kindWord} title={page?.label ?? copy.label} chineseName={page?.nativeName} at={page?.id} line={line} story={story} />
        {page?.visibility === 'draft' && (
          <p className={`${FOOTNOTE} mt-3 ${MEASURE}`} data-wisdom-draft-notice>
            Draft. Shown in preview only{data?.usesFixtures ? ', from pilot fixtures' : ''}.
          </p>
        )}
      </div>

      {!data && <div className={`${SPACE.section} ${AXIS_INDENT}`}><ProseSkeleton /></div>}

      {page && data && (
        <>
          <InBrief rows={[
            ['Tea type', parentType && <Link to={parentType.href} className={`${QUIET_LINK} tap-target`}>{parentType.label}</Link>],
            ...brief,
          ]} />

          {kind === 'tea_type' && <StrainNames typeId={page.id} />}

          <ReferenceFactSections
            facts={rest}
            sources={data.sources}
            products={teas}
            reportIdentity={`${kindWord}: ${page.label}`}
            factDetail={factDetail}
          >
            <WisdomCitedIn pageId={page.id} always />
          </ReferenceFactSections>

        </>
      )}
    </article>
    {page && <WisdomNext id={page.id} />}
    </>
  );
};

const GradePage: React.FC = () => <ClaimPage kind="leaf_grade" />;

export default GradePage;
