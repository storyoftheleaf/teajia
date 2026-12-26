import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../../admin/components/Toast';
import type { Product } from '../../admin/types';
import { sharedTeaRecordHref } from '../../lib/sharedTeaRecord';
import { useAppStore } from '../../lib/store';
import { useTeaCompassStore } from '../../lib/teaCompassStore';
import { hydrateCompassEntries } from '../../lib/teaCompassSync';
import { Button } from '../shared/Button';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { startShelfTeaRecord } from './shelfTeaRecord';

/** Starts the record (quote, tastings, photos, orders) of a shelf tea that has
 *  none, in the form Stock's Bring in uses. Asked first, since it makes one. */
export function DevelopTea({ product, className }: { product: Product; className?: string }) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const accountId = useAppStore(state => state.activeAccountId);
  const [asking, setAsking] = useState(false);
  const [opening, setOpening] = useState(false);
  const name = product.givenName || product.productName;

  const start = async () => {
    setAsking(false);
    if (opening) return;
    setOpening(true);
    try {
      // Its record may have been made on another device: read those first, so there is never a second.
      await hydrateCompassEntries(accountId ?? undefined);
      if (useAppStore.getState().activeAccountId !== accountId) return;
      // A read that failed does not throw; without it a second record could be made.
      if (useTeaCompassStore.getState().hydrationStatus === 'error') throw new Error('Records could not be read.');
      const { id, saved } = startShelfTeaRecord(product);
      // The form is a sheet, and a phone's open tea is one too, so the tea gives it its place; Back brings the tea again.
      const stock = new URLSearchParams(window.location.pathname === '/admin/stock' ? window.location.search : '');
      stock.delete('panel');
      stock.set('bring', id);
      navigate(saved ? sharedTeaRecordHref(id) : `/admin/stock?${stock}`);
    } catch {
      showToast('Its record could not be started. Try again.', 'error');
    } finally { setOpening(false); }
  };

  return <>
    <Button variant={className ? 'plain' : 'secondary'} type="button" className={className} disabled={opening} onClick={() => setAsking(true)}>
      {opening ? 'Opening…' : `Develop this ${product.type === 'Teaware' ? 'piece' : 'tea'}`}{className && <ChevronRight size={14} aria-hidden="true" />}
    </Button>
    {asking && <ConfirmDialog isOpen title={`Start a record for ${name}?`} message={`It holds its quote, ${product.type === 'Teaware' ? '' : 'tastings, '}photos and orders.`}
      confirmText="Start" cancelText="Not now" onConfirm={() => void start()} onCancel={() => setAsking(false)} />}
  </>;
}
