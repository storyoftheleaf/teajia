import type { PickTea } from '../../components/shared/teaPick';
import type { useSupplierCards } from './inventory/useSupplierCards';
import type { EligibleQuickInvoiceSuggestion } from './QuickInvoiceModal';
import { stockPickTea } from './stockPickTeas';

/** The invoice's teas as the shared picker reads them: what may be sold, at the invoice's own price and currency. */
export function invoicePickTeas(
  teas: EligibleQuickInvoiceSuggestion[],
  supplierCard: ReturnType<typeof useSupplierCards>,
  rate: (usd: number) => string,
): PickTea[] {
  return teas.map(({ product, ...tea }) => {
    const base = stockPickTea(product, supplierCard, tea.vendorName ?? undefined);
    const code = tea.vendorCode?.toUpperCase();
    return {
      ...base,
      name: tea.name,
      unit: tea.unit,
      left: tea.eligibility.available_quantity,
      code: tea.code,
      source: code ? { ...base.source, key: code, title: base.source?.title ?? code, code } : base.source,
      rate: tea.price === null ? null : `${rate(tea.price)}${tea.unit === 'g' ? '/g' : ''}`,
    };
  });
}
