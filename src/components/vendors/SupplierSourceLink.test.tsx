import { describe, expect, it } from 'vitest';
import { supplierFaceFor } from './SupplierSourceLink';
import { toFaceVendor } from './vendorFaces';

describe('supplier face on a tea', () => {
  const vendors = [
    toFaceVendor({ id: '1', name: 'Master Wen', face_photo: 'wen.jpg' }),
    toFaceVendor({ id: '2', name: 'Master Bo', storefront_photo: 'shop.jpg' }),
    toFaceVendor({ id: '3', name: 'Hill Village Tea', face_photo: 'hill-a.jpg' }),
    toFaceVendor({ id: '4', name: 'Hill Village Tea', face_photo: 'hill-b.jpg' }),
  ];

  it('finds the supplier by name, ignoring case and spaces', () => {
    expect(supplierFaceFor(vendors, 'Master Wen')).toBe('wen.jpg');
    expect(supplierFaceFor(vendors, '  master wen ')).toBe('wen.jpg');
  });

  it('shows only a face, never a storefront standing in for one', () => {
    expect(supplierFaceFor(vendors, 'Master Bo')).toBeUndefined();
  });

  it('shows nothing when two cards share the name, since it cannot tell which', () => {
    expect(supplierFaceFor(vendors, 'Hill Village Tea')).toBeUndefined();
  });

  it('shows nothing for an unknown or empty supplier', () => {
    expect(supplierFaceFor(vendors, 'River Garden')).toBeUndefined();
    expect(supplierFaceFor(vendors, '')).toBeUndefined();
    expect(supplierFaceFor(vendors, undefined)).toBeUndefined();
  });
});
