import { useMemo } from 'react';
import { useCustomers } from '../../hooks/useAdminData';
import { vendorFacePhoto } from '../../../components/vendors/vendorFaces';
import type { Customer } from '../../types';

type SupplierContact = Pick<Customer, 'id' | 'name' | 'type' | 'tags' | 'vendorCode' | 'face_photo' | 'storefront_photo' | 'business_card_photo'>;

/** A supplier's card as a tea shows it: `photo` is face, else shop, else card; `face` is their own face only. */
export interface SupplierCard { id: string; code?: string; photo?: string; face?: string }

/**
 * Each supplier's card, so Stock shows the same V code and face as the Library
 * (Adrian, 2026-11-29: every tea shop shows its vendor number). Shelf teas
 * often carry only the supplier's name, so a name that belongs to exactly one
 * vendor card finds it too; a name two cards share finds neither.
 */
export function supplierCardReader(contacts: readonly SupplierContact[]): (name: string, vendorId: string | undefined) => SupplierCard | null {
  const vendors = contacts.filter(contact => contact.type === 'supplier' || (contact.tags ?? []).includes('vendor'));
  const byId = new Map(vendors.map(vendor => [vendor.id, vendor]));
  const byName = new Map<string, SupplierContact | null>();
  for (const vendor of vendors) {
    const key = vendor.name.trim().toLowerCase();
    byName.set(key, byName.has(key) ? null : vendor);
  }
  return (name, vendorId) => {
    const vendor = (vendorId ? byId.get(vendorId) : undefined) ?? byName.get(name.trim().toLowerCase()) ?? null;
    return vendor ? { id: vendor.id, code: vendor.vendorCode, photo: vendorFacePhoto(vendor), face: vendor.face_photo || undefined } : null;
  };
}

export function useSupplierCards(options?: { enabled?: boolean }) {
  const { data } = useCustomers(options);
  return useMemo(() => supplierCardReader(data ?? []), [data]);
}
