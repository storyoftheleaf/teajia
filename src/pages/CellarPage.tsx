import { useEffect } from 'react';
import { PageBack } from '../components/shared/PageBack';
import { useNavigate } from 'react-router-dom';
import { CellarView } from '../components/AccountPanel/CellarView';
import { PersonalTeaLinks } from '../components/account/PersonalTeaLinks';
import { TYPOGRAPHY_CLASSES } from '../designTokens';
import { hasToken } from '../lib/api';

export default function CellarPage() {
  const navigate = useNavigate();
  const authed = hasToken();

  useEffect(() => {
    if (!authed) {
      navigate(`/signin?returnTo=${encodeURIComponent('/account/cellar')}`, { replace: true });
    }
  }, [authed, navigate]);

  if (!authed) return null;

  return (
    <main className="page-bleed min-h-screen bg-tea-bg pb-nav-gap-lg">
      <div className="mx-auto max-w-3xl px-4 pt-6 md:px-6">
        <PageBack />
        <h1 className={`${TYPOGRAPHY_CLASSES.h1} mt-4 text-tea-text`}>Tea Chest</h1>
        <CellarView onBack={() => navigate('/account')} embedded />
        <PersonalTeaLinks current="cellar" />
      </div>
    </main>
  );
}
