import { Helmet } from 'react-helmet-async';
import { useNavigate } from 'react-router-dom';
import { TeaSpacesView } from '../../components/learn/TeaSpacesView';
import { BAR_WORDS } from '../../components/navSections';

/**
 * /tea-houses/ideas: ideas for making a tea space of your own, the Six Tea
 * Spaces piece that sat unlisted in Lessons after Craft left (2026-11-27). It
 * belongs with Tea spaces, so it lives there now (2026-12-02); the old
 * /read/lessons?v=spaces address forwards here.
 */
export default function TeaSpaceIdeasPage() {
  const navigate = useNavigate();
  return (
    <div className="w-full max-w-3xl mx-auto px-4 pt-12 pb-nav-gap" data-testid="tea-space-ideas">
      <Helmet><title>Ideas for your own space · Teajia</title></Helmet>
      <TeaSpacesView
        onBack={() => navigate('/tea-houses')}
        backLabel={BAR_WORDS.houses}
        onNavigateToAdvise={() => navigate('/advise')}
      />
    </div>
  );
}
