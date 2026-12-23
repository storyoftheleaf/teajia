import { PageTop } from '../components/shared/PageTop';
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { CellarView } from '../components/AccountPanel/CellarView';
import { PersonalTeaLinks } from '../components/account/PersonalTeaLinks';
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
      <div className="page-column">
        <PageTop back title="Tea Chest" className="!mb-0" />
        <CellarView onBack={() => navigate('/account')} embedded />
        <PersonalTeaLinks current="cellar" />
      </div>
    </main>
  );
}
