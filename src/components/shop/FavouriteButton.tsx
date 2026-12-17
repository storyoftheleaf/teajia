import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { authPagePath } from '../../lib/authNavigation';
import { holdKeepTeaser } from '../../lib/keepTeaser';
import { useAppStore } from '../../lib/store';
import { Button } from '../shared/Button';
import { SaveCollectionPicker } from './SaveCollectionPicker';

/**
 * Add to Favourites on a piece's page: a tap keeps it, a hold opens the
 * collections. Signed out, it goes to sign in (headed "Keep this tea") and back.
 */
export function FavouriteButton({ productId, name, size, icon }: { productId: string; /** The tea's name, for the head of the sign-in page a signed-out person meets. */ name?: string; size?: 'sm'; /** Drawn before the word, as on the tea page's Taste, Keep, Share row. */ icon?: ReactNode }) {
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
          else {
            // The sign-in page names the tea being kept in place of "Welcome back" (guest walk, C8).
            if (name) holdKeepTeaser({ path: pathname, from: '', teas: [{ name }], what: { tea: name } });
            navigate(authPagePath('signin', pathname + search));
          }
        }}>
          {icon}{collected && isAuthenticated ? 'Kept' : 'Keep'}
        </Button>
      )}
    </SaveCollectionPicker>
  );
}
