/* TEMPORARY (order bar options for Adrian, 2026-12-07). Delete this file, and
   every use of it, once he has picked one of the three.

   He chose the small plaque (the old ?bar=2) and asked for three versions of it:

   ?bar=a   A, "Floating plaque": the plaque as chosen, floating above the capsule
            (?bar=2 still opens it, so links already sent keep working)
   ?bar=b   B, "Plaque on the bar": the plaque joined to the capsule, no gap
   ?bar=c   C, "Slim frame": one keyline frame with no plate round it, amount and
            total in one cell
   (none = the bar as it is today; the old ?bar=1 and ?bar=3 are gone)

   ?lowstock=1|0  forces the low stock line on or off, for screenshots
   ?reserve=1     forces the "last few grams" line, for screenshots

   Read once when the page loads, so moving between pages keeps the choice. */
const params = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search);

export type OrderBarOption = 0 | 'a' | 'b' | 'c';

export function orderBarOption(): OrderBarOption {
  const bar = (params.get('bar') ?? '').toLowerCase();
  return bar === 'a' || bar === '2' ? 'a' : bar === 'b' ? 'b' : bar === 'c' ? 'c' : 0;
}

export function forcedStockLevel(): 'low' | 'ok' | undefined {
  const low = params.get('lowstock');
  return low === '1' ? 'low' : low === '0' ? 'ok' : undefined;
}

export function forcedReserve(): boolean {
  return params.get('reserve') === '1';
}
