/* TEMPORARY (order bar options for Adrian, 2026-12-07). Delete this file, and
   every use of it, once he has picked one of the three.

   ?bar=1|2|3     shows that option of the phone order bar (none = the bar as it is today)
   ?lowstock=1|0  forces the low stock line on or off, for screenshots
   ?reserve=1     forces the "last few grams" line, for screenshots

   Read once when the page loads, so moving between pages keeps the choice. */
const params = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search);

export type OrderBarOption = 0 | 1 | 2 | 3;

export function orderBarOption(): OrderBarOption {
  const bar = params.get('bar');
  return bar === '1' ? 1 : bar === '2' ? 2 : bar === '3' ? 3 : 0;
}

export function forcedStockLevel(): 'low' | 'ok' | undefined {
  const low = params.get('lowstock');
  return low === '1' ? 'low' : low === '0' ? 'ok' : undefined;
}

export function forcedReserve(): boolean {
  return params.get('reserve') === '1';
}
