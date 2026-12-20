import { Helmet } from 'react-helmet-async';
import { useNavigate } from 'react-router-dom';

export function ArticleUnavailable() {
  const navigate = useNavigate();
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center gap-3.5 bg-tea-bg p-6 text-center">
      <Helmet><title>Article not found · Teajia</title></Helmet>
      <p className="m-0 font-display text-ui-22 italic text-tea-text">Article not found</p>
      <p className="m-0 max-w-sm font-body text-ui-14 text-tea-text-sec">
        This article may have been removed, or the link is incorrect.
      </p>
      <button type="button" className="btn-quiet" onClick={() => navigate('/read')}>← Journal</button>
    </div>
  );
}
