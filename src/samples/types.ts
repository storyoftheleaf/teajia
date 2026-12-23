import type { TastingData } from '../types';
import type { SampleSetApiWrite } from '../lib/api';
import type { Currency } from '../admin/types';
import type { TeaType, TeaForm, VendorDetails } from '../components/TeaCompass/types';

export type SampleStatus = 'requested' | 'received' | 'untasted' | 'tasted' | 'favorite' | 'ordering' | 'ordered' | 'passed';
export type SampleSetPurpose = 'sourcing' | 'customer-request' | 'customer-gifted' | 'event' | 'panel';
export type TastingVerdict = 'love' | 'like' | 'neutral' | 'pass';

export interface SampleTasting {
  id: string;
  tasterId: string;           // 'admin' or customer token/id
  tasterName?: string;
  tasting: TastingData;
  rating?: number;            // 1-10
  verdict: TastingVerdict;
  wouldBuy: boolean;
  personalNote?: string;
  createdAt: string;
}

export interface TeaSample {
  id: string;
  /** Owning tenant once persisted; absent only for legacy/offline drafts. */
  accountId?: string;

  // Identity (printed on label — NO source info)
  name: string;
  chineseName?: string;
  type?: TeaType;
  form?: TeaForm;
  year?: number;
  originRegion?: string;

  // Source (internal only — NEVER on labels)
  sourceId?: string;
  sourceName?: string;
  sourceContact?: VendorDetails;

  // Linkages
  teaKey?: string;             // Normalised identity key — used to aggregate reviews across accounts/locations
  productId?: string;          // If maps to existing inventory item
  compassEntryId?: string;     // If captured via Tea Compass
  inventoryHoldingProductId?: string; // Physical stock this portion came from; distinct from product graduation
  lastHoldingUseAt?: string;   // Last explicit SAMPLE_USE ledger confirmation
  holdingUsePendingIdempotencyKey?: string;
  holdingUsePendingQuantity?: number;
  holdingUsePendingExpectedBalance?: number;
  holdingUsePendingProductId?: string;
  holdingUsePendingSource?: { note: string; compassEntryId?: string };
  completedHoldingMovement?: {
    id: string;
    idempotencyKey: string;
    productId: string;
    quantity: number;
    afterBalance?: number;
    recordedAt: string;
  };

  // Set grouping
  setId: string;

  // Tasting
  tastings: SampleTasting[];

  // Status
  status: SampleStatus;
  grams: number | null;       // null until weighed. A measured zero is an empty portion.

  // Meta
  notes?: string;             // Admin private notes
  photos: string[];
  createdAt: string;
  updatedAt: string;
  createdBy: 'admin' | 'customer';
  synced: boolean;
}

export interface SampleSet {
  id: string;
  /** Owning tenant once persisted; absent only for legacy/offline drafts. */
  accountId?: string;
  name: string;               // "March 2026 — Wuyi trip"
  sourceId?: string;
  sourceName?: string;
  sampleIds: string[];
  purpose: SampleSetPurpose;
  sharedWith?: string[];       // Customer tokens
  panelAccountIds?: string[];  // Account IDs invited to taste as a panel
  notes?: string;
  archived?: boolean;
  // A local gift label belongs to one staff member. The API has no recipient fields.
  customerUserId?: string;
  customerId?: string;
  customerName?: string;    // Denormalized customer name
  createdAt: string;
  updatedAt: string;
  synced?: boolean;
  // Keep the original request across a lost reply, even if the draft changes.
  pendingCreate?: {
    userId: string | null;
    request: SampleSetApiWrite;
    attemptedUpdate?: SampleSetApiWrite;
    conflict?: { shopName?: string };
  };
}

// Helper to create empty sample
export function createEmptySample(setId: string, defaults?: {
  sourceName?: string;
  sourceId?: string;
  type?: TeaType;
  inventoryHoldingProductId?: string;
}): TeaSample {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    name: '',
    setId,
    sourceId: defaults?.sourceId,
    sourceName: defaults?.sourceName,
    type: defaults?.type,
    inventoryHoldingProductId: defaults?.inventoryHoldingProductId,
    tastings: [],
    status: 'untasted',
    grams: null,
    photos: [],
    createdAt: now,
    updatedAt: now,
    createdBy: 'admin',
    synced: false,
  };
}

// Helper to create empty sample set
export function createEmptySampleSet(defaults?: {
  sourceId?: string;
  sourceName?: string;
  purpose?: SampleSetPurpose;
}): SampleSet {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    name: '',
    sourceId: defaults?.sourceId,
    sourceName: defaults?.sourceName,
    sampleIds: [],
    purpose: defaults?.purpose || 'sourcing',
    createdAt: now,
    updatedAt: now,
    synced: false,
  };
}

// Default gram presets for samples (smaller than buying amounts)
export const SAMPLE_GRAM_PRESETS = [5, 8, 10, 15, 20, 25, 50];

// Verdict display config
export const VERDICT_CONFIG: Record<TastingVerdict, { label: string; color: string }> = {
  love: { label: 'Love it', color: 'text-tea-readgold' },
  like: { label: 'Like it', color: 'text-tea-leaf' },
  neutral: { label: 'Neutral', color: 'text-tea-text-sec' },
  pass: { label: 'Pass', color: 'text-tea-text-dim' },
};

export function hasBeenTasted({ status }: Pick<TeaSample, 'status'>) {
  return !['requested', 'received', 'untasted'].includes(status);
}

// Status display config
export const SAMPLE_STATUS_CONFIG: Record<SampleStatus, { label: string; color: string }> = {
  requested: { label: 'Requested', color: 'bg-tea-surface text-tea-text-sec' },
  received: { label: 'Received', color: 'bg-tea-accent-sub text-tea-gold' },
  untasted: { label: 'Untasted', color: 'bg-tea-surface text-tea-text-sec' },
  tasted: { label: 'Tasted', color: 'bg-tea-accent-sub text-tea-gold' },
  favorite: { label: 'Favorite', color: 'bg-tea-gold/10 text-tea-gold' },
  ordering: { label: 'To Order', color: 'bg-tea-gold-lt/10 text-tea-gold-lt' },
  ordered: { label: 'Ordered', color: 'bg-tea-gold/15 text-tea-gold' },
  passed: { label: 'Passed', color: 'bg-tea-surface text-tea-text-dim' },
};

export const SAMPLE_STATUSES = Object.keys(SAMPLE_STATUS_CONFIG) as SampleStatus[];
