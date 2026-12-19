import { describe, expect, it } from 'vitest';
import { invoiceTeaGroups, shelfKinds } from './InvoiceTeaGrid';

const tea = (id: string, type: string, vendorCode: string, vendorId?: string) => ({
  productId: id, name: id, unit: 'g', price: 1, code: null, vendorCode, teaNumber: null, vendorName: `Seller ${vendorCode}`,
  eligibility: { available_quantity: 10 }, product: { id, type, vendorId },
}) as unknown as Parameters<typeof shelfKinds>[0][number];

describe('picking a tea by seller, then kind', () => {
  it("keeps a seller's card id so the tile can show their face", () => {
    const [group] = invoiceTeaGroups([tea('a', 'White', 'V1'), tea('b', 'Oolong', 'V1', 'vendor-1')], 'seller');
    expect(group.vendorId).toBe('vendor-1');
  });

  it("lists a seller's kinds in the shop's order with how many of each", () => {
    const kinds = shelfKinds([tea('a', 'Ripe Puer', 'V1'), tea('b', 'White', 'V1'), tea('c', 'Ripe Puer', 'V1')]);
    expect(kinds).toEqual([{ type: 'White', count: 1 }, { type: 'Ripe Puer', count: 2 }]);
  });
});
