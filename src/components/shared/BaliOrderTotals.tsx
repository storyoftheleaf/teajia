import { formatRupiah, type BaliOrder } from '../../lib/baliOrder';

/** The quote is already in whole rupiah. A missing fare is never free delivery. */
export function BaliOrderTotals({ bali }: { bali: BaliOrder }) {
  const total = bali.state === 'quoted' || bali.state === 'paid' ? bali.total_idr : null;
  const fare = bali.fare_idr;
  const row = 'flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1';
  return (
    <dl aria-label="Order totals" className="space-y-2 text-ui-15 text-tea-text lining-nums tabular-nums" data-testid="bali-order-totals">
      <div className={row}><dt>Subtotal</dt><dd>{formatRupiah(bali.subtotal_idr)}</dd></div>
      {total != null && fare != null && <>
        <div className={row}><dt>{bali.method === 'gosend' ? 'GoSend' : 'Pickup in Ubud'}</dt><dd>{formatRupiah(fare)}</dd></div>
        <div className={row + ' border-t border-tea-border pt-2 font-medium text-ui-17'}>
          <dt>Total</dt><dd className="text-tea-gold-lt">{formatRupiah(total)}</dd>
        </div>
        {bali.paid_idr > 0 && <div className={row}><dt>Paid</dt><dd>{formatRupiah(bali.paid_idr)}</dd></div>}
        {bali.paid_idr > 0 && total > bali.paid_idr && <div className={row}><dt>Still to pay</dt><dd>{formatRupiah(total - bali.paid_idr)}</dd></div>}
      </>}
      {(bali.state === 'requested' || bali.state === 'unavailable') &&
        <div className={row + ' border-t border-tea-border pt-2 font-medium'}>
          <dt>Due now</dt><dd className="text-tea-gold-lt">{formatRupiah(0)}</dd>
        </div>}
    </dl>
  );
}
