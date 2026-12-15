import { COMPASS_STRUCTURED_COLUMNS, readCompassStructuredPatch } from '../../src/lib/curateStructuredFields';
import { refreshedCurrencyName } from './exchangeRateFeed';
import { readPhotoRoles } from '../../src/lib/photoPlaces';
import {
  CANONICAL_IMPORT_FIELDS,
  canonicalImportToCompassValues,
  normalizeCanonicalImportRecord,
} from './curateImportCanonical';

export const COMPASS_JSON_COLUMNS = new Set(['tasting', 'photos', 'photo_roles', 'audio_clips', 'route_quotes', 'tasting_history']);
export const COMPASS_DECISIONS = new Set(['considering', 'selected', 'passed_on']);
export const COMPASS_SAMPLE_STATES = new Set(['requested', 'received', 'tasted']);
export const COMPASS_COLUMNS = [
  ...COMPASS_STRUCTURED_COLUMNS,
  'name', 'given_name', 'chinese_name', 'type', 'form', 'year', 'season', 'storage',
  'origin_country', 'origin_region', 'classification', 'cultivar', 'producer', 'description',
  'tea_key', 'price_amount', 'price_currency', 'price_per_unit_grams',
  'category', 'teaware_category', 'material', 'clay_type', 'material_note', 'sell_price', 'tasting_history', 'capacity_ml', 'quantity', 'era',
  'vendor_id', 'vendor_name', 'shop_name', 'transport_mode', 'linked_customer_id', 'notes', 'tasting', 'photos', 'photo_roles', 'audio_clips',
  'status', 'buy_quantity_grams', 'buy_quantity_units', 'buy_total', 'verdict', 'decision', 'sample_state', 'sample_set_id', 'session_id',
  'journey_id', 'visit_id',
  'draft_product_id', 'source_entry_id', 'created_at', 'updated_at',
] as const;
export type CompassColumn = typeof COMPASS_COLUMNS[number];

export function encodeCompassValue(column: CompassColumn, value: unknown): unknown {
  if (!COMPASS_JSON_COLUMNS.has(column) || value == null || typeof value === 'string') return value ?? null;
  return JSON.stringify(value);
}

export function decodeCompassWrite(body: Record<string, unknown>, rejectUnknown: boolean):
  | { values: Partial<Record<CompassColumn, unknown>> }
  | { unknownField: string }
  | { invalidDecision: true }
  | { invalidSampleState: true } {
  const allowed = new Set<string>(COMPASS_COLUMNS);
  const ownership = new Set(['id', 'user_id', 'account_id']);
  const unknown = Object.keys(body).find(key => !allowed.has(key) && !ownership.has(key));
  if (rejectUnknown && unknown) return { unknownField: unknown };
  if (body.decision !== undefined && body.decision !== null && !COMPASS_DECISIONS.has(String(body.decision))) {
    return { invalidDecision: true };
  }
  if (body.sample_state !== undefined && body.sample_state !== null && !COMPASS_SAMPLE_STATES.has(String(body.sample_state))) {
    return { invalidSampleState: true };
  }
  const structured = readCompassStructuredPatch(body, refreshedCurrencyName);
  const values: Partial<Record<CompassColumn, unknown>> = {};
  for (const column of COMPASS_COLUMNS) {
    if (body[column] === undefined) continue;
    // Photo places: only known places on a URL are kept (src/lib/photoPlaces.ts).
    if (column === 'photo_roles') { values[column] = body[column] === null ? null : encodeCompassValue(column, readPhotoRoles(body[column])); continue; }
    values[column] = encodeCompassValue(column, Object.prototype.hasOwnProperty.call(structured, column) ? (structured as Record<string, unknown>)[column] : body[column]);
  }
  return { values };
}

// Import review may carry parser internals and server-owned fields. Select only
// fields that are meaningful evidence on a newly accepted Compass entry.
const IMPORT_COMPASS_COLUMNS = new Set<CompassColumn>([
  'chinese_name', 'type', 'form', 'year', 'season', 'storage', 'origin_country', 'origin_region',
  'classification', 'description', 'tea_key',
  'price_amount', 'price_currency', 'price_per_unit_grams', 'category', 'teaware_category',
  'material', 'capacity_ml', 'quantity', 'era', 'vendor_id', 'vendor_name', 'tasting',
  'buy_quantity_grams', 'buy_quantity_units', 'buy_total', 'decision',
]);

const CANONICAL_COMPASS_SOURCES: Partial<Record<CompassColumn, readonly (typeof CANONICAL_IMPORT_FIELDS)[number][]>> = {
  name: ['englishName'],
  chinese_name: ['originalName', 'chineseName'],
  category: ['category'],
  type: ['type'],
  classification: ['classification'],
  form: ['form'],
  year: ['year'],
  origin_country: ['originCountry'],
  origin_region: ['originRegion'],
  description: ['description'],
  notes: ['processingNotes', 'sourceExcerpt'],
  vendor_id: ['vendorResolution'],
  vendor_name: ['vendorResolution'],
  price_amount: ['priceAmountExact', 'lineCostExact', 'unitCostExact'],
  price_currency: ['currency'],
  price_per_unit_grams: ['packWeight', 'weightUnit', 'totalQuantityGrams', 'unitCostExact'],
  buy_quantity_grams: ['totalQuantityGrams'],
  buy_quantity_units: ['totalUnits'],
  buy_total: ['lineCostExact'],
};

export function compassValuesFromImport(parsed: Record<string, unknown>): Partial<Record<CompassColumn, unknown>> {
  const candidate = Object.fromEntries(Object.entries(parsed).filter(([key]) => IMPORT_COMPASS_COLUMNS.has(key as CompassColumn)));
  const decoded = decodeCompassWrite(candidate, true);
  const legacyValues = 'values' in decoded ? decoded.values : {};
  const canonicalInput = Object.fromEntries(CANONICAL_IMPORT_FIELDS
    .filter(field => Object.prototype.hasOwnProperty.call(parsed, field))
    .map(field => [field, parsed[field]]));
  const canonicalValues = canonicalImportToCompassValues(normalizeCanonicalImportRecord(canonicalInput));
  for (const [column, sourceFields] of Object.entries(CANONICAL_COMPASS_SOURCES)) {
    const canonicalWasSupplied = sourceFields.some(field => Object.prototype.hasOwnProperty.call(canonicalInput, field));
    if (canonicalWasSupplied && !Object.prototype.hasOwnProperty.call(canonicalValues, column)) {
      canonicalValues[column as CompassColumn] = null;
    }
  }
  if (!Object.prototype.hasOwnProperty.call(canonicalInput, 'category')) delete canonicalValues.category;
  // Snake-case values remain a backwards-compatible fallback. Once the reviewed
  // canonical counterpart is present, its normalized value is authoritative.
  return { ...legacyValues, ...canonicalValues };
}
