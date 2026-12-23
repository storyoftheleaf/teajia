import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import type { DbArticle } from '../../types';
import { api, isTransientApiError } from '../../lib/api';
import { getArticleRenderMode } from '../../lib/articleRenderMode';
import { lazyWithRetry } from '../../lib/lazyWithRetry';
import { ArticleUnavailable } from './ArticleUnavailable';
import { PublicationCheck, usePublicationResume } from './PublicationCheck';

const ArticlePage = lazyWithRetry(() => import('../ArticlePage'));
const ImmersiveArticlePage = lazyWithRetry(() => import('../ImmersiveArticlePage'));

// Recheck publication on entry before mounting either reader. A warm
// history entry may have been withdrawn since the reader last saw it.
export function ArticleRouteSwitch() {
  const { slug } = useParams();
  const { data: article, error, isError, isFetchedAfterMount, dataUpdatedAt, refetch } = useQuery<DbArticle>({
    queryKey: ['article', slug],
    queryFn: () => api.articles.getBySlug(slug as string),
    enabled: !!slug,
    refetchOnMount: 'always',
    refetchOnReconnect: false,
    networkMode: 'always',
    retry: false,
  });
  const recheck = useCallback(() => refetch(), [refetch]);
  const checking = usePublicationResume(slug ? recheck : undefined);
  if (!isFetchedAfterMount) return <PublicationCheck checking>{null}</PublicationCheck>;
  if (!article || (isError && !checking)) {
    return checking ? <PublicationCheck checking>{null}</PublicationCheck>
      : <ArticleUnavailable onRetry={isTransientApiError(error) ? recheck : null} />;
  }
  return (
    <PublicationCheck checking={checking}>
      {getArticleRenderMode(article) === 'immersive_scroll'
        ? <ImmersiveArticlePage key={slug} article={article} verifiedAt={dataUpdatedAt} />
        : <ArticlePage key={slug} article={article} verifiedAt={dataUpdatedAt} />}
    </PublicationCheck>
  );
}
