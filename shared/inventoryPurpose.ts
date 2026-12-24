// What a Stock record is for, read by the site and the worker's needs-you rule.

export type InventoryPurpose = 'working' | 'sample' | 'personal';

/** Canonical purpose wins; legacy flags provide deterministic compatibility. */
export function effectivePurpose(product: {
  inventoryPurpose?: InventoryPurpose | null;
  isSample?: boolean | null;
  isPersonal?: boolean | null;
}): InventoryPurpose {
  if (product.inventoryPurpose) return product.inventoryPurpose;
  if (product.isSample) return 'sample';
  if (product.isPersonal) return 'personal';
  return 'working';
}
