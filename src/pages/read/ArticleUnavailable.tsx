import { Helmet } from 'react-helmet-async';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LoadFailed } from '../../components/shared/LoadFailed';
import { loadReadPublishState } from './readPublishState';

// The curated gate shows this view only when verification failed. A confirmed
// withdrawal goes to ReadNotFound. DB articles supply their own check or null.
export function ArticleUnavailable({ onRetry = () => loadReadPublishState(true) }: { onRetry?: (() => Promise<unknown>) | null }) {
  const navigate = useNavigate();
  const [retrying, setRetrying] = useState(false);
  const tryAgain = async () => {
    setRetrying(true);
    try { await onRetry?.(); } finally { setRetrying(false); }
  };
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center gap-3.5 bg-tea-bg p-6 text-center">
      <Helmet><title>Article not found · Teajia</title></Helmet>
      <h1 className="m-0 font-display text-ui-22 italic text-tea-text">Article not found</h1>
      {retrying && <p role="status" className="text-ui-14 text-tea-text-sec">Loading story…</p>}
      {!retrying && onRetry && (
        <LoadFailed className="justify-center" sentence="We couldn’t load this story." onRetry={tryAgain} />
      )}
      {!onRetry && <p className="m-0 max-w-sm font-body text-ui-14 text-tea-text-sec">
        This article may have been removed, or the link is incorrect.
      </p>}
      <button type="button" className="btn-quiet" onClick={() => navigate('/read')}>← Journal</button>
    </div>
  );
}
