import { describe, expect, it } from 'vitest';
import type { Customer } from '../../types';
import { supplierCardReader } from './useSupplierCards';

const vendor = (fields: Partial<Customer> & Pick<Customer, 'id' | 'name'>) =>
  ({ type: 'customer', tags: ['vendor'], ...fields }) as Customer;

describe('a supplier card found for a tea', () => {
  const cardOf = supplierCardReader([
    vendor({ id: '1', name: 'Master Wen', face_photo: 'wen.jpg', vendorCode: 'V1' }),
    vendor({ id: '2', name: 'Elder Fen', storefront_photo: 'shop.jpg' }),
    vendor({ id: '3', name: 'Hill Village Tea', face_photo: 'hill-a.jpg' }),
    vendor({ id: '4', name: 'Hill Village Tea', face_photo: 'hill-b.jpg' }),
    vendor({ id: '5', name: 'Pine Cup', tags: [] }),
  ]);

  it('finds the supplier by name, ignoring case and spaces', () => {
    expect(cardOf('Master Wen', undefined)).toEqual({ id: '1', code: 'V1', photo: 'wen.jpg', face: 'wen.jpg' });
    expect(cardOf('  master wen ', undefined)?.face).toBe('wen.jpg');
  });

  it('gives the face only when it is their own face, never a storefront standing in', () => {
    expect(cardOf('Elder Fen', undefined)).toMatchObject({ id: '2', photo: 'shop.jpg', face: undefined });
  });

  it('finds the card by its link even when two cards share the name', () => {
    expect(cardOf('Hill Village Tea', undefined)).toBeNull();
    expect(cardOf('Hill Village Tea', '4')?.face).toBe('hill-b.jpg');
  });

  it('finds nothing for an unknown, empty or non-vendor name', () => {
    expect(cardOf('River Garden', undefined)).toBeNull();
    expect(cardOf('', undefined)).toBeNull();
    expect(cardOf('Pine Cup', undefined)).toBeNull();
  });
});
