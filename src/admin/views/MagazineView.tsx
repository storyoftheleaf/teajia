import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Plus, Loader2, RefreshCw, FileText, ExternalLink } from 'lucide-react';
import { api } from '../../lib/api';
import { useAppStore } from '../store';
import { useToast } from '../components/Toast';
import { ArticleEditorModal } from '../components/ArticleEditorModal';
import { HostArticleOfferReview } from '../components/HostArticleOfferReview';
import { Button } from '../../components/shared/Button';
import { hostArticlesOpen } from '../../lib/hostArticles';
import { STATUS_PILL_STYLES } from '../constants';
import type { DbArticle, ReviewedDbArticle } from '../../types';
import { useStepParam } from '../../hooks/useStepParam';
import { usePrivateQueryScope } from '../hooks/usePrivateQueryScope';

type TabFilter = 'all' | 'draft' | 'published';

// Adrian's story workshop: the page on his studio Mac where interviews are dropped in and every
// decision on a story is a button (~/builds/mag-preview.mjs). It is reachable only from his own
// devices over Tailscale, so the link shows only to the platform owner; for anyone else it would
// be a dead address.
export const STORY_WORKSHOP_URL = 'http://100.90.156.97:8766/';
export const canSeeStoryWorkshop = (platformRole: string | null | undefined) => platformRole === 'platform_owner';

export const StoryWorkshopLink: React.FC = () => (
  <a
    href={STORY_WORKSHOP_URL}
    target="_blank"
    rel="noreferrer"
    title="Your story workshop on the studio Mac (needs Tailscale on this device)"
    className="tap-target inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-tea-border text-tea-text-sec hover:text-tea-text text-xs font-semibold transition-colors shrink-0"
  >
    <ExternalLink size={13} />
    Story workshop
  </a>
);

function formatDate(iso?: string): string {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export const MagazineView: React.FC = () => {
  const scope = usePrivateQueryScope();
  const [accountId, userId] = scope.key;
  // A different person or store starts a separate editor. A token refresh for
  // the same editor changes its query cache key without interrupting a draft.
  return <MagazineForScope key={JSON.stringify([accountId, userId, scope.ready])} scope={scope} />;
};

function MagazineForScope({ scope }: { scope: ReturnType<typeof usePrivateQueryScope> }) {
  const [accountId, userId] = scope.key;
  const expectedAuth = { accountId, userId };
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const isPlatformOwner = canSeeStoryWorkshop(useAppStore(s => s.platformRole));
  const canReviewOffers = scope.ready && isPlatformOwner && hostArticlesOpen();
  const [reviewStep, setReviewStep] = useStepParam('offerReview');
  // A step in history, in the address (CLAUDE.md, "Back and forward").
  const [tabParam, stepTab] = useStepParam('tab', 'all');
  const tab: TabFilter = (['all', 'draft', 'published'] as const).includes(tabParam as TabFilter) ? tabParam as TabFilter : 'all';
  const setTab = (next: TabFilter) => stepTab(next);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingArticle, setEditingArticle] = useState<ReviewedDbArticle | null>(null);
  const [loadingArticleId, setLoadingArticleId] = useState<string | null>(null);
  const articleSelection = useRef(0);
  const editorOpener = useRef<HTMLButtonElement | null>(null);
  const magazineMounted = useRef(false);
  useEffect(() => {
    magazineMounted.current = true;
    return () => { magazineMounted.current = false; };
  }, []);

  const { data, isLoading, isError, refetch, isRefetching } = useQuery({
    queryKey: ['admin-articles', ...scope.key],
    enabled: scope.ready,
    queryFn: () => api.articles.list(undefined, expectedAuth),
    select: (d: any) => (Array.isArray(d) ? d : d?.articles ?? []) as DbArticle[],
  });

  const articles = scope.ready ? data ?? [] : [];

  const filtered = tab === 'all'
    ? articles
    : articles.filter(a => a.status === tab);

  const handleNewArticle = (event: React.MouseEvent<HTMLButtonElement>) => {
    editorOpener.current = event.currentTarget;
    articleSelection.current += 1;
    setLoadingArticleId(null);
    setEditingArticle(null);
    setEditorOpen(true);
  };

  const openArticle = async (articleId: string, opener: HTMLButtonElement | null = null) => {
    if (!scope.ready) return;
    editorOpener.current = opener;
    const selection = ++articleSelection.current;
    setLoadingArticleId(articleId);
    try {
      const fullArticle = await api.articles.get(articleId, expectedAuth);
      if (!magazineMounted.current || selection !== articleSelection.current) return;
      setEditingArticle(fullArticle);
      setEditorOpen(true);
    } catch (err) {
      if (!magazineMounted.current || selection !== articleSelection.current) return;
      console.error('Failed to load article for editing:', err);
      showToast('Could not load the full article.', 'error');
    } finally {
      if (magazineMounted.current && selection === articleSelection.current) setLoadingArticleId(null);
    }
  };

  // A link straight to one article (the Wisdom grade page links a draft that cites it here).
  const [searchParams, setSearchParams] = useSearchParams();
  const linkedArticleId = searchParams.get('article');
  const openedLink = useRef<string | null>(null);
  useEffect(() => {
    if (!scope.ready || !linkedArticleId || openedLink.current === linkedArticleId) return;
    openedLink.current = linkedArticleId;
    void openArticle(linkedArticleId);
  }, [linkedArticleId, scope.ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleRefresh = () => {
    void refetch();
    if (linkedArticleId && !editorOpen && !loadingArticleId) void openArticle(linkedArticleId);
  };

  const handleEditorClose = () => {
    const closedSelection = ++articleSelection.current;
    const opener = editorOpener.current;
    editorOpener.current = null;
    setLoadingArticleId(null);
    if (linkedArticleId) {
      const next = new URLSearchParams(searchParams);
      next.delete('article');
      setSearchParams(next, { replace: true });
      openedLink.current = null;
    }
    setEditorOpen(false);
    setEditingArticle(null);
    // Loading disables the row button, so it may already have lost focus.
    if (opener) requestAnimationFrame(() => {
      if (magazineMounted.current && articleSelection.current === closedSelection && opener.isConnected) {
        opener.focus({ preventScroll: true });
      }
    });
  };

  const handleEditorSaved = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-articles'] });
  };

  const TABS: { id: TabFilter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'draft', label: 'Drafts' },
    { id: 'published', label: 'Published' },
  ];

  if (canReviewOffers && reviewStep) {
    return <HostArticleOfferReview step={reviewStep} onStep={setReviewStep} />;
  }

  return (
    <div className="h-full flex flex-col overflow-hidden bg-tea-bg">
      {/* Header */}
      <div className={`px-4 md:px-6 lg:px-10 pt-6 pb-3 flex-shrink-0 flex items-center gap-3 ${canReviewOffers ? 'flex-wrap' : ''}`}>
        <h1 className="h2 flex-1">Magazine</h1>

        <button
          onClick={handleRefresh}
          disabled={!scope.ready || isRefetching}
          className="tap-target p-1.5 rounded-md text-tea-text-dim hover:text-tea-text-sec transition-colors disabled:opacity-50"
          title="Refresh"
        >
          <RefreshCw size={14} className={isRefetching ? 'animate-spin' : ''} />
        </button>

        {isPlatformOwner && <StoryWorkshopLink />}

        {canReviewOffers && (
          <Button type="button" variant="secondary" className="tap-target" onClick={() => setReviewStep('inbox')}>
            Article offers
          </Button>
        )}

        <button
          onClick={handleNewArticle}
          disabled={!scope.ready}
          className="btn-primary shrink-0"
        >
          <Plus size={13} />
          New article
        </button>
      </div>

      {/* Tab strip, bottom-border underline per §6 */}
      <div className="flex items-center gap-6 px-4 md:px-6 lg:px-10 border-b border-tea-border flex-shrink-0">
        {TABS.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`min-w-tap py-2.5 text-ui-12 uppercase tracking-[0.15em] border-b transition-colors whitespace-nowrap ${
              tab === t.id
                ? 'text-tea-text border-tea-gold'
                : 'text-tea-text-sec hover:text-tea-text border-transparent'
            }`}
          >
            {t.label}
            {t.id !== 'all' && (
              <span className="ml-1.5 text-tea-text-dim">
                ({articles.filter(a => a.status === t.id).length})
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {!scope.ready || isLoading ? (
          <div className="flex items-center justify-center h-40 text-tea-text-dim text-sm gap-2">
            <Loader2 size={16} className="animate-spin" />
            Loading articles…
          </div>
        ) : isError ? (
          <div className="flex flex-col items-center justify-center h-40 gap-2 text-tea-text-dim">
            <p className="text-sm">Failed to load articles.</p>
            <button onClick={() => refetch()} className="text-xs text-tea-gold hover:underline">Retry</button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 gap-3 text-tea-text-dim">
            <FileText size={28} strokeWidth={1.5} />
            <p className="text-sm">
              {tab === 'all' ? 'No articles yet. Create your first.' : `No ${tab} articles.`}
            </p>
            {tab === 'all' && (
              <button
                onClick={handleNewArticle}
                className="btn-primary flex"
              >
                <Plus size={13} />
                New article
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-tea-border">
            {filtered.map(article => (
              <button
                key={article.id}
                onClick={event => void openArticle(article.id, event.currentTarget)}
                disabled={loadingArticleId === article.id}
                className="w-full text-left px-4 md:px-6 py-4 hover:bg-tea-surface/60 transition-colors group"
              >
                <div className="flex items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className="text-sm font-medium text-tea-text leading-snug group-hover:text-tea-gold transition-colors">
                        {article.title || <span className="italic text-tea-text-sec">Untitled</span>}
                      </span>
                      <span className={`text-ui-9 uppercase tracking-[0.15em] px-2 py-0.5 rounded-full font-medium ${STATUS_PILL_STYLES[article.status] ?? STATUS_PILL_STYLES.draft}`}>
                        {article.status}
                      </span>
                      {article.category && (
                        <span className="text-ui-9 uppercase tracking-[0.12em] text-tea-text-dim">
                          {article.category}
                        </span>
                      )}
                    </div>
                    {article.subtitle && (
                      <p className="text-xs text-tea-text-sec mb-1 leading-snug">{article.subtitle}</p>
                    )}
                    {article.blocks_preview && (
                      <p className="text-xs text-tea-text-dim leading-relaxed line-clamp-2">{article.blocks_preview}</p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0 text-right">
                    {loadingArticleId === article.id && (
                      <Loader2 size={13} className="animate-spin text-tea-text-sec" />
                    )}
                    {article.published_at ? (
                      <span className="text-ui-10 text-tea-text-dim">{formatDate(article.published_at)}</span>
                    ) : (
                      <span className="text-ui-10 text-tea-text-dim italic">Draft</span>
                    )}
                    {article.reading_time_mins && (
                      <span className="text-ui-10 text-tea-text-dim">{article.reading_time_mins} min read</span>
                    )}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {editorOpen && (
        <ArticleEditorModal
          isOpen={editorOpen}
          onClose={handleEditorClose}
          initialData={editingArticle ?? undefined}
          expectedAuth={expectedAuth}
          onSaved={handleEditorSaved}
        />
      )}
    </div>
  );
}
