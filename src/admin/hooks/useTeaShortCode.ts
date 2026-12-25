import { useMemo } from 'react';
import type { Product } from '../types';
import type { TeaCompassEntry } from '../../components/TeaCompass/types';
import { useCustomers } from './useAdminData';
import { useTeaCompassStore } from '../../lib/teaCompassStore';
import { teaShortCode } from '../../lib/shortCodes';
import { linkedEntryId } from '../components/inventory/sampleRows';

// One empty list, so the codes keep their identity while customers load or are refused.
const NO_SUPPLIERS: never[] = [];

/** The supplier codes, V1 by supplier id, from the one customers list. */
export function useSupplierCodes(): Map<string, string> {
  const { data: suppliers = NO_SUPPLIERS } = useCustomers();
  return useMemo(() => new Map(suppliers.filter(supplier => supplier.vendorCode).map(supplier => [supplier.id, supplier.vendorCode!])), [suppliers]);
}

/** A shelf tea's code, e.g. "V1T12" (or "V13O2" for teaware), read from the
 *  Curate tea it came from; null when it has none or its supplier has no
 *  number yet. The same code Curate's Library cards show (Adrian, 2026-11-28:
 *  show it on Stock and the count, and tapping it opens the tea). */
export function useTeaShortCode(product: Product | null | undefined): string | null {
  const codes = useSupplierCodes();
  const entries = useTeaCompassStore(state => state.entries);
  return useMemo(() => teaShortCodeOf(product, entries, codes), [product, entries, codes]);
}

/** The pure half of useTeaShortCode, for a list or a test. */
export function teaShortCodeOf(product: Product | null | undefined, entries: readonly TeaCompassEntry[], codes: ReadonlyMap<string, string>): string | null {
  if (!product) return null;
  const id = linkedEntryId(product, entries);
  const entry = id ? entries.find(candidate => candidate.id === id) : null;
  if (!entry) return null;
  return teaShortCode(codes.get(entry.linkedCustomerId || entry.vendorId || '') ?? null, entry.vendorTeaNumber, entry.category);
}
