import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { authPagePath } from '../../lib/authNavigation';
import { useAppStore } from '../../lib/store';
import { Button } from '../shared/Button';
import { SaveCollectionPicker } from './SaveCollectionPicker';

/**
 * Add to Favourites on a piece's page: a tap keeps it, a hold opens the
 * collections. Signed out, it goes to sign in and back.
 */
export function FavouriteButton({ productId, size }: { productId: string; size?: 'sm' }) {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const collected = useAppStore(state => state.favoriteTeas.includes(productId));
  const toggleFavorite = useAppStore(state => state.toggleFavoriteTea);
  return (
    <SaveCollectionPicker productId={productId}>
      {hold => (
        <Button {...hold.props} variant="quiet" size={size} aria-pressed={isAuthenticated ? collected : undefined} onClick={() => {
          if (hold.swallowClick()) return;
          if (isAuthenticated) { toggleFavorite(productId); hold.afterTap(collected); }
          else navigate(authPagePath('signin', pathname + search));
        }}>
          {collected && isAuthenticated ? 'In your Favourites' : 'Add to Favourites'}
        </Button>
      )}
    </SaveCollectionPicker>
  );
}
