// The host on their own table's public page: one quiet strip to their tools
// for it (Adrian, 2026-12-15: "It's not giving me an option as the creator to
// be then sending this to people, showing them what teas and saving teas").
// Before the table: who is coming and the teas. After it: who came, each
// guest's thank-you (their teas to keep and buy again), and the teas poured.
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api, hasToken } from '../../lib/api';
import { hostTablePath } from '../host/hostTableParts';

export function HostTableBar({ slug, ended }: { slug: string; ended: boolean }) {
  const signedIn = hasToken();
  const tables = useQuery({
    queryKey: ['host-tables-mine'],
    queryFn: () => api.tables.list(),
    enabled: signedIn,
    retry: false,
    staleTime: 60_000,
  });
  const mine = tables.data?.tables?.find(table => table.slug === slug);
  if (!mine) return null;
  const to = (part: string) => `${hostTablePath(mine.id)}?part=${part}`;
  return (
    <section aria-label="Your table" data-testid="host-table-bar"
      className="mb-6 flex flex-col gap-3 rounded-md border border-tea-border bg-tea-surface p-4">
      <p className="label-caps text-tea-gold">Your table</p>
      <p className="text-ui-14 text-tea-text-sec">
        {ended
          ? 'Add who came, then send each guest their thank-you: the teas you poured, to keep and buy again.'
          : 'See who is coming, and set the teas you will pour.'}
      </p>
      <div className="flex flex-wrap gap-2">
        <Link to={to(ended ? 'after' : 'guests')} className="btn-primary tap-target">{ended ? 'Who came and thank-yous' : 'Guests'}</Link>
        <Link to={to('teas')} className="btn-secondary tap-target">{ended ? 'Teas poured' : 'Teas'}</Link>
      </div>
    </section>
  );
}
