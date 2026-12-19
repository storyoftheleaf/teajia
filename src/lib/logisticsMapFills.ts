// Which logistics map fields are kept in the shop, shared by the map page and
// the worker (Adrian, 2026-12-16). One key per field, named the way the map
// names it: `<route>:<field>`, `place:<id>:hub`, `border:<key>:paper`,
// `lane:<id>:answer`, `parcel:via`, `parcel:tracking`, `way:<lane>:<way>:story`. A rate is a what-if on
// one device (prices change only in Shipping rates), a bill photo stays on the
// device, and a seller's place saves to their contact instead.

const ID = '[a-z0-9][a-z0-9_.-]{0,80}';
const KEY_SHAPES: RegExp[] = [
  new RegExp(`^(?:svc:|lane:)?${ID}:(?:mode|carrier|days|chal|from)$`, 'i'),
  new RegExp(`^place:${ID}:hub$`, 'i'),
  new RegExp(`^border:${ID}:paper$`, 'i'),
  new RegExp(`^lane:${ID}:answer$`, 'i'),
  /^parcel:(?:via|tracking)$/,
  // Adrian's own word on one way along a lane: used it or not, how it went.
  new RegExp(`^way:${ID}:${ID}:story$`, 'i'),
];

export function isShopFillKey(key: string): boolean {
  return typeof key === 'string' && key.length <= 120 && KEY_SHAPES.some(re => re.test(key));
}

/** The shop key for a field the map filled, or null when it stays on the device. */
export function shopFillKey(id: string, field: string): string | null {
  const key = `${id}:${field}`;
  return isShopFillKey(key) ? key : null;
}

/** Splits a shop key back into the map's id and field. */
export function splitFillKey(key: string): [string, string] {
  const i = key.lastIndexOf(':');
  return [key.slice(0, i), key.slice(i + 1)];
}
