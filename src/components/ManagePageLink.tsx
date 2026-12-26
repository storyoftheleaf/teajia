import { Link } from 'react-router-dom';
import { useManageNav } from './manageNav';

/**
 * A quiet word that opens one of a Manage room's screens from the page it
 * belongs beside (Purchases from On the way, Sample batches from Samples,
 * the other shops from Suppliers). The word, the address and who may see it
 * all come from manageNav.ts, so nothing shows that would refuse the person.
 */
export function ManagePageLink({ id }: { id: string }) {
  const { items } = useManageNav();
  const page = items.flatMap(room => room.children ?? []).find(child => child.id === id);
  return page ? <Link to={page.path} className="btn-quiet whitespace-nowrap">{page.label}</Link> : null;
}
