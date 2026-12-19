// What the preview's API answers carry: its suppliers, its Stock teas (read by
// the Library to know what is in Stock and running low), and an echo for the
// Library's own saves (a tasting, a decision), which then stay on the page.
import { registerPreviewAnswer } from './installStub';
import { productRow, seedEntries, supplierRows, waitingOnlyProducts, YUAN_PER_USD } from './fixtures';
import { usePreviewShop } from './previewStore';

const cardFor = new Map(seedEntries().filter(entry => entry.draftProductId).map(entry => [entry.draftProductId!, entry.id]));

registerPreviewAnswer((method, url, body) => {
  const path = url.pathname;
  if (method === 'GET') {
    if (path === '/api/customers') return supplierRows();
    if (path === '/api/products') return [...usePreviewShop.getState().teas.map(tea => tea.product), ...waitingOnlyProducts()].map(product => productRow(product, cardFor.get(product.id)));
    if (path === '/api/rates' || path === '/api/public/rates') return [{ currency: 'Yuan', rate_to_usd: YUAN_PER_USD, updated_at: new Date().toISOString() }, { currency: 'USD', rate_to_usd: 1, updated_at: new Date().toISOString() }];
    if (path === '/api/curate/journeys') return { journeys: [] };
    if (path === '/api/curate/visits') return { visits: [] };
  }
  // The Library's saves: the card as sent, so the page keeps what was entered.
  const compass = /^\/api\/compass\/entries\/([^/]+)$/.exec(path);
  if (compass && (method === 'PUT' || method === 'PATCH')) return { entry: { id: compass[1], ...body }, ok: true };
  return undefined;
});
