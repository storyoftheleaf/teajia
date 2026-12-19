import { Navigate, useLocation, useParams } from 'react-router-dom';

type Params = Readonly<Record<string, string | undefined>>;
type Target = string | ((params: Params) => string);

/** Where an old address now goes: the new path, then the old query, then the old hash or the default one. */
export function movedPath(to: Target, params: Params, search: string, incoming: string, hash = ''): string {
  return (typeof to === 'string' ? to : to(params)) + search + (incoming || hash);
}

/**
 * An old address that now lives somewhere else: the query and the hash come
 * along, so old links, sign-in returns and invitations still land where they
 * meant (Journey became Your sits, Your page moved into Settings). `hash` is
 * used only when the old address carried none.
 */
export function MovedTo({ to, hash }: { to: Target; hash?: string }) {
  const { search, hash: incoming } = useLocation();
  const params = useParams();
  return <Navigate replace to={movedPath(to, params, search, incoming, hash)} />;
}
