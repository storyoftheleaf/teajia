import { baliReceipt, type BaliReceipt } from '../../lib/baliReceipt';
import { useCheckoutHoldExpired } from './useCheckoutHoldExpired';

/** Buyer lists share a single timer for the next quote to expire. */
export function useBaliReceipts<T extends Omit<BaliReceipt, 'bali'> & { bali?: BaliReceipt['bali'] }>(orders: readonly T[]) {
  let next = Infinity;
  const rows = orders.map(order => {
    const bali = order.bali ?? order.payment?.bali;
    const receipt = bali ? baliReceipt({ ...order, bali }) : null;
    if (receipt?.bali.state === 'quoted' && Number.isFinite(receipt.deadlineMs)) {
      next = Math.min(next, receipt.deadlineMs);
    }
    return { ...order, receipt };
  });
  useCheckoutHoldExpired(next);
  return rows;
}
