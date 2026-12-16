/**
 * /wisdom/kind/:kind. Every Wisdom section of one chip kind, across all pages
 * (Adrian, 2026-12-15 14:27: "We should be able to search different ones of
 * these out"). The five kinds and their marks are depths.ts CHIP_KINDS; the
 * same sections sit closed under the paragraphs of a tea page.
 *
 * Choosing a kind is a step (its own address); typing in the field refines.
 */
import React, { useMemo } from 'react';
import { Helmet } from 'react-helmet-async';
import { useParams, useSearchParams } from 'react-router-dom';
import { GENERATED_CLAIMS } from '../../wisdom/reference/generatedClaims';
import { GENERATED_TEA_REFERENCE_PAGES } from '../../wisdom/reference/generatedPages';
import { sectionHref } from '../../wisdom/reference/composedEntry';
import { CHIP_KINDS, chipKindOf, type ChipKind } from '../../wisdom/reference/depths';
import { ChipKindRow } from './ChipKindRow';
import { HoldingRow, IndexList, NoMatch, PAGE, PageHead, SPACE, WisdomSubNav, WisdomToolbar } from './wisdomShared';
// Fills the Wisdom data before this screen draws (wisdomData.ts).
import '../../wisdom/reference/wisdomDataEager';

const PAGE_LABEL = new Map<string, string>(GENERATED_TEA_REFERENCE_PAGES.map(page => [page.id, page.label]));

/** Prose without its link marks and citations, cut to about two sentences. */
export function chipPreview(text: string): string {
  const plain = text.replace(/\[cite:[^\]]+\]/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\s+/g, ' ').trim();
  // A sentence ends at a stop followed by a capital, so 3.43% or 2-AP never cut one.
  const cut = plain.split(/(?<=[.!?])\s+(?=[A-Z“"])/).slice(0, 2).join(' ').trim();
  return cut.length > 280 ? `${cut.slice(0, 277).replace(/\s+\S*$/, '')}…` : cut;
}

export interface ChipRow { claimId: string; label: string; page: string; preview: string; to: string }

/** Every live section of a kind, page by page in alphabetical order. */
export function chipsOfKind(kind: ChipKind, claims = GENERATED_CLAIMS): ChipRow[] {
  return claims
    .filter(claim => claim.reviewState !== 'withdrawn' && claim.text.trim() && chipKindOf(claim.sectionKey) === kind)
    .map(claim => ({
      claimId: claim.claimId,
      label: claim.label,
      page: PAGE_LABEL.get(claim.pageId) ?? claim.pageId,
      preview: chipPreview(claim.text),
      to: sectionHref(claim),
    }))
    .sort((a, b) => a.page.localeCompare(b.page) || a.label.localeCompare(b.label));
}

const ChipKindPage: React.FC = () => {
  const { kind: raw = 'why' } = useParams();
  const kind: ChipKind = raw in CHIP_KINDS ? (raw as ChipKind) : 'why';
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const all = useMemo(() => chipsOfKind(kind), [kind]);
  const needle = query.trim().toLowerCase();
  const rows = needle ? all.filter(row => `${row.label} ${row.page} ${row.preview}`.toLowerCase().includes(needle)) : all;
  const name = CHIP_KINDS[kind].name;

  return (
    <article className={PAGE}>
      <Helmet>
        <title>{`${name} · The Tea Wisdom Base · Teajia`}</title>
        <meta name="description" content={`${name} in the Tea Wisdom Base: every section of this kind, across every tea, place and style.`} />
      </Helmet>
      <WisdomSubNav active="overview" />
      <div className="mt-7">
        <PageHead kind="Read by kind" title={`${CHIP_KINDS[kind].mark} ${name}`} />
      </div>
      <div className={SPACE.section}>
        <WisdomToolbar
          query={query}
          // history: refine
          onQueryChange={value => setParams(value ? { q: value } : {}, { replace: true })}
          placeholder={`Search ${name.toLowerCase()}`}
          searchLabel={`Search ${name.toLowerCase()} by heading, page or words`}
          visible={rows.length}
          total={all.length}
          noun="sections"
        >
          <ChipKindRow active={kind} />
        </WisdomToolbar>
        {rows.length === 0 ? <NoMatch noun="section" query={query} /> : (
          <IndexList>
            {rows.map(row => <HoldingRow key={row.claimId} to={row.to} name={row.label} cells={[row.page]} note={row.preview} />)}
          </IndexList>
        )}
      </div>
    </article>
  );
};

export default ChipKindPage;
