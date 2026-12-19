import { useMemo } from 'react';
import { useCustomers } from '../../hooks/useAdminData';
import { vendorFacePhoto } from '../../../components/vendors/vendorFaces';

/**
 * Each supplier's card, so Stock shows the same V code and face as the Library
 * (Adrian, 2026-11-29: every tea shop shows its vendor number). Shelf teas
 * often carry only the supplier's name, so a name that belongs to exactly one
 * vendor card finds it too.
 */
export function useSupplierCards() {
  const { data: contacts = [] } = useCustomers();
  return useMemo(() => {
    const vendors = contacts.filter(contact => contact.type === 'supplier' || (contact.tags ?? []).includes('vendor'));
    const byId = new Map(vendors.map(vendor => [vendor.id, vendor]));
    const byName = new Map<string, typeof vendors[number] | null>();
    for (const vendor of vendors) {
      const key = vendor.name.trim().toLowerCase();
      byName.set(key, byName.has(key) ? null : vendor);
    }
    return (name: string, vendorId: string | undefined) => {
      const vendor = (vendorId ? byId.get(vendorId) : undefined) ?? byName.get(name.trim().toLowerCase()) ?? null;
      return vendor ? { id: vendor.id, code: vendor.vendorCode, photo: vendorFacePhoto(vendor) } : null;
    };
  }, [contacts]);
}
