// Suppliers Adrian has no way to reach (Adrian, 2026-11-28, question 11):
// every supplier with a tea still in the Library, not rejected, and no
// WeChat, WhatsApp or phone. All of them, not the first few.

export interface SupplierReach {
  id: string;
  name: string;
  phone?: string | null;
  whatsapp?: string | null;
  wechat?: string | null;
  /** Ways to reach them, one per channel; the newer record of the same facts. */
  contacts?: ReadonlyArray<{ channel: string; handle?: string | null }> | null;
}

const REACH = new Set(['phone', 'whatsapp', 'wechat']);

export function supplierReachable(supplier: SupplierReach): boolean {
  if ([supplier.phone, supplier.whatsapp, supplier.wechat].some(value => !!value?.trim())) return true;
  // Older rows were written as {type, value}.
  return ((supplier.contacts ?? []) as ReadonlyArray<{ channel?: string; type?: string; handle?: string | null; value?: string | null }>)
    .some(contact => REACH.has(contact.channel ?? contact.type ?? '') && !!(contact.handle ?? contact.value)?.trim());
}

/** In name order, so the list reads the same every time. */
export function suppliersToReach<S extends SupplierReach>(
  suppliers: readonly S[],
  teas: Iterable<{ supplierId?: string | null; rejected: boolean }>,
): S[] {
  const live = new Set<string>();
  for (const tea of teas) if (tea.supplierId && !tea.rejected) live.add(tea.supplierId);
  return suppliers
    .filter(supplier => live.has(supplier.id) && !supplierReachable(supplier))
    .sort((a, b) => a.name.localeCompare(b.name));
}
