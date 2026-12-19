// src/pages/ImmersiveArticlePage.tsx
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import type { ArticleBlock, DbArticle } from '../types';
import { ReadingProgress } from '../components/immersive/ReadingProgress';
import { PullQuote, renderBlock } from '../components/immersive/sections';
import { SharePanel } from '../components/article/SharePanel';
import { articleTeaDestination, useArticleTeaReferences } from '../components/article/useArticleTeaReferences';
import { ProductReferenceList } from '../components/reader/ProductReferences';
import { KeepArticle } from '../components/article/KeepArticle';
import { favouritesOpen } from '../lib/favouritesOpen';
import { GlossaryScope, TermStyle, storyTermLinker } from '../components/reader/GlossaryTerms';
import { ArticleWisdomLinks } from './wisdom/ArticleWisdomLinks';
import { focusArticleQuote, useArticleQuoteLink } from './read/articleQuoteLink';
import { usePublicationChecking } from './read/PublicationCheck';
import { useArticleReturnLink } from './read/articleReturnLink';
import Footer, { FooterOpening } from '../components/shared/Footer';
import { READ_SHELVES } from '../components/navSections';
import '../styles/reader-animations.css';

export default function ImmersiveArticlePage({ article, verifiedAt }: { article: DbArticle; verifiedAt: number }) {
  const navigate = useNavigate();
  const returnLink = useArticleReturnLink();
  const [shareOpen, setShareOpen] = useState(false);
  const shareTrigger = useRef<HTMLButtonElement>(null);

  // The immersive reader is full-bleed and escapes the app's bottom tab bar
  // (see isImmersiveRead in App.tsx), so it carries its own minimal escape:
  // a fixed back control, top-left per the panel Close convention. Browser
  // history first (preserves where the reader came from), magazine as fallback.
  const goBack = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate('/read');
  };
  const { references: teaReferences, checkingCount } = useArticleTeaReferences(article, { omitInlineTeas: true, verifiedAt });
  const teaSection = useRef<HTMLDivElement>(null);
  const lastTeaHeight = useRef(0);
  const hasTeas = teaReferences.length > 0;

  useLayoutEffect(() => {
    const section = teaSection.current;
    if (!section || !hasTeas) return;
    const measure = () => { lastTeaHeight.current = section.getBoundingClientRect().height; };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(section);
    return () => observer.disconnect();
  }, [hasTeas]);
  const savedBlocks = article.blocks ?? [];
  const cover: ArticleBlock = {
    type: 'cover',
    title: article.title,
    subtitle: article.subtitle ?? undefined,
    image: article.cover_image_url ?? undefined,
  };
  const blocks = savedBlocks.some(block => block.type === 'cover') ? savedBlocks : [cover, ...savedBlocks];
  const quoteLink = useArticleQuoteLink();
  const publicationChecking = usePublicationChecking();
  const quoteText = article.pull_quote?.trim();
  const quoteId = quoteText && article.pull_quote_subject ? `quote-${article.pull_quote_subject}` : undefined;
  const quoteIndex = quoteId ? blocks.findIndex(block => block.type === 'quote' && block.text.trim() === quoteText) : -1;
  const linkedQuote = quoteId === quoteLink.id && quoteText;

  useEffect(() => {
    if (publicationChecking || !quoteLink.pending || !linkedQuote) return;
    const target = returnLink.root.current?.querySelector<HTMLElement>('#' + CSS.escape(quoteLink.id));
    if (target) return focusArticleQuote(target, quoteLink.markReached, true);
  }, [linkedQuote, publicationChecking, quoteLink, returnLink.root]);

  // Fresh per render and walked in block order: a tea term links where it
  // first appears in the story and nowhere after.
  const terms = storyTermLinker();

  return (
    <div ref={returnLink.root} onClickCapture={returnLink.remember} className="bg-tea-bg text-tea-text min-h-[100dvh]" data-testid="immersive-article">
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
          {blocks.map((block, i) => <Fragment key={i}>
            {renderBlock(block, i, {
            terms,
            rememberPhotoSizes: true,
            getInternalTeaPath: href => articleTeaDestination(href)?.path,
            onShare: event => {
              shareTrigger.current = event.currentTarget;
              setShareOpen(true);
            },
            quoteAnchor: i === quoteIndex && quoteId && quoteText ? { text: quoteText, id: quoteId } : null,
            })}
            {i === 0 && article.author_name && <p className="mx-auto max-w-2xl break-words px-6 pt-6 text-ui-14 text-tea-text-sec">
              {article.author_id ? <Link className="underline underline-offset-4" to={`/people/${encodeURIComponent(article.author_id)}`}>By {article.author_name}</Link> : <>By {article.author_name}</>}
            </p>}
            {i === 0 && quoteIndex === -1 && linkedQuote && <PullQuote id={quoteId} text={linkedQuote} />}
          </Fragment>)}
          <div ref={teaSection} className="flow-root" style={checkingCount ? { minHeight: lastTeaHeight.current } : undefined}>
            <ProductReferenceList label="Teas in this piece" references={teaReferences} clientNavigation />
          </div>
        </article>
      </GlossaryScope>
      <ArticleWisdomLinks uses={article.wisdom_claim_uses} />
      {/* The way on. The app's own footer is not drawn on /article (routes.ts files it under Home),
          so the piece ends on the footer itself, opened by Read's three shelves as a tea's page is
          opened by its threads. Plain links, no picked pieces. */}
      <FooterOpening label="Read" links={READ_SHELVES.map(shelf => ({ label: shelf.label, to: shelf.path }))} />
      <Footer />
      {shareOpen && <SharePanel page={null} article={article} onClose={() => setShareOpen(false)} returnFocusTo={shareTrigger.current} />}
    </div>
  );
}
