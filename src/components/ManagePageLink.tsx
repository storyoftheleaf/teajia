import { Link } from 'react-router-dom';
import { useManageNav } from './manageNav';

/**
 * A quiet word that opens one of a Manage room's screens from the page it
 * belongs beside (Purchases from On the way, Sample batches from Samples,
 * the other shops from Suppliers). The word, the address and who may see it
 * all come from manageNav.ts, so nothing shows that would refuse the person.
 */
export function ManagePageLink({ id, onOpen }: { id: string; /** Closes the sheet the word sits in: a screen opening over this page would be under it. */ onOpen?: () => void }) {
  const { items } = useManageNav();
  const page = items.flatMap(room => room.children ?? []).find(child => child.id === id);
  return page ? <Link to={page.path} onClick={onOpen} className="btn-quiet whitespace-nowrap">{page.label}</Link> : null;
}
