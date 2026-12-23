import { shopLeafPhoto } from '../../lib/photoPlaces';
import type { PickTea } from '../../components/shared/teaPick';
import type { useSupplierCards } from './inventory/useSupplierCards';
import type { EligibleQuickInvoiceSuggestion } from './QuickInvoiceModal';

/**
 * The invoice's teas as the shared picker reads them. Who a tea came from is
 * given only when the shop's answer carried it: the worker leaves it and the
 * code out for a seller who is not the curator (worker/src/sourceLock.ts).
 */
export function invoicePickTeas(
  teas: EligibleQuickInvoiceSuggestion[],
  supplierCard: ReturnType<typeof useSupplierCards>,
  rate: (usd: number) => string,
): PickTea[] {
  return teas.map(({ product, ...tea }) => {
    const code = tea.vendorCode?.toUpperCase();
    const known = tea.vendorName && !/^no seller$/i.test(tea.vendorName) ? tea.vendorName : undefined;
    const card = known ? supplierCard(known, product.vendorId) : null;
    return {
      id: tea.productId,
      name: tea.name,
      type: product.type,
      unit: tea.unit,
      left: tea.eligibility.available_quantity,
      year: product.year ? String(product.year) : null,
      chineseName: product.chineseName,
      origin: [product.originRegion, product.originCountry].filter(Boolean).join(', '),
      about: product.terroir || product.processingNotes || null,
      photo: product.imageUrl || null,
      leaf: shopLeafPhoto(product.imageUrl, product.additionalImages),
      code: tea.code,
      source: code || known ? { key: code ?? `n:${known}`, title: known ?? code!, code: code ?? card?.code, photo: card?.photo } : undefined,
      rate: tea.price === null ? null : `${rate(tea.price)}${tea.unit === 'g' ? '/g' : ''}`,
    };
  });
}
