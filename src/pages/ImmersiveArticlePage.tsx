// src/pages/ImmersiveArticlePage.tsx
import { Fragment, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Helmet } from 'react-helmet-async';
import { api } from '../lib/api';
import type { DbArticle } from '../types';
import { ReadingProgress } from '../components/immersive/ReadingProgress';
import { renderBlock } from '../components/immersive/sections';
import { SharePanel } from '../components/article/SharePanel';
import { useArticleTeaReferences } from '../components/article/useArticleTeaReferences';
import { ProductReferenceList } from '../components/reader/ProductReferences';
import { KeepArticle } from '../components/article/KeepArticle';
import { favouritesOpen } from '../lib/favouritesOpen';
import { GlossaryScope, TermStyle, storyTermLinker } from '../components/reader/GlossaryTerms';
import { ArticleWisdomLinks } from './wisdom/ArticleWisdomLinks';
import Footer, { FooterOpening } from '../components/shared/Footer';
import { READ_SHELVES } from '../components/navSections';
import '../styles/reader-animations.css';

export default function ImmersiveArticlePage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [shareOpen, setShareOpen] = useState(false);

  // The immersive reader is full-bleed and escapes the app's bottom tab bar
  // (see isImmersiveRead in App.tsx), so it carries its own minimal escape:
  // a fixed back control, top-left per the panel Close convention. Browser
  // history first (preserves where the reader came from), magazine as fallback.
  const goBack = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate('/read');
  };
  const { data: article, isLoading, isError } = useQuery<DbArticle>({
    queryKey: ['article', slug],
    queryFn: () => api.articles.getBySlug(slug as string),
    enabled: !!slug,
  });

  const teaReferences = useArticleTeaReferences(article, true);

  if (isLoading) return <div className="page-bleed min-h-[100dvh] bg-tea-bg" data-testid="immersive-loading" />;
  if (isError || !article) return <div className="page-bleed min-h-[100dvh] bg-tea-bg flex items-center justify-center text-tea-text-dim">Article not found</div>;

  // Fresh per render and walked in block order: a tea term links where it
  // first appears in the story and nowhere after.
  const terms = storyTermLinker();

  return (
    <div className="bg-tea-bg text-tea-text min-h-[100dvh]" data-testid="immersive-article">
      <Helmet><title>{`${article.title} · Teajia`}</title></Helmet>
      <ReadingProgress />
      <button
        type="button"
        onClick={goBack}
        aria-label="Back"
        data-testid="immersive-back"
        className="tap-target fixed top-3 left-3 z-popover flex items-center gap-1.5 rounded-full bg-tea-bg/70 px-3 py-1.5 text-tea-text-sec backdrop-blur-sm transition-colors hover:text-tea-text"
        style={{ top: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
      >
        <span aria-hidden="true" className="text-ui-15 leading-none">&#8592;</span>
        <span className="text-ui-12 tracking-wide">Back</span>
      </button>
      {favouritesOpen() && <div
        className="fixed right-3 z-popover rounded-full bg-tea-bg/70 px-3 backdrop-blur-sm"
        style={{ top: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
      >
        <KeepArticle articleId={article.id} />
      </div>}
      <GlossaryScope>
        <TermStyle />
        <article className="pb-nav-gap">
          {article.blocks.map((block, i) => <Fragment key={i}>
            {renderBlock(block, i, {
            terms,
            onShare: () => setShareOpen(true),
            quoteAnchor: article.pull_quote && article.pull_quote_subject ? { text: article.pull_quote, id: `quote-${article.pull_quote_subject}` } : null,
            })}
            {i === 0 && article.author_name && <p className="mx-auto max-w-2xl px-6 pt-6 text-ui-14 text-tea-text-sec">
              {article.author_id ? <a href={`/people/${encodeURIComponent(article.author_id)}`}>By {article.author_name}</a> : <>By {article.author_name}</>}
            </p>}
          </Fragment>)}
          <ProductReferenceList label="Teas in this piece" references={teaReferences} />
        </article>
      </GlossaryScope>
      <ArticleWisdomLinks uses={article.wisdom_claim_uses} />
      {/* The way on. The app's own footer is not drawn on /article (routes.ts files it under Home),
          so the piece ends on the footer itself, opened by Read's three shelves as a tea's page is
          opened by its threads. Plain links, no picked pieces. */}
      <FooterOpening label="Read" links={READ_SHELVES.map(shelf => ({ label: shelf.label, to: shelf.path }))} />
      <Footer />
      {shareOpen && <SharePanel page={null} article={article} onClose={() => setShareOpen(false)} />}
    </div>
  );
}
