import type { CurateImportSourceKind, CurateImportSource, CurateImportItem, CurateImportItemUpdate, CurateImportBatch, CurateImportVendorGroup, CurateImportFinalizeResult, CurateImportDetail, IntakeCommitPlan } from './curateImportTypes';
export type * from './curateImportTypes';
import type { FavoriteScope } from './favoriteEdits';
import type { CellarItem, CellarPlacementRequest, PublicShelf, ShelfOfferInput, ShelfSettings } from './teaChestTypes';
export type { CellarItem, CellarPlacementRequest, PublicShelf, PublicShelfItem, ShelfOfferInput, ShelfSettings, TeaChestAccount } from './teaChestTypes';
import type { ShippingPaymentNotification } from './shippingNotification';
export type { FavouriteArticle, FavouriteChestTea, FavouriteShopTea, MyFavourites } from './favouritesTypes';
import type { CustomerOrderDetail, TrackedOrder } from './orderTrackingTypes';
import { articleEditorRequest, createArticleApi, editorialRequestUrl, type ArticleEditorScope } from './articlesApi';
import { createHostingApi, createPlatformHostingApi, createTablesApi, type HostReach } from './hostingApi';
import { createFavouritesApi } from './favouritesApi';
import { createStockMovementsApi, createStockPlacesApi } from './stockPlacesApi';
import { createCirclesApi } from './circlesApi';
import { createHostTokensApi } from './hostTokensApi';
import { fewHostsOpen } from './fewHosts';
import { anyoneHostsOpen } from './anyoneHosts';
export type { HostedTableCreated, HostedTableDetail, HostedTableDoor, HostedTableInput, HostedTableSummary, HostingStatus, HostReach, SpaceAsk, SpaceAskState } from './hostingApi';
import { createMemberRecordsApi, createCompassInviteApi } from './memberRecordsApi';
export type { ReceivedTeaCard, PrivateSessionReflection } from './memberRecordsApi';
import type { VendorProductSale } from './vendorSalesTypes';
export type { VendorProductSale } from './vendorSalesTypes';
import type { FreightBill } from './logisticsTypes';
import type { LogisticsAddress, LogisticsAddressInput, LogisticsTracking, LogisticsService, LogisticsServiceInput, LogisticsOrder, LogisticsOrderInput, LogisticsShipment, LogisticsShipmentInput, LogisticsShipmentUpdate, LogisticsReceiveInput, StudioReceiptReferral, StudioReceiptReferralInput } from './logisticsTypes';
import type { InventoryReceipt } from '../admin/types';
import { requestPolicy, waitForRetry, READ_BUDGET_MS, TIMEOUT_RETRY_MAX } from './apiTransport';
import { createServiceAvailabilityGuard, shouldReportServiceIncident } from './serviceAvailability';
import type { ShippingRoute } from '../components/shared/routeFreight';
import type { SupplierFreightBill, SupplierRenamePreview } from '../components/shared/supplierSheetTypes';
import type { Account, AccountApplication, AccountMember, AccountMembership, AccountRole, AdminContributor, Bundle, ContributorOption, ContributorWrite, CurateReceiptProposal, PlatformRole, ReviewedDbArticle, TastingData } from '../types';
import type {
  FavoriteWrite,
  PaymentMethod,
  PaymentMethodWrite,
  ProfileFavorite,
  PublicFavoritesResponse,
  PublicPaymentMethodsResponse,
  PayAccessGrant,
  PayAccessResponse,
  PayAccessTable,
  InvoicePayLinkShare,
  SelfProfileResponse,
  SelfProfileUpdate,
} from '../components/profile/types';
import type { CompassDecision, CurateJourney, CurateVisit } from '../components/TeaCompass/types';
import type { WisdomEntryKind } from '../wisdom/types';

import { takeEarlyRead } from './earlyRead';
import { normalizePaymentMethod, publicPaymentMethodsFrom } from './paymentMethodRows';

export interface WisdomVerificationReceipt {
  entry_kind: WisdomEntryKind;
  entry_id: string;
  content_hash: string;
  verified_at: string;
}

import type {
  CreateTeaReferenceIssueInput,
  CreateTeaReferenceIssueResponse,
  ListTeaReferenceIssuesResponse,
  ResolveTeaReferenceIssuesResponse,
} from '../wisdom/reference/issues';

export type PublicWisdomNodeType = 'cultivar' | 'region' | 'tea_type' | 'producer' | 'mark' | 'style' | 'named_tea';
export interface PublicWisdomNodeState {
  node_type: PublicWisdomNodeType;
  node_id: string;
  public_state: 'hidden' | 'public' | 'inherit';
  is_public: boolean;
}

type CompassWrite = Record<string, unknown> & { decision?: CompassDecision | null };
export interface CompassSyncResult {
  synced: number;
  syncedIds: string[];
  conflicts: string[];
}

export type SalesOwnerShareType = 'percent' | 'fixed';
export interface SalesGrant {
  id: string;
  account_id: string;
  product_id: string;
  seller_user_id: string;
  seller_name?: string;
  granted_by_user_id: string;
  granted_by_name?: string;
  price_floor: number | null;
  owner_share_type: SalesOwnerShareType;
  owner_share_value: number;
  quantity_limit: number | null;
  starts_at: string | null;
  expires_at: string | null;
  revoked_at: string | null;
  created_at: string;
  updated_at: string;
}
export interface SalesGrantWrite {
  product_id: string;
  seller_user_id: string;
  price_floor?: number | null;
  owner_share_type?: SalesOwnerShareType;
  owner_share_value?: number;
  quantity_limit?: number | null;
  starts_at?: string | null;
  expires_at?: string | null;
}
export interface EligibleSalesProduct {
  quantity_unit?: 'g' | 'unit';
  product_id: string;
  product_name: string;
  owner_id: string | null;
  owner_name: string | null;
  physical_quantity: number;
  held_quantity: number;
  available_quantity: number;
  price_floor: number | null;
  grant_id: string | null;
  permission_reason: 'account_owner' | 'location_stock' | 'own_stock' | 'active_grant';
  /** The tea's code, e.g. "V1T2", when it came from a Curate tea with a numbered vendor. */
  short_code?: string | null;
  vendor_name?: string | null;
}
export interface SalesSettlement {
  id: string;
  account_id: string;
  invoice_id: string;
  invoice_number?: string | null;
  line_item_id: string;
  product_id: string | null;
  product_name?: string | null;
  stock_owner_user_id: string | null;
  stock_owner_name?: string | null;
  seller_user_id: string;
  seller_name?: string;
  grant_id: string | null;
  gross_amount: number;
  owner_amount: number;
  seller_amount: number;
  status: 'owed' | 'paid' | 'reversed';
  reversed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface InvoiceAttribution {
  invoice_id: string;
  seller_name: string | null;
  payment_recipient_name: string | null;
  payment_recipient_kind: 'person' | 'account' | 'mixed' | 'none' | 'unrecorded';
  fulfilled_by_name: string | null;
  fulfilled_at: string | null;
  settlement_visibility: 'full' | 'participant' | 'restricted';
  items: Array<{
    line_item_id: string;
    product_id: string | null;
    stock_owner_name: string | null;
    settlement_status: 'owed' | 'paid' | 'reversed' | null;
  }>;
}

export interface AdminEventPostSession extends Record<string, unknown> {
  id: string | null;
  event_id: string;
  tea_ledger: unknown | null;
  playlist_url: string | null;
  gallery_images: string[];
  session_notes: string | null;
  host_notes: string | null;
  host_changes: string | null;
  energy: string | null;
  shared_tasting_notes: string[];
}

export type InquiryStatus = 'new' | 'seen' | 'replied' | 'closed';

export interface InquiryItem {
  id?: string;
  name: string;
  category?: string;
  storeSlug?: string;
  quantityGrams?: number;
  packGrams?: number;
  packs?: number;
  qty?: number;
  pricePerGram?: number;
  totalPrice?: number;
}

// The worker resolves the private transfer link. No matching method means no payment button.
export interface InvoicePayment {
  recipient_slug: string | null;
  recipient_name: string | null;
  pay_url: string | null;
  bali?: import('./baliOrder').BaliOrder;
  has_methods: boolean;
  /** Line items plus shipping, in USD. There is no total column on invoices. */
  total_usd: number;
  /** Sum of CONFIRMED payments only. A customer's report is never counted here. */
  paid_usd: number;
  /** Approved Tea Credit already applied to the balance. */
  credit_usd?: number;
  /** Outstanding book balance. Bali payment links use the locked rupiah total. */
  outstanding_usd: number;
  /** Reports the customer has sent that are still waiting to be confirmed. */
  claims_pending: number;
  /** Distinct teas on the invoice, teaware excluded. */
  tea_line_count?: number;
  /** The current checkout stock reservation, when applicable. */
  payment_deadline?: string;
  hold_expired?: boolean;
}

/**
 * Where an order actually stands, in the words the customer reads.
 *
 * DERIVED worker-side from what is true (whether the request became an order,
 * that order's status, what the ledger says is outstanding, and whether it has
 * been sent), not read off a status word somebody has to remember to change.
 * The old tracking page read the operator's own filing column and so could say
 * "inquiry received" about a parcel already in the post.
 *
 * `label` and `detail` are written once, in the worker. No surface writes its
 * own words for a stage, and none falls back to a status word when `journey` is
 * missing: it renders no stage at all instead.
 */
export interface OrderJourney {
  stage: 'received' | 'confirmed' | 'awaiting_payment' | 'part_paid'
       | 'paid' | 'sent' | 'closed';
  /** What the customer reads. */
  label: string;
  /** One supporting line, or null. */
  detail: string | null;
  /** When this stage began, ISO. */
  at: string | null;
}

export type { AttentionItem, AttentionResponse } from './attentionTypes';
import type { AttentionResponse } from './attentionTypes';

/**
 * One row of `invoice_payments`, the record of a single payment against an order.
 *
 * Two kinds of row land here and the difference is the point of the feature.
 * `claimed_by: 'customer'` with `status: 'claimed'` is a REPORT: the customer
 * said they sent a transfer, and nothing about what the order is owed has
 * changed. `claimed_by: 'operator'` with `status: 'confirmed'` is money that
 * was seen to arrive. Only confirmed rows count toward `paid_usd`.
 */
export type InvoicePaymentStatus = 'claimed' | 'confirmed' | 'rejected';
export type InvoicePaymentSource = 'customer' | 'operator';

export interface InvoicePaymentRecord {
  id: string;
  invoice_id: string;
  account_id: string;
  amount_usd: number;
  amount_original?: number | null;
  currency?: string | null;
  payment_method_id?: string | null;
  method_label?: string | null;
  reference?: string | null;
  note?: string | null;
  status: InvoicePaymentStatus;
  claimed_by: InvoicePaymentSource;
  claimed_at: string;
  confirmed_by_user_id?: string | null;
  confirmed_at?: string | null;
  created_at: string;
}

/** What every ledger write hands back: the recomputed state of the invoice. */
export interface InvoicePaymentOutcome {
  payment_status: 'unpaid' | 'partial' | 'paid';
  total_usd: number;
  paid_usd: number;
  outstanding_usd: number;
  claims_pending: number;
}

/** Body of POST /api/invoices/:id/payments, an operator recording money by hand. */
export interface RecordPaymentInput {
  amount_usd: number;
  request_id?: string;
  method_label?: string;
  reference?: string;
  note?: string;
}

/**
 * An ordinary claim defaults to the outstanding balance. A Bali claim
 * must include the accepted revision, exact amount and IDR currency.
 */
export interface PaymentClaimInput {
  revision?: number;
  invoice_id?: string;
  request_id?: string;
  amount?: number;
  currency?: string;
  method?: string;
  reference?: string;
  note?: string;
}

export interface PaymentClaimResult {
  claim_id: string;
  claims_pending: number;
}

export interface InquiryRecord {
  bali?: import('./baliOrder').BaliOrder;
  id: string;
  account_id: string;
  name: string;
  email: string;
  phone: string | null;
  items: InquiryItem[];
  total_usd: number;
  currency: string;
  message: string | null;
  source: string;
  ref_number: string | null;
  status: InquiryStatus;
  created_at: string;
  updated_at?: string | null;
  // Set once the request has been turned into a Draft invoice.
  converted_invoice_id?: string | null;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  actor_id: string;
  actor_email: string;
  target_type: string;
  target_id: string;
  details: string; // JSON string
  created_at: string;
  // account_id = the account the action targets (or NULL for platform-wide).
  // actor_account_id = the account context the actor was operating in when
  // the action fired. When these differ, the actor was acting cross-account.
  account_id?: string | null;
  actor_account_id?: string | null;
}

export interface PlatformUser {
  id: string;
  email: string;
  name: string;
  username?: string | null;
  platform_role: PlatformRole;
  created_at: string;
  shelf_enabled?: boolean;   // stock spine step 5, public shelf granted
  shelf_slug?: string | null;
  /** They have opened a Tea Chest, so Adrian can decide whether they may sell. */
  has_tea_chest?: boolean;
  may_sell?: boolean;
  /** Launch 2: Adrian lets this person open tables by link. Only sent while Launch 2 is open. */
  may_host?: boolean;
  host_approved_at?: string | null;
  /** Launch 3: when Adrian stopped this person's hosting. Only sent while Launch 2 is open. */
  hosting_stopped_at?: string | null;
  /** Launch 3 (J10): how far this host's open tables are shown. Sent to the platform owner alone, while Launch 3 is open. */
  host_reach?: HostReach;
  memberships: { account_id: string; role: string }[];
}

export interface PlatformAccount {
  id: string;
  slug: string;
  name: string;
  location_city?: string;
  location_country?: string;
  is_platform_owner: boolean;
  public_enabled: boolean;
  status: 'active' | 'suspended';
  trust_tier: 'basic' | 'verified' | 'partner';
  member_count: number;
  features: Record<string, boolean>;
  kind?: 'platform' | 'location' | 'master';
  account_kind?: 'platform' | 'location' | 'master';
}

// Stock spine step 3: one row of the all-locations master view (the movement).
export interface PlatformStockRow {
  id: string;
  type: string;
  given_name: string | null;
  product_name: string | null;
  chinese_name: string | null;
  year: number | null;
  origin_country: string | null;
  origin_region: string | null;
  stock_grams: number | null;
  quantity_units: number | null;
  status: string;
  is_public: number;
  shown_in_shop: number;
  image_url: string | null;
  fixed_retail_price_usd: number | null;
  created_at: string;
  account_id: string;
  account_name: string;
  account_slug: string;
  location_city: string | null;
  location_country: string | null;
  is_platform_owner: number;
  owner_user_id: string | null;
  owner_name: string | null;
  owner_email: string | null;
}

export interface PurchaseArrivalHistory {
  id: string;
  line_id: string;
  product_id: string;
  quantity: number;
  unit: 'g' | 'unit';
  balance_after: number;
  recorded_at: string;
  recorded_by: string | null;
  note: string | null;
}

/** The same tracking read model returned to agents and the purchase screen. */
export interface PurchaseTrackingRow {
  id: string;
  invoice_draft?: {
    id: string;
    title: string | null;
    item_count: number;
    created_at: string;
    analysis_state: string;
    review_state: string;
  } | null;
  purchase: PurchaseOrder | null;
  receipt: InventoryReceipt | null;
  attention: Array<{ code: string; message: string }>;
  arrival_proposal?: {
    id: string;
    vendor_name?: string | null;
    product_name?: string | null;
    quantity?: number;
    unit?: string;
    status?: string;
    arrival_state?: string;
    acquisition_state?: string | null; compass_entry_id?: string | null; tea_name?: string | null; // ordered | in_transit; Curate tea
  } | null;
  history: PurchaseArrivalHistory[];
  source_document: { import_id: string; title: string | null } | null;
}

export interface PurchaseOrder {
  id: string;
  account_id: string;
  vendor_name: string;
  vendor_id?: string | null;
  vendor_contact?: string | null;
  receipt_id?: string | null;
  po_number?: string | null;
  create_request_key?: string | null;
  items_json: string; // JSON string of line items
  /** Null when the order could not be converted to dollars (no rate, or a tea with no price yet). */
  total_usd: number | null;
  display_currency: string;
  status: string;
  notes?: string | null;
  message_text?: string | null;
  /** The route it travels by (0043): air, sea, or null when nobody chose one. */
  ship_mode?: 'air' | 'sea' | null;
  /** The carrier's tracking number, by hand or by an agent; null is none yet. */
  tracking_number?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PurchaseOrderItem {
  product_id: string;
  product_name: string;
  quantity_grams: number;
  unit_price_usd?: number;
  id?: string;
  compass_entry_id?: string;
  quantity?: number;
  unit?: 'g' | 'unit';
  quantity_unit?: 'g' | 'unit';
  received_quantity?: number;
}

/** Where a tea came from, as a person sets it by hand on their Tea Chest (Launch 1). */
export type ChestSourceInput = { source_kind?: 'gift' | 'own' | null; source_from_name?: string | null };

import { useAppStore } from './store';
import { classifyIncident } from './incidents';
import { notifyCommerceChanged } from './refreshCommerce';

// Production talks to the API on the app's OWN origin (teajia.com /
// www.teajia.com), NOT a dedicated api.* host. The custom domain api.teajia.com
//, like *.workers.dev, is blocked/reset by the Great Firewall, so anything
// pointed at it silently fails in mainland China (sign-in, photo upload,
// transcription, compass sync) even though the site itself loads fine. The
// `teajia.com/api/*` path is served by a Cloudflare Pages Function
// (functions/api/[[path]].ts) that forwards to the Worker edge-side, so calls
// ride the one hostname that stays reachable in China. Using the live origin
// (rather than a bare '') keeps API_URL truthy so the "Continue with Google"
// surfaces still render. Dev honors VITE_API_URL to target a local/workers.dev API.
export function getApiOrigin(): string {
  if (import.meta.env.PROD) {
    return typeof window !== 'undefined' ? window.location.origin : 'https://www.teajia.com';
  }
  if (typeof __API_SAME_ORIGIN__ !== 'undefined' && __API_SAME_ORIGIN__ && typeof window !== 'undefined') {
    return window.location.origin;
  }
  return (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
}

export const API_URL = getApiOrigin();

// Public base URL for share links (collection links sent to recipients). These
// must point at the deployed customer site, NOT wherever the admin happens to be
// browsing, a `localhost` link is useless (and breaks over https in dev). In
// production window.location.origin is already correct; in local dev we fall
// back to the live site so a copied link actually works when sent.
const PUBLIC_SITE_URL: string = (() => {
  const configured = (import.meta.env.VITE_PUBLIC_SITE_URL as string | undefined)?.replace(/\/$/, '');
  if (configured) return configured;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  if (/localhost|127\.0\.0\.1/.test(origin)) return 'https://teajia.com';
  return origin;
})();

/** Build a public collection share link from a publication slug. */
export function collectionShareUrl(slug: string): string {
  return `${PUBLIC_SITE_URL}/c/${slug}`;
}

// Once the token has less than this many seconds left, nudge a background
// refresh on the next authenticated call. Matches the server-side threshold
// (14 days) so slide refreshes land while there's still plenty of headroom.
const PROACTIVE_REFRESH_THRESHOLD_SECONDS = 60 * 60 * 24 * 14;

/** The signed-in person's token on this device, or null. */
export function currentSignInToken(): string | null {
  return getToken();
}

function getToken(): string | null {
  try {
    if (typeof localStorage !== 'undefined') {
      const fromLocal = localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
      if (fromLocal) return fromLocal;
    }
    if (typeof sessionStorage !== 'undefined') {
      return sessionStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
    }
  } catch {
    // iOS private mode and vitest/node have no durable storage.
  }
  return null;
}

export const AUTH_TOKEN_CHANGED_EVENT = 'teajia:auth-token-changed';
export const AUTH_TOKEN_STORAGE_KEY = 'teajia_token';
let authSessionRevision = 0;
let latestAccountSwitch = 0;
type RejectedAccess = { token: string; accountId: string; bundles: Bundle[] | null };
let rejectedAccess: RejectedAccess | null = null;

// Replacing a token clears private queries and starts their reads again. If a
// route still refuses the renewed session, do not let that read renew it in a
// loop. Store no credentials, query strings, or responses.
const renewedReads = new Map<string, { reason: string | undefined; until: number }>();
const READ_RENEWAL_WINDOW_MS = 30_000;

function advanceAuthSession() {
  authSessionRevision++;
  renewedReads.clear();
}

export function observeExternalAuthChange() {
  advanceAuthSession();
}

function announceTokenChange() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(AUTH_TOKEN_CHANGED_EVENT));
}

export function setToken(token: string, refreshing = false) {
  rejectedAccess = null;
  if (!refreshing) advanceAuthSession();
  // Persist to localStorage so sessions survive browser restarts and deploys.
  // iOS Safari private mode / strict ITP can throw on localStorage.setItem, so
  // fall back to sessionStorage so the session at least survives the tab.
  try {
    localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
    sessionStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
  } catch {
    try {
      sessionStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
    } catch { /* storage fully blocked, session cannot be persisted */ }
  }
  decodedClaims = undefined;
  announceTokenChange();
}

export function clearToken() {
  rejectedAccess = null;
  advanceAuthSession();
  try { localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY); } catch { /* ignore */ }
  try { sessionStorage.removeItem(AUTH_TOKEN_STORAGE_KEY); } catch { /* ignore */ }
  decodedClaims = undefined;
  announceTokenChange();
}

export type PendingSignup = {
  email: string;
  signupToken: string;
  expiresAt: number;
  recoverableUntil: number;
};

const PENDING_SIGNUP_STORAGE_KEY = 'teajia_pending_signup';
const PENDING_SIGNUP_TTL_MS = 10 * 60 * 1000;
const PENDING_SIGNUP_RECOVERY_MS = 24 * 60 * 60 * 1000;

function persistPendingSignup(pending: PendingSignup): PendingSignup {
  try { sessionStorage.setItem(PENDING_SIGNUP_STORAGE_KEY, JSON.stringify(pending)); } catch { /* recovery remains in-memory */ }
  return pending;
}

export function clearPendingSignup() {
  try { sessionStorage.removeItem(PENDING_SIGNUP_STORAGE_KEY); } catch { /* ignore blocked storage */ }
}

export function restorePendingSignup(): PendingSignup | null {
  let raw: string | null = null;
  try { raw = sessionStorage.getItem(PENDING_SIGNUP_STORAGE_KEY); } catch { return null; }
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<PendingSignup>;
    if (typeof parsed.email !== 'string' || typeof parsed.signupToken !== 'string'
      || typeof parsed.expiresAt !== 'number' || typeof parsed.recoverableUntil !== 'number') {
      clearPendingSignup();
      return null;
    }
    const pending = parsed as PendingSignup;
    if (pending.recoverableUntil <= Date.now()) {
      clearPendingSignup();
      return null;
    }
    return pending;
  } catch {
    clearPendingSignup();
    return null;
  }
}

export function hasToken(): boolean {
  return !!getToken();
}

// ── Decoded-claims cache ──────────────────────────────────────────────────
// Decoding the JWT payload on every request (authHeaders is called for every
// authenticated fetch) is wasteful. We cache the decoded object in module
// scope and key it by the token itself, which another tab may update.
let decodedClaims: { token: string; claims: Record<string, unknown> } | undefined;

/** Return decoded JWT claims from the module-level cache (or decode on first call). */
function getDecodedClaims(): Record<string, unknown> | null {
  const token = getToken();
  if (!token) return null;
  if (decodedClaims?.token === token) return decodedClaims.claims;
  try {
    const [, payload] = token.split('.');
    if (!payload) return null;
    const claims = JSON.parse(b64decodeUtf8(payload)) as Record<string, unknown>;
    decodedClaims = { token, claims };
    return claims;
  } catch {
    return null;
  }
}

export const isConfigured = !!API_URL;

/** Check whether the stored JWT is expired (with 60s buffer). */
export function isTokenExpired(): boolean {
  const claims = getTokenClaims();
  if (!claims?.exp) return false; // No expiry claim, let server decide
  return Date.now() >= claims.exp * 1000 - 60_000;
}

/** True when the stored token is valid but within 14 days of expiry. */
export function shouldProactivelyRefreshToken(): boolean {
  const claims = getTokenClaims();
  if (!claims?.exp) return false;
  const secondsLeft = claims.exp - Math.floor(Date.now() / 1000);
  return secondsLeft > 0 && secondsLeft < PROACTIVE_REFRESH_THRESHOLD_SECONDS;
}

/** True when the session in this browser can be sent as it is: present, in date, and not close to its end. */
export function sessionReadyToSend(): boolean {
  return hasToken() && !isTokenExpired() && !shouldProactivelyRefreshToken();
}

function authHeaders(): Record<string, string> {
  // NOTE: we intentionally do NOT clear the token preemptively here. Clearing
  // before we've actually tried the server means a brief clock skew or a
  // near-expiry call immediately logs the user out. Instead the request is
  // sent; if the server says 401 we attempt a refresh (authedFetch). If
  // the refresh also fails, only then do we clear. Background refreshes are
  // scheduled by `maybeScheduleBackgroundRefresh` when we're inside the
  // threshold.
  maybeScheduleBackgroundRefresh();
  const currentToken = getToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (currentToken) {
    headers['Authorization'] = `Bearer ${currentToken}`;
    // Inject active account header from the JWT's active_account_id claim.
    // Reading directly from the decoded JWT avoids a Zustand hydration race:
    // if the store hasn't initialised yet the header would silently be absent,
    // causing every early API call to hit the wrong account context.
    const claims = getDecodedClaims();
    const activeAccountId = typeof claims?.active_account_id === 'string' ? claims.active_account_id : null;
    if (activeAccountId) {
      headers['X-Teajia-Account'] = activeAccountId;
    } else {
      // JWT doesn't carry active_account_id (e.g. very old token shape), so
      // fall back to Zustand state. Log so we know it happened.
      try {
        const storeAccountId = useAppStore.getState().activeAccountId;
        if (storeAccountId) {
          console.warn('[api] X-Teajia-Account: JWT claim absent, falling back to Zustand state');
          headers['X-Teajia-Account'] = storeAccountId;
        }
      } catch { /* store not ready, header omitted */ }
    }
  }
  return headers;
}

const PRODUCT_CATALOG_UPDATE_FIELDS = new Set([
  'product_name', 'given_name', 'chinese_name', 'type', 'form', 'origin', 'origin_country',
  'origin_region', 'year', 'harvest', 'altitude', 'cultivar', 'processing', 'format',
  'material', 'capacity_ml', 'teaware_category', 'description', 'notes', 'tags', 'moods',
  'tasting_notes', 'brewing_notes', 'tasting', 'tasting_source', 'lore', 'processing_notes',
  'terroir', 'mood', 'experience', 'image_url', 'additional_images', 'bag_photo_url',
  'piece_weight_g', 'sold_in_whole_units',
  'tea_key', 'source_compass_entry_id',
]);

const PRODUCT_STOCK_UPDATE_FIELDS = new Set([
  'stock', 'stock_unit', 'stock_grams', 'low_stock_threshold', 'recheck_stock',
  'stock_verified_at', 'in_transit', 'in_transit_grams', 'in_transit_eta',
  'session_reserve_grams', 'inventory_purpose', 'stock_known_at', 'quantity_units',
]);

const PRODUCT_COMMERCIAL_UPDATE_FIELDS = new Set([
  'price', 'cost', 'cost_amount', 'cost_currency', 'shipping_rate_per_kg', 'freight_service_id',
  'quantity_purchased', 'markup_multiplier', 'fixed_retail_price_usd',
  'price_per_gram_usd', 'wholesale_price', 'vendor', 'vendor_id', 'vendor_url',
  'can_reorder',
]);

const PRODUCT_PUBLICATION_UPDATE_FIELDS = new Set([
  'status', 'is_public', 'catalog_visible', 'is_featured', 'is_curated',
  'show_wisdom', 'is_custom_wisdom', 'is_personal', 'is_sample', 'sold_out_at',
]);

function splitProductUpdateByDomain(data: Record<string, any>): {
  catalog: Record<string, any>;
  stock: Record<string, any>;
  commercial: Record<string, any>;
  publication: Record<string, any>;
} {
  const groups = {
    catalog: {} as Record<string, any>,
    stock: {} as Record<string, any>,
    commercial: {} as Record<string, any>,
    publication: {} as Record<string, any>,
  };

  const unknown: string[] = [];

  for (const [key, value] of Object.entries(data)) {
    if (PRODUCT_CATALOG_UPDATE_FIELDS.has(key)) groups.catalog[key] = value;
    else if (PRODUCT_STOCK_UPDATE_FIELDS.has(key)) groups.stock[key] = value;
    else if (PRODUCT_COMMERCIAL_UPDATE_FIELDS.has(key)) groups.commercial[key] = value;
    else if (PRODUCT_PUBLICATION_UPDATE_FIELDS.has(key)) groups.publication[key] = value;
    else unknown.push(key);
  }

  if (unknown.length > 0) {
    throw new ApiError('Unsupported fields for this product update', 400, {
      code: 'validation_failed', details: { fields: unknown },
    });
  }

  return groups;
}

async function putProductUpdate(id: string, suffix: string, data: Record<string, any>) {
  return authedFetch(`${API_URL}/api/products/${id}${suffix}`, {
    method: 'PUT',
    body: JSON.stringify(data),
    retryTimeouts: true,
  });
}

async function updateProductByDomain(id: string, data: Record<string, any>) {
  const groups = splitProductUpdateByDomain(data);
  let result: any = { success: true };
  if (Object.keys(groups.catalog).length > 0) result = await putProductUpdate(id, '/catalog', groups.catalog);
  if (Object.keys(groups.stock).length > 0) result = await putProductUpdate(id, '/stock', groups.stock);
  if (Object.keys(groups.commercial).length > 0) result = await putProductUpdate(id, '/commercial', groups.commercial);
  if (Object.keys(groups.publication).length > 0) result = await putProductUpdate(id, '/publication', groups.publication);
  return result;
}

// ── Silent refresh machinery ──────────────────────────────────────────────
// Coordinates ongoing refresh calls so many concurrent requests don't each
// fire their own refresh when a page first loads a stale token.
//
// 'refreshed'    , new token issued and stored; retry the original call
// 'rejected'     , server explicitly rejected the token (non-2xx); log out
// 'network_error', couldn't reach the refresh endpoint; keep existing token
// 'stale_membership', the reply still carries access the server already denied
type RefreshResult = 'refreshed' | 'rejected' | 'network_error' | 'stale_membership';

function keepsRejectedAccess(previousToken: string, newToken: string): boolean {
  if (rejectedAccess?.token !== previousToken) return false;
  const { accountId, bundles } = rejectedAccess;
  const claims = getTokenClaims(newToken);
  const membership = claims?.memberships?.find(member => member.account_id === accountId);
  if (!bundles) return claims?.active_account_id === accountId || !!membership;
  return Boolean(membership?.bundles?.some(bundle => bundles.includes(bundle)));
}

function removeRejectedAccess(memberships: AccountMembership[], rejection: RejectedAccess | null): AccountMembership[] {
  if (!rejection) return memberships;
  const { accountId, bundles } = rejection;
  if (!bundles) return memberships.filter(membership => membership.account_id !== accountId);
  return memberships.map(membership => membership.account_id === accountId
    ? { ...membership, bundles: membership.bundles?.filter(bundle => !bundles.includes(bundle)) }
    : membership);
}

let inFlightRefresh: Promise<RefreshResult> | null = null;
let lastRefreshAttemptAt = 0;

async function refreshTokenNow(): Promise<RefreshResult> {
  const token = getToken();
  if (!token) return 'rejected';
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), READ_BUDGET_MS);
  try {
    const res = await fetch(`${API_URL}/api/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      signal: controller.signal,
    });
    if (getToken() !== token) return 'network_error';
    // 5xx = server temporarily unavailable (cold start, DB blip, deployment).
    // Do NOT log the user out for a transient infrastructure error, keep the
    // existing token and let the next API call retry.
    if (res.status >= 500) return 'network_error';
    // Only the refresh route's own 401 says the session is over (bad or
    // long-expired token, deleted person, password changed). A rate limit or
    // any other refusal is not a verdict on the session: keep the person in.
    if (res.status === 401) return 'rejected';
    if (!res.ok) return 'network_error';
    // A stalled or truncated body is a transport failure, not a rejected token.
    const data = await res.json();
    if (data?.token && typeof data.token === 'string') {
      // A different person may have signed in while this refresh was in flight.
      // Never install the old session's new token over that person's session.
      if (getToken() !== token) return 'network_error';
      if (keepsRejectedAccess(token, data.token)) return 'stale_membership';
      setToken(data.token, true);
      // Refresh the Zustand store so memberships stay aligned with the JWT.
      try { hydrateAccountStateFromToken(); } catch { /* ignore */ }
      return 'refreshed';
    }
    return 'rejected';
  } catch {
    // Network error or timeout, keep the old token; next success will retry.
    return 'network_error';
  } finally {
    clearTimeout(timeoutId);
  }
}

/** Shared silent refresh; concurrent callers see the same promise. */
export function ensureTokenRefreshed(): Promise<RefreshResult> {
  if (!inFlightRefresh) {
    lastRefreshAttemptAt = Date.now();
    inFlightRefresh = refreshTokenNow().finally(() => {
      inFlightRefresh = null;
    });
  }
  return inFlightRefresh;
}

function maybeScheduleBackgroundRefresh() {
  if (!shouldProactivelyRefreshToken()) return;
  // Throttle, don't retry more than once per minute on failure, since the
  // refresh helper is best-effort and we don't want to hammer the API while
  // a Worker deploy is cycling.
  if (Date.now() - lastRefreshAttemptAt < 60_000) return;
  // Fire and forget; errors are tolerated.
  void ensureTokenRefreshed();
}

/** RequestInit plus transport behavior that must not leak into fetch(). */
export interface ApiRequestInit extends RequestInit {
  retryTimeouts?: boolean;
  timeoutMs?: number;
  background?: boolean;
  reportIncident?: boolean;
  /** Stops an offline retry or 401 refresh from sending a person's queued body under another session. */
  expectedAuth?: { accountId: string | null; userId: string; allowUnselectedAccount?: boolean };
  /**
   * The caller refreshes the dependent commerce queries itself, with the changed
   * rows already reconciled, so authedFetch does not broadcast a second, full
   * refresh (which would read the whole shelf again).
   */
  callerRefreshesCommerce?: boolean;
}

type ApiBackgroundOptions = Pick<ApiRequestInit, 'background' | 'expectedAuth'>;
export type NetworkErrorKind = 'offline' | 'unstable' | 'slow';

interface RequestIncidentContext {
  route: string;
  method: string;
  reportIncident: boolean;
  read?: { deadline: number; controller: AbortController; signal?: AbortSignal | null };
}

const responseIncidentContext = new WeakMap<Response, RequestIncidentContext>();
const retriedResponseToken = new WeakMap<Response, string | null>();

function routeFromUrl(url: string): string {
  try {
    const base = typeof window === 'undefined' ? 'https://teajia.com' : window.location.origin;
    return new URL(url, base).pathname;
  } catch {
    return url.split('?')[0] || '/unknown';
  }
}

const serviceAvailability = createServiceAvailabilityGuard();

// The shelf, search and capture screens can open the same list together.
// Share only in-flight work. A successful write invalidates all pending lists
// before its caller can refetch, even when an earlier read is still pending.
const pendingLists = new Map<string, Promise<any>>();
function sharedList(path: string, load: () => Promise<any>) {
  const key = JSON.stringify([path, getToken(), useAppStore.getState().activeAccountId]);
  const existing = pendingLists.get(key);
  if (existing) return existing;
  const pending = load().finally(() => {
    if (pendingLists.get(key) === pending) pendingLists.delete(key);
  });
  pendingLists.set(key, pending);
  return pending;
}

export async function fetchWithTimeout(url: string, options: ApiRequestInit = {}): Promise<Response> {
  const {
    background = false,
    reportIncident = true,
    retryTimeouts: retryTimeoutOption,
    timeoutMs,
    expectedAuth,
    ...requestInit
  } = options;
  const method = (requestInit.method || 'GET').toUpperCase();
  const { signal } = requestInit;
  signal?.throwIfAborted();
  const blocked = serviceAvailability.blockedResponse(url);
  if (blocked) {
    responseIncidentContext.set(blocked, { route: routeFromUrl(url), method, reportIncident: false });
    return blocked;
  }
  const { isRead, interactive, deadline, retryTimeouts, backoff, attemptTimeout } =
    requestPolicy(method, background, retryTimeoutOption, timeoutMs);
  let timeoutRetries = 0;
  let lastErr: any;
  for (let attempt = 0; attempt <= backoff.length; attempt++) {
    signal?.throwIfAborted();
    if (expectedAuth && !matchesExpectedAuth(expectedAuth)) {
      throw new Error('The signed-in person changed before this request could be sent.');
    }
    const controller = new AbortController();
    const cancel = () => controller.abort(signal?.reason);
    signal?.addEventListener('abort', cancel, { once: true });
    const timeoutId = setTimeout(() => controller.abort(), attemptTimeout(attempt));
    try {
      const response = await fetch(url, { ...requestInit, signal: controller.signal });
      if (!isRead && response.ok) pendingLists.clear();
      await serviceAvailability.observeResponse(url, response);
      signal?.throwIfAborted();
      responseIncidentContext.set(response, {
        route: routeFromUrl(url),
        method,
        reportIncident,
        read: interactive ? { deadline, controller, signal } : undefined,
      });
      return response;
    } catch (err: any) {
      signal?.throwIfAborted();
      lastErr = err;
      // Our own timeout aborts share the AbortError name.
      const isTimeout = err?.name === 'AbortError';
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      const remainingMs = deadline - Date.now();
      if (isTimeout && (!retryTimeouts || timeoutRetries >= TIMEOUT_RETRY_MAX || remainingMs <= 300)) {
        const timeoutError = new Error('Request timed out. Please try again.');
        if (!background) await dispatchNetworkError(
          'slow', timeoutError, { route: routeFromUrl(url), method }, reportIncident,
        );
        throw timeoutError;
      }
      const isNetworkError = err?.name === 'TypeError';
      if ((isNetworkError || isTimeout) && attempt < backoff.length && !(interactive && offline)) {
        clearTimeout(timeoutId);
        signal?.removeEventListener('abort', cancel);
        // A timeout already spent time waiting on the old socket.
        const delay = isTimeout ? 300 : Math.round(backoff[attempt] * (0.7 + Math.random() * 0.6));
        if (delay < remainingMs) {
          if (isTimeout) timeoutRetries++;
          const reconnect = !isTimeout && offline && typeof window !== 'undefined';
          await waitForRetry(reconnect ? Math.max(delay, 10_000) : delay, signal, reconnect);
          continue;
        }
      }
      if (!background) {
        const kind: NetworkErrorKind = isTimeout
          ? 'slow'
          : typeof navigator !== 'undefined' && navigator.onLine === false
            ? 'offline'
            : 'unstable';
        const notice = dispatchNetworkError(kind, err, { route: routeFromUrl(url), method }, reportIncident);
        // A diagnostic probe can run while the reader is already able to retry.
        if (!interactive) await notice;
      }
      if (isTimeout) {
        throw new Error('Request timed out. Please try again.');
      }
      if (isNetworkError) {
        throw new Error("Couldn't reach the server. Check your connection and try again.");
      }
      throw err;
    } finally {
      signal?.removeEventListener('abort', cancel);
      clearTimeout(timeoutId);
    }
  }
  // Loop only exits via return/throw above; this satisfies the type checker.
  throw lastErr;
}

/** Custom event name dispatched when a 401 response indicates session expiry. */
export const SESSION_EXPIRED_EVENT = 'teajia:session-expired';

/** Dispatched on a foreground transport failure. Debounced to 5s. */
export const NETWORK_ERROR_EVENT = 'teajia:network-error';
export const NETWORK_RECOVERED_EVENT = 'teajia:network-recovered';
let _lastNetworkErrorAt = 0;
let _networkErrorActive = false;
let _recoveryGeneration = 0;
let _probeCache: { checkedAt: number; reachable: boolean } | null = null;
let _probeInFlight: Promise<boolean> | null = null;
const _incidentReportedAt = new Map<string, number>();
const INCIDENT_THROTTLE_MS = 60_000;

async function probeSiteReachability(): Promise<boolean> {
  const now = Date.now();
  if (_probeCache && now - _probeCache.checkedAt < 10_000) return _probeCache.reachable;
  if (_probeInFlight) return _probeInFlight;
  _probeInFlight = (async () => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3_000);
    try {
      await fetch('/version.json?probe=1', { cache: 'no-store', signal: controller.signal });
      _probeCache = { checkedAt: Date.now(), reachable: true };
      return true;
    } catch {
      _probeCache = { checkedAt: Date.now(), reachable: false };
      return false;
    } finally {
      clearTimeout(timeoutId);
      _probeInFlight = null;
    }
  })();
  return _probeInFlight;
}

function reportClientIncident(error: unknown, context: { route: string; method: string }): void {
  if (!shouldReportServiceIncident(error)) return;
  const incident = classifyIncident(error, context);
  const now = Date.now();
  const lastReportedAt = _incidentReportedAt.get(incident.signature) ?? 0;
  if (now - lastReportedAt < INCIDENT_THROTTLE_MS) return;
  _incidentReportedAt.set(incident.signature, now);
  void api.incidents.report({ ...incident }).catch(() => {});
}

async function dispatchNetworkError(
  kind: NetworkErrorKind,
  error: unknown,
  context: { route: string; method: string },
  shouldReport: boolean,
): Promise<void> {
  const now = Date.now();
  if (now - _lastNetworkErrorAt < 5000) return;
  _lastNetworkErrorAt = now;
  const generation = _recoveryGeneration;
  if (shouldReport) reportClientIncident(error, context);
  const resolvedKind = kind === 'unstable' && await probeSiteReachability() ? 'slow' : kind;
  if (generation !== _recoveryGeneration) return;
  _networkErrorActive = true;
  window.dispatchEvent(new CustomEvent(NETWORK_ERROR_EVENT, { detail: { kind: resolvedKind } }));
}

function dispatchNetworkRecovered(): void {
  _recoveryGeneration++;
  if (!_networkErrorActive) return;
  _networkErrorActive = false;
  window.dispatchEvent(new CustomEvent(NETWORK_RECOVERED_EVENT));
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly data?: Record<string, unknown>) {
    super(message);
    this.name = 'ApiError';
  }
}

export class EmailDeliveryUnavailableError extends Error {
  constructor() {
    super('Email delivery is not configured');
    this.name = 'EmailDeliveryUnavailableError';
  }
}

/** Retry only failures that may succeed without changing the request. */
export function isTransientApiError(error: unknown): boolean {
  if (error instanceof ApiError) {
    if (error.data?.retryable === false || error.data?.code === 'database_read_budget_exceeded') return false;
    return error.status === 408 || error.status === 429 || error.status >= 500;
  }
  if (!(error instanceof Error)) return false;
  return /timed out|couldn.t reach the server|network|offline|failed to fetch/i.test(error.message);
}

function responseContext(res: Response): RequestIncidentContext {
  return responseIncidentContext.get(res) ?? {
    route: routeFromUrl(res.url || '/unknown'),
    method: 'GET',
    reportIncident: true,
  };
}

async function readResponseData(res: Response, incidentContext: RequestIncidentContext) {
  // fetch() resolves on headers. A body can still stall or be cancelled.
  const read = incidentContext.read;
  const cancel = () => read?.controller.abort(read.signal?.reason);
  const timeout = read && setTimeout(() => read.controller.abort(), read.deadline - Date.now());
  read?.signal?.addEventListener('abort', cancel, { once: true });
  try {
    read?.signal?.throwIfAborted();
    return await res.json();
  } catch {
    read?.signal?.throwIfAborted();
    if (read?.controller.signal.aborted) {
      const error = new Error('Request timed out. Please try again.');
      await dispatchNetworkError('slow', error, incidentContext, incidentContext.reportIncident);
      throw error;
    }
    const error = new ApiError(`Request failed (${res.status})`, res.status);
    if (res.status >= 500 && incidentContext.reportIncident) {
      reportClientIncident(error, incidentContext);
    }
    throw error;
  } finally {
    clearTimeout(timeout);
    read?.signal?.removeEventListener('abort', cancel);
  }
}

function recoverRejectedAccess(token: string, accountId: string, bundle?: Bundle) {
  const previous = rejectedAccess?.token === token && rejectedAccess.accountId === accountId ? rejectedAccess : null;
  if (previous && (!previous.bundles || (bundle && previous.bundles.includes(bundle)))) return;
  const rejection = { token, accountId, bundles: bundle ? [...(previous?.bundles ?? []), bundle] : null };
  rejectedAccess = rejection;
  const store = useAppStore.getState();
  if (store.activeAccountId === accountId) {
    store.setMemberships(removeRejectedAccess(store.memberships, rejection));
    if (!bundle) store.setActiveAccountId(null);
  }
  // A renewal already in flight can have read memberships before the change.
  void ensureTokenRefreshed().then(result => {
    if (result === 'stale_membership' && rejectedAccess === rejection && getToken() === token) {
      return ensureTokenRefreshed();
    }
  });
}

export async function handleResponse(res: Response, initialToken?: string | null) {
  const requestToken = retriedResponseToken.get(res) ?? initialToken;
  const incidentContext = responseContext(res);
  const data = await readResponseData(res, incidentContext);
  if (!res.ok) {
    const deniedAccountId = data?.details?.account_id;
    if (res.status === 403 && typeof deniedAccountId === 'string' && requestToken &&
        getToken() === requestToken && isTokenScopedToAccount(deniedAccountId)) {
      if (data?.code === 'account_access_denied') recoverRejectedAccess(requestToken, deniedAccountId);
      if (data.code === 'insufficient_bundle') {
        const membership = getTokenClaims(requestToken)?.memberships?.find(member => member.account_id === deniedAccountId);
        const deniedBundle = membership?.bundles?.find(bundle => bundle === data.details.required_bundle);
        if (deniedBundle) recoverRejectedAccess(requestToken, deniedAccountId, deniedBundle);
      }
    }
    const message = typeof data?.error === 'string' && data.error.length < 200
      ? data.error
      : `Request failed (${res.status})`;
    const error = new ApiError(message, res.status, data);
    if (res.status >= 500 && incidentContext.reportIncident) {
      reportClientIncident(error, incidentContext);
    }
    throw error;
  }
  // The site's own bookkeeping is not evidence the visitor's request came back.
  // Filing the incident for a failed request succeeds whenever the API is up,
  // so counting it as recovery cancelled the notice for every slow request
  // before it could appear (2026-10-07).
  if (incidentContext.reportIncident) dispatchNetworkRecovered();
  // Adopt any sliding-refresh token the server stapled onto the response
  // (currently /api/auth/me does this). Keeps the client JWT fresh without
  // an extra round-trip.
  if (requestToken && getToken() === requestToken && data && typeof data === 'object' &&
      typeof data.refreshed_token === 'string' && !keepsRejectedAccess(requestToken, data.refreshed_token)) {
    try {
      setToken(data.refreshed_token, true);
      hydrateAccountStateFromToken();
    } catch { /* ignore */ }
  }
  return data;
}

/**
 * Authenticated fetch wrapper, the standard path for all API calls that
 * require a JWT. Injects auth headers automatically (including
 * X-Teajia-Account derived from the JWT claim), and implements one-shot
 * retry on 401 so callers never see a "refresh succeeded but this call
 * failed" error.
 *
 * Retry flow:
 *   1. Send request with current token.
 *   2. On 401 (+ token present + not a 'no_token' bug): trigger
 *      ensureTokenRefreshed().
 *      - 'refreshed' → retry once with the new token. If the retry also
 *        401s, surface the refusal and keep the session.
 *      - 'rejected'  → token is dead; clear it, fire SESSION_EXPIRED, throw.
 *      - 'network_error' → transient; keep token, throw the original error.
 *   3. On retry success → return result transparently.
 *
 * The retry is not recursive, on 401 the second attempt goes straight to
 * handleResponse, which throws if the fresh token is also rejected.
 */
/** Auth headers adjusted for the request body. FormData bodies MUST NOT carry
 *  our default `Content-Type: application/json`, with an explicit header the
 *  browser can't append the multipart boundary, and the worker hard-rejects
 *  non-multipart uploads with 400. This single header bug broke every
 *  `api.uploadImage` call (photo capture, vendor photos, teaware, ledger). */
function authHeadersFor(body: BodyInit | null | undefined, additional?: HeadersInit): Record<string, string> {
  const headers = new Headers(authHeaders());
  if (typeof FormData !== 'undefined' && body instanceof FormData) {
    headers.delete('Content-Type');
  }
  if (additional) new Headers(additional).forEach((value, key) => headers.set(key, value));
  return Object.fromEntries(headers.entries());
}

async function authenticatedResponse(url: string, init: ApiRequestInit = {}): Promise<Response> {
  const requestToken = getToken();
  const headers = authHeadersFor(init.body, init.headers);
  const opts: ApiRequestInit = { ...init, headers };
  const res = await fetchWithTimeout(url, opts);
  const { method, route } = responseContext(res);
  const readKey = method === 'GET' || method === 'HEAD' ? `${method} ${route}` : null;
  if (readKey && res.ok && requestToken === getToken()) renewedReads.delete(readKey);

  if (res.status === 401 && hasToken()) {
    // Read the body once here, the Response body stream can only be consumed
    // once, so we capture it before branching on the refresh result.
    let bodyData: any;
    try { bodyData = await readResponseData(res, responseContext(res)); } catch (error) {
      // A malformed 401 may still need refresh. A cancelled read must stop here.
      if (!(error instanceof ApiError)) throw error;
    }
    const reason = typeof bodyData?.code === 'string' ? bodyData.code : undefined;
    const message = typeof bodyData?.error === 'string' && bodyData.error.length < 200
      ? bodyData.error
      : `Request failed (${res.status})`;

    // 'no_token' means the server got no Authorization header, a client-side
    // bug, not an expired session. Refreshing would be pointless and could
    // falsely fire SESSION_EXPIRED.
    if (reason !== 'auth_no_token') {
      if (getToken() !== requestToken || (init.expectedAuth && !matchesExpectedAuth(init.expectedAuth))) {
        throw new Error('The signed-in person changed before this request could be retried.');
      }
      if (readKey) {
        const now = Date.now();
        for (const [key, entry] of renewedReads) if (entry.until <= now) renewedReads.delete(key);
        const last = renewedReads.get(readKey);
        if (last && last.reason === reason) throw new ApiError(message, res.status, bodyData);
      }
      const refreshResult = await ensureTokenRefreshed();
      if (refreshResult === 'refreshed') {
        if (init.expectedAuth && !matchesExpectedAuth(init.expectedAuth)) {
          throw new Error('The signed-in person changed before this request could be retried.');
        }
        // New token stored, retry ONCE with fresh auth headers.
        // Only the refresh endpoint can revoke the session. A route may refuse a valid login.
        const retryToken = getToken();
        const retryHeaders = authHeadersFor(init.body, init.headers);
        if (getTokenClaims(requestToken)?.sub !== getTokenClaims(retryToken)?.sub ||
            headers['x-teajia-account'] !== retryHeaders['x-teajia-account']) {
          throw new DOMException('The active session changed before this request could be retried.', 'AbortError');
        }
        // Set this before awaiting the retry. The token change can already
        // have triggered another read of this route in a mounted screen.
        if (readKey) renewedReads.set(readKey, { reason, until: Date.now() + READ_RENEWAL_WINDOW_MS });
        const retryRes = await fetchWithTimeout(url, { ...init, headers: retryHeaders });
        if (readKey && retryRes.ok && retryToken === getToken()) renewedReads.delete(readKey);
        if (retryRes.status === 401) {
          if (getToken() !== retryToken) throw new DOMException('The active session changed.', 'AbortError');
          const refusal = await retryRes.json().catch(() => null);
          throw new ApiError(refusal?.error || 'Access denied', 401, refusal);
        }
        retriedResponseToken.set(retryRes, retryToken);
        return retryRes;
      }
      if (refreshResult === 'rejected' && getToken() === requestToken) {
        clearToken();
        window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
      }
      // 'network_error': fall through and surface the original 401 error.
    }

    // Reconstruct a typed error from the already-consumed body so
    // handleResponse does not try to re-read the drained response stream.
    throw new ApiError(message, res.status, bodyData);
  }

  return res;
}

export async function authedFetch(url: string, init: ApiRequestInit = {}, signal?: AbortSignal): Promise<any> {
  const accountId = useAppStore.getState().activeAccountId;
  const requestToken = getToken();
  const result = await handleResponse(await authenticatedResponse(url, signal ? { ...init, signal } : init), requestToken);
  if (!init.callerRefreshesCommerce && init.method && !['GET', 'HEAD'].includes(init.method.toUpperCase()) &&
      (/\/api\/(products|invoices|invoice-payments|inquiries|accounts|rates|stock|inventory|purchase-orders|logistics|listings|network|collections|rpc|curate\/receipt-proposals)(\/|$)/.test(url)
        || /\/api\/platform\/exchange-rates(?:\/|$)/.test(url)
        || /\/api\/compass\/(sync|entries\/[^/]+(?:\/promote)?)(?:\?|$)/.test(url)
        || /\/api\/curate\/imports\/[^/]+\/finalize(?:\?|$)/.test(url))) {
    const path = url.split('?')[0];
    const trackingOnly = /\/api\/logistics\//.test(path) && !path.endsWith('/receive');
    const pricingChanged = /\/api\/(?:accounts|rates|platform\/exchange-rates)(?:\/|$)/.test(path);
    notifyCommerceChanged(accountId, false, singleProductWrite(url, init.method), trackingOnly ? 'tracking' : pricingChanged ? 'pricing' : undefined);
  }
  return result;
}

// A write to one tea's own row, and to nothing else: its edit, its domain
// updates, its shelf visibility, its removal. Naming it lets the shelf reread
// that one row rather than every tea in the shop. Anything that can move a
// second tea (a stock movement can be a transfer; featuring re-orders the
// shelf) or creates one stays unnamed and rereads the shelf as before.
const SINGLE_PRODUCT_WRITE = /\/api\/products\/([^/?]+)(?:\/(?:catalog|stock|commercial|publication|shown))?(?:\?|$)/;
export function singleProductWrite(url: string, method?: string): string[] | undefined {
  if (!method || !['PUT', 'PATCH', 'DELETE'].includes(method.toUpperCase())) return undefined;
  const id = SINGLE_PRODUCT_WRITE.exec(url)?.[1];
  if (!id || id === 'bulk' || id === 'public') return undefined;
  return [decodeURIComponent(id)];
}

// A public read that a session may sharpen. With a token in storage it goes
// through the authenticated path, so the worker can recognise the account;
// without one it is a plain fetch, and a signed-out visitor sees the public
// answer rather than an auth error.
async function optionallyAuthedFetch(url: string): Promise<any> {
  if (getToken()) return authedFetch(url);
  return handleResponse(await fetchWithTimeout(url));
}

// Tea Atlas (docs/TEA_ATLAS.md). Answers the raw Response so the reader can
// tell "no access" (404, the same as nothing there) from a network failure.
// Without a session there is nothing to ask: the answer is always 404.
export function hasSession(): boolean {
  return Boolean(getToken());
}

export async function atlasResponse(path: string): Promise<Response> {
  if (!getToken()) return new Response(null, { status: 404 });
  return authenticatedResponse(`${API_URL}/api/atlas/${path}`);
}

// Confirm editor access on the server and establish the HttpOnly cookie used
// by native ES-module requests, which cannot attach a Bearer header. Always
// same-origin: a cookie from a separate API hostname cannot authorize Pages.
export async function readEditorSessionRequest(): Promise<boolean> {
  const url = `${window.location.origin}/api/read/session`;
  const response = getToken()
    ? await authenticatedResponse(url, { method: 'POST' })
    : await fetchWithTimeout(url, { method: 'POST' });
  if (!response.ok) return false;
  const body = await response.json();
  return body?.editor === true;
}

// Publish or unpublish a Read story from the story itself (migration 0030).
// Teajia's own editors only; the worker refuses everyone else.
export async function setReadPublishStateRequest(path: string, state: 'live' | 'draft'): Promise<unknown> {
  return authedFetch(`${API_URL}/api/read/publish-state`, {
    method: 'POST',
    body: JSON.stringify({ path, state }),
    retryTimeouts: false,
  });
}

// Adding a source to the Tea Atlas (site owner only; 404 for everyone else).
export async function atlasAdminResponse(path: string, init: ApiRequestInit = {}): Promise<Response> {
  if (!getToken()) return new Response(null, { status: 404 });
  return authenticatedResponse(`${API_URL}/api/atlas-admin/${path}`, { timeoutMs: 60_000, ...init });
}

export async function authedBlobFetch(url: string, init?: ApiRequestInit, signal?: AbortSignal): Promise<Blob> {
  const response = await authenticatedResponse(url, signal ? { ...init, signal } : init);
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try { const body = await response.json(); if (typeof body?.error === 'string') message = body.error; } catch { /* use status */ }
    throw new Error(message);
  }
  return response.blob();
}

function normalizeProfileFavorite(row: any, publicResponse = false): ProfileFavorite {
  const statusPublic = publicResponse || (row?.profile_status === 'published' && Number(row?.network_visible) === 1);
  return {
    tea_profile_id: String(row?.tea_profile_id ?? row?.tea?.id ?? ''),
    source_account_id: row?.source_account_id ?? null,
    source_product_id: row?.source_product_id ?? null,
    source_listing_id: row?.source_listing_id ?? null,
    note: typeof row?.note === 'string' ? row.note : null,
    position: Number.isFinite(Number(row?.position)) ? Number(row.position) : 0,
    is_public: publicResponse || Boolean(row?.is_public),
    tea: {
      id: String(row?.tea_profile_id ?? row?.tea?.id ?? ''),
      name: String(row?.name ?? row?.tea?.name ?? 'Tea'),
      chinese_name: row?.chinese_name ?? row?.tea?.chinese_name ?? null,
      type: row?.type ?? row?.tea?.type ?? null,
      year: row?.harvest_year ?? row?.year ?? row?.tea?.year ?? null,
      origin: [row?.origin_region, row?.origin_country].filter(Boolean).join(', ') || row?.tea?.origin || null,
      image_url: row?.image_url ?? row?.tea?.image_url ?? null,
      public_path: row?.public_path ?? row?.tea?.public_path ?? null, product_id: row?.product_id ?? null, sold_out: row?.sold_out === 1 || row?.sold_out === true,
      is_public: publicResponse || Boolean(row?.tea?.is_public ?? statusPublic),
    },
  };
}

export interface TokenClaims {
  sub: string;
  email: string;
  role: string;
  platform_role?: import('../types').PlatformRole;
  name: string;
  username?: string | null;
  exp?: number;
  memberships?: AccountMembership[];
  active_account_id?: string;
}

/**
 * UTF-8 safe base64 decode. Plain `atob` returns a binary string whose code
 * units are the raw bytes, feeding that to JSON.parse corrupts any
 * non-ASCII character (e.g. a Chinese `name` claim). TextDecoder gives us
 * the original UTF-8 string back.
 */
function b64decodeUtf8(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function getTokenClaims(token = getToken()): TokenClaims | null {
  if (!token) return null;
  try {
    const [, payload] = token.split('.');
    if (!payload) return null;
    return JSON.parse(b64decodeUtf8(payload));
  } catch {
    return null;
  }
}

/** Remote account-scoped work is safe only after the JWT refreshed to the
 * same account as the optimistic UI selection. */
export function isTokenScopedToAccount(accountId: string | null, userId?: string | null): boolean {
  const claims = getTokenClaims();
  return !!accountId && claims?.active_account_id === accountId &&
    (userId === undefined || (!!userId && claims.sub === userId));
}

function matchesExpectedAuth(scope: NonNullable<ApiRequestInit['expectedAuth']>): boolean {
  if (scope.accountId) return isTokenScopedToAccount(scope.accountId, scope.userId);
  const claims = getTokenClaims();
  return Boolean(claims?.sub === scope.userId && !claims.active_account_id &&
    (scope.allowUnselectedAccount || useAppStore.getState().activeAccountId === null));
}

/**
 * Hydrate the Zustand store from the current JWT's memberships + active_account_id.
 * Safe to call multiple times. Returns the parsed claims (or null).
 */
export function hydrateAccountStateFromToken(): TokenClaims | null {
  const token = getToken();
  const claims = getTokenClaims(token);
  if (!claims) return null;
  const rejection = rejectedAccess?.token === token ? rejectedAccess : null;
  try {
    const store = useAppStore.getState();
    const rawMemberships = Array.isArray(claims.memberships) ? claims.memberships : [];
    // Normalize: older JWTs may contain 'name' instead of 'account_name'
    const memberships = removeRejectedAccess(rawMemberships, rejection).map((m: any) => ({
      ...m,
      account_name: m.account_name || m.name || '',
    }));
    const guestFavorites = store.activeUserId === null && store.activeAccountId === null ? store.favoriteTeas : [];
    store.setActiveUserId(claims.sub);
    store.setMemberships(memberships);
    store.setPlatformRole(claims.platform_role ?? null);
    if (rejection && !rejection.bundles) {
      store.setActiveAccountId(null);
    } else if (claims.active_account_id) {
      store.setActiveAccountId(claims.active_account_id);
    } else if (memberships.length === 1) {
      store.setActiveAccountId(memberships[0].account_id);
    } else if (memberships.length === 0) {
      store.setActiveAccountId(null);
    }
    for (const id of guestFavorites) store.setFavoriteTea(id, true);
  } catch { /* ignore */ }
  return claims;
}

export interface SampleSetApiWrite {
  id?: string;
  name?: string;
  source_id?: string;
  source_name?: string;
  purpose?: string;
  notes?: string;
  shared_with?: string[];
  panel_account_ids?: string[];
  archived?: boolean;
}

export interface SampleSetApiRow extends SampleSetApiWrite {
  id: string;
  account_id: string;
  name: string;
  purpose: string;
  created_at: string;
  updated_at: string;
  user_id?: string;
}

export interface SampleApiWrite {
  id?: string;
  name?: string;
  chinese_name?: string;
  type?: string;
  form?: string;
  year?: number;
  origin_region?: string;
  source_id?: string;
  source_name?: string;
  source_contact?: Record<string, unknown>;
  product_id?: string;
  compass_entry_id?: string;
  set_id?: string;
  status?: string;
  grams?: number;
  notes?: string;
  photos?: string[];
  tea_key?: string;
  created_by?: string;
}

export interface SampleApiRow extends Omit<SampleApiWrite, 'grams'> {
  id: string;
  account_id: string;
  name: string;
  set_id: string;
  status: string;
  grams: number | null;
  created_at: string;
  updated_at: string;
  created_by: string;
  user_id?: string;
  tastings?: SampleTastingApiRow[];
}

export interface SampleTastingApiWrite {
  id?: string;
  tasting: TastingData;
  rating?: number;
  verdict: string;
  wouldBuy: boolean;
  personalNote?: string;
  tasterName?: string;
}

export interface SampleTastingApiRow {
  id: string;
  sample_id: string;
  taster_id: string;
  taster_name?: string;
  tasting: TastingData;
  rating?: number;
  verdict: string;
  would_buy: number | boolean;
  personal_note?: string;
  created_at: string;
}

export const api = {
  libraryPreview: {
    createGrant: (input: { origin: string; challenge: string }): Promise<{ code: string; expiresAt: number; grantId: string }> => authedFetch(`${API_URL}/api/dev/library-preview/grants`, { method: 'POST', body: JSON.stringify(input) }),
    listGrants: (): Promise<{ grants: Array<{ id: string; created_at: number; expires_at: number; consumed_at: number | null; origin: string }> }> => authedFetch(`${API_URL}/api/dev/library-preview/grants`),
    revokeGrant: (id: string): Promise<{ revoked: boolean }> => authedFetch(`${API_URL}/api/dev/library-preview/grants/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },
  mcpTokens: {
    list: (): Promise<Array<{ id: string; user_email: string; label: string; token_prefix: string; scopes: string[] | string | null; created_at: string; last_used_at: string | null; revoked_at: string | null }>> =>
      authedFetch(`${API_URL}/api/admin/mcp-tokens`),
    mint: (label: string, scopes: string[]): Promise<{ token: string }> =>
      authedFetch(`${API_URL}/api/admin/mcp-tokens`, { method: 'POST', body: JSON.stringify({ label, scopes }) }),
    revoke: (id: string): Promise<{ success: boolean }> =>
      authedFetch(`${API_URL}/api/admin/mcp-tokens/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },
  publicWisdom: {
    states: async (): Promise<{ states: PublicWisdomNodeState[] }> => {
      const response = await fetchWithTimeout(`${API_URL}/api/public/wisdom/states`);
      const data = await handleResponse(response);
      const rows = Array.isArray(data?.states) ? data.states : [];
      return {
        states: rows
          .filter((row: any) => row && typeof row.node_type === 'string' && typeof row.node_id === 'string')
          .map((row: any) => ({
            node_type: row.node_type as PublicWisdomNodeType,
            node_id: row.node_id,
            public_state: ['hidden', 'public', 'inherit'].includes(row.public_state) ? row.public_state : 'inherit',
            is_public: row.is_public !== false && row.public_state !== 'hidden',
          })),
      };
    },
  },
  teaReferenceIssues: {
    create: (input: CreateTeaReferenceIssueInput): Promise<CreateTeaReferenceIssueResponse> => authedFetch(
      `${API_URL}/api/admin/tea-reference/issues`,
      { method: 'POST', body: JSON.stringify(input), retryTimeouts: true },
    ),
    list: (): Promise<ListTeaReferenceIssuesResponse> => authedFetch(
      `${API_URL}/api/admin/tea-reference/issues`,
    ),
    exportBrief: (): Promise<Blob> => authedBlobFetch(
      `${API_URL}/api/admin/tea-reference/issues/export`,
    ),
    resolve: (ids: string[]): Promise<ResolveTeaReferenceIssuesResponse> => authedFetch(
      `${API_URL}/api/admin/tea-reference/issues/resolve`,
      { method: 'POST', body: JSON.stringify({ ids }), retryTimeouts: true },
    ),
  },
  incidents: {
    // Keep browser traffic on the public same-origin proxy. A direct Worker
    // fallback would bypass the China-reachable boundary and the CSP.
    report: (incident: Record<string, unknown>) => authedFetch(`${API_URL}/api/incidents`, {
      method: 'POST', body: JSON.stringify(incident), retryTimeouts: true,
      background: true, reportIncident: false,
    }),
    // Reading the ledger must never write to it: a failed read would otherwise
    // report itself as a new problem, and the panel's background count must not
    // raise the network notice on a screen visitors also use.
    list: () => authedFetch(`${API_URL}/api/platform/incidents`, { background: true, reportIncident: false }),
    update: (id: string, patch: { status: string; resolution_ref?: string }) => authedFetch(`${API_URL}/api/platform/incidents/${encodeURIComponent(id)}`, {
      method: 'PATCH', body: JSON.stringify(patch), retryTimeouts: true,
    }),
  },
  sales: {
    listGrants: (productId?: string): Promise<SalesGrant[]> => {
      const query = productId ? `?product_id=${encodeURIComponent(productId)}` : '';
      return authedFetch(`${API_URL}/api/sales/grants${query}`);
    },
    createGrant: (data: SalesGrantWrite): Promise<SalesGrant> => authedFetch(`${API_URL}/api/sales/grants`, {
      method: 'POST', body: JSON.stringify(data),
    }),
    updateGrant: (id: string, data: Partial<SalesGrantWrite>): Promise<SalesGrant> => authedFetch(`${API_URL}/api/sales/grants/${encodeURIComponent(id)}`, {
      method: 'PUT', body: JSON.stringify(data),
    }),
    revokeGrant: (id: string): Promise<{ success: true }> => authedFetch(`${API_URL}/api/sales/grants/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
    eligibleProducts: (): Promise<EligibleSalesProduct[]> => authedFetch(`${API_URL}/api/sales/eligible-products`),
    listSettlements: (options?: { mine?: boolean }): Promise<SalesSettlement[]> => {
      const query = options?.mine ? '?mine=1' : '';
      return authedFetch(`${API_URL}/api/sales/settlements${query}`);
    },
    markSettlementPaid: (id: string): Promise<{ success: true }> => authedFetch(`${API_URL}/api/sales/settlements/${encodeURIComponent(id)}`, {
      method: 'PUT', body: JSON.stringify({ status: 'paid' }),
    }),
  },
  inventoryReceipts: {
    list: (includeClosed = false) => authedFetch(`${API_URL}/api/inventory/receipts?include_closed=${includeClosed ? '1' : '0'}`),
    create: (body: Record<string, unknown>, idempotencyKey = crypto.randomUUID()) => authedFetch(`${API_URL}/api/inventory/receipts`, { method: 'POST', body: JSON.stringify({ ...body, idempotency_key: idempotencyKey }), retryTimeouts: true }),
    updateState: (receiptId: string, state: 'ordered' | 'in_transit') => authedFetch(`${API_URL}/api/inventory/receipts/${receiptId}/state`, { method: 'PUT', body: JSON.stringify({ state }), retryTimeouts: true }),
    updateTransport: (receiptId: string, transportMode: 'air' | 'sea' | 'land' | 'courier' | null) => authedFetch(`${API_URL}/api/inventory/receipts/${receiptId}/transport`, { method: 'PUT', body: JSON.stringify({ transport_mode: transportMode }), retryTimeouts: true }),
    receive: (lineId: string, quantity: number, idempotencyKey: string) => authedFetch(`${API_URL}/api/inventory/receipt-lines/${lineId}/receive`, { method: 'POST', body: JSON.stringify({ quantity, idempotency_key: idempotencyKey }), retryTimeouts: true }),
    cancelRemaining: (lineId: string) => authedFetch(`${API_URL}/api/inventory/receipt-lines/${lineId}/cancel-remaining`, { method: 'POST', retryTimeouts: true }),
  },
  inventorySummaries: {
    list: (): Promise<{ summaries: Array<{
      product_id: string;
      incoming_quantity: number;
      has_open_incoming: boolean;
      writing_count: number;
      published_writing_count: number;
      has_writing: boolean;
      personal_tasting_count: number;
      personally_tasted: boolean;
    }> }> => authedFetch(`${API_URL}/api/inventory/summaries`),
  },
  stockMovements: createStockMovementsApi({ apiUrl: API_URL, authedFetch }),

  stockPlaces: createStockPlacesApi({ apiUrl: API_URL, authedFetch }),

  // Working Feature Guide, admin-only internal build tracker.
  featureStatus: {
    /** Map of feature_id → { stage, works, tested, visual, notes, updated_at }. */
    list: async (): Promise<Record<string, {
      stage: string; works: string; tested: boolean; visual: string; notes: string; updated_at: string;
    }>> => authedFetch(`${API_URL}/api/admin/feature-status`),
    /** Partial upsert, only the fields you pass change. */
    save: async (feature_id: string, patch: {
      stage?: string; works?: string; tested?: boolean; visual?: string; notes?: string;
    }) => authedFetch(`${API_URL}/api/admin/feature-status`, {
      method: 'POST',
      body: JSON.stringify({ feature_id, ...patch }),
    }),
  },
  auth: {
    login: async (identifier: string, password: string) => {
      const res = await fetchWithTimeout(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      });
      return handleResponse(res);
    },
    signup: async (email: string, password: string, name: string, username?: string | null, emailUpdates?: boolean, firstNameShown?: boolean): Promise<PendingSignup> => {
      const res = await fetchWithTimeout(`${API_URL}/api/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name, username: username || undefined, email_updates: emailUpdates, first_name_shown: firstNameShown }),
      });
      const result = await handleResponse(res) as { verification_required?: boolean; signup_token?: string };
      if (!result.verification_required || !result.signup_token) {
        throw new Error('Signup verification could not be started. Please try again.');
      }
      return persistPendingSignup({
        email,
        signupToken: result.signup_token,
        expiresAt: Date.now() + PENDING_SIGNUP_TTL_MS,
        recoverableUntil: Date.now() + PENDING_SIGNUP_RECOVERY_MS,
      });
    },
    verifySignup: async (pending: PendingSignup, code: string): Promise<{ token: string }> => {
      const res = await fetchWithTimeout(`${API_URL}/api/auth/signup/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: pending.email,
          code,
          signup_token: pending.signupToken,
        }),
      });
      return handleResponse(res);
    },
    resendSignup: async (pending: PendingSignup): Promise<PendingSignup> => {
      const res = await fetchWithTimeout(`${API_URL}/api/auth/signup/resend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: pending.email, signup_token: pending.signupToken }),
      });
      const result = await handleResponse(res) as { verification_required?: boolean; signup_token?: string };
      if (!result.verification_required || !result.signup_token) {
        throw new Error('A new verification code could not be sent. Please try again.');
      }
      return persistPendingSignup({
        email: pending.email,
        signupToken: result.signup_token,
        expiresAt: Date.now() + PENDING_SIGNUP_TTL_MS,
        // Resending rotates the proof and code, but the Worker recovery window
        // remains anchored to the original signup identity creation time.
        recoverableUntil: pending.recoverableUntil,
      });
    },
    /** Explicit refresh, rarely needed directly; prefer `ensureTokenRefreshed`. */
    refresh: async (): Promise<boolean> => ensureTokenRefreshed().then(r => r === 'refreshed'),
    me: async () => {
      return authedFetch(`${API_URL}/api/auth/me`)
    },
    changePassword: async (currentPassword: string, newPassword: string) => {
      return authedFetch(`${API_URL}/api/auth/change-password`, {
        method: 'PUT',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
    },
    updateProfile: async (data: { name?: string; email?: string; username?: string | null; phone?: string; email_code?: string }) => {
      return authedFetch(`${API_URL}/api/auth/profile`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    requestAdmin: async () => {
      return authedFetch(`${API_URL}/api/auth/request-admin`, {
        method: 'POST',
      });
    },
    forgotPassword: async (email: string) => {
      const res = await fetchWithTimeout(`${API_URL}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      return handleResponse(res);
    },
    resetPassword: async (token: string, newPassword: string, emailCode?: string) => {
      const res = await fetchWithTimeout(`${API_URL}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword, ...(emailCode ? { email_code: emailCode } : {}) }),
      });
      return handleResponse(res);
    },
    verifyPassword: async (password: string): Promise<{ verified: boolean }> => {
      return authedFetch(`${API_URL}/api/auth/verify-password`, {
        method: 'POST',
        body: JSON.stringify({ password }),
      });
    },
    deleteAccount: async (password: string): Promise<{ ok: boolean }> => {
      return authedFetch(`${API_URL}/api/auth/account`, {
        method: 'DELETE',
        body: JSON.stringify({ password }),
      });
    },
    redeemJoinCode: async (data: { code: string; first_name: string; email: string }) => {
      const res = await fetchWithTimeout(`${API_URL}/api/auth/join-code/redeem`, {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      return handleResponse(res);
    },
  },

  users: {
    list: async () => {
      return authedFetch(`${API_URL}/api/admin/users`)
    },
    updateRole: async (userId: string, data: { role?: string; admin_request_status?: string }) => {
      return authedFetch(`${API_URL}/api/admin/users/${userId}/role`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    delete: async (userId: string) => {
      return authedFetch(`${API_URL}/api/admin/users/${userId}`, {
        method: 'DELETE',
      });
    },
    createResetToken: async (userId: string) => {
      return authedFetch(`${API_URL}/api/admin/reset-token`, {
        method: 'POST',
        body: JSON.stringify({ userId }),
      });
    },
  },

  products: {
    get: async (id: string) => authedFetch(`${API_URL}/api/products/${encodeURIComponent(id)}`),
    list: () => sharedList('products', () => authedFetch(`${API_URL}/api/products`)),
    listPublic: () => sharedList('products/public', async () => {
      const url = `${API_URL}/api/products/public`;
      return await takeEarlyRead(url, null) ?? handleResponse(await fetchWithTimeout(url));
    }),
    // Lane F / Surface 3: published creators whose public tea selection
    // includes this product, each with their own "why" note. Public, no
    // auth -- same posture as listPublic above.
    getSelectedBy: async (idOrSlug: string): Promise<{ selected_by: Array<{ slug: string; display_name: string; business_name: string | null; why: string | null }> }> => {
      const res = await fetchWithTimeout(`${API_URL}/api/products/public/${encodeURIComponent(idOrSlug)}/selected-by`);
      return handleResponse(res);
    },
    create: async (data: Record<string, any>) => {
      return authedFetch(`${API_URL}/api/products`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    bulkCreate: async (products: Record<string, any>[], batchId?: string, receiptLabel?: string) => {
      return authedFetch(`${API_URL}/api/products/bulk`, {
        method: 'POST',
        body: JSON.stringify({ products, batch_id: batchId, receipt_label: receiptLabel }),
      });
    },
    updateByDomain: updateProductByDomain,
    updateCatalog: async (id: string, data: Record<string, any>) => {
      return putProductUpdate(id, '/catalog', data);
    },
    updateStock: async (id: string, data: Record<string, any>) => {
      return putProductUpdate(id, '/stock', data);
    },
    updateCommercial: async (id: string, data: Record<string, any>) => {
      return putProductUpdate(id, '/commercial', data);
    },
    updatePublication: async (id: string, data: Record<string, any>) => {
      return putProductUpdate(id, '/publication', data);
    },
    // Stock spine step 2: flip the location-owner curation gate. Owner-tier only
    // (server enforces requireOwnerTier); a staff seller cannot show their own tea.
    updateShown: async (id: string, shown: boolean) => {
      return putProductUpdate(id, '/shown', { shown_in_shop: shown });
    },
    delete: async (id: string) => {
      return authedFetch(`${API_URL}/api/products/${id}`, {
        method: 'DELETE',
      });
    },
    getEvents: async (id: string) => {
      return authedFetch(`${API_URL}/api/products/${id}/events`)
    },
    setFeatured: async (id: string, featured: boolean) => {
      return authedFetch(`${API_URL}/api/products/${id}/featured`, {
        method: 'POST',
        body: JSON.stringify({ featured }),
      });
    },
    enhanceImage: async (
      id: string,
      slot: 'main' | '1' | '2' | 'bag',
      prompt?: string,
    ): Promise<{ url: string }> => {
      return authedFetch(`${API_URL}/api/products/${id}/enhance-image`, {
        method: 'POST',
        body: JSON.stringify({ slot, prompt }),
      });
    },
  },

  rates: {
    list: async () => {
      const res = await fetchWithTimeout(`${API_URL}/api/rates`);
      return handleResponse(res);
    },
  },

  invoices: {
    getShippingNotification: (id: string): Promise<ShippingPaymentNotification> => authedFetch(`${API_URL}/api/invoices/${encodeURIComponent(id)}/shipping-notification`),
    list: async (limit = 50, offset = 0, includeDeleted = false): Promise<Array<Record<string, any> & { payment: InvoicePayment | null }>> => {
      const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
      if (includeDeleted) params.set('include_deleted', '1');
      return authedFetch(`${API_URL}/api/invoices?${params}`)
    },
    create: async (invoice: Record<string, any>, lineItems: Record<string, any>[], idempotencyKey: string = crypto.randomUUID()) => {
      return authedFetch(`${API_URL}/api/invoices`, {
        method: 'POST',
        body: JSON.stringify({ invoice, lineItems, idempotency_key: idempotencyKey }),
        retryTimeouts: true,
      });
    },
    findCreateRequest: async (idempotencyKey: string): Promise<{ id: string; invoice_number: string }> =>
      authedFetch(`${API_URL}/api/invoices/create-requests/${encodeURIComponent(idempotencyKey)}`),
    // Share pay link, from an invoice. The link already exists once the order
    // has a live pay URL; this hands it back with the customer's number and
    // the balance owed, for the share sheet.
    /** `receipt` also accepts a paid invoice, whose link opens as the receipt. */
    mintPayLink: async (id: string, options: { receipt?: boolean } = {}): Promise<InvoicePayLinkShare> => {
      return authedFetch(`${API_URL}/api/invoices/${encodeURIComponent(id)}/pay-link`, { method: 'POST', body: JSON.stringify(options.receipt ? { receipt: true } : {}) });
    },
    getItems: async (id: string) => {
      return authedFetch(`${API_URL}/api/invoices/${id}/items`)
    },
    getAttribution: async (id: string): Promise<InvoiceAttribution> => {
      return authedFetch(`${API_URL}/api/invoices/${encodeURIComponent(id)}/attribution`)
    },
    // Every payment against this order, newest first: the operator's own
    // records and the reports customers have sent in, in one list.
    getPayments: async (id: string): Promise<InvoicePaymentRecord[]> => {
      return authedFetch(`${API_URL}/api/invoices/${encodeURIComponent(id)}/payments`)
    },
    // Money the operator has seen arrive. Lands confirmed in one step, and the
    // invoice's payment_status is recomputed from the ledger before returning.
    recordPayment: async (id: string, input: RecordPaymentInput | (Omit<RecordPaymentInput, 'amount_usd'> & { amount_idr: number; revision: number; request_id: string })): Promise<InvoicePaymentOutcome & { payment_id: string }> => {
      return authedFetch(`${API_URL}/api/invoices/${encodeURIComponent(id)}/payments`, {
        method: 'POST',
        body: JSON.stringify(input),
      });
    },
    recordRefund: async (id: string, input: ({ amount_usd: number; amount_idr?: never } | { amount_idr: number; amount_usd?: never }) & { request_id: string; reference?: string; note?: string }): Promise<{ success: true; refund_required: boolean; refunded_usd?: number }> => {
      return authedFetch(`${API_URL}/api/invoices/${encodeURIComponent(id)}/refunds`, {
        method: 'POST', body: JSON.stringify(input), retryTimeouts: true,
      });
    },
    update: async (id: string, data: Record<string, any>) => {
      return authedFetch(`${API_URL}/api/invoices/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    updateItems: async (id: string, data: { lineItems?: { previous_line_id?: string; product_id?: string | null; custom_name?: string | null; quantity: number; price_at_sale: number }[]; shipping_cost_usd?: number; customer_name?: string; notes?: string; discount_percent?: number }) => {
      return authedFetch(`${API_URL}/api/invoices/${id}/items`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    delete: async (id: string) => {
      return authedFetch(`${API_URL}/api/invoices/${id}`, {
        method: 'DELETE',
      });
    },
  },

  /**
   * Acting on one payment row. Both calls recompute the invoice's payment
   * status from the ledger and hand back the result, so a caller never has to
   * work out the new numbers itself.
   *
   * Both are idempotent. Confirming a payment that is already confirmed changes
   * nothing and counts nothing twice; `changed` says whether this call was the
   * one that moved it.
   */
  invoicePayments: {
    confirm: async (id: string): Promise<InvoicePaymentOutcome & { success: true; changed: boolean }> => {
      return authedFetch(`${API_URL}/api/invoice-payments/${encodeURIComponent(id)}/confirm`, {
        method: 'POST',
      });
    },
    reject: async (id: string): Promise<InvoicePaymentOutcome & { success: true; changed: boolean }> => {
      return authedFetch(`${API_URL}/api/invoice-payments/${encodeURIComponent(id)}/reject`, {
        method: 'POST',
      });
    },
  },

  /**
   * What needs the tea master, across four kinds, oldest waiting first.
   *
   * Its own namespace because the resource is the queue, not any one invoice.
   * A successful empty list is a real answer and means the table is clear; a
   * failure throws rather than resolving to an empty list, so a surface can
   * never tell Adrian nothing is waiting because a read went wrong.
   */
  attention: {
    list: async (): Promise<AttentionResponse> => {
      return authedFetch(`${API_URL}/api/attention`);
    },
  },

  analytics: {
    revenue: async () => {
      return authedFetch(`${API_URL}/api/analytics/revenue`);
    },
    rfm: async () => {
      return authedFetch(`${API_URL}/api/customers/rfm`);
    },
  },

  customers: {
    list: async (type?: 'customer' | 'supplier', relationship?: string) => {
      const params = new URLSearchParams();
      if (type) params.set('type', type);
      if (relationship) params.set('relationship', relationship);
      const query = params.toString();
      const url = query ? `${API_URL}/api/customers?${query}` : `${API_URL}/api/customers`;
      return authedFetch(url)
    },
    get: async (id: string) => {
      return authedFetch(`${API_URL}/api/customers/${id}`)
    },
    create: async (data: Record<string, any>) => {
      return authedFetch(`${API_URL}/api/customers`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    update: async (id: string, data: Record<string, any>, expectedAuth?: ApiRequestInit['expectedAuth']) => {
      // PUT by id, idempotent, safe to retry through a GFW timeout (vendor
      // photo/location saves from the Compass ride this).
      return authedFetch(`${API_URL}/api/customers/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
        retryTimeouts: true, expectedAuth,
      });
    },
    delete: async (id: string) => {
      return authedFetch(`${API_URL}/api/customers/${id}`, {
        method: 'DELETE',
      });
    },
    getOrders: async (id: string) => {
      return authedFetch(`${API_URL}/api/customers/${id}/orders`)
    },
    /** Every sale of this vendor's teas: who bought which, when. */
    getProductSales: async (id: string): Promise<VendorProductSale[]> => authedFetch(`${API_URL}/api/customers/${encodeURIComponent(id)}/product-sales`),
    getTeas: async (id: string) => {
      return authedFetch(`${API_URL}/api/customers/${id}/teas`)
    },
    getEvents: async (id: string) => {
      return authedFetch(`${API_URL}/api/customers/${id}/events`)
    },
    getSuppliedProducts: async (id: string) => {
      return authedFetch(`${API_URL}/api/customers/${id}/products`)
    },
    getRelationships: async (id: string) => {
      return authedFetch(`${API_URL}/api/customers/${id}/relationships`)
    },
    updateRelationships: async (id: string, relationshipKinds: string[]) => {
      return authedFetch(`${API_URL}/api/customers/${id}/relationships`, {
        method: 'PUT',
        body: JSON.stringify({ relationship_kinds: relationshipKinds }),
      });
    },
    getPrivateNotes: async (id: string) => {
      return authedFetch(`${API_URL}/api/customers/${id}/private-notes`)
    },
    updatePrivateNotes: async (id: string, body: string) => {
      return authedFetch(`${API_URL}/api/customers/${id}/private-notes`, {
        method: 'PUT',
        body: JSON.stringify({ body }),
      });
    },
    linkProduct: async (vendorId: string, productId: string) => {
      return authedFetch(`${API_URL}/api/customers/${vendorId}/products`, {
        method: 'POST',
        body: JSON.stringify({ product_id: productId }),
      });
    },
    unlinkProduct: async (vendorId: string, productId: string) => {
      return authedFetch(`${API_URL}/api/customers/${vendorId}/products/${productId}`, {
        method: 'DELETE',
      });
    },
    /** Contact tags (admin-only freeform). Storage is lowercase. */
    listTags: async (customerId: string): Promise<string[]> => {
      return authedFetch(`${API_URL}/api/customers/${customerId}/tags`)
    },
    addTag: async (customerId: string, tag: string): Promise<{ success: boolean; tags: string[] }> => {
      return authedFetch(`${API_URL}/api/customers/${customerId}/tags`, {
        method: 'POST',
        body: JSON.stringify({ tag }),
      });
    },
    addTags: async (customerId: string, tags: string[]): Promise<{ success: boolean; tags: string[] }> => {
      return authedFetch(`${API_URL}/api/customers/${customerId}/tags`, {
        method: 'POST',
        body: JSON.stringify({ tags }),
      });
    },
    removeTag: async (customerId: string, tag: string): Promise<{ success: boolean }> => {
      return authedFetch(`${API_URL}/api/customers/${customerId}/tags/${encodeURIComponent(tag)}`, {
        method: 'DELETE',
      });
    },
    /** Fetch customers tagged as 'vendor' (legacy field on customers.tags, distinct from contact-tags). */
    fetchVendors: async (): Promise<Array<{ id: string; name: string; country?: string; tags?: string }>> => {
      const data = await authedFetch(`${API_URL}/api/customers`)
      const list = Array.isArray(data) ? data : (data?.customers ?? []);
      return list.filter((c: { tags?: string | string[] }) => {
        const tags = Array.isArray(c.tags) ? c.tags : (typeof c.tags === 'string' ? JSON.parse(c.tags || '[]') : []);
        return tags.includes('vendor') || tags.includes('Vendor');
      });
    },
  },

  rpc: {
    fulfillInvoice: async (invoiceId: string) => {
      return authedFetch(`${API_URL}/api/rpc/fulfill-invoice`, {
        method: 'POST',
        body: JSON.stringify({ invoice_id: invoiceId }),
      });
    },
    shipInvoice: async (invoiceId: string, trackingNumber?: string) => {
      return authedFetch(`${API_URL}/api/rpc/ship-invoice`, {
        method: 'POST',
        body: JSON.stringify({ invoice_id: invoiceId, tracking_number: trackingNumber }),
      });
    },
    retryPaidStock: async (invoiceId: string): Promise<{ success: true; stock: { state: string } }> => {
      return authedFetch(`${API_URL}/api/rpc/retry-paid-stock`, {
        method: 'POST',
        body: JSON.stringify({ invoice_id: invoiceId }),
      });
    },
    stockTakenByHand: (invoiceId: string): Promise<{ success: true; stock: { state: string } }> => authedFetch(`${API_URL}/api/rpc/stock-taken-by-hand`, { method: 'POST', body: JSON.stringify({ invoice_id: invoiceId }) }),
    cancelInvoice: async (invoiceId: string): Promise<{ success: true; refund_required: boolean }> => {
      return authedFetch(`${API_URL}/api/rpc/cancel-invoice`, {
        method: 'POST',
        body: JSON.stringify({ invoice_id: invoiceId }),
      });
    },
    voidInvoice: async (invoiceId: string) => {
      return authedFetch(`${API_URL}/api/rpc/void-invoice`, {
        method: 'POST',
        body: JSON.stringify({ invoice_id: invoiceId }),
      });
    },
    splitInvoice: async (invoiceId: string, lineItemIds: string[]) => {
      return authedFetch(`${API_URL}/api/rpc/split-invoice`, {
        method: 'POST',
        body: JSON.stringify({ invoice_id: invoiceId, line_item_ids: lineItemIds }),
      });
    },
    truncateAll: async () => {
      if (!window.confirm('DANGER: This will permanently delete ALL data. This action cannot be undone. Are you sure?')) {
        throw new Error('Operation cancelled by user');
      }
      return authedFetch(`${API_URL}/api/rpc/truncate-all`, {
        method: 'POST',
      });
    },
    backfillCustomerLinks: async () => {
      return authedFetch(`${API_URL}/api/rpc/backfill-customer-links`, {
        method: 'POST',
      });
    },
    autoLinkVendors: async () => {
      return authedFetch(`${API_URL}/api/rpc/auto-link-vendors`, {
        method: 'POST',
      });
    },
    resetStockVerification: async () => {
      return authedFetch(`${API_URL}/api/rpc/reset-stock-verification`, {
        method: 'POST',
      });
    },
    linkLineItem: async (invoiceId: string, lineItemId: string, productId: string) => {
      return authedFetch(`${API_URL}/api/rpc/link-line-item`, {
        method: 'POST',
        body: JSON.stringify({ invoice_id: invoiceId, line_item_id: lineItemId, product_id: productId }),
      });
    },
    reserveStock: async (invoiceId: string) => {
      return authedFetch(`${API_URL}/api/rpc/reserve-stock`, {
        method: 'POST',
        body: JSON.stringify({ invoice_id: invoiceId }),
      });
    },
    releaseStock: async (invoiceId: string) => {
      return authedFetch(`${API_URL}/api/rpc/release-stock`, {
        method: 'POST',
        body: JSON.stringify({ invoice_id: invoiceId }),
      });
    },
  },

  stockHolds: {
    available: async (productId: string) => {
      return authedFetch(`${API_URL}/api/stock/available?product_id=${productId}`)
    },
  },

  intakeCommits: {
    get: (id: string): Promise<IntakeCommitPlan> =>
      authedFetch(`${API_URL}/api/intake-commits/${encodeURIComponent(id)}`),
    save: (id: string, payload: Pick<IntakeCommitPlan, 'batch_id' | 'products' | 'purchase_records'>): Promise<IntakeCommitPlan> =>
      authedFetch(`${API_URL}/api/intake-commits/${encodeURIComponent(id)}`, {
        method: 'PUT', body: JSON.stringify(payload),
      }),
    complete: (id: string): Promise<{ success: boolean }> =>
      authedFetch(`${API_URL}/api/intake-commits/${encodeURIComponent(id)}/complete`, {
        method: 'POST', body: '{}',
      }),
  },

  logistics: {
    saveAddress: (input: LogisticsAddressInput, id?: string): Promise<{ address: LogisticsAddress }> =>
      authedFetch(`${API_URL}/api/logistics/addresses${id ? `/${encodeURIComponent(id)}` : ''}`, { method: id ? 'PATCH' : 'POST', body: JSON.stringify(input) }),
    archiveAddress: (id: string): Promise<{ address: LogisticsAddress }> =>
      authedFetch(`${API_URL}/api/logistics/addresses/${encodeURIComponent(id)}/archive`, { method: 'POST', body: '{}' }),
    saveService: (id: string | null, input: LogisticsServiceInput): Promise<{ service: LogisticsService }> =>
      authedFetch(`${API_URL}/api/logistics/services${id ? `/${encodeURIComponent(id)}` : ''}`, { method: id ? 'PATCH' : 'POST', body: JSON.stringify(input) }),
    archiveService: (id: string): Promise<{ service: LogisticsService }> =>
      authedFetch(`${API_URL}/api/logistics/services/${encodeURIComponent(id)}/archive`, { method: 'POST', body: '{}' }),
    tracking: (): Promise<LogisticsTracking> => authedFetch(`${API_URL}/api/logistics`),
    saveOrder: (id: string, input: LogisticsOrderInput): Promise<{ order: LogisticsOrder }> =>
      authedFetch(`${API_URL}/api/logistics/orders/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(input) }),
    markAtLogistics: (id: string): Promise<{ order: LogisticsOrder }> =>
      authedFetch(`${API_URL}/api/logistics/orders/${encodeURIComponent(id)}/arrive`, { method: 'POST', body: '{}' }),
    createShipment: (input: LogisticsShipmentInput): Promise<{ shipment: LogisticsShipment }> =>
      authedFetch(`${API_URL}/api/logistics/shipments`, { method: 'POST', body: JSON.stringify(input), retryTimeouts: true }),
    updateShipment: (id: string, input: LogisticsShipmentUpdate): Promise<{ shipment: LogisticsShipment }> =>
      authedFetch(`${API_URL}/api/logistics/shipments/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(input) }),
    cancelShipment: (id: string): Promise<{ shipment: LogisticsShipment }> =>
      authedFetch(`${API_URL}/api/logistics/shipments/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: '{}' }),
    dispatchShipment: (id: string): Promise<{ shipment: LogisticsShipment }> =>
      authedFetch(`${API_URL}/api/logistics/shipments/${encodeURIComponent(id)}/dispatch`, { method: 'POST', body: '{}' }),
    referStudioLine: (shipmentId: string, lineId: string, input: StudioReceiptReferralInput): Promise<{ referral: StudioReceiptReferral }> =>
      authedFetch(`${API_URL}/api/logistics/shipments/${encodeURIComponent(shipmentId)}/lines/${encodeURIComponent(lineId)}/referrals`, { method: 'POST', body: JSON.stringify(input), retryTimeouts: true }),
    resolveStudioReferral: (id: string, resolution: string): Promise<{ referral: StudioReceiptReferral }> =>
      authedFetch(`${API_URL}/api/logistics/studio-referrals/${encodeURIComponent(id)}/resolve`, { method: 'POST', body: JSON.stringify({ resolution }), retryTimeouts: true }),
    receiveShipment: async (id: string, input: LogisticsReceiveInput): Promise<{ committed: true; recorded: Array<{ line_id: string; [key: string]: unknown }>; shipment: LogisticsShipment }> => {
      const result = await authedFetch(`${API_URL}/api/logistics/shipments/${encodeURIComponent(id)}/receive`, { method: 'POST', body: JSON.stringify(input), retryTimeouts: true });
      // HTTP success may contain a partial stock write. Keep the original intent until every line is confirmed.
      if (result?.failed?.code === 'studio_referral_open') throw new ApiError(result.failed.error, 409, result.failed);
      if (result?.committed !== true) throw new Error('The arrival is not fully confirmed. Retry the same verified quantities to finish recording it.');
      return result;
    },
  },

  purchaseOrders: {
    tracking: (): Promise<{ rows: PurchaseTrackingRow[] }> => authedFetch(`${API_URL}/api/purchase-orders/tracking`),
    list: async (): Promise<PurchaseOrder[]> => {
      return authedFetch(`${API_URL}/api/purchase-orders`)
    },

    create: async (data: {
      vendor_name: string;
      vendor_id?: string;
      vendor_contact?: string;
      po_number?: string;
      items_json: string;
      total_usd?: number;
      display_currency?: string;
      status?: string;
      notes?: string;
      message_text?: string;
      request_id?: string;
      idempotency_key?: string;
      ship_mode?: 'air' | 'sea';
    }): Promise<{ id: string; status?: string; receipt_id?: string | null; lines?: Array<{ product_id: string; compass_entry_id: string | null; client_line_id: string | null; receipt_line_id: string | null }>; receipt_review_required?: boolean; unresolved_items?: Array<{ index: number; reason: string; item?: unknown }> }> => {
      return authedFetch(`${API_URL}/api/purchase-orders`, {
        method: 'POST',
        body: JSON.stringify({ ...data, request_id: data.request_id || data.idempotency_key || crypto.randomUUID() }),
        retryTimeouts: true,
      });
    },

    /** An emptied number is none: the shop stores NULL, never an empty string. */
    setTracking: async (id: string, tracking: string): Promise<{ success: boolean }> =>
      authedFetch(`${API_URL}/api/purchase-orders/${id}`, { method: 'PUT', body: JSON.stringify({ tracking_number: tracking }) }),

    updateStatus: async (id: string, status: string): Promise<{ success: boolean }> => {
      return authedFetch(`${API_URL}/api/purchase-orders/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });
    },
    prepareReceipt: async (id: string, input: { items?: Array<Record<string, unknown>> } = {}): Promise<{ receipt_id: string | null; unresolved_items: Array<{ index: number; reason: string }>; already_prepared?: boolean }> =>
      authedFetch(`${API_URL}/api/purchase-orders/${encodeURIComponent(id)}/prepare-receipt`, {
        method: 'POST', body: JSON.stringify(input), retryTimeouts: true,
      }),
  },

  /** Stock's On the way tab (worker/src/onTheWay.ts). The caller refreshes the shelf once, after its last tea. */
  onTheWay: {
    arrive: (body: { kind: 'line' | 'proposal'; id: string; quantity: number; rest: 'none' | 'coming'; covers: string[]; idempotency_key: string }): Promise<{ product_id: string; quantity: number; sample_grams_joined: number }> =>
      authedFetch(`${API_URL}/api/on-the-way/arrive`, { method: 'POST', body: JSON.stringify(body), retryTimeouts: true }),
    arrived: (): Promise<{ arrived: Array<{ product_id: string; quantity: number; arrived_at: string }> }> => authedFetch(`${API_URL}/api/on-the-way/arrived`),
    /** Ordered or shipped, or the parcel's number, for a tea noted in Curate. */
    setArrival: (id: string, body: { step?: 'ordered' | 'in_transit'; tracking_number?: string }): Promise<{ id: string }> =>
      authedFetch(`${API_URL}/api/on-the-way/arrivals/${encodeURIComponent(id)}/step`, { method: 'PUT', body: JSON.stringify(body) }),
    /** What one tea on an order cost in all. */
    setLineCost: (lineId: string, amount: number, currency: string): Promise<{ id: string }> =>
      authedFetch(`${API_URL}/api/on-the-way/lines/${encodeURIComponent(lineId)}/cost`, { method: 'PUT', body: JSON.stringify({ amount, currency }) }),
  },

  /** How bought tea travels home (Settings). The buying basket estimates freight from these. */
  shippingRoutes: {
    list: async (): Promise<ShippingRoute[]> => authedFetch(`${API_URL}/api/shipping-routes`),
    save: async (id: string | null, data: Record<string, unknown>): Promise<ShippingRoute> =>
      authedFetch(`${API_URL}/api/shipping-routes${id ? `/${id}` : ''}`, { method: id ? 'PUT' : 'POST', body: JSON.stringify(data) }),
    remove: async (id: string): Promise<{ removed: boolean }> => authedFetch(`${API_URL}/api/shipping-routes/${id}`, { method: 'DELETE' }),
    /** Every freight bill recorded on the account, newest first (the logistics map reads these). */
    bills: async (): Promise<FreightBill[]> => authedFetch(`${API_URL}/api/freight-bills`),
  },

  /** The Supplier sheet: rename a supplier everywhere (preview, then apply) and read its freight bills. */
  suppliers: {
    renamePreview: async (id: string, name: string): Promise<SupplierRenamePreview> =>
      authedFetch(`${API_URL}/api/suppliers/${encodeURIComponent(id)}/rename-preview?name=${encodeURIComponent(name)}`),
    rename: async (id: string, name: string, expectedOldName?: string): Promise<SupplierRenamePreview> =>
      authedFetch(`${API_URL}/api/suppliers/${encodeURIComponent(id)}/rename`, {
        method: 'POST', body: JSON.stringify({ name, expected_old_name: expectedOldName }),
      }),
    freight: async (id: string): Promise<SupplierFreightBill[]> =>
      authedFetch(`${API_URL}/api/suppliers/${encodeURIComponent(id)}/freight`),
  },

  activityLogs: {
    list: async (params?: { limit?: number; offset?: number; action?: string; search?: string; entity_id?: string }) => {
      const qp = new URLSearchParams();
      if (params?.limit) qp.set('limit', String(params.limit));
      if (params?.offset) qp.set('offset', String(params.offset));
      if (params?.action) qp.set('action', params.action);
      if (params?.search) qp.set('search', params.search);
      if (params?.entity_id) qp.set('entity_id', params.entity_id);
      return authedFetch(`${API_URL}/api/activity-logs?${qp}`)
    },
  },

  stockLedger: {
    list: async (productId?: string, limit = 50, offset = 0) => {
      const qp = new URLSearchParams({ limit: String(limit), offset: String(offset) });
      if (productId) qp.set('product_id', productId);
      return authedFetch(`${API_URL}/api/stock-ledger?${qp}`)
    },
  },

  batches: {
    list: async () => authedFetch(`${API_URL}/api/batches`),
    create: async (batch: { label: string; intake_date?: string | null; vendor?: string | null; note?: string | null }) => {
      return authedFetch(`${API_URL}/api/batches`, {
        method: 'POST',
        body: JSON.stringify(batch),
      });
    },
    products: async (batchId: string) => authedFetch(`${API_URL}/api/batches/${batchId}/products`),
  },

  generateWisdom: async (prompt: string) => {
    return authedFetch(`${API_URL}/api/generate-wisdom`, {
      method: 'POST',
      body: JSON.stringify({ prompt }),
    });
  },

  // One-tap Chinese name for a captured tea (the operator can't type hanzi).
  // Returns { chineseName, confident }.
  generateChineseName: async (params: { name: string; type?: string; originRegion?: string; year?: number }) => {
    return authedFetch(`${API_URL}/api/generate-chinese-name`, {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  extractFromImage: async (file: File, opts?: { skipUpload?: boolean }) => {
    const formData = new FormData();
    formData.append('file', file);
    // Callers that already uploaded the photo themselves set skipUpload so
    // the extract endpoint doesn't write a duplicate R2 object.
    if (opts?.skipUpload) formData.append('skip_upload', '1');
    // authedFetch: full header set (Authorization + X-Teajia-Account, no
    // Content-Type on FormData) + 401-refresh retry. The old hand-rolled
    // version read localStorage directly (missed sessionStorage tokens) and
    // sent no account header, so the R2 write could land without account scope.
    return authedFetch(`${API_URL}/api/extract-from-image`, {
      method: 'POST',
      body: formData,
    });
  },

  transcribeAudio: async (audioBlob: Blob): Promise<{ text: string; recording_id: string; audio_url?: string }> => {
    const formData = new FormData();
    const ext = audioBlob.type.includes('mp4') ? 'mp4' : audioBlob.type.includes('wav') ? 'wav' : 'webm';
    formData.append('file', audioBlob, `recording.${ext}`);
    return authedFetch(`${API_URL}/api/transcribe`, {
      method: 'POST',
      body: formData,
    });
  },

  retryTranscription: async (recordingId: string): Promise<{ text: string; recording_id: string; audio_url?: string }> =>
    authedFetch(`${API_URL}/api/transcriptions/${encodeURIComponent(recordingId)}/retry`, { method: 'POST' }),

  attachTranscription: async (recordingId: string, entryId: string, expectedAuth: NonNullable<ApiRequestInit['expectedAuth']>): Promise<{
    recording_id: string;
    audio_url: string;
    clip: { url: string; transcript?: string; timestamp: string; recordingId?: string };
    note: Record<string, any>;
    entry: Record<string, any>;
  }> => authedFetch(`${API_URL}/api/transcriptions/${encodeURIComponent(recordingId)}/attach`, {
    method: 'POST', body: JSON.stringify({ compass_entry_id: entryId }), expectedAuth, retryTimeouts: true,
  }),

  /** The same, onto a tea in Stock (worker/src/teaNotes.ts). */
  attachTranscriptionToProduct: async (recordingId: string, productId: string, expectedAuth: NonNullable<ApiRequestInit['expectedAuth']>): Promise<{
    recording_id: string; audio_url: string; note: Record<string, any>;
  }> => authedFetch(`${API_URL}/api/transcriptions/${encodeURIComponent(recordingId)}/attach`, {
    method: 'POST', body: JSON.stringify({ product_id: productId }), expectedAuth, retryTimeouts: true,
  }),

  transcriptionAudio: (recordingId: string, expectedAuth: NonNullable<ApiRequestInit['expectedAuth']>) =>
    authedBlobFetch(`${API_URL}/api/transcriptions/${encodeURIComponent(recordingId)}/audio`, { expectedAuth, cache: 'no-store', reportIncident: false }),

  discardTranscription: async (recordingId: string): Promise<{ ok: true }> =>
    authedFetch(`${API_URL}/api/transcriptions/${encodeURIComponent(recordingId)}`, { method: 'DELETE' }),

  uploadImage: async (
    file: File | Blob,
    options?: { productId?: string; slot?: 'main' | '1' | '2' | 'bag'; filename?: string; expectedAuth?: ApiRequestInit['expectedAuth'] },
  ) => {
    const formData = new FormData();
    // Browsers default a Blob filename to "blob"; pass a real .jpg filename so
    // the worker can derive an extension for stable-key uploads.
    const filename = options?.filename ?? (file instanceof File ? file.name : 'photo.jpg');
    formData.append('file', file, filename);
    if (options?.productId) formData.append('product_id', options.productId);
    if (options?.slot) formData.append('slot', options.slot);
    const data = await authedFetch(`${API_URL}/api/upload-image`, {
      method: 'POST',
      body: formData, expectedAuth: options?.expectedAuth,
    });
    return data.url as string;
  },

  // Same upload, but reports real progress (0..1) via XHR so a phone on cell
  // data shows a live bar instead of a silent wait. Falls back to uploadImage
  // semantics on error.
  uploadImageProgress: async (
    file: File | Blob,
    onProgress: (p: number) => void,
    options?: { filename?: string; person?: { id: string | null } },
  ): Promise<string> => {
    const formData = new FormData();
    const filename = options?.filename ?? (file instanceof File ? file.name : 'photo.jpg');
    formData.append('file', file, filename);
    if (options?.person) { formData.append('for', 'person'); if (options.person.id) formData.append('person_id', options.person.id); } // kept under the person (worker/src/uploadImageKey.ts)
    // Use the same headers authedFetch sends (Authorization + X-Teajia-Account),
    // but NOT Content-Type, the browser sets the multipart boundary itself.
    // Network-level failures (timeout / connection reset) retry on a fresh
    // connection up to 2 extra times, on GFW-style jumpy links the first
    // attempt often dies mid-stream while an immediate retry lands. HTTP
    // errors (4xx/5xx) are real answers from the server and do NOT retry.
    // Each attempt creates at most one R2 object, so a duplicate is harmless.
    const attemptUpload = () => new Promise<string>((resolve, reject) => {
      const headers = authHeaders();
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${API_URL}/api/upload-image`);
      for (const [k, v] of Object.entries(headers)) {
        if (k.toLowerCase() === 'content-type') continue;
        xhr.setRequestHeader(k, v);
      }
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try { resolve(JSON.parse(xhr.responseText).url as string); }
          catch { reject(new Error('bad upload response')); }
        } else reject(Object.assign(new Error(`upload failed: ${xhr.status}`), { permanent: true }));
      };
      xhr.onerror = () => reject(new Error('network error'));
      xhr.ontimeout = () => reject(new Error('upload timed out'));
      xhr.timeout = 60000; // never hang forever on a flaky phone connection
      xhr.send(formData);
    });
    let lastErr: any;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await attemptUpload();
      } catch (err: any) {
        lastErr = err;
        if (err?.permanent) throw err;
        onProgress(0); // reset the bar so the retry doesn't look stuck at 90%
        await new Promise(resolve => setTimeout(resolve, 800));
      }
    }
    throw lastErr;
  },

  events: {
    // Admin endpoints
    listAdmin: async () => {
      return authedFetch(`${API_URL}/api/admin/events`)
    },
    getAdmin: async (id: string) => {
      return authedFetch(`${API_URL}/api/admin/events/${id}`)
    },
    create: async (data: Record<string, any>) => {
      return authedFetch(`${API_URL}/api/admin/events`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    update: async (id: string, data: Record<string, any>) => {
      return authedFetch(`${API_URL}/api/admin/events/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    delete: async (id: string) => {
      return authedFetch(`${API_URL}/api/admin/events/${id}`, {
        method: 'DELETE',
      });
    },
    getAttendees: async (id: string) => {
      return authedFetch(`${API_URL}/api/admin/events/${id}/attendees`)
    },
    updateAttendee: async (id: string, data: Record<string, any>) => {
      return authedFetch(`${API_URL}/api/admin/attendees/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    getNotifications: async (id: string) => {
      return authedFetch(`${API_URL}/api/admin/events/${id}/notifications`)
    },
    /** What happened to the session's seats (J9). An in-app list; nothing is sent. */
    getSeatNotices: async (id: string): Promise<{ notices: import('./hostingApi').SeatNotice[] }> => {
      return authedFetch(`${API_URL}/api/admin/events/${encodeURIComponent(id)}/seat-notices`)
    },
    createNotifications: async (id: string) => {
      return authedFetch(`${API_URL}/api/admin/events/${id}/notifications`, {
        method: 'POST',
      });
    },
    getPostSession: (id: string): Promise<AdminEventPostSession> =>
      authedFetch(`${API_URL}/api/admin/events/${id}/post-session`),
    upsertPostSession: async (id: string, data: Record<string, any>) => {
      return authedFetch(`${API_URL}/api/admin/events/${id}/post-session`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    shareAttendeeRecap: (id: string, sessionNotes: string): Promise<{ success: true }> =>
      authedFetch(`${API_URL}/api/admin/events/${id}/attendee-recap`, {
        method: 'POST',
        body: JSON.stringify({ session_notes: sessionNotes }),
      }),
    createArticleDraft: (id: string): Promise<{ existing: boolean; article: ReviewedDbArticle }> =>
      authedFetch(`${API_URL}/api/admin/events/${id}/article-draft`, { method: 'POST' }),
    duplicate: async (id: string, input: { slug: string; eventDate: string }) => {
      return authedFetch(`${API_URL}/api/admin/events/${id}/duplicate`, {
        method: 'POST',
        body: JSON.stringify({ slug: input.slug, event_date: input.eventDate }),
      });
    },
    batchAttendance: async (id: string, attendeeIds: string[], attended: boolean) => {
      return authedFetch(`${API_URL}/api/admin/events/${id}/attendance`, {
        method: 'POST',
        body: JSON.stringify({ attendee_ids: attendeeIds, attended }),
      });
    },
    getTeaMenu: async (id: string) => {
      return authedFetch(`${API_URL}/api/admin/events/${id}/tea-menu`)
    },
    upsertTeaMenu: async (id: string, items: Record<string, any>[]) => {
      return authedFetch(`${API_URL}/api/admin/events/${id}/tea-menu`, {
        method: 'POST',
        body: JSON.stringify({ items }),
      });
    },
    deleteTeaMenuItem: async (id: string, itemId: string) => {
      return authedFetch(`${API_URL}/api/admin/events/${id}/tea-menu/${itemId}`, {
        method: 'DELETE',
      });
    },
    getTastingNotes: async (id: string) => {
      return authedFetch(`${API_URL}/api/admin/events/${id}/tasting-notes`)
    },
    // V2: Attendee approval actions
    approveAttendee: async (id: string, data?: { approved_guests?: number; message?: string }) => {
      return authedFetch(`${API_URL}/api/admin/attendees/${id}/approve`, {
        method: 'PUT',
        body: JSON.stringify(data || {}),
      });
    },
    denyAttendee: async (id: string, data?: { message?: string }) => {
      return authedFetch(`${API_URL}/api/admin/attendees/${id}/deny`, {
        method: 'PUT',
        body: JSON.stringify(data || {}),
      });
    },
    getPendingAttendees: async () => {
      return authedFetch(`${API_URL}/api/admin/pending-attendees`)
    },
    waitlistAttendee: async (id: string) => {
      return authedFetch(`${API_URL}/api/admin/attendees/${id}/waitlist`, {
        method: 'PUT',
      });
    },
    approveBatch: async (eventId: string, attendeeIds: string[], approvedGuestsMap?: Record<string, number>) => {
      return authedFetch(`${API_URL}/api/admin/events/${eventId}/approve-batch`, {
        method: 'POST',
        body: JSON.stringify({ attendee_ids: attendeeIds, approved_guests_map: approvedGuestsMap }),
      });
    },
    getShareMessages: async (id: string) => {
      return authedFetch(`${API_URL}/api/admin/events/${id}/share`)
    },
    sendEmailInvites: async (_id: string, _data: Record<string, any>) => {
      throw new EmailDeliveryUnavailableError();
    },
    /** Email delivery is not configured for Release 1. */
    sendInvites: async (_eventId: string): Promise<{ sent: number; failed: number }> => {
      throw new EmailDeliveryUnavailableError();
    },
    /** Fetch the public tea menu for an event (no auth required). */
    getPublicTeaMenu: async (slug: string) => {
      const res = await fetchWithTimeout(`${API_URL}/api/events/${slug}/tea-menu`);
      if (!res.ok) return [];
      return res.json();
    },
    /** Email delivery is not configured for Release 1. */
    sendEventInvites: async (_eventId: string): Promise<{ sent: number; failed: number }> => {
      throw new EmailDeliveryUnavailableError();
    },
    getCustomerJourney: async (customerId: string) => {
      return authedFetch(`${API_URL}/api/admin/customers/${customerId}/journey`)
    },
    // V2: Interest capture
    registerInterest: async (slug: string, data: { name?: string; phone?: string; email?: string }) => {
      const res = await fetchWithTimeout(`${API_URL}/api/events/${slug}/interest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      return handleResponse(res);
    },
    // F12: List interest signups for an event
    getInterestSignups: async (eventId: string) => {
      return authedFetch(`${API_URL}/api/admin/events/${eventId}/interest`)
    },
    // F12: Convert interest signups to RSVPs
    convertInterestToRsvp: async (eventId: string) => {
      return authedFetch(`${API_URL}/api/admin/events/${eventId}/convert-interest`, {
        method: 'POST',
      });
    },
    // F40: Create next recurring event occurrence
    createNextEventOccurrence: async (eventId: string, nextDate: string, slug: string) => {
      return authedFetch(`${API_URL}/api/admin/events/${eventId}/create-next`, {
        method: 'POST',
        body: JSON.stringify({ next_date: nextDate, slug }),
      });
    },
    // F7: Mark event as complete and auto-draft invoices
    completeEvent: async (eventId: string) => {
      return authedFetch(`${API_URL}/api/admin/events/${eventId}/complete`, {
        method: 'POST',
      });
    },
    // Public endpoints
    listPublic: async () => {
      // Launch 3 (J10): signed in, the list also carries tables shown to people on Teajia (cache cleared on sign-in change, src/index.tsx).
      if (fewHostsOpen() && anyoneHostsOpen() && getToken()) {
        try {
          return await authedFetch(`${API_URL}/api/me/sessions`);
        } catch {
          // Fall back to the public list, which is always right to show.
        }
      }
      const res = await fetchWithTimeout(`${API_URL}/api/events`);
      return handleResponse(res);
    },
    /** `seat` is this device's own guest link for the table: with a confirmed seat the answer adds the first names at it. */
    getPublic: async (slug: string, seat?: string | null) => {
      const res = await fetchWithTimeout(`${API_URL}/api/events/${slug}/public${seat ? `?seat=${encodeURIComponent(seat)}` : ''}`);
      return handleResponse(res);
    },
    /** Fetch the public post-session recap for a completed event (no auth required). */
    getPublicRecap: async (slug: string) => {
      const res = await fetchWithTimeout(`${API_URL}/api/events/${slug}/recap`);
      return handleResponse(res);
    },
    getAvailability: async (slug: string) => {
      const res = await fetchWithTimeout(`${API_URL}/api/events/${slug}/availability`);
      return handleResponse(res);
    },
    // purpose 'venue-guide': a step photograph of the way in, served private and short-lived.
    uploadFlyer: async (file: File | Blob, purpose?: 'venue-guide') => {
      const formData = new FormData();
      formData.append('file', file);
      if (purpose) formData.append('purpose', purpose);
      return authedFetch(`${API_URL}/api/upload-flyer`, {
        method: 'POST',
        body: formData,
      });
    },
  },

  venues: {
    list: async () => {
      return authedFetch(`${API_URL}/api/admin/venues`);
    },
    create: async (data: Record<string, any>) => {
      return authedFetch(`${API_URL}/api/admin/venues`, {
        method: 'POST', body: JSON.stringify(data),
      });
    },
    update: async (id: string, data: Record<string, any>) => {
      return authedFetch(`${API_URL}/api/admin/venues/${id}`, {
        method: 'PUT', body: JSON.stringify(data),
      });
    },
    delete: async (id: string) => {
      return authedFetch(`${API_URL}/api/admin/venues/${id}`, {
        method: 'DELETE',
      });
    },
    uploadPhoto: async (venueId: string, file: File) => {
      const formData = new FormData();
      formData.append('file', file);
      return authedFetch(`${API_URL}/api/admin/venues/${venueId}/photos`, {
        method: 'POST', body: formData,
      });
    },
    createSpace: async (venueId: string, data: Record<string, any>) => {
      return authedFetch(`${API_URL}/api/admin/venues/${venueId}/spaces`, {
        method: 'POST', body: JSON.stringify(data),
      });
    },
    updateSpace: async (venueId: string, spaceId: string, data: Record<string, any>) => {
      return authedFetch(`${API_URL}/api/admin/venues/${venueId}/spaces/${spaceId}`, {
        method: 'PUT', body: JSON.stringify(data),
      });
    },
    deleteSpace: async (venueId: string, spaceId: string) => {
      return authedFetch(`${API_URL}/api/admin/venues/${venueId}/spaces/${spaceId}`, {
        method: 'DELETE',
      });
    },
    getEvents: async (venueId: string) => {
      return authedFetch(`${API_URL}/api/admin/venues/${venueId}/events`)
    },
    listPublic: async () => {
      const res = await fetchWithTimeout(`${API_URL}/api/venues/public`);
      return handleResponse(res);
    },
  },

  savedLocations: {
    list: async () => {
      return authedFetch(`${API_URL}/api/admin/locations`)
    },
    create: async (data: Record<string, any>) => {
      return authedFetch(`${API_URL}/api/admin/locations`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    update: async (id: string, data: Record<string, any>) => {
      return authedFetch(`${API_URL}/api/admin/locations/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    delete: async (id: string) => {
      return authedFetch(`${API_URL}/api/admin/locations/${id}`, {
        method: 'DELETE',
      });
    },
  },

  newsletter: {
    subscribe: async (email: string, source = 'website') => {
      const res = await fetchWithTimeout(`${API_URL}/api/newsletter/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, source }),
      });
      return handleResponse(res);
    },
    subscribers: async () => {
      return authedFetch(`${API_URL}/api/newsletter/subscribers`)
    },
  },

  rsvp: {
    submit: async (slug: string, data: Record<string, any>) => {
      const body = {
        full_name: data.fullName,
        phone_number: data.phoneNumber || undefined,
        email: data.email || undefined,
        contact_method: data.contactMethod,
        guest_requests: data.guests?.map((g: any) => ({
          nameHint: g.nameHint,
          contact: g.contact || undefined,
        })),
        notes: data.notes || undefined,
        show_in_guest_list: data.show_in_guest_list ? true : undefined,
        // Only a tick on "Please, no photographs of me" is sent; silence stays silence.
        photo_consent: data.noPhotographs ? false : undefined,
        seat_key: data.seatKey || undefined,
        // The pass's "Let this host tell me about future sits": sent only from the pass.
        future_sits: typeof data.future_sits === 'boolean' ? data.future_sits : undefined,
      };
      return authedFetch(`${API_URL}/api/events/${slug}/rsvp`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
    },
    /** The signed-in account keeps a seat asked for without one (worker/src/seatKeep.ts). */
    keep: async (token: string) => authedFetch(`${API_URL}/api/rsvp/${encodeURIComponent(token)}/keep`, { method: 'POST' }),
    get: async (token: string) => {
      const res = await fetchWithTimeout(`${API_URL}/api/rsvp/${token}`, {
        headers: { 'Content-Type': 'application/json' },
      });
      return handleResponse(res);
    },
    update: async (token: string, data: Record<string, any>) => {
      const res = await fetchWithTimeout(`${API_URL}/api/rsvp/${token}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      return handleResponse(res);
    },
    claim: async (token: string) => {
      const res = await fetchWithTimeout(`${API_URL}/api/rsvp/${token}/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      return handleResponse(res);
    },
    /** A signed-in confirmed guest of a tasting joins its session; answers the session id. */
    openTasting: async (token: string): Promise<{ session_id: string }> => {
      return authedFetch(`${API_URL}/api/rsvp/${encodeURIComponent(token)}/tasting`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
    },
    getPostSession: async (token: string) => {
      const res = await fetchWithTimeout(`${API_URL}/api/rsvp/${token}/post-session`, {
        headers: { 'Content-Type': 'application/json' },
      });
      return handleResponse(res);
    },
    submitTastingNotes: async (token: string, notes: Record<string, any>[]) => {
      const res = await fetchWithTimeout(`${API_URL}/api/rsvp/${token}/tasting-notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes }),
      });
      return handleResponse(res);
    },
    findByPhone: async (slug: string, phoneNumber: string) => {
      const res = await fetchWithTimeout(`${API_URL}/api/events/${slug}/find-rsvp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone_number: phoneNumber }),
      });
      return handleResponse(res);
    },
    findByEmail: async (slug: string, email: string) => {
      const res = await fetchWithTimeout(`${API_URL}/api/events/${slug}/find-rsvp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      return handleResponse(res);
    },
    findByAccount: async (slug: string) => {
      const token = localStorage.getItem(AUTH_TOKEN_STORAGE_KEY) || sessionStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
      const res = await fetchWithTimeout(`${API_URL}/api/events/${slug}/find-rsvp`, {
        method: 'POST',
        headers: {
          'Content-Length': '0',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      return handleResponse(res);
    },
    // V2: Cancel with optional note
    cancel: async (token: string, note?: string) => {
      const res = await fetchWithTimeout(`${API_URL}/api/rsvp/${token}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'cancelled', cancellation_note: note }),
      });
      return handleResponse(res);
    },
    // V2: Mark first-visit briefing seen
    markBriefed: async (token: string) => {
      const res = await fetchWithTimeout(`${API_URL}/api/rsvp/${token}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ first_visit_briefed: 1 }),
      });
      return handleResponse(res);
    },
  },

  // V2: Guest invite single-use links
  guestInvites: {
    get: async (token: string) => {
      const res = await fetchWithTimeout(`${API_URL}/api/guest-invite/${token}`, {
        headers: { 'Content-Type': 'application/json' },
      });
      return handleResponse(res);
    },
    claim: async (token: string, data: { name: string; phone?: string; email?: string }) => {
      const res = await fetchWithTimeout(`${API_URL}/api/guest-invite/${token}/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      return handleResponse(res);
    },
  },

  // Verification codes power both event identity and passwordless sign-in.
  verify: {
    requestCode: async (contact: string, purpose: 'signin' | 'event' = 'event', options: { passwordFirst?: boolean } = {}) => {
      const res = await fetchWithTimeout(`${API_URL}/api/verify/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contact, method: 'email', purpose, ...(options.passwordFirst ? { password_first: true } : {}) }),
      });
      return handleResponse(res);
    },
    confirmCode: async (contact: string, code: string, purpose: 'signin' | 'event' = 'event') => {
      const res = await fetchWithTimeout(`${API_URL}/api/verify/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contact, code, purpose }),
      });
      const data = await handleResponse(res);
      return data;
    },
  },

  // V2: Guest journey (tea history, seals, impressions)
  journey: {
    get: async (contact: string, token: string) => {
      const res = await fetchWithTimeout(`${API_URL}/api/journey/${encodeURIComponent(contact)}?token=${encodeURIComponent(token)}`, {
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await handleResponse(res);
      return {
        sessionsAttended: Number(data.sessions_attended ?? 0),
        totalTeas: Number(data.total_teas ?? 0),
        teaTypeMap: data.tea_type_map ?? {},
        favorites: data.favorites ?? [],
        impressions: (data.impressions ?? []).map((item: Record<string, unknown>) => ({
          text: item.text,
          teaName: item.tea_name,
          eventTitle: item.event_title,
          date: item.date,
        })),
        milestones: data.milestones ?? [],
        seals: (data.seals ?? []).map((item: Record<string, unknown>) => ({
          eventId: item.event_id,
          title: item.title,
          date: item.date,
          flyerUrl: item.flyer_url,
        })),
      };
    },
  },

  curateWorkspace: {
    attachmentBlob: (id: string): Promise<Blob> => authedBlobFetch(`${API_URL}/api/curate/attachments/${encodeURIComponent(id)}/content`),
    vendor: (id: string): Promise<any> => authedFetch(`${API_URL}/api/curate/vendors/${encodeURIComponent(id)}/profile`),
    saveVendor: (id: string, patch: Record<string, unknown>): Promise<any> => authedFetch(`${API_URL}/api/curate/vendors/${encodeURIComponent(id)}/profile`, { method: 'PUT', body: JSON.stringify(patch) }),
    quotes: (vendorId?: string): Promise<any[]> => authedFetch(`${API_URL}/api/curate/quotes${vendorId ? `?vendor_id=${encodeURIComponent(vendorId)}` : ''}`),
    quote: (id: string): Promise<any> => authedFetch(`${API_URL}/api/curate/quotes/${encodeURIComponent(id)}`),
    saveQuote: (input: Record<string, unknown>, id?: string): Promise<any> => authedFetch(`${API_URL}/api/curate/quotes${id ? `/${encodeURIComponent(id)}` : ''}`, { method: id ? 'PUT' : 'POST', body: JSON.stringify(input) }),
    attachments: (entityType: string, entityId: string): Promise<any[]> => authedFetch(`${API_URL}/api/curate/attachments?entity_type=${encodeURIComponent(entityType)}&entity_id=${encodeURIComponent(entityId)}`),
    upload: (input: Record<string, unknown>): Promise<any> => authedFetch(`${API_URL}/api/curate/attachments`, { method: 'POST', body: JSON.stringify(input) }),
    holdings: (samplesOnly = false, teaId?: string): Promise<any[]> => authedFetch(`${API_URL}/api/curate/holdings?samples_only=${samplesOnly}${teaId ? `&tea_id=${encodeURIComponent(teaId)}` : ''}`),
    /**
     * Every holding, read one bounded page at a time.
     *
     * The server answers at most 200 canonical teas per call now, because the
     * unbounded version of this read exhausted D1's daily row allowance and
     * took the whole API down. A screen that lists the shelf therefore pages,
     * and `samples_only` makes that mandatory rather than merely tidy: the
     * filter is applied to the page, so a page of 200 teas can return two
     * samples, or none, with more still to come. Stopping on an empty page
     * would hide the rest of the samples; the loop follows `has_more`.
     *
     * `pageCap` is the stop of last resort, not a page size: a shelf larger
     * than 10,000 teas should be served by a real query, not by this loop.
     */
    allHoldings: async (samplesOnly = false, pageCap = 50): Promise<any[]> => {
      const all: any[] = [];
      let cursor: string | null = null;
      for (let page = 0; page < pageCap; page++) {
        const query = new URLSearchParams({ samples_only: String(samplesOnly), paged: '1' });
        if (cursor) query.set('cursor', cursor);
        const result: { holdings?: any[]; has_more?: boolean; next_cursor?: string | null } =
          await authedFetch(`${API_URL}/api/curate/holdings?${query.toString()}`);
        all.push(...(result?.holdings ?? []));
        if (!result?.has_more || !result?.next_cursor) return all;
        cursor = result.next_cursor;
      }
      return all;
    },
    history: (entityType: string, entityId: string): Promise<any> => authedFetch(`${API_URL}/api/curate/history?entity_type=${encodeURIComponent(entityType)}&entity_id=${encodeURIComponent(entityId)}`),
    correct: (command: Record<string, unknown>, confirm?: string): Promise<any> => authedFetch(`${API_URL}/api/curate/correct`, { method: 'POST', body: JSON.stringify({ command, confirm }) }),
    undo: (confirm?: string, mutationId?: string): Promise<any> => authedFetch(`${API_URL}/api/curate/undo`, { method: 'POST', body: JSON.stringify({ confirm, mutation_id: mutationId }) }),
    order: (input: Record<string, unknown>): Promise<any> => authedFetch(`${API_URL}/api/curate/order`, { method: 'POST', body: JSON.stringify(input) }),
  },
  compass: {
    saveEncounter: (id: string, payload: { entry: CompassWrite; notes: Record<string, unknown>[]; sessions: Record<string, unknown>[]; changes?: Record<string, unknown> }, options: ApiBackgroundOptions = {}): Promise<{ syncedIds: string[]; noteIds: string[]; sessionIds: string[] }> =>
      authedFetch(`${API_URL}/api/compass/entries/${encodeURIComponent(id)}/save`, { ...options, method: 'POST', body: JSON.stringify(payload), retryTimeouts: true }),
    listReceiptProposals: async (params: { status?: 'pending' | 'accepted' | 'rejected' | 'all'; compass_entry_id?: string; idempotency_key?: string } = {}): Promise<{ proposals: CurateReceiptProposal[] }> => {
      const query = new URLSearchParams();
      if (params.status) query.set('status', params.status);
      if (params.compass_entry_id) query.set('compass_entry_id', params.compass_entry_id);
      if (params.idempotency_key) query.set('idempotency_key', params.idempotency_key);
      const result = await authedFetch(`${API_URL}/api/curate/receipt-proposals?${query}`);
      return { proposals: Array.isArray(result) ? result : result.pending ?? result.proposals ?? [] };
    },
    list: async (params?: { status?: string; vendor_id?: string }, options: ApiBackgroundOptions = {}) => {
      const qp = new URLSearchParams();
      if (params?.status) qp.set('status', params.status);
      if (params?.vendor_id) qp.set('vendor_id', params.vendor_id);
      const qs = qp.toString();
      return authedFetch(`${API_URL}/api/compass/entries${qs ? `?${qs}` : ''}`, options)
    },
    create: async (entry: CompassWrite) => {
      return authedFetch(`${API_URL}/api/compass/entries`, {
        method: 'POST',
        body: JSON.stringify(entry),
      });
    },
    update: async (id: string, updates: CompassWrite) => {
      // PUT by id, idempotent, safe to retry through a GFW timeout.
      return authedFetch(`${API_URL}/api/compass/entries/${id}`, {
        method: 'PUT',
        body: JSON.stringify(updates),
        retryTimeouts: true,
      });
    },
    remove: async (id: string, options: ApiBackgroundOptions = {}) => {
      // DELETE by id, idempotent, safe to retry through a GFW timeout.
      return authedFetch(`${API_URL}/api/compass/entries/${id}`, {
        ...options,
        method: 'DELETE',
        retryTimeouts: true,
      });
    },
    sync: async (
      entries: CompassWrite[],
      options: ApiBackgroundOptions = {},
      changes: Record<string, { fields: string[]; base: Record<string, unknown>; edited_at: Record<string, string> }> = {},
    ): Promise<CompassSyncResult> => {
      // Worker uses an ownership-scoped upsert keyed by entry id, idempotent
      // without replacing server-owned or omitted fields. `changes` names the
      // fields each existing tea changed, so only those are written.
      return authedFetch(`${API_URL}/api/compass/sync`, {
        ...options,
        method: 'POST',
        body: JSON.stringify(Object.keys(changes).length ? { entries, changes } : { entries }),
        retryTimeouts: true,
      });
    },
    /** Promote a compass entry to a Draft product in the active account.
     *  Idempotent, returns the existing product if already promoted. */
    promote: async (entryId: string, options: ApiBackgroundOptions = {}): Promise<{ id: string; product: Record<string, any>; alreadyPromoted: boolean }> => {
      return authedFetch(`${API_URL}/api/compass/entries/${entryId}/promote`, {
        ...options,
        method: 'POST',
        retryTimeouts: true,
      });
    },
    proposeReceipt: async (entryId: string, proposal: {
      purpose: 'working' | 'sample' | 'personal'; quantity: number; unit: 'g' | 'unit';
      acquisition_kind: 'purchase' | 'free_sample' | 'gift' | 'transfer' | 'other';
      idempotency_key: string; product_id?: string; batch_id?: string;
      /** Bought leaf that is not to join the tea's sample holding. */
      separate_holding?: boolean;
      product_name?: string; product_type?: string; import_id?: string; import_item_id?: string;
    }): Promise<CurateReceiptProposal> => authedFetch(`${API_URL}/api/compass/entries/${entryId}/receipt-proposals`, {
      method: 'POST', body: JSON.stringify(proposal), retryTimeouts: true,
    }),
    updateReceiptProposal: async (id: string, updates: Partial<Pick<CurateReceiptProposal,
      'product_id' | 'batch_id' | 'product_name' | 'product_type' | 'purpose' | 'quantity' | 'unit' | 'acquisition_kind'>>): Promise<CurateReceiptProposal> =>
      authedFetch(`${API_URL}/api/curate/receipt-proposals/${id}`, { method: 'PUT', body: JSON.stringify(updates), retryTimeouts: true }),
    acceptReceiptProposal: async (id: string): Promise<{ proposal: CurateReceiptProposal; product_id: string; ledger_id: string; alreadyAccepted: boolean }> =>
      authedFetch(`${API_URL}/api/curate/receipt-proposals/${id}/accept`, { method: 'POST', retryTimeouts: true }),
    rejectReceiptProposal: async (id: string): Promise<CurateReceiptProposal> =>
      authedFetch(`${API_URL}/api/curate/receipt-proposals/${id}/reject`, { method: 'POST', retryTimeouts: true }),
    /** Purchase receipt history, including accepted quantities. Kept separate from pending-only Today data. */
    receiptHistory: async (): Promise<{ pending: CuratePurchaseReceipt[] }> =>
      authedFetch(`${API_URL}/api/curate/receipt-proposals?include_closed=1`),
    /** Orders on their way: one pending receipt per tea, accepted when it arrives. */
    pendingReceipts: async (): Promise<{ pending: CuratePendingReceipt[] }> =>
      authedFetch(`${API_URL}/api/curate/receipt-proposals`),
    /** Teas an agent found, waiting for a pick; grouped by where they were found. */
    agentSuggestions: async (): Promise<{ waiting: CurateSuggestionGroup[] }> =>
      authedFetch(`${API_URL}/api/curate/suggestions`),
    pickAgentSuggestions: async (body: { pick: string[]; drop: string[]; as?: 'sample' | 'considering' }) =>
      authedFetch(`${API_URL}/api/curate/suggestions/pick`, { method: 'POST', body: JSON.stringify(body) }),
    todos: async (): Promise<{ todos: CurateTodo[] }> =>
      authedFetch(`${API_URL}/api/curate/todos`),
    addTodo: async (body: { text: string; tea_id?: string; vendor_id?: string }) =>
      authedFetch(`${API_URL}/api/curate/todos`, { method: 'POST', body: JSON.stringify(body) }),
    /** The shop's Google Drive, where Curate photos are copied. */
    driveStatus: async (): Promise<{ connected: boolean; email?: string | null; needs_reconnect?: boolean; folder_url?: string | null }> =>
      authedFetch(`${API_URL}/api/curate/drive`),
    driveConnect: async (returnPath: string): Promise<{ url: string }> =>
      authedFetch(`${API_URL}/api/curate/drive/connect`, { method: 'POST', body: JSON.stringify({ return: returnPath }) }),
    driveSaveNow: async (): Promise<{ copied: number; teas: number }> =>
      authedFetch(`${API_URL}/api/curate/drive/save`, { method: 'POST', body: JSON.stringify({}) }),
    /** Split what was said about a tea into parts to tick. Writes nothing. */
    fileSaid: async (body: { text: string; tea_name?: string }): Promise<{ parts: Array<{ kind: 'tea' | 'price' | 'taste' | 'story' | 'vendor' | 'todo'; text: string; fields: Record<string, any> }> }> =>
      authedFetch(`${API_URL}/api/curate/said/file`, { method: 'POST', body: JSON.stringify(body) }),
    proposeDescription: async (body: { entryId: string; stagedArSources?: ArTranscriptProof[]; draftSources?: Array<{ id: string; title: string; text: string; url?: string }>; sources: Array<{ id: string; title: string; text: string }> }): Promise<{ description: string; citations: Array<{ sourceId: string; quote: string }>; paragraphs?: Array<{ text: string; citations: Array<{ sourceId: string; quote: string }> }>; baseDescription: string | null }> =>
      authedFetch(`${API_URL}/api/curate/description-proposal`, { method: 'POST', body: JSON.stringify(body) }),
    workingMaterial: async (body: { entryId: string; sources: ArTranscriptProof[] }): Promise<TeaWorkingMaterialResult> =>
      authedFetch(`${API_URL}/api/curate/working-material`, { method: 'POST', body: JSON.stringify(body), retryTimeouts: false, timeoutMs: 120_000 }),
    todoDone: async (id: string) =>
      authedFetch(`${API_URL}/api/curate/todos/${id}/done`, { method: 'POST' }),
    /** Undo a tick: the to-do is open again. */
    todoUndo: async (id: string) =>
      authedFetch(`${API_URL}/api/curate/todos/${id}/undo`, { method: 'POST' }),
    /** Share a capture card to known accounts and/or generate an invite link for external tasters */
    share: async (params: {
      entryId: string;
      targetAccountIds?: string[];
      generateInviteLink?: boolean;
    }) => {
      return authedFetch(`${API_URL}/api/compass/share`, {
        method: 'POST',
        body: JSON.stringify({
          entry_id: params.entryId,
          target_account_ids: params.targetAccountIds,
          generate_invite_link: params.generateInviteLink,
        }),
      });
    },
    /** List pending incoming shares for the current account */
    getIncoming: async () => {
      return authedFetch(`${API_URL}/api/compass/incoming`)
    },
    /** Accept a direct-push share, creates a compass entry in caller's account */
    acceptShare: async (shareId: string) => {
      return authedFetch(`${API_URL}/api/compass/shares/${shareId}/accept`, {
        method: 'POST',
      });
    },
    /** Decline a direct-push share */
    declineShare: async (shareId: string) => {
      return authedFetch(`${API_URL}/api/compass/shares/${shareId}/decline`, {
        method: 'POST',
      });
    },
    ...createCompassInviteApi(authedFetch, API_URL),
    entryFeedback: async (entryId: string) => {
      return authedFetch(`${API_URL}/api/compass/entries/${entryId}/feedback`)
    },
    createTableShare: async (entryId: string) => {
      return authedFetch(`${API_URL}/api/compass/entries/${entryId}/table-share`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
    },
  },

  ...createMemberRecordsApi(authedFetch, API_URL),

  curateContext: {
    listJourneys: (): Promise<{ journeys: CurateJourney[] }> => authedFetch(`${API_URL}/api/curate/journeys`),
    createJourney: (journey: Partial<CurateJourney>): Promise<CurateJourney> => authedFetch(`${API_URL}/api/curate/journeys`, { method: 'POST', body: JSON.stringify(journey) }),
    updateJourney: (id: string, updates: Partial<CurateJourney>): Promise<CurateJourney> => authedFetch(`${API_URL}/api/curate/journeys/${id}`, { method: 'PUT', body: JSON.stringify(updates) }),
    deleteJourney: (id: string): Promise<{ success: true }> => authedFetch(`${API_URL}/api/curate/journeys/${id}`, { method: 'DELETE' }),
    listVisits: (journeyId?: string): Promise<{ visits: CurateVisit[] }> => authedFetch(`${API_URL}/api/curate/visits${journeyId ? `?journey_id=${encodeURIComponent(journeyId)}` : ''}`),
    createVisit: (visit: Partial<CurateVisit>): Promise<CurateVisit> => authedFetch(`${API_URL}/api/curate/visits`, { method: 'POST', body: JSON.stringify(visit) }),
    updateVisit: (id: string, updates: Partial<CurateVisit>): Promise<CurateVisit> => authedFetch(`${API_URL}/api/curate/visits/${id}`, { method: 'PUT', body: JSON.stringify(updates) }),
    deleteVisit: (id: string): Promise<{ success: true }> => authedFetch(`${API_URL}/api/curate/visits/${id}`, { method: 'DELETE' }),
  },

  curateImports: {
    saveIntakeState: (id: string, state: Record<string, unknown>, expectedRevision?: number): Promise<{ intake_revision: number }> =>
      authedFetch(`${API_URL}/api/curate/imports/${encodeURIComponent(id)}/intake-state`, {
        method: 'PUT', body: JSON.stringify({ state, expected_revision: expectedRevision }), retryTimeouts: true,
      }),
    listIncomplete: (): Promise<{ imports: CurateImportDetail[] }> => authedFetch(`${API_URL}/api/curate/imports?state=incomplete`),
    create: (payload: {
      title: string; journey_id?: string; visit_id?: string;
      source_kind?: CurateImportSourceKind; pasted_text?: string;
      items?: Array<Partial<CurateImportItem>>;
      idempotency_key?: string;
    }): Promise<CurateImportDetail> => authedFetch(`${API_URL}/api/curate/imports`, { method: 'POST', body: JSON.stringify({ ...payload, idempotency_key: payload.idempotency_key || crypto.randomUUID() }), retryTimeouts: true }),
    get: (id: string): Promise<CurateImportDetail> => authedFetch(`${API_URL}/api/curate/imports/${id}`),
    addItem: (id: string, item: { name: string; category: 'tea' | 'teaware'; source_id?: string }): Promise<CurateImportItem> => authedFetch(`${API_URL}/api/curate/imports/${id}/items`, { method: 'POST', body: JSON.stringify(item) }),
    abandon: (id: string): Promise<{ success: true; review_state: 'abandoned' }> => authedFetch(`${API_URL}/api/curate/imports/${id}/abandon`, { method: 'POST', body: JSON.stringify({}) }),
    addSource: (id: string, source: { kind: CurateImportSourceKind; pasted_text?: string; r2_object_key?: string; metadata?: Record<string, unknown>; idempotency_key?: string }): Promise<CurateImportSource> =>
      authedFetch(`${API_URL}/api/curate/imports/${id}/sources`, { method: 'POST', body: JSON.stringify({ ...source, idempotency_key: source.idempotency_key || crypto.randomUUID() }), retryTimeouts: true }),
    uploadEvidence: (id: string, file: File, clientEvidenceId: string): Promise<CurateImportSource> => authedFetch(`${API_URL}/api/curate/imports/${id}/evidence`, {
      method: 'POST', body: file, headers: { 'Content-Type': file.type, 'X-Filename': encodeURIComponent(file.name), 'X-Client-Evidence-Id': clientEvidenceId },
    }),
    getEvidence: (batchId: string, sourceId: string): Promise<Blob> => authedBlobFetch(`${API_URL}/api/curate/imports/${batchId}/sources/${sourceId}/content`),
    analyze: (id: string, sourceIds?: string[]): Promise<CurateImportDetail> =>
      authedFetch(`${API_URL}/api/curate/imports/${id}/analyze`, { method: 'POST', body: JSON.stringify(sourceIds?.length ? { source_ids: sourceIds } : {}), retryTimeouts: false, timeoutMs: 120_000 }),
    updateGroup: (batchId: string, groupId: string, updates: { resolved_vendor_customer_id?: string | null; proposed_vendor_name?: string | null }): Promise<CurateImportVendorGroup> =>
      authedFetch(`${API_URL}/api/curate/imports/${batchId}/groups/${groupId}`, { method: 'PUT', body: JSON.stringify(updates), retryTimeouts: true }),
    createVendorForGroup: (batchId: string, groupId: string, vendor: { name: string; contact?: string | null }): Promise<CurateImportVendorGroup> =>
      authedFetch(`${API_URL}/api/curate/imports/${batchId}/groups/${groupId}/vendor`, { method: 'POST', body: JSON.stringify(vendor), retryTimeouts: true }),
    setJourney: (id: string, journeyId: string | null): Promise<CurateImportBatch> =>
      authedFetch(`${API_URL}/api/curate/imports/${id}/journey`, { method: 'PUT', body: JSON.stringify({ journey_id: journeyId }), retryTimeouts: true }),
    finalize: (id: string, idempotencyKey: string): Promise<CurateImportFinalizeResult> =>
      authedFetch(`${API_URL}/api/curate/imports/${id}/finalize`, { method: 'POST', body: JSON.stringify({ idempotency_key: idempotencyKey }), retryTimeouts: true }),
    updateItem: (batchId: string, itemId: string, updates: CurateImportItemUpdate): Promise<CurateImportItem> => {
      const richFields: Array<[keyof CurateImportItem, string]> = [
        ['english_name', 'englishName'], ['original_name', 'originalName'], ['pack_weight', 'packWeight'],
        ['weight_unit', 'weightUnit'], ['pack_count', 'packCount'], ['price_amount', 'priceAmount'],
        ['currency', 'currency'], ['price_basis', 'priceBasis'], ['total_quantity_grams', 'totalQuantityGrams'],
        ['total_units', 'totalUnits'], ['line_cost', 'lineCost'], ['unit_cost', 'unitCost'], ['blocking_fields', 'blockingFields'],
      ];
      const payload: Record<string, unknown> = { ...updates };
      const parsedData: Record<string, unknown> = { ...(updates.parsed_data || {}) };
      for (const [clientKey, serverKey] of richFields) if (clientKey in updates) { parsedData[serverKey] = updates[clientKey]; delete payload[clientKey]; }
      if (Object.keys(parsedData).length) payload.parsed_data = parsedData;
      return authedFetch(`${API_URL}/api/curate/imports/${batchId}/items/${itemId}`, { method: 'PUT', body: JSON.stringify(payload), retryTimeouts: true });
    },
    acceptItem: (batchId: string, itemId: string): Promise<CurateImportItem & { already_accepted?: boolean }> =>
      authedFetch(`${API_URL}/api/curate/imports/${batchId}/items/${itemId}/accept`, { method: 'POST', retryTimeouts: true }),
    mergeItem: (batchId: string, itemId: string, compassEntryId: string): Promise<CurateImportItem> =>
      authedFetch(`${API_URL}/api/curate/imports/${batchId}/items/${itemId}/merge`, { method: 'POST', body: JSON.stringify({ compass_entry_id: compassEntryId }), retryTimeouts: true }),
    chat: (importId: string, body: {
      item_id?: string | null;
      role: 'operator' | 'assistant' | 'agent' | 'system';
      body: string;
      asks_field?: string | null;
      answers_field?: string | null;
      answer_value?: string | number | boolean | null;
      answer_kind?: 'value' | 'unknown' | 'skip';
      origin?: 'web' | 'agent' | 'system';
    }): Promise<{ message_id: string; role: string; origin: string; item_version: number | null; item_id: string | null }> =>
      authedFetch(`${API_URL}/api/curate/imports/${importId}/chat`, { method: 'POST', body: JSON.stringify({ origin: 'web', ...body }), retryTimeouts: true }),
  },

  inquiries: {
    baliChoice: async (ref: string, action: 'pickup' | 'retry', revision: number): Promise<{ success: true }> => {
      const response = await fetchWithTimeout(`${API_URL}/api/inquiries/${encodeURIComponent(ref)}/bali`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, revision }), reportIncident: false,
      });
      if (!response.ok) throw new Error('The order changed. Refresh to see the current options.');
      return response.json();
    },
    claim: async (trackingToken: string): Promise<{ success: true }> =>
      authedFetch(`${API_URL}/api/inquiries/${encodeURIComponent(trackingToken)}/claim`, { method: 'POST', retryTimeouts: true }),
    create: async (data: {
      tracking_token: string;
      ref_number: string;
      store_slug: string;
      customer_name: string;
      customer_contact: string;
      whatsapp_confirmation_consent?: boolean;
      update_email?: string;
      customer_location?: string;
      delivery_address?: string;
      delivery_city?: string;
      delivery_state?: string;
      pickup?: boolean;
      bali_method?: import('./baliOrder').BaliMethod;
      expected_subtotal_idr?: number;
      us_shipping_postcode?: string;
      delivery_country?: 'US';
      notes?: string;
      items_json: string;
      total_estimate_usd: number;
      currency: string;
      source: 'whatsapp' | 'email' | 'copy' | 'website';
      /** Launch 1: the session thank-you this order began from (src/lib/orderVia.ts). */
      via?: string;
    }, expectedUserId?: string | null): Promise<{ id: string; ref_number: string; tracking_token: string; source: string; success: true; invoice_id?: string; invoice_number?: string; idempotent?: true; email_sent?: boolean; bali?: import('./baliOrder').BaliOrder; shipping_quote_requested?: boolean; shipping_quote?: { packed_grams: number; shipping_usd: number }; checkout_payment_deadline?: string; pickup_payment_deadline?: string; shipping_checkout?: { packed_grams: number | null; shipping_usd: number; payment_deadline: string }; invoice_items?: import('./orderTrackingDomain').AgreedOrderItem[]; total_estimate_usd?: number }> => {
      const token = getToken();
      if (expectedUserId !== undefined && (getTokenClaims(token)?.sub ?? null) !== expectedUserId) {
        throw new Error('The signed-in person changed before this order could be sent.');
      }
      const accountId = useAppStore.getState().activeAccountId;
      const res = await fetchWithTimeout(`${API_URL}/api/inquiries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const error = await res.json().catch(() => null) as { error?: string } | null;
        if (res.status === 429) throw new ApiError('Too many tries in a short time. Your basket is still here. Wait a minute, then send it again.', res.status);
        throw new ApiError(error?.error || 'Your order request could not be saved. Please try again.', res.status, error ?? undefined);
      }
      const saved = await res.json();
      notifyCommerceChanged(accountId);
      return saved;
    },

    getByTrackingToken: async (token: string, invoiceId?: string): Promise<TrackedOrder | null> => {
      // The plaintext token is in the path, and the incident reporter files the
      // path it failed on. A signed-in customer hitting a 5xx here would come to
      // rest with their private order key in the incident ledger, which platform
      // admins read. The signature already carries category, method and status,
      // so the identifier adds nothing the report needs.
      const selection = invoiceId ? `?invoice=${encodeURIComponent(invoiceId)}` : "";
      const res = await fetchWithTimeout(`${API_URL}/api/inquiries/${encodeURIComponent(token)}${selection}`, { reportIncident: false });
      if (res.status === 404) return null;
      if (!res.ok) {
        const error = await res.json().catch(() => null) as { error?: string } | null;
        throw new Error(error?.error || 'Order tracking is temporarily unavailable.');
      }
      return res.json();
    },

    list: async (status?: InquiryStatus): Promise<{ inquiries: InquiryRecord[] }> => {
      const url = new URL(`${API_URL}/api/admin/inquiries`);
      if (status) url.searchParams.set('status', status);
      return authedFetch(url.toString());
    },

    // Turns a saved order request into a Draft invoice. Once only: a second call
    // throws an ApiError with status 409 whose `data.invoice_id` is the invoice
    // the request already became.
    convert: async (id: string): Promise<{ invoice_id: string; invoice_number: string }> => {
      return authedFetch(`${API_URL}/api/inquiries/${encodeURIComponent(id)}/convert`, {
        method: 'POST',
      });
    },

    updateStatus: async (id: string, status: InquiryStatus): Promise<{ success: true }> => {
      return authedFetch(`${API_URL}/api/admin/inquiries/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
    },

    // A customer on their tracking page saying they have sent payment. This is
    // a report: it moves no money and settles nothing until the tea house
    // confirms it. Scoped by the tracking token, like getByTrackingToken.
    reportPayment: async (token: string, input: PaymentClaimInput = {}): Promise<PaymentClaimResult> => {
      const res = await fetchWithTimeout(`${API_URL}/api/orders/${encodeURIComponent(token)}/payment-claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        const error = await res.json().catch(() => null) as { error?: string } | null;
        throw new ApiError(error?.error || 'That could not be sent. Please try again.', res.status, error ?? undefined);
      }
      return res.json();
    },
  },

  favorites: {
    get: (expectedAuth: FavoriteScope, signal: AbortSignal): Promise<{ favorites: string[] }> =>
      authedFetch(`${API_URL}/api/user/favorites`, { expectedAuth, signal, background: true }),
    set: (id: string, saved: boolean, expectedAuth: FavoriteScope, signal: AbortSignal): Promise<{ ok: boolean }> =>
      authedFetch(`${API_URL}/api/user/favorites/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify({ saved }),
        expectedAuth,
        signal,
      }),
  },

  // ── Samples ──
  samples: {
    // Public: get a single sample (source info stripped for non-admin)
    get: async (id: string) => {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const token = typeof localStorage !== 'undefined' && localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetchWithTimeout(`${API_URL}/api/samples/${id}`, { headers });
      return handleResponse(res);
    },
    // Public: get all samples in a set
    getSet: async (setId: string) => {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const token = typeof localStorage !== 'undefined' && localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetchWithTimeout(`${API_URL}/api/samples/set/${setId}`, { headers });
      return handleResponse(res);
    },
    // Public/guest: add a tasting to a sample
    addTasting: async (
      sampleId: string,
      data: SampleTastingApiWrite,
      options: ApiBackgroundOptions = {},
    ): Promise<SampleTastingApiRow> => {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const token = typeof localStorage !== 'undefined' && localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetchWithTimeout(`${API_URL}/api/samples/${sampleId}/tastings`, {
        ...options,
        method: 'POST',
        retryTimeouts: true,
        headers,
        body: JSON.stringify(data),
      });
      return handleResponse(res);
    },
    // Customer: request a sample
    request: async (data: { product_id: string; quantity_grams: number; note?: string; account_id?: string }): Promise<{ id: string; set_id: string; status: string }> => {
      return authedFetch(`${API_URL}/api/samples/request`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    // Admin: list all samples
    list: async (
      params?: { setId?: string; status?: string },
      options: ApiBackgroundOptions = {},
    ): Promise<{ samples: SampleApiRow[] }> => {
      const qp = new URLSearchParams();
      if (params?.setId) qp.set('setId', params.setId);
      if (params?.status) qp.set('status', params.status);
      const qs = qp.toString();
      return authedFetch(`${API_URL}/api/admin/samples${qs ? `?${qs}` : ''}`, options)
    },
    create: async (sample: SampleApiWrite, options: ApiBackgroundOptions = {}): Promise<SampleApiRow> => {
      return authedFetch(`${API_URL}/api/admin/samples`, {
        ...options,
        method: 'POST',
        retryTimeouts: true,
        body: JSON.stringify(sample),
      });
    },
    update: async (id: string, updates: Partial<SampleApiWrite>, options: ApiBackgroundOptions = {}): Promise<SampleApiRow> => {
      return authedFetch(`${API_URL}/api/admin/samples/${id}`, {
        ...options,
        method: 'PUT',
        retryTimeouts: true,
        body: JSON.stringify(updates),
      });
    },
    remove: async (id: string, options: ApiBackgroundOptions = {}): Promise<{ success: true }> => {
      return authedFetch(`${API_URL}/api/admin/samples/${id}`, {
        ...options,
        method: 'DELETE',
        retryTimeouts: true,
      });
    },
  },

  tastingJournal: {
    list: async (options: ApiBackgroundOptions = {}) => {
      return authedFetch(`${API_URL}/api/tasting-journal`, options)
    },
    add: async (entry: any) => {
      return authedFetch(`${API_URL}/api/tasting-journal`, {
        method: 'POST',
        body: JSON.stringify(entry),
      });
    },
    remove: async (id: string) => {
      return authedFetch(`${API_URL}/api/tasting-journal/${id}`, {
        method: 'DELETE',
      });
    },
    sync: async (entries: any[], options: ApiBackgroundOptions = {}) => {
      return authedFetch(`${API_URL}/api/tasting-journal/sync`, {
        ...options,
        method: 'POST',
        body: JSON.stringify({ entries }),
      });
    },
    starCandidate: (entryId: string, noteKey: string, data: { source_text: string; source_tasting?: unknown }) =>
      authedFetch(`${API_URL}/api/tasting-journal/${entryId}/candidates/${encodeURIComponent(noteKey)}`, {
        method: 'PUT', body: JSON.stringify(data),
      }),
    unstarCandidate: (entryId: string, noteKey: string) =>
      authedFetch(`${API_URL}/api/tasting-journal/${entryId}/candidates/${encodeURIComponent(noteKey)}`, { method: 'DELETE' }),
  },

  tastingExcerptOffers: {
    get: (entryId: string) =>
      authedFetch(`${API_URL}/api/tasting-journal/${encodeURIComponent(entryId)}/offers/personal`),
    offer: (entryId: string, data: { excerpt: string; byline: string }) =>
      authedFetch(`${API_URL}/api/tasting-journal/${encodeURIComponent(entryId)}/offers/personal`, {
        method: 'PUT', body: JSON.stringify(data),
      }),
    withdraw: (entryId: string) =>
      authedFetch(`${API_URL}/api/tasting-journal/${encodeURIComponent(entryId)}/offers/personal`, { method: 'DELETE' }),
  },

  tastingNoteCandidates: {
    approve: (id: string) =>
      authedFetch(`${API_URL}/api/admin/tasting-note-candidates/${encodeURIComponent(id)}/promote`, { method: 'POST', body: '{}' }),
    setPlacements: (impressionId: string, data: { show_on_listing?: boolean; show_on_main_page?: boolean }) =>
      authedFetch(`${API_URL}/api/admin/tasting-impressions/${encodeURIComponent(impressionId)}/placements`, {
        method: 'PUT', body: JSON.stringify(data),
      }),
    list: (status = 'starred') => authedFetch(`${API_URL}/api/admin/tasting-note-candidates?status=${encodeURIComponent(status)}`),
    /** The shop corrects an approved excerpt's words or byline; the customer's original stays on file. */
    correct: (impressionId: string, data: { edited_text?: string; attribution_name?: string }) =>
      authedFetch(`${API_URL}/api/admin/tasting-impressions/${encodeURIComponent(impressionId)}/words`, {
        method: 'PUT', body: JSON.stringify(data),
      }),
    promote: (id: string, data: { edited_text: string; attribution_name: string; attribution_detail?: string }) =>
      authedFetch(`${API_URL}/api/admin/tasting-note-candidates/${id}/promote`, { method: 'POST', body: JSON.stringify(data) }),
    dismiss: (id: string) => authedFetch(`${API_URL}/api/admin/tasting-note-candidates/${id}/dismiss`, { method: 'POST' }),
  },

  /**
   * Every note customers have written about this shop's teas, and the shop's
   * decision on each. The shop reads all of it and chooses; nothing here waits
   * on a customer nominating their own writing.
   */
  customerTastingNotes: {
    list: () => authedFetch(`${API_URL}/api/admin/customer-tasting-notes`),
    promote: (data: {
      journal_entry_id: string;
      note_key: string;
      source_text: string;
      edited_text: string;
      attribution_name: string;
      attribution_detail?: string;
    }) => authedFetch(`${API_URL}/api/admin/customer-tasting-notes/decide`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
    dismiss: (data: { journal_entry_id: string; note_key: string; source_text: string }) =>
      authedFetch(`${API_URL}/api/admin/customer-tasting-notes/decide`, {
        method: 'POST',
        body: JSON.stringify({ ...data, dismiss: true }),
      }),
  },

  productImpressions: {
    mainPage: async (slug: string) => handleResponse(await fetchWithTimeout(`${API_URL}/api/s/${encodeURIComponent(slug)}/tasting-excerpts`)),
    list: async (productId: string) => handleResponse(await fetchWithTimeout(`${API_URL}/api/products/${encodeURIComponent(productId)}/impressions`)),
  },
  peopleFound: async (productId: string): Promise<{ found: { part: string; term: string }[] }> => handleResponse(await fetchWithTimeout(`${API_URL}/api/products/${encodeURIComponent(productId)}/people-found`)), // tastingFound.ts

  wisdomVerifications: {
    get: (accountId: string, entryKind: WisdomEntryKind, entryId: string): Promise<WisdomVerificationReceipt | null> =>
      authedFetch(`${API_URL}/api/wisdom/verifications/${encodeURIComponent(entryKind)}/${encodeURIComponent(entryId)}`, {
        headers: { 'X-Teajia-Account': accountId },
      }),
    put: (accountId: string, entryKind: WisdomEntryKind, entryId: string, contentHash: string): Promise<WisdomVerificationReceipt> =>
      authedFetch(`${API_URL}/api/wisdom/verifications/${encodeURIComponent(entryKind)}/${encodeURIComponent(entryId)}`, {
        method: 'PUT',
        headers: { 'X-Teajia-Account': accountId },
        body: JSON.stringify({ content_hash: contentHash }),
      }),
    delete: (accountId: string, entryKind: WisdomEntryKind, entryId: string): Promise<WisdomVerificationReceipt | null> =>
      authedFetch(`${API_URL}/api/wisdom/verifications/${encodeURIComponent(entryKind)}/${encodeURIComponent(entryId)}`, {
        method: 'DELETE',
        headers: { 'X-Teajia-Account': accountId },
      }),
  },

  // Tea Discovery, the onboarding disposition profile (one per member, server-
  // persisted so it follows them across devices and the tea master can read it).
  teaDiscovery: {
    get: async () => {
      return authedFetch(`${API_URL}/api/tea-discovery`);
    },
    save: async (payload: {
      answers: Record<string, string | string[]>;
      level: string;
      dispositionId: string;
      dispositionName: string;
      completedAt: string;
    }) => {
      return authedFetch(`${API_URL}/api/tea-discovery`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },
  },

  xref: {
    articles: {
      list: async (articleId: string) => {
        return authedFetch(`${API_URL}/api/xref/articles/${articleId}/products`);
      },
      link: async (articleId: string, productId: string) => {
        return authedFetch(`${API_URL}/api/xref/articles/${articleId}/products`, {
          method: 'POST', body: JSON.stringify({ product_id: productId }),
        });
      },
      unlink: async (articleId: string, productId: string) => {
        return authedFetch(`${API_URL}/api/xref/articles/${articleId}/products/${productId}`, {
          method: 'DELETE',
        });
      },
    },
    modules: {
      list: async (moduleId: string) => {
        return authedFetch(`${API_URL}/api/xref/modules/${moduleId}/products`);
      },
      link: async (moduleId: string, productId: string) => {
        return authedFetch(`${API_URL}/api/xref/modules/${moduleId}/products`, {
          method: 'POST', body: JSON.stringify({ product_id: productId }),
        });
      },
      unlink: async (moduleId: string, productId: string) => {
        return authedFetch(`${API_URL}/api/xref/modules/${moduleId}/products/${productId}`, {
          method: 'DELETE',
        });
      },
    },
    projects: {
      list: async (projectId: string) => {
        return authedFetch(`${API_URL}/api/xref/projects/${projectId}/products`);
      },
      link: async (projectId: string, productId: string) => {
        return authedFetch(`${API_URL}/api/xref/projects/${projectId}/products`, {
          method: 'POST', body: JSON.stringify({ product_id: productId }),
        });
      },
      unlink: async (projectId: string, productId: string) => {
        return authedFetch(`${API_URL}/api/xref/projects/${projectId}/products/${productId}`, {
          method: 'DELETE',
        });
      },
    },
  },

  // Public (no-auth) xref reads for Magazine / Learn / Advise colophons.
  // Returns PUBLIC_FIELDS products from the platform-owner account. Used by
  // the colophon components on public content pages.
  publicXref: {
    articles: async (articleId: string, signal?: AbortSignal) => {
      // The cross-reference endpoint has a public cache. A fresh address
      // verifies the current links even when a formerly public tea was removed.
      const url = editorialRequestUrl(`${API_URL}/api/public/xref/articles/${encodeURIComponent(articleId)}/products`, true);
      const res = await fetchWithTimeout(url, { cache: 'no-store', signal });
      if (!res.ok) return [];
      return handleResponse(res);
    },
    modules: async (moduleId: string) => {
      const res = await fetchWithTimeout(`${API_URL}/api/public/xref/modules/${encodeURIComponent(moduleId)}/products`);
      if (!res.ok) return [];
      return handleResponse(res);
    },
    projects: async (projectId: string) => {
      const res = await fetchWithTimeout(`${API_URL}/api/public/xref/projects/${encodeURIComponent(projectId)}/products`);
      if (!res.ok) return [];
      return handleResponse(res);
    },
    productArticles: async (productId: string): Promise<{ articles: Array<{ id: string; slug: string; title: string; subtitle?: string | null; author_name?: string | null }> }> => {
      const res = await fetchWithTimeout(`${API_URL}/api/public/xref/products/${encodeURIComponent(productId)}/articles`);
      const data = await handleResponse(res);
      return { articles: Array.isArray(data?.articles) ? data.articles : [] };
    },
  },

  accounts: {
    getMine: async (): Promise<{ memberships: AccountMembership[]; active_account_id: string }> => {
      return authedFetch(`${API_URL}/api/accounts/me`)
    },
    switch: async (accountId: string): Promise<{ token: string }> => {
      const sessionToken = getToken();
      const actor = getTokenClaims(sessionToken);
      if (!sessionToken || !actor) throw new ApiError('Sign in to switch tables', 401);
      const revision = authSessionRevision;
      const switchId = ++latestAccountSwitch;
      const expectedAuth = { userId: actor.sub, accountId: actor.active_account_id ?? null, allowUnselectedAccount: true };
      const isCurrent = () => revision === authSessionRevision && switchId === latestAccountSwitch && matchesExpectedAuth(expectedAuth);
      const data = await authedFetch(`${API_URL}/api/accounts/switch`, {
        method: 'POST',
        body: JSON.stringify({ account_id: accountId }),
        expectedAuth,
      }).catch(error => {
        if (!isCurrent()) throw new DOMException('The active session changed during the table switch', 'AbortError');
        throw error;
      });
      if (!isCurrent()) throw new DOMException('The active session changed during the table switch', 'AbortError');
      if (typeof data?.token !== 'string') throw new Error('The table switch did not return a session');
      if (keepsRejectedAccess(sessionToken, data.token)) throw new DOMException('The table is no longer available', 'AbortError');
      setToken(data.token);
      return data;
    },
    get: async (id: string): Promise<Account> => {
      return authedFetch(`${API_URL}/api/accounts/${id}`)
    },
    update: async (id: string, updates: Partial<Account>): Promise<Account> => {
      return authedFetch(`${API_URL}/api/accounts/${id}`, {
        method: 'PUT',
        body: JSON.stringify(updates),
      });
    },
    listMembers: async (id: string): Promise<AccountMember[]> => {
      return authedFetch(`${API_URL}/api/accounts/${id}/members`)
    },
    getActivity: async (
      id: string,
      params: { limit?: number; offset?: number } = {}
    ): Promise<{
      entries: Array<{
        id: string;
        action: string;
        actor_id: string | null;
        actor_email: string | null;
        target_type: string | null;
        target_id: string | null;
        details: Record<string, any> | string;
        created_at: string;
      }>;
      limit: number;
      offset: number;
    }> => {
      const qs = new URLSearchParams();
      if (params.limit != null) qs.set('limit', String(params.limit));
      if (params.offset != null) qs.set('offset', String(params.offset));
      const url = `${API_URL}/api/accounts/${id}/activity${qs.toString() ? `?${qs.toString()}` : ''}`;
      return authedFetch(url);
    },
    addMember: async (
      id: string,
      email: string,
      role: AccountRole
    ): Promise<AccountMember & { success?: boolean; created_user?: boolean; invite_link?: string | null }> => {
      return authedFetch(`${API_URL}/api/accounts/${id}/members`, {
        method: 'POST',
        body: JSON.stringify({ email, role }),
      });
    },
    updateMember: async (accountId: string, userId: string, role: AccountRole): Promise<void> => {
      await authedFetch(`${API_URL}/api/accounts/${accountId}/members/${userId}`, {
        method: 'PUT',
        body: JSON.stringify({ role }),
      });
    },
    removeMember: async (accountId: string, userId: string): Promise<void> => {
      await authedFetch(`${API_URL}/api/accounts/${accountId}/members/${userId}`, {
        method: 'DELETE',
      });
    },
    updateMemberPermissions: async (accountId: string, userId: string, permissions: Record<string, boolean>): Promise<void> => {
      await authedFetch(`${API_URL}/api/accounts/${accountId}/members/${userId}/permissions`, {
        method: 'PUT', body: JSON.stringify(permissions),
      });
    },
    setCuratorFlag: async (accountId: string, userId: string, can_create_collections: boolean): Promise<void> => {
      await authedFetch(`${API_URL}/api/accounts/${accountId}/members/${userId}/curator`, {
        method: 'PUT', body: JSON.stringify({ can_create_collections }),
      });
    },
    transferOwnership: async (accountId: string, newOwnerUserId: string): Promise<void> => {
      await authedFetch(`${API_URL}/api/accounts/${accountId}/transfer-ownership`, {
        method: 'POST', body: JSON.stringify({ new_owner_user_id: newOwnerUserId }),
      });
    },
    // Members & Access, roster with bundle resolution per member
    getAccess: async (accountId: string): Promise<{ members: AccountMember[] }> => {
      return authedFetch(`${API_URL}/api/accounts/${accountId}/access`)
    },
    // Members & Access, replace a member's bundles wholesale
    setMemberBundles: async (accountId: string, userId: string, bundles: Bundle[]): Promise<void> => {
      await authedFetch(`${API_URL}/api/accounts/${accountId}/members/${userId}/bundles`, {
        method: 'PUT', body: JSON.stringify({ bundles }),
      });
    },
    // Tea Atlas tick (docs/TEA_ATLAS.md). Platform account only.
    setMemberTeaAtlas: async (accountId: string, userId: string, granted: boolean): Promise<void> => {
      await authedFetch(`${API_URL}/api/accounts/${accountId}/members/${userId}/tea-atlas`, {
        method: 'PUT', body: JSON.stringify({ granted }),
      });
    },
    getFeatures: async (accountId: string): Promise<Record<string, boolean>> => {
      const data = await authedFetch(`${API_URL}/api/accounts/${accountId}/features`)
      return (data?.features ?? data) as Record<string, boolean>;
    },
    // BYOK: per-account OpenAI API key. Plaintext is sent over HTTPS once,
    // encrypted server-side, and never returned again.
    setOpenAIKey: async (
      accountId: string,
      apiKey: string,
    ): Promise<{ has_openai_key: boolean; openai_key_last4: string | null }> => {
      return authedFetch(`${API_URL}/api/accounts/${accountId}/integrations/openai-key`, {
        method: 'PUT',
        body: JSON.stringify({ api_key: apiKey }),
      });
    },
    clearOpenAIKey: async (
      accountId: string,
    ): Promise<{ has_openai_key: boolean; openai_key_last4: string | null }> => {
      return authedFetch(`${API_URL}/api/accounts/${accountId}/integrations/openai-key`, {
        method: 'DELETE',
      });
    },
  },

  catalog: {
    list: async (): Promise<{ products: any[]; trust_tier: string }> => {
      return authedFetch(`${API_URL}/api/catalog`);
    },
  },

  network: {
    /** Public list of accounts with public_enabled = true */
    getStores: async (): Promise<Array<{ id: string; slug: string; name: string; tagline?: string; logo_url?: string; cover_image_url?: string | null; location_city?: string; location_country?: string; next_session?: import('../types').NetworkNextSession | null }>> => {
      return authedFetch(`${API_URL}/api/network/stores`)
    },

    /**
     * GET /api/network/catalog
     * Returns profiles the caller does not yet carry, with computed wholesale price.
     * Requires Catalog bundle on caller account.
     */
    catalog: async (): Promise<{ profiles: import('../types').NetworkCatalogProfile[] }> => {
      return authedFetch(`${API_URL}/api/network/catalog`)
    },

    /**
     * GET /api/listings/:id
     * Returns the listing row + joined tea_profile for the caller's account.
     * Requires Catalog bundle. Returns 404 if not found or not owned by caller.
     */
    getListing: async (listingId: string): Promise<{
      listing: {
        id: string; account_id: string; profile_id: string;
        stock_grams: number | null; fixed_retail_price_usd: number | null;
        store_note: string | null; listing_photos: string[];
        is_sample: boolean; status: string; created_at: string;
      };
      profile: {
        id: string; slug: string; name: string; chinese_name?: string | null;
        type?: string | null; form?: string | null;
        origin_country?: string | null; origin_region?: string | null;
        varietal?: string | null; harvest_year?: string | null;
        description?: string | null; lore?: string | null;
        processing_notes?: string | null; terroir?: string | null;
        mood?: string | null; experience?: string | null;
        image_url?: string | null; canonical_photos: string[];
        status: string; curated_by_account_id: string;
        originated_by_account_id: string; curated_by_name?: string | null;
      };
    }> => {
      return authedFetch(`${API_URL}/api/listings/${listingId}`)
    },

    /**
     * PUT /api/listings/:id, update partner-owned listing fields
     * (stock_grams, fixed_retail_price_usd, store_note, is_sample).
     * No canonical fields. Catalog bundle required.
     */
    updateListing: async (
      listingId: string,
      patch: {
        stock_grams?: number;
        // Preferred: send price in the partner's display currency per 100g;
        // server converts to USD/gram via the exchange_rates table.
        price_amount?: number | null;
        price_currency?: string;
        // Legacy direct-USD shape; kept for backward compatibility.
        fixed_retail_price_usd?: number | null;
        store_note?: string | null;
        is_sample?: boolean;
      },
    ): Promise<{ ok: true }> => {
      return authedFetch(`${API_URL}/api/listings/${listingId}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
    },

    /**
     * POST /api/listings/carry
     * Creates a listing for the given profile on the caller's account.
     * Copies canonical_photos into listing_photos. Requires Catalog bundle.
     */
    carryProfile: async (
      profileId: string,
      opts: import('../types').CarryProfileOpts,
    ): Promise<import('../types').CarryProfileResult> => {
      return authedFetch(`${API_URL}/api/listings/carry`, {
        method: 'POST',
        body: JSON.stringify({
          profile_id: profileId,
          initial_price_amount: opts.initial_price_amount,
          initial_price_currency: opts.initial_price_currency,
          initial_stock_grams: opts.initial_stock_grams,
        }),
      });
    },

    /**
     * POST /api/profiles/:id/suggestions
     * Partner submits a bundle of canonical edits against a tea profile.
     * fields: per-field changes the curator will review individually.
     */
    suggestEdits: async (
      profileId: string,
      fields: import('../types').ProfileSuggestionFieldDraft[],
    ): Promise<{ suggestion_id: string; field_count: number }> => {
      return authedFetch(`${API_URL}/api/profiles/${profileId}/suggestions`, {
        method: 'POST',
        body: JSON.stringify({ fields }),
      });
    },

    /**
     * GET /api/profiles/:id/suggestions
     * Curator-only on the profile. All bundles for one profile.
     */
    listProfileSuggestions: async (
      profileId: string,
    ): Promise<{ suggestions: import('../types').ProfileSuggestion[] }> => {
      return authedFetch(`${API_URL}/api/profiles/${profileId}/suggestions`)
    },

    /**
     * GET /api/suggestions/incoming
     * Curator's whole queue across all profiles they curate.
     * Default filter: pending + partial.
     */
    incomingSuggestions: async (
      status?: 'pending' | 'partial' | 'resolved' | 'withdrawn',
    ): Promise<{ suggestions: import('../types').ProfileSuggestion[] }> => {
      const url = new URL(`${API_URL}/api/suggestions/incoming`);
      if (status) url.searchParams.set('status', status);
      return authedFetch(url.toString());
    },

    /**
     * POST /api/suggestions/:id/decide
     * Per-field accept/reject. Accepted fields write to canonical immediately.
     */
    decideSuggestion: async (
      suggestionId: string,
      decisions: import('../types').ProfileSuggestionDecision[],
    ): Promise<{ suggestion_id: string; bundle_status: string; decisions_recorded: number }> => {
      return authedFetch(`${API_URL}/api/suggestions/${suggestionId}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decisions }),
      });
    },

    /** POST /api/network/profiles/:id/suggest-for-network, partner flags own profile */
    suggestForNetwork: async (profileId: string, note?: string): Promise<{ ok: true }> => {
      return authedFetch(`${API_URL}/api/network/profiles/${profileId}/suggest-for-network`, {
        method: 'POST',
        body: JSON.stringify({ note }),
      });
    },

    /** GET /api/network/adoption-queue?status=pending|adopted|declined: Platform tier */
    adoptionQueue: async (
      status: 'pending' | 'adopted' | 'declined' = 'pending',
    ): Promise<{ profiles: import('../types').AdoptionQueueEntry[] }> => {
      const url = new URL(`${API_URL}/api/network/adoption-queue`);
      url.searchParams.set('status', status);
      return authedFetch(url.toString());
    },

    /** POST /api/network/profiles/:id/adopt: Platform tier decides */
    decideAdoption: async (
      profileId: string,
      decision: 'adopted' | 'declined',
      decline_note?: string,
    ): Promise<{ ok: true; decision: string }> => {
      return authedFetch(`${API_URL}/api/network/profiles/${profileId}/adopt`, {
        method: 'POST',
        body: JSON.stringify({ decision, decline_note }),
      });
    },
  },

  /** Wholesale orders (Step 4), cross-account transactional layer. */
  wholesale: {
    /** POST /api/wholesale/orders, buyer creates a draft. */
    createOrder: async (
      body: import('../types').WholesaleOrderCreateBody,
    ): Promise<{ order_id: string; updated_at: string }> => {
      return authedFetch(`${API_URL}/api/wholesale/orders`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
    },

    /** GET /api/wholesale/orders, list with optional role + status filters. */
    listOrders: async (
      opts: { role?: 'buyer' | 'supplier'; status?: import('../types').WholesaleOrderStatus } = {},
    ): Promise<{ orders: import('../types').WholesaleOrderSummary[] }> => {
      const url = new URL(`${API_URL}/api/wholesale/orders`);
      if (opts.role) url.searchParams.set('role', opts.role);
      if (opts.status) url.searchParams.set('status', opts.status);
      return authedFetch(url.toString());
    },

    /** GET /api/wholesale/orders/:id, detail + items + party accounts. */
    getOrder: async (orderId: string): Promise<import('../types').WholesaleOrderDetail> => {
      return authedFetch(`${API_URL}/api/wholesale/orders/${orderId}`)
    },

    /** PUT /api/wholesale/orders/:id, buyer edits draft (or replied). */
    updateOrder: async (
      orderId: string,
      patch: import('../types').WholesaleOrderUpdateBody,
    ): Promise<{ ok: true; updated_at: string }> => {
      return authedFetch(`${API_URL}/api/wholesale/orders/${orderId}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
    },

    /** POST /api/wholesale/orders/:id/transition, single dispatch for status changes. */
    transition: async (
      orderId: string,
      transition: import('../types').WholesaleTransitionBody,
    ): Promise<{ ok: true; status: string; invoiced?: boolean }> => {
      return authedFetch(`${API_URL}/api/wholesale/orders/${orderId}/transition`, {
        method: 'POST',
        body: JSON.stringify(transition),
      });
    },

    /** POST /api/wholesale/orders/:id/nudge, buyer reminds supplier. 24h throttle. */
    nudge: async (orderId: string): Promise<{ ok: true }> => {
      return authedFetch(`${API_URL}/api/wholesale/orders/${orderId}/nudge`, {
        method: 'POST',
      });
    },
  },

  /** Account-wide contact tag queries (autocomplete + tag-aware picker). */
  customerTags: {
    listAll: async (): Promise<Array<{ tag: string; count: number }>> => {
      return authedFetch(`${API_URL}/api/customer-tags`)
    },
    /** Both places a tag is kept, counted over every contact a rename reaches, archived ones included. */
    listEverywhere: async (): Promise<Array<{ tag: string; count: number }>> => {
      return authedFetch(`${API_URL}/api/customer-tags?on=everyone`)
    },
    customersByTag: async (tag: string): Promise<Array<{ id: string; name: string; phone?: string; whatsapp?: string }>> => {
      return authedFetch(`${API_URL}/api/customer-tags/${encodeURIComponent(tag)}/customers`)
    },
    /** Rename or merge a tag account-wide. Pass renameTo='' to delete everywhere. */
    rename: async (tag: string, renameTo: string): Promise<{ success: boolean }> => {
      return authedFetch(`${API_URL}/api/customer-tags/${encodeURIComponent(tag)}`, {
        method: 'PUT',
        body: JSON.stringify({ rename_to: renameTo }),
      });
    },
  },

  collections: {
    list: async (opts?: { status?: 'draft' | 'active' | 'archived'; productId?: string }): Promise<{ collections: import('../types').CollectionListRow[] }> => {
      const qs = new URLSearchParams();
      if (opts?.status) qs.set('status', opts.status);
      if (opts?.productId) qs.set('product_id', opts.productId);
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return authedFetch(`${API_URL}/api/collections${suffix}`)
    },
    get: async (id: string): Promise<import('../types').CollectionDetail> => {
      return authedFetch(`${API_URL}/api/collections/${id}`)
    },
    create: async (data: { title: string; note?: string; hero_image_url?: string; initial_product_ids?: string[] }): Promise<{ id: string }> => {
      return authedFetch(`${API_URL}/api/collections`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    update: async (id: string, patch: Partial<{ title: string; note: string | null; hero_image_url: string | null; status: 'draft' | 'active' | 'archived' }>): Promise<{ ok: true }> => {
      return authedFetch(`${API_URL}/api/collections/${id}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
    },
    addItems: async (id: string, productIds: string[]): Promise<{ added: number; skipped: number }> => {
      return authedFetch(`${API_URL}/api/collections/${id}/items`, {
        method: 'POST',
        body: JSON.stringify({ product_ids: productIds }),
      });
    },
    removeItem: async (id: string, itemId: string): Promise<{ ok: true }> => {
      return authedFetch(`${API_URL}/api/collections/${id}/items/${itemId}`, {
        method: 'DELETE',
      });
    },
    reorderItem: async (id: string, itemId: string, direction: 'up' | 'down'): Promise<{ ok: true }> => {
      return authedFetch(`${API_URL}/api/collections/${id}/items/${itemId}`, {
        method: 'PUT',
        body: JSON.stringify({ direction }),
      });
    },
    /** Drag-and-drop reorder: commit a full ordered list of item ids in one call. */
    reorderItems: async (id: string, itemIds: string[]): Promise<{ ok: true }> => {
      // itemId in the path is unused by the array branch; send the first as a placeholder.
      return authedFetch(`${API_URL}/api/collections/${id}/items/${itemIds[0] ?? 'none'}`, {
        method: 'PUT',
        body: JSON.stringify({ item_ids: itemIds }),
      });
    },
    /** Update a single item's curator note and/or recommendation (quantity, price). */
    patchItem: async (
      id: string,
      itemId: string,
      patch: Partial<{ item_note: string | null; recommended_quantity: string | null; recommended_price_usd: number | null }>,
    ): Promise<{ ok: true }> => {
      return authedFetch(`${API_URL}/api/collections/${id}/items/${itemId}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
    },
    publish: async (id: string, recipients: import('../types').CollectionRecipient[]): Promise<{ id: string; slug: string }> => {
      return authedFetch(`${API_URL}/api/collections/${id}/publications`, {
        method: 'POST',
        body: JSON.stringify({ target_type: 'person', recipients }),
      });
    },
    publishToStore: async (id: string, targetAccountId: string): Promise<{ id: string; slug: string }> => {
      return authedFetch(`${API_URL}/api/collections/${id}/publications`, {
        method: 'POST',
        body: JSON.stringify({ target_type: 'store', target_id: targetAccountId }),
      });
    },
    publishToTag: async (id: string, tag: string): Promise<{ id: string; slug: string }> => {
      return authedFetch(`${API_URL}/api/collections/${id}/publications`, {
        method: 'POST',
        body: JSON.stringify({ target_type: 'tag', target_id: tag }),
      });
    },
    recentRecipients: async (days = 90, limit = 6): Promise<Array<{ customer_id: string; name: string; phone?: string; last_published_at: string }>> => {
      return authedFetch(`${API_URL}/api/collection-publications/recent-recipients?days=${days}&limit=${limit}`)
    },
    listInbound: async (): Promise<{ inbound: import('../types').InboundCollectionRow[]; unread_count: number }> => {
      return authedFetch(`${API_URL}/api/collections/inbound`)
    },
    getInbound: async (pubId: string): Promise<import('../types').InboundCollectionDetail> => {
      return authedFetch(`${API_URL}/api/collections/inbound/${pubId}`)
    },
    importInbound: async (pubId: string, productIds: string[]): Promise<{ imported: Array<{ source_id: string; new_id: string }>; skipped: number }> => {
      return authedFetch(`${API_URL}/api/collections/inbound/${pubId}/import`, {
        method: 'POST',
        body: JSON.stringify({ product_ids: productIds }),
      });
    },
    unpublish: async (id: string, pubId: string): Promise<{ ok: true }> => {
      return authedFetch(`${API_URL}/api/collections/${id}/publications/${pubId}`, {
        method: 'DELETE',
      });
    },
    needsAttention: async (): Promise<{ items: import('../types').NeedsAttentionItem[] }> => {
      return authedFetch(`${API_URL}/api/collections/needs-attention`)
    },
    /** Public, no auth. Used by /c/:slug page. */
    getPublic: async (slug: string): Promise<import('../types').PublicCollectionResponse> => {
      const res = await fetchWithTimeout(`${API_URL}/api/public/c/${slug}`, {});
      return handleResponse(res);
    },
    trackPublicView: async (slug: string): Promise<void> => { // signed in, it says who opened it (sendRecords.ts)
      await (getToken() ? authedFetch(`${API_URL}/api/public/c/${slug}/view`, { method: 'POST', body: '{}', background: true }) : fetchWithTimeout(`${API_URL}/api/public/c/${slug}/view`, { method: 'POST' }));
    },
    /** Public, no auth. Recipient confirms their picks; creates a Draft invoice for the curator to review. */
    confirmPicks: async (
      slug: string,
      payload: { picks: Array<{ item_id: string; quantity: number; note?: string }>; contact_name?: string; contact_phone?: string },
    ): Promise<{ ok: true; invoice_number: string; item_count: number }> => {
      const res = await fetchWithTimeout(`${API_URL}/api/public/c/${slug}/confirm`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      return handleResponse(res);
    },
    /** The logged-in user's saved/received collection shelf (cross-account). */
    listMine: async (): Promise<{ collections: import('../types').SavedCollectionRow[] }> => {
      return authedFetch(`${API_URL}/api/me/collections`)
    },
    /** Explicitly save a shared collection (by its publication slug) to my shelf. */
    saveMine: async (slug: string): Promise<{ ok: true; collection_id: string }> => {
      return authedFetch(`${API_URL}/api/me/collections/save`, {
        method: 'POST',
        body: JSON.stringify({ slug }),
      });
    },
    /** Best-effort: record that I (a logged-in user) opened a shared link, so it
     *  lands on my shelf as 'received'. Swallows errors, never blocks the view. */
    markReceived: async (slug: string): Promise<void> => {
      try {
        await authedFetch(`${API_URL}/api/me/collections/received`, {
          method: 'POST',
          body: JSON.stringify({ slug }),
        });
      } catch { /* not logged in or dead link, fine, this is opportunistic */ }
    },
    /** Remove a collection from my shelf. */
    unsaveMine: async (collectionId: string): Promise<{ ok: true }> => {
      return authedFetch(`${API_URL}/api/me/collections/${collectionId}`, {
        method: 'DELETE',
      });
    },
    /** Publish a collection to the shop audience. Idempotent. */
    publishToShop: async (collectionId: string): Promise<{ publication: import('../types').CollectionPublication; created: boolean }> => {
      return authedFetch(`${API_URL}/api/collections/${collectionId}/publish-shop`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
    },
    /** Remove a collection from the shop audience. */
    unpublishFromShop: async (collectionId: string): Promise<{ ok: true }> => {
      return authedFetch(`${API_URL}/api/collections/${collectionId}/unpublish-shop`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
    },
    /** Public, no auth. Returns the 20 most recently shop-published collections. */
    publicShop: async (): Promise<import('../types').PublicShopCollectionsResponse> => {
      const res = await fetchWithTimeout(`${API_URL}/api/collections/shop`, {});
      return handleResponse(res);
    },
  },

  // Launch 2, a few hosts (closed until src/lib/fewHosts.ts opens).
  hosting: createHostingApi({ apiUrl: API_URL, authedFetch }),
  tables: createTablesApi({ apiUrl: API_URL, authedFetch }),
  // Launch 5: circles and series (M4, src/lib/circles.ts) and a host's own assistant key (M6, src/lib/hostTokens.ts), closed until they open.
  circles: createCirclesApi({ apiUrl: API_URL, authedFetch }),
  hostTokens: createHostTokensApi({ apiUrl: API_URL, authedFetch }),

  platform: {
    listUsers: async (): Promise<{ users: PlatformUser[] }> => {
      return authedFetch(`${API_URL}/api/platform/users`)
    },
    setUserPlatformRole: async (userId: string, platform_role: import('../types').PlatformRole): Promise<void> => {
      await authedFetch(`${API_URL}/api/platform/users/${userId}/platform-role`, {
        method: 'PUT',
        body: JSON.stringify({ platform_role }),
      });
    },
    // Stock spine step 5: grant/revoke a user's public shelf and set its slug.
    setMaySell: async (userId: string, approved: boolean): Promise<{ ok: boolean; may_sell: boolean }> => {
      return authedFetch(`${API_URL}/api/platform/users/${userId}/seller-approval`, {
        method: 'PUT', body: JSON.stringify({ approved }),
      });
    },
    // Launch 2: approve or withdraw a host (closed until src/lib/fewHosts.ts opens).
    setMayHost: async (userId: string, approved: boolean): Promise<{ ok: boolean; may_host: boolean }> => {
      return authedFetch(`${API_URL}/api/platform/users/${userId}/host-approval`, {
        method: 'PUT', body: JSON.stringify({ approved }),
      });
    },
    // Launch 3: stop a host, and how far their open tables are shown (src/lib/hostingApi.ts).
    ...createPlatformHostingApi({ apiUrl: API_URL, authedFetch }),
    grantShelf: async (userId: string, data: { enabled: boolean; slug?: string }): Promise<{ ok: boolean; enabled: boolean; slug: string | null }> => {
      return authedFetch(`${API_URL}/api/platform/users/${userId}/shelf`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    listAccounts: async (): Promise<{ accounts: PlatformAccount[] }> => {
      return authedFetch(`${API_URL}/api/platform/accounts`)
    },
    // Stock spine step 3: read-only stock across every location.
    allStock: async (): Promise<{ stock: PlatformStockRow[] }> => {
      return authedFetch(`${API_URL}/api/platform/all-stock`)
    },
    toggleFeature: async (accountId: string, feature: string, enabled: boolean): Promise<void> => {
      await authedFetch(`${API_URL}/api/platform/accounts/${accountId}/features/${feature}`, {
        method: 'PUT',
        body: JSON.stringify({ enabled }),
      });
    },
    setAccountStatus: async (accountId: string, status: 'active' | 'suspended'): Promise<void> => {
      await authedFetch(`${API_URL}/api/platform/accounts/${accountId}/status`, {
        method: 'PUT', body: JSON.stringify({ status }),
      });
    },
    setTrustTier: async (accountId: string, trust_tier: 'basic' | 'verified' | 'partner'): Promise<void> => {
      await authedFetch(`${API_URL}/api/platform/accounts/${accountId}/trust-tier`, {
        method: 'PUT', body: JSON.stringify({ trust_tier }),
      });
    },
    resendInvite: async (userId: string, account_name?: string): Promise<{ invite_link: string; email_sent: boolean }> => {
      return authedFetch(`${API_URL}/api/platform/users/${userId}/resend-invite`, {
        method: 'POST', body: JSON.stringify({ account_name }),
      });
    },
    getAuditLog: async (
      opts: { limit?: number; offset?: number; account_id?: string; actor_id?: string; action?: string } = {}
    ): Promise<{ entries: AuditLogEntry[]; limit: number; offset: number }> => {
      const params = new URLSearchParams();
      params.set('limit', String(opts.limit ?? 50));
      params.set('offset', String(opts.offset ?? 0));
      if (opts.account_id) params.set('account_id', opts.account_id);
      if (opts.actor_id) params.set('actor_id', opts.actor_id);
      if (opts.action) params.set('action', opts.action);
      return authedFetch(`${API_URL}/api/platform/audit-log?${params.toString()}`)
    },
    createAccount: async (data: {
      slug: string;
      name: string;
      invoice_prefix: string;
      location_city?: string;
      location_country?: string;
      currency_default?: string;
      timezone?: string;
      whatsapp_number?: string;
      contact_email?: string;
      owner_email?: string;
    }): Promise<{ account_id: string; slug: string; invite_link: string | null }> => {
      return authedFetch(`${API_URL}/api/platform/accounts`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    // ── Members & Access (Platform tier) ────────────────────────────────────
    listApplications: async (
      filters: { status?: AccountApplication['status']; kind?: 'location' | 'master' } = {}
    ): Promise<{ applications: AccountApplication[] }> => {
      const params = new URLSearchParams();
      if (filters.status) params.set('status', filters.status);
      if (filters.kind) params.set('kind', filters.kind);
      const qs = params.toString();
      return authedFetch(`${API_URL}/api/platform/applications${qs ? `?${qs}` : ''}`)
    },
    decideApplication: async (
      applicationId: string,
      decision: 'approve' | 'decline',
      opts: { decision_note?: string; trust_tier?: 'basic' | 'verified' | 'partner' } = {}
    ): Promise<{ success: true; account_id?: string; user_id?: string; claim_link?: string | null }> => {
      return authedFetch(`${API_URL}/api/platform/applications/${applicationId}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision, ...opts }),
      });
    },
    inviteTeaMaster: async (
      data: { email: string; name?: string; note?: string }
    ): Promise<{ success: true; account_id: string; user_id: string; claim_link: string | null; email_sent: boolean }> => {
      return authedFetch(`${API_URL}/api/platform/tea-masters/invite`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    upgradeToLocation: async (
      accountId: string,
      data: { location_name?: string; location_city?: string; location_country?: string; timezone?: string } = {}
    ): Promise<void> => {
      await authedFetch(`${API_URL}/api/platform/accounts/${accountId}/upgrade-to-location`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    suspendAccount: async (accountId: string, reason?: string): Promise<void> => {
      await authedFetch(`${API_URL}/api/platform/accounts/${accountId}/suspend`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
    },
    reactivateAccount: async (accountId: string, note?: string): Promise<void> => {
      await authedFetch(`${API_URL}/api/platform/accounts/${accountId}/reactivate`, {
        method: 'POST',
        body: JSON.stringify({ note }),
      });
    },

    // Exchange-rate admin (Platform tier only).
    listExchangeRates: async (): Promise<{
      rates: Array<{ currency: string; rate_to_usd: number; last_updated: string | null; usage_count: number }>;
    }> => {
      return authedFetch(`${API_URL}/api/platform/exchange-rates`)
    },
    createExchangeRate: async (data: { currency: string; rate_to_usd: number }): Promise<{
      success: true; currency: string; rate_to_usd: number;
    }> => {
      return authedFetch(`${API_URL}/api/platform/exchange-rates`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    updateExchangeRate: async (currency: string, rate_to_usd: number): Promise<{
      success: true; currency: string; rate_to_usd: number;
    }> => {
      return authedFetch(`${API_URL}/api/platform/exchange-rates/${encodeURIComponent(currency)}`, {
        method: 'PUT',
        body: JSON.stringify({ rate_to_usd }),
      });
    },
    deleteExchangeRate: async (currency: string): Promise<{ success: true }> => {
      return authedFetch(`${API_URL}/api/platform/exchange-rates/${encodeURIComponent(currency)}`, {
        method: 'DELETE',
      });
    },
  },

  sampleSets: {
    list: async (options: ApiBackgroundOptions = {}): Promise<{ sets: SampleSetApiRow[] }> => {
      return authedFetch(`${API_URL}/api/admin/sample-sets`, options)
    },
    create: async (set: SampleSetApiWrite, options: ApiBackgroundOptions = {}): Promise<SampleSetApiRow> => {
      return authedFetch(`${API_URL}/api/admin/sample-sets`, {
        ...options,
        method: 'POST',
        retryTimeouts: true,
        body: JSON.stringify(set),
      });
    },
    update: async (id: string, updates: Partial<SampleSetApiWrite>, options: ApiBackgroundOptions = {}): Promise<SampleSetApiRow> => {
      return authedFetch(`${API_URL}/api/admin/sample-sets/${id}`, {
        ...options,
        method: 'PUT',
        retryTimeouts: true,
        body: JSON.stringify(updates),
      });
    },
    remove: async (id: string, options: ApiBackgroundOptions = {}): Promise<{ success: true }> => {
      return authedFetch(`${API_URL}/api/admin/sample-sets/${id}`, {
        ...options,
        method: 'DELETE',
        retryTimeouts: true,
      });
    },
  },

  notes: {
    /** Push unsynced notes (upsert + soft-deletes) */
    sync: async (notes: Record<string, unknown>[], options: ApiBackgroundOptions = {}): Promise<void> => {
      const token = getToken();
      const res = await fetchWithTimeout(`${API_URL}/api/notes/sync`, {
        ...options,
        method: 'POST',
        retryTimeouts: true,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ notes }),
      });
      return handleResponse(res);
    },

    /** Mark notes used in the tea's writing, or waiting again. */
    setUsed: (noteIds: string[], used: boolean): Promise<{ changed: string[] }> =>
      authedFetch(`${API_URL}/api/notes/used`, { method: 'POST', body: JSON.stringify({ note_ids: noteIds, used }), retryTimeouts: true }),

    /** Push unsynced sessions */
    syncSessions: async (sessions: Record<string, unknown>[], options: ApiBackgroundOptions = {}): Promise<void> => {
      const token = getToken();
      const res = await fetchWithTimeout(`${API_URL}/api/note-sessions/sync`, {
        ...options,
        method: 'POST',
        retryTimeouts: true,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ sessions }),
      });
      return handleResponse(res);
    },

    /** Fetch all notes for the current account */
    getAll: async (options: ApiBackgroundOptions = {}): Promise<{ notes: Record<string, unknown>[] }> => {
      const token = getToken();
      const res = await fetchWithTimeout(`${API_URL}/api/notes`, {
        ...options,
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      });
      return handleResponse(res);
    },

    /** Fetch notes for a specific tea_key */
    forTea: async (teaKey: string): Promise<{ notes: Record<string, unknown>[] }> => {
      const token = getToken();
      const res = await fetchWithTimeout(`${API_URL}/api/notes?tea_key=${encodeURIComponent(teaKey)}`, {
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      });
      return handleResponse(res);
    },

    /** Fetch notes for a compass entry (draft) */
    forCompassEntry: async (compassEntryId: string): Promise<{ notes: Record<string, unknown>[] }> => {
      const token = getToken();
      const res = await fetchWithTimeout(`${API_URL}/api/notes?compass_entry_id=${encodeURIComponent(compassEntryId)}`, {
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      });
      return handleResponse(res);
    },
  },

  teaReviews: {
    list: async (params: {
      tea_key?: string;
      product_id?: string;
      source_sample_id?: string;
      visibility?: string;
    }) => {
      const qp = new URLSearchParams();
      if (params.tea_key) qp.set('tea_key', params.tea_key);
      if (params.product_id) qp.set('product_id', params.product_id);
      if (params.source_sample_id) qp.set('source_sample_id', params.source_sample_id);
      if (params.visibility) qp.set('visibility', params.visibility);
      return authedFetch(`${API_URL}/api/tea-reviews?${qp.toString()}`)
    },
    create: async (review: {
      tea_key: string;
      product_id?: string;
      source_sample_id?: string;
      visibility?: string;
      session_date?: string;
      rating?: number;
      notes?: string;
      voice_notes?: string[];
      tasting?: Record<string, unknown>;
      brew_params?: Record<string, unknown>;
      status?: 'draft' | 'submitted';
      verdict?: string;
      would_buy?: boolean;
    }) => {
      return authedFetch(`${API_URL}/api/tea-reviews`, {
        method: 'POST',
        body: JSON.stringify(review),
      });
    },
    update: async (id: string, updates: {
      visibility?: string;
      session_date?: string;
      rating?: number;
      notes?: string;
      voice_notes?: string[];
      tasting?: Record<string, unknown>;
      brew_params?: Record<string, unknown>;
      status?: 'draft' | 'submitted';
      verdict?: string;
      would_buy?: boolean;
    }) => {
      return authedFetch(`${API_URL}/api/tea-reviews/${id}`, {
        method: 'PUT',
        body: JSON.stringify(updates),
      });
    },
    remove: async (id: string) => {
      return authedFetch(`${API_URL}/api/tea-reviews/${id}`, {
        method: 'DELETE',
      });
    },
  },

  me: {
    profile: async () => {
      return authedFetch(`${API_URL}/api/me/profile`);
    },
    queue: async () => {
      return authedFetch(`${API_URL}/api/me/queue`);
    },
    wishlist: async () => {
      return authedFetch(`${API_URL}/api/me/wishlist`);
    },
    journey: async () => {
      return authedFetch(`${API_URL}/api/me/journey`);
    },
    sitTeas: async () => {
      return authedFetch(`${API_URL}/api/me/journey?view=sit-teas`);
    },
    orders: async (): Promise<{
      orders: Array<{
        bali?: import('./baliOrder').BaliOrder;
        id: string;
        invoice_number: string;
        status: string;
        total_amount_usd: number;
        quote_before_payment?: boolean;
        currency: string;
        created_at: string;
        line_items_count: number;
        payment: InvoicePayment | null;
        journey: OrderJourney | null;
        refund_required?: boolean;
        refunded_usd?: number;
        refund_due_usd?: number;
      }>;
    }> => {
      const res = await fetchWithTimeout(`${API_URL}/api/me/orders`, { headers: authHeaders(), cache: 'no-store' });
      return handleResponse(res);
    },
    order: async (id: string): Promise<CustomerOrderDetail & {
      payment: InvoicePayment | null;
      journey: OrderJourney | null;
    }> => {
      const res = await fetchWithTimeout(`${API_URL}/api/me/orders/${encodeURIComponent(id)}`, { headers: authHeaders(), cache: 'no-store' });
      return handleResponse(res);
    },
    /** Launch 1: put one tea line of this paid order into the buyer's Tea Chest. Same row on a repeat. */
    keepOrderLineInChest: async (id: string, lineId: string): Promise<{ item: CellarItem }> => {
      const res = await fetchWithTimeout(`${API_URL}/api/me/orders/${encodeURIComponent(id)}/keep-in-chest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ lineId }),
      });
      return handleResponse(res);
    },
    // The signed-in twin of inquiries.reportPayment. Same boundary: a report,
    // never a settlement.
    reportOrderPayment: async (id: string, input: PaymentClaimInput = {}): Promise<PaymentClaimResult> => {
      const res = await fetchWithTimeout(`${API_URL}/api/me/orders/${encodeURIComponent(id)}/payment-claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify(input),
      });
      return handleResponse(res);
    },
    samples: async (): Promise<{
      samples: Array<{
        id: string;
        status: string;
        sent_at: string;
        tea_name: string;
        notes: string | null;
      }>;
    }> => {
      const res = await fetchWithTimeout(`${API_URL}/api/me/samples`, { headers: authHeaders() });
      return handleResponse(res);
    },
  },

  // Stock spine step 4: the personal cellar: location-less, person-owned stock.
  cellar: {
    list: async (): Promise<{ items: CellarItem[] }> => {
      return authedFetch(`${API_URL}/api/me/cellar`);
    },
    // `source_kind` is 'gift' or 'own' by hand, or null for none; `source_from_name` is who gave a gift (Launch 1).
    create: async (data: Partial<CellarItem> & { name: string; costAmount: number; costCurrency: string } & ChestSourceInput): Promise<{ item: CellarItem }> => {
      return authedFetch(`${API_URL}/api/me/cellar`, { method: 'POST', body: JSON.stringify(data) });
    },
    update: async (id: string, data: Partial<CellarItem> & ChestSourceInput): Promise<{ item: CellarItem }> => {
      return authedFetch(`${API_URL}/api/me/cellar/${id}`, { method: 'PUT', body: JSON.stringify(data) });
    },
    remove: async (id: string): Promise<{ ok: boolean }> => {
      return authedFetch(`${API_URL}/api/me/cellar/${id}`, { method: 'DELETE' });
    },
    requestPlacement: async (id: string, accountId: string): Promise<{ item: CellarItem }> => {
      return authedFetch(`${API_URL}/api/me/cellar/${id}/request-placement`, {
        method: 'POST', body: JSON.stringify({ account_id: accountId }),
      });
    },
    cancelPlacement: async (id: string): Promise<{ item: CellarItem }> => {
      return authedFetch(`${API_URL}/api/me/cellar/${id}/cancel-placement`, { method: 'POST' });
    },
    // Location-owner side, review and decide placement requests.
    listPlacements: async (): Promise<{ requests: CellarPlacementRequest[] }> => {
      return authedFetch(`${API_URL}/api/cellar-placements`);
    },
    approvePlacement: async (id: string): Promise<{ ok: boolean; product_id: string }> => {
      return authedFetch(`${API_URL}/api/cellar-placements/${id}/approve`, { method: 'POST' });
    },
    declinePlacement: async (id: string): Promise<{ ok: boolean }> => {
      return authedFetch(`${API_URL}/api/cellar-placements/${id}/decline`, { method: 'POST' });
    },
    // Stock spine step 5: the standalone public shelf.
    getShelf: async (): Promise<ShelfSettings> => {
      return authedFetch(`${API_URL}/api/me/shelf`);
    },
    updateShelf: async (data: { title?: string; whatsapp?: string }): Promise<{ ok: boolean }> => {
      return authedFetch(`${API_URL}/api/me/shelf`, { method: 'PUT', body: JSON.stringify(data) });
    },
    publishToShelf: async (id: string, offer: ShelfOfferInput): Promise<{ ok: boolean }> => {
      return authedFetch(`${API_URL}/api/me/cellar/${id}/publish-shelf`, { method: 'POST', body: JSON.stringify(offer) });
    },
    unpublishFromShelf: async (id: string): Promise<{ ok: boolean }> => {
      return authedFetch(`${API_URL}/api/me/cellar/${id}/unpublish-shelf`, { method: 'POST' });
    },
  },

  // Launch 4: favourites in three kinds, the caller's own only (src/lib/favouritesApi.ts).
  favourites: createFavouritesApi({ apiUrl: API_URL, authedFetch }),

  // Stock spine step 5: PUBLIC standalone shelf (no auth).
  shelf: {
    getPublic: async (slug: string): Promise<PublicShelf> => {
      const res = await fetchWithTimeout(`${API_URL}/api/shelf/${encodeURIComponent(slug)}`);
      return handleResponse(res);
    },
  },

  members: {
    search: async (q: string) => {
      return authedFetch(`${API_URL}/api/members/search?q=${encodeURIComponent(q)}`)
    },
  },

  sessions: {
    list: async (params?: { status?: 'active' | 'completed'; limit?: number }) => {
      const qs = new URLSearchParams();
      if (params?.status) qs.set('status', params.status);
      if (params?.limit) qs.set('limit', String(params.limit));
      const url = `${API_URL}/api/sessions${qs.toString() ? `?${qs.toString()}` : ''}`;
      return authedFetch(url);
    },
    create: async (data: { title?: string; event_id?: string; entry_ids?: string[]; product_ids?: string[]; member_ids?: string[] }) => {
      return authedFetch(`${API_URL}/api/sessions`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    issueJoinCode: async (sessionId: string): Promise<{ code: string; expires_at: string; reused?: boolean }> => {
      return authedFetch(`${API_URL}/api/auth/join-code/issue`, {
        method: 'POST',
        body: JSON.stringify({ session_id: sessionId }),
      });
    },
    revokeJoinCode: async (code: string) => {
      return authedFetch(`${API_URL}/api/auth/join-code/${code}/revoke`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
    },
    hostLive: async (id: string) => {
      return authedFetch(`${API_URL}/api/sessions/${id}/host-live`);
    },
    get: async (id: string) => {
      return authedFetch(`${API_URL}/api/sessions/${id}`);
    },
    getByToken: async (token: string) => {
      const res = await fetchWithTimeout(`${API_URL}/api/sessions/join/${token}`);
      return handleResponse(res);
    },
    join: async (id: string) => {
      return authedFetch(`${API_URL}/api/sessions/${id}/join`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
    },
    submitVerdict: async (sessionId: string, teaId: string, data: {
      verdict?: string;
      tasting_data?: Record<string, any>;
      notes?: string;
      would_buy?: boolean;
    }) => {
      return authedFetch(`${API_URL}/api/sessions/${sessionId}/teas/${teaId}/verdict`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    verdicts: async (id: string) => {
      return authedFetch(`${API_URL}/api/sessions/${id}/verdicts`);
    },
    complete: async (id: string) => {
      return authedFetch(`${API_URL}/api/sessions/${id}/complete`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
    },
  },

  connections: {
    list: async () => {
      return authedFetch(`${API_URL}/api/connections`);
    },
    invite: async (data: { to_user_id: string; pending_share_id?: string }) => {
      return authedFetch(`${API_URL}/api/connections/invite`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    acceptInvite: async (id: string) => {
      return authedFetch(`${API_URL}/api/connections/invites/${id}/accept`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
    },
  },

  tableCard: {
    get: async (token: string) => {
      const res = await fetchWithTimeout(`${API_URL}/api/t/${token}`);
      return handleResponse(res);
    },
    submitVerdict: async (token: string, data: {
      browser_token: string;
      verdict: string;
      notes?: string;
      tasting_data?: Record<string, any>;
    }) => {
      const res = await fetchWithTimeout(`${API_URL}/api/t/${token}/verdict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      return handleResponse(res);
    },
  },

  articles: createArticleApi({ apiUrl: API_URL, authedFetch, fetchWithTimeout, handleResponse }),

  // Photos for hand-built Read story pages: a real image + pan/zoom crop per
  // named frame. Public read; admin-gated write (uses the same upload pipeline).
  storyPhotos: {
    get: async (slug: string): Promise<Record<string, { url: string; crop: { scale: number; x: number; y: number } }>> => {
      const res = await fetchWithTimeout(`${API_URL}/api/story-photos/${encodeURIComponent(slug)}`);
      return handleResponse(res);
    },
    put: async (
      slug: string,
      slot: string,
      image_url: string,
      crop: { scale: number; x: number; y: number },
    ): Promise<{ ok: true }> => {
      return authedFetch(`${API_URL}/api/story-photos/${encodeURIComponent(slug)}/${encodeURIComponent(slot)}`, {
        method: 'PUT',
        body: JSON.stringify({ image_url, crop }),
      });
    },
    remove: async (slug: string, slot: string): Promise<{ ok: true }> => {
      return authedFetch(`${API_URL}/api/story-photos/${encodeURIComponent(slug)}/${encodeURIComponent(slot)}`, {
        method: 'DELETE',
      });
    },
  },

  // Inline-editable story content for hand-built Read pages: per-field text +
  // photo overrides, a draft the owner edits freely, publish to go live, and a
  // version history for one-click undo. Public read returns published content.
  storyContent: {
    get: async (slug: string, state: 'published' | 'draft' = 'published'): Promise<any> => {
      if (state === 'draft') {
        return authedFetch(`${API_URL}/api/story-content/${encodeURIComponent(slug)}?state=draft`);
      }
      return optionallyAuthedFetch(`${API_URL}/api/story-content/${encodeURIComponent(slug)}`);
    },
    getDraftForReview: async <T,>(slug: string): Promise<{ content: T; review_digest: string | null }> => {
      return authedFetch(`${API_URL}/api/story-content/${encodeURIComponent(slug)}?state=draft&review=1`);
    },
    saveDraft: async (slug: string, content: any): Promise<{ ok: true; review_digest: string }> => {
      return authedFetch(`${API_URL}/api/story-content/${encodeURIComponent(slug)}/draft`, {
        method: 'PUT',
        body: JSON.stringify({ content }),
      });
    },
    publish: async (slug: string, reviewDigest: string): Promise<{ ok: true; review_digest: string }> => {
      return authedFetch(`${API_URL}/api/story-content/${encodeURIComponent(slug)}/publish`, {
        method: 'POST',
        body: JSON.stringify({ review_digest: reviewDigest }),
      });
    },
    versions: async (slug: string): Promise<{ id: string; label: string | null; created_at: string }[]> => {
      return authedFetch(`${API_URL}/api/story-content/${encodeURIComponent(slug)}/versions`);
    },
    restore: async <T,>(slug: string, versionId: string): Promise<{ ok: true; content: T; review_digest: string }> => {
      return authedFetch(`${API_URL}/api/story-content/${encodeURIComponent(slug)}/restore/${encodeURIComponent(versionId)}`, {
        method: 'POST',
      });
    },
  },

  profile: {
    getSelf: async (): Promise<SelfProfileResponse & { can_create?: boolean }> => {
      const data = await authedFetch(`${API_URL}/api/me/public-profile`);
      const row = data?.profile ?? data?.contributor ?? null;
      if (!row) return { profile: null, can_create: Boolean(data?.can_create) };
      const isPublished = Boolean(row.is_published);
      const accounts = Array.isArray(row.associations) ? row.associations : Array.isArray(row.accounts) ? row.accounts : [];
      return {
        can_create: Boolean(data?.can_create),
        profile: {
          id: String(row.id),
          slug: String(row.slug ?? row.id),
          display_name: String(row.display_name ?? ''),
          business_name: row.business_name ?? null,
          chinese_name: row.chinese_name ?? null,
          role: row.role ?? null, page_tier: row.page_tier ?? null,
          beginnings: row.beginnings ?? null,
          now_text: row.now_text ?? null,
          inspirations: row.inspirations ?? null,
          closing: row.closing ?? null,
          location_line: row.location_line ?? null,
          languages: Array.isArray(row.languages) ? row.languages.filter((item: unknown): item is string => typeof item === 'string') : [],
          avatar_url: row.avatar_url ?? null,
          portrait_url: row.portrait_url ?? null,
          portrait_focus: row.portrait_focus ?? null,
          links: Array.isArray(row.links) ? row.links : [],
          gallery_images: Array.isArray(row.gallery_images) ? row.gallery_images : [],
          publication_state: row.publication_state ?? (isPublished ? 'published' : 'draft'),
          approval_state: row.approval_state ?? (isPublished ? 'approved' : 'pending'),
          is_published: isPublished,
          has_pending_draft: Boolean(row.has_pending_draft),
          reviewer_note: row.reviewer_note ?? null,
          selection_count: Number.isFinite(Number(row.selection_count)) ? Number(row.selection_count) : 0,
          article_count: Number.isFinite(Number(row.article_count)) ? Number(row.article_count) : 0,
          shelf_slug: row.shelf_slug ?? null,
          collection: row.collection && typeof row.collection.slug === 'string'
            ? { slug: String(row.collection.slug), title: String(row.collection.title ?? ''), item_count: Number(row.collection.item_count) || 0 }
            : null,
          associations: accounts.map((account: any) => ({
            account_id: String(account.account_id ?? account.id ?? ''),
            account_slug: String(account.account_slug ?? account.slug ?? ''),
            account_name: String(account.account_name ?? account.name ?? ''),
            public_role: account.public_role ?? null,
            is_host: Boolean(account.is_host),
            display_order: Number.isFinite(Number(account.display_order)) ? Number(account.display_order) : 0,
            account_kind: account.account_kind ?? undefined,
          })),
        },
      };
    },
    updateSelf: async (data: SelfProfileUpdate & { id?: string }): Promise<{ contributor?: unknown; profile?: unknown }> => {
      return authedFetch(`${API_URL}/api/me/public-profile`, { method: 'PUT', body: JSON.stringify(data) });
    },
    uploadImage: async (image: File | Blob, slot: 'portrait' | 'avatar' = 'portrait'): Promise<string> => {
      const formData = new FormData();
      formData.append('file', image, image instanceof File ? image.name : 'profile.jpg');
      formData.append('slot', slot);
      const data = await authedFetch(`${API_URL}/api/me/public-profile/image`, { method: 'POST', body: formData });
      return String(data.url);
    },
    updateGalleryImages: async (images: Array<{ id?: string; image_url: string; caption: string | null }>): Promise<{ gallery_images: import('../components/profile/types').ProfileGalleryImage[] }> => {
      return authedFetch(`${API_URL}/api/me/public-profile/gallery-images`, {
        method: 'PUT',
        body: JSON.stringify({ gallery_images: images }),
      });
    },
    unpublishSelf: async (): Promise<{ success: true }> => {
      return authedFetch(`${API_URL}/api/me/public-profile/unpublish`, { method: 'POST' });
    },
    /** Name the public favorites and they become a collection with its own page; an empty title takes it down. */
    updateCollection: async (title: string | null): Promise<{ collection: { slug: string; title: string; item_count: number } | null }> => {
      return authedFetch(`${API_URL}/api/me/public-profile/collection`, { method: 'PUT', body: JSON.stringify({ title }) });
    },
    listFavorites: async (): Promise<{ favorites: ProfileFavorite[]; available_teas: import('../components/profile/types').FavoriteTea[] }> => {
      const data = await authedFetch(`${API_URL}/api/me/profile/favorites`);
      return {
        favorites: (Array.isArray(data?.favorites) ? data.favorites : []).map((row: any) => normalizeProfileFavorite(row)),
        available_teas: (Array.isArray(data?.available_teas) ? data.available_teas : []).map((tea: any) => ({
          id: String(tea?.id ?? ''),
          name: String(tea?.name ?? 'Tea'),
          chinese_name: tea?.chinese_name ?? null,
          type: tea?.type ?? null,
          year: Number.isFinite(Number(tea?.year)) ? Number(tea.year) : null,
          origin: tea?.origin ?? null,
          image_url: tea?.image_url ?? null,
          public_path: tea?.public_path ?? null,
          is_public: Boolean(tea?.is_public),
          source_account_id: tea?.source_account_id ?? null,
          source_product_id: tea?.source_product_id ?? null,
          source_listing_id: tea?.source_listing_id ?? null,
        })),
      };
    },
    createFavorite: async (favorite: FavoriteWrite): Promise<{ success: true }> => {
      return authedFetch(`${API_URL}/api/me/profile/favorites`, { method: 'POST', body: JSON.stringify(favorite) });
    },
    updateFavorite: async (teaProfileId: string, favorite: FavoriteWrite): Promise<{ success: true }> => {
      return authedFetch(`${API_URL}/api/me/profile/favorites/${encodeURIComponent(teaProfileId)}`, { method: 'PUT', body: JSON.stringify(favorite) });
    },
    deleteFavorite: async (teaProfileId: string): Promise<{ success: true }> => {
      return authedFetch(`${API_URL}/api/me/profile/favorites/${encodeURIComponent(teaProfileId)}`, { method: 'DELETE' });
    },
    reorderFavorites: async (teaProfileIds: string[]): Promise<{ success: true }> => {
      return authedFetch(`${API_URL}/api/me/profile/favorites/order`, { method: 'PUT', body: JSON.stringify({ tea_profile_ids: teaProfileIds }) });
    },
    listPaymentMethods: async (): Promise<{ methods: PaymentMethod[] }> => {
      const data = await authedFetch(`${API_URL}/api/me/profile/payment-methods`);
      const rows = Array.isArray(data?.methods) ? data.methods : Array.isArray(data?.payment_methods) ? data.payment_methods : [];
      return { methods: rows.map(normalizePaymentMethod) };
    },
    createPaymentMethod: async (method: PaymentMethodWrite): Promise<{ payment_method: PaymentMethod }> => {
      const data = await authedFetch(`${API_URL}/api/me/profile/payment-methods`, { method: 'POST', body: JSON.stringify(method) });
      return { payment_method: normalizePaymentMethod(data?.payment_method) };
    },
    updatePaymentMethod: async (id: string, method: PaymentMethodWrite): Promise<{ payment_method: PaymentMethod }> => {
      const data = await authedFetch(`${API_URL}/api/me/profile/payment-methods/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(method) });
      return { payment_method: normalizePaymentMethod(data?.payment_method) };
    },
    deletePaymentMethod: async (id: string): Promise<{ success: true }> => {
      return authedFetch(`${API_URL}/api/me/profile/payment-methods/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },
    // Pay is private, and approval is permanent (migration 0022). Your Table's
    // side: who asked, who can see it, the open share link.
    listPayAccess: async (): Promise<PayAccessTable> => {
      const data = await authedFetch(`${API_URL}/api/me/pay-access`);
      const rows = (value: unknown): PayAccessGrant[] => (Array.isArray(value) ? value : []).map((row: any) => ({
        id: String(row.id),
        status: row.status === 'approved' ? 'approved' : 'pending',
        granted_via: row.granted_via === 'link' ? 'link' : 'request',
        invoice_id: row.invoice_id ?? null,
        requested_at: String(row.requested_at ?? ''),
        approved_at: row.approved_at ?? null,
        user_name: String(row.user_name ?? 'A Teajia account'),
        user_since: row.user_since ?? null,
      }));
      return { pending: rows(data?.pending), approved: rows(data?.approved), share_link: typeof data?.share_link === 'string' ? data.share_link : null };
    },
    approvePayAccess: async (grantId: string): Promise<{ status: 'approved' }> => {
      return authedFetch(`${API_URL}/api/me/pay-access/${encodeURIComponent(grantId)}/approve`, { method: 'POST', body: '{}' });
    },
    declinePayAccess: async (grantId: string): Promise<{ status: 'declined' }> => {
      return authedFetch(`${API_URL}/api/me/pay-access/${encodeURIComponent(grantId)}/decline`, { method: 'POST', body: '{}' });
    },
    mintPayShareLink: async (): Promise<{ url: string; created: boolean }> => {
      return authedFetch(`${API_URL}/api/me/pay-access/share-link`, { method: 'POST', body: '{}' });
    },
    getPublicFavorites: async (slug: string): Promise<PublicFavoritesResponse> => {
      const [favoritesResponse, contributorResponse] = await Promise.all([
        fetchWithTimeout(`${API_URL}/api/public/people/${encodeURIComponent(slug)}/favorites`).then(handleResponse),
        fetchWithTimeout(`${API_URL}/api/people/${encodeURIComponent(slug)}`).then(handleResponse),
      ]);
      return {
        contributor: {
          slug,
          display_name: String(contributorResponse?.display_name ?? slug),
          portrait_url: contributorResponse?.portrait_url ?? contributorResponse?.avatar_url ?? null,
          associations: (Array.isArray(contributorResponse?.accounts) ? contributorResponse.accounts : []).map((account: any) => ({
            account_id: String(account.account_id ?? account.id ?? account.slug ?? ''),
            account_slug: String(account.account_slug ?? account.slug ?? ''),
            account_name: String(account.account_name ?? account.name ?? ''),
            public_role: account.public_role ?? null,
            is_host: Boolean(account.is_host),
            display_order: Number.isFinite(Number(account.display_order)) ? Number(account.display_order) : 0,
            account_kind: account.account_kind ?? undefined,
          })),
        },
        // The public list carries its order, not a position number.
        favorites: (Array.isArray(favoritesResponse?.favorites) ? favoritesResponse.favorites : []).map((row: any, index: number) => normalizeProfileFavorite({ ...row, position: index }, true)),
      };
    },
    getPublicPaymentMethods: async (
      slug: string,
      accountSlug?: string | null,
      // The payment details off the pay link. `amount` is the dollar figure
      // that is owed and stays authoritative; `display` is the currency the
      // customer was quoted in, and asks the worker for an approximation of
      // that same money in it. Both are forwarded, never computed here.
      context?: { amount?: string | null; display?: string | null; token?: string | null },
    ): Promise<PublicPaymentMethodsResponse> => {
      const params = new URLSearchParams();
      // The public route contract calls this context "account". The current
      // Worker also accepts it under its compatibility name, "store".
      if (accountSlug) { params.set('account', accountSlug); params.set('store', accountSlug); }
      if (context?.amount) params.set('amount', context.amount);
      if (context?.display) params.set('display', context.display);
      // Pay is private: the share token, when the link carried one, is what
      // opens the sheet for a stranger. A signed-in approved account opens it
      // through the Authorization header instead, so this read is authed.
      if (context?.token) params.set('t', context.token);
      const suffix = params.size ? `?${params.toString()}` : '';
      return publicPaymentMethodsFrom(slug, await optionallyAuthedFetch(`${API_URL}/api/public/people/${encodeURIComponent(slug)}/payment-methods${suffix}`));
    },
  },

  people: {
    list: async () => {
      const res = await fetchWithTimeout(`${API_URL}/api/people`);
      return handleResponse(res);
    },
    getBySlug: async (slug: string) => {
      const res = await fetchWithTimeout(`${API_URL}/api/people/${encodeURIComponent(slug)}`);
      return handleResponse(res);
    },
    // The pay page asks this before it asks for a single method: may this
    // viewer open the sheet, and why. Sends the session when there is one, so
    // an approved account is recognised, and the share token when the link
    // carried one, so a stranger holding a link is too.
    // Sends the page's own address, so the ways to pay come in the same answer.
    getPayAccess: async (slug: string, pageSearch: URLSearchParams): Promise<PayAccessResponse> => {
      const search = new URLSearchParams(pageSearch);
      search.set('with', 'payment');
      const url = `${API_URL}/api/public/people/${encodeURIComponent(slug)}/pay-access?${search}`;
      const token = getToken();
      const early = token && !sessionReadyToSend() ? null : await takeEarlyRead(url, token);
      const data = (early ?? await optionallyAuthedFetch(url)) as any;
      return {
        payment: data?.payment ? publicPaymentMethodsFrom(slug, data.payment) : null,
        access: data?.access === 'open' ? 'open' : 'gate',
        via: data?.via ?? null,
        contributor: {
          id: String(data?.contributor?.id ?? slug),
          display_name: String(data?.contributor?.display_name ?? slug),
          business_name: data?.contributor?.business_name ?? null,
          portrait_url: data?.contributor?.portrait_url ?? null,
        },
        viewer: {
          signed_in: data?.viewer?.signed_in === true,
          is_owner: data?.viewer?.is_owner === true,
          request_status: data?.viewer?.request_status === 'approved' ? 'approved' : data?.viewer?.request_status === 'pending' ? 'pending' : null,
        },
        invoice: data?.invoice ? { bali: data.invoice.bali, invoice_number: data.invoice.invoice_number ?? null, shop_slug: typeof data.invoice.shop_slug === 'string' ? data.invoice.shop_slug : null, shop_name: typeof data.invoice.shop_name === 'string' ? data.invoice.shop_name : null, customer_name: typeof data.invoice.customer_name === 'string' ? data.invoice.customer_name : null, date: typeof data.invoice.date === 'string' ? data.invoice.date : null, sent: typeof data.invoice.sent?.at === 'string' ? { at: data.invoice.sent.at, tracking_number: typeof data.invoice.sent.tracking_number === 'string' ? data.invoice.sent.tracking_number : null } : null, received_at: data.invoice.received_at ?? null, paid_at: data.invoice.paid_at ?? null, words: data.invoice.words ?? {}, contact: { whatsapp: data.invoice.contact?.whatsapp ?? null, email: data.invoice.contact?.email ?? null }, outstanding_usd: Number(data.invoice.outstanding_usd || 0), shipping_usd: data.invoice.shipping_usd, total_usd: data.invoice.total_usd, paid_usd: data.invoice.paid_usd, credit_usd: data.invoice.credit_usd, claims_pending: typeof data.invoice.claims_pending === 'number' ? data.invoice.claims_pending : 0, settled: typeof data.invoice.outstanding_usd === 'number' && data.invoice.outstanding_usd <= 0, paid: data.invoice.paid === true, lines: Array.isArray(data.invoice.lines) ? data.invoice.lines : [], kept: data.invoice.kept === true, yours_to_send: data.invoice.yours_to_send === true, id: typeof data.invoice.id === 'string' ? data.invoice.id : undefined, deletable: data.invoice.deletable === true, collection: data.invoice.collection?.path ? { title: String(data.invoice.collection.title || 'the collection'), path: String(data.invoice.collection.path) } : null, discount: data.invoice.discount?.percent ? { percent: Number(data.invoice.discount.percent), amount_usd: Number(data.invoice.discount.amount_usd), subtotal_usd: Number(data.invoice.discount.subtotal_usd) } : null, discount_editable: data.invoice.discount_editable === true } : null,
      };
    },
    // The private invoice link authorizes a report. Only the seller confirms receipt.
    reportPaidFromLink: async (slug: string, token: string, bali?: import('./baliOrder').BaliOrder): Promise<Partial<PaymentClaimResult> & { already?: boolean }> => {
      const res = await fetchWithTimeout(`${API_URL}/api/public/people/${encodeURIComponent(slug)}/pay-access/paid`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bali ? { token, amount: bali.total_idr, currency: 'IDR', revision: bali.revision } : { token }),
      });
      if (!res.ok) {
        const error = await res.json().catch(() => null) as { error?: string } | null;
        throw new Error(error?.error || 'That could not be sent. Please try again.');
      }
      return res.json();
    },
    // What the buyer says on a sent invoice's own link: it arrived, or what they found in one tea. No account; the link's token is the permission.
    sayOnPayLink: async <T>(slug: string, say: 'received' | 'words', body: { token: string; tea?: string; words?: string }): Promise<T> => {
      const res = await fetchWithTimeout(`${API_URL}/api/public/people/${encodeURIComponent(slug)}/pay-access/${say}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const error = await res.json().catch(() => null) as { error?: string } | null;
        throw new Error(error?.error || 'That could not be sent. Please try again.');
      }
      return res.json();
    },
    requestPayAccess: async (slug: string): Promise<{ status: 'pending' | 'approved'; grant_id: string }> => {
      return authedFetch(`${API_URL}/api/public/people/${encodeURIComponent(slug)}/pay-access/request`, { method: 'POST', body: '{}' });
    },
    getRelationshipAudit: async () => {
      return authedFetch(`${API_URL}/api/admin/people/relationship-audit`)
    },
    applyRelationshipAudit: async () => {
      return authedFetch(`${API_URL}/api/admin/people/relationship-audit/apply`, {
        method: 'POST',
      });
    },
    listAdminContributors: async (): Promise<{ contributors: AdminContributor[] }> => {
      return authedFetch(`${API_URL}/api/admin/contributors`)
    },
    listContributorOptions: async (expectedAuth?: ArticleEditorScope): Promise<{ contributors: ContributorOption[] }> => {
      const url = `${API_URL}/api/admin/contributor-options`;
      return authedFetch(expectedAuth ? editorialRequestUrl(url) : url, articleEditorRequest(expectedAuth));
    },
    createContributor: async (data: ContributorWrite): Promise<{ contributor: AdminContributor }> => {
      return authedFetch(`${API_URL}/api/admin/contributors`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    getAdminContributor: async (contributorId: string): Promise<{ contributor: AdminContributor }> => {
      return authedFetch(`${API_URL}/api/admin/contributors/${encodeURIComponent(contributorId)}`);
    },
    updateContributor: async (contributorId: string, data: ContributorWrite): Promise<{ contributor: AdminContributor }> => {
      return authedFetch(`${API_URL}/api/admin/contributors/${encodeURIComponent(contributorId)}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
    publishContributor: async (contributorId: string): Promise<{ contributor: AdminContributor }> => {
      return authedFetch(`${API_URL}/api/admin/contributors/${encodeURIComponent(contributorId)}/publish`, { method: 'POST' });
    },
    deleteContributor: async (contributorId: string): Promise<{ deleted: string }> => {
      return authedFetch(`${API_URL}/api/admin/contributors/${encodeURIComponent(contributorId)}`, { method: 'DELETE' });
    },
    unpublishContributor: async (contributorId: string): Promise<{ contributor: AdminContributor }> => {
      return authedFetch(`${API_URL}/api/admin/contributors/${encodeURIComponent(contributorId)}/unpublish`, { method: 'POST' });
    },
    getContributorAccounts: async (contributorId: string): Promise<{ accounts: import('../types').ContributorAccountRef[] }> => {
      return authedFetch(`${API_URL}/api/admin/contributors/${encodeURIComponent(contributorId)}/accounts`);
    },
    updateContributorAccounts: async (contributorId: string, accounts: Array<{ account_id: string; public_role: string | null; is_host: boolean; display_order: number }>): Promise<{ accounts: import('../types').ContributorAccountRef[] }> => {
      return authedFetch(`${API_URL}/api/admin/contributors/${encodeURIComponent(contributorId)}/accounts`, {
        method: 'PUT',
        body: JSON.stringify({ accounts }),
      });
    },
    updateContributorGalleryImages: async (contributorId: string, images: Array<{ id?: string; image_url: string; caption: string | null; focus?: string | null }>): Promise<{ gallery_images: import('../types').ContributorGalleryImage[] }> => {
      return authedFetch(`${API_URL}/api/admin/contributors/${encodeURIComponent(contributorId)}/gallery-images`, {
        method: 'PUT',
        body: JSON.stringify({ gallery_images: images }),
      });
    },
    requestContributorChanges: async (contributorId: string, note: string): Promise<{ contributor: AdminContributor }> => {
      return authedFetch(`${API_URL}/api/admin/contributors/${encodeURIComponent(contributorId)}/request-changes`, {
        method: 'POST',
        body: JSON.stringify({ note }),
      });
    },
    updateContributorContact: async (contributorId: string, customerId: string | null) => {
      return authedFetch(`${API_URL}/api/admin/contributors/${encodeURIComponent(contributorId)}/contact`, {
        method: 'PUT',
        body: JSON.stringify({ customer_id: customerId }),
      });
    },
  },

};

export interface CuratePurchaseReceipt extends CuratePendingReceipt {
  status: 'pending' | 'accepted' | 'rejected';
  idempotency_key: string;
  ledger_id: string | null;
}
export interface CuratePendingReceipt {
  id: string; compass_entry_id: string | null; product_id: string | null; product_name: string | null;
  purpose: 'working' | 'sample' | 'personal'; quantity: number; unit: 'g' | 'unit';
  acquisition_kind: string; created_at: string; tea_name: string | null; vendor_name: string | null;
}
export interface CurateSuggestionGroup {
  batch_id: string; found_by: string | null; url: string | null; vendor: string | null;
  contact: string | null; note: string | null; found_at: string;
  teas: Array<{ id: string; name: string; category: 'tea' | 'teaware'; type: string | null; year: number | string | null;
    price: { amount: number; currency: string; per_grams: number | null } | null; note: string | null }>;
}
export interface CurateTodo {
  id: string; text: string; compass_entry_id: string | null; vendor_id: string | null; from_agent: string | null;
  created_at: string; tea_name: string | null; vendor_name: string | null;
}

export interface ArTranscriptProof { requestId: string; sourceId: string; title: string; hash: string; text: string; start: number; end: number; mode?: 'full' | 'excerpt'; fragment?: boolean }
export interface TeaWorkingMaterialNote { id: string; kind: 'identity' | 'origin' | 'history' | 'brewing' | 'tasting' | 'purchase' | 'supplier_claim' | 'uncertain'; text: string; quote: string; requestId: string; sourceId: string; title: string; start: number; end: number; attribution: 'you' | 'supplier' | 'unclear'; relevance: 'this_tea' | 'background' | 'uncertain' }
export interface TeaWorkingMaterialResult { notes: TeaWorkingMaterialNote[]; coverage: { sources: number; characters: number; chunks: number; completedChunks: number }; sourceSignature: string }
export interface ArTeaSourceLink { entryName?: string; entryChineseName?: string; mode?: 'full' | 'excerpt'; id: string; entryId: string; sourceId: string; title: string; hash: string; text: string; start: number; end: number; linkedAt?: string }
export interface ArLibrarySource { id: string; title: string; hash?: string; snippet?: string }
export interface ArReadSource { id: string; title: string; hash: string; text: string }
export interface ArBridgeJob { id: string; status: 'pending' | 'running' | 'complete' | 'error' | 'expired'; result?: { sources?: ArLibrarySource[]; source?: ArReadSource }; error?: string; expiresAt?: string }
export const arCreateApi = {
  status: (): Promise<{ connected: boolean; paired?: boolean; canSearch?: boolean; lastSeen?: string }> => authedFetch(`${API_URL}/api/curate/ar-create/status`),
  claim: (code: string): Promise<{ paired: boolean }> => authedFetch(`${API_URL}/api/curate/ar-create/pair/claim`, { method: 'POST', body: JSON.stringify({ code }) }),
  disconnect: () => authedFetch(`${API_URL}/api/curate/ar-create/status`, { method: 'DELETE' }),
  request: (input: { kind: 'search' | 'read'; query?: string; sourceId?: string }): Promise<ArBridgeJob> => authedFetch(`${API_URL}/api/curate/ar-create/requests`, { method: 'POST', body: JSON.stringify(input) }),
  job: (id: string): Promise<ArBridgeJob> => authedFetch(`${API_URL}/api/curate/ar-create/requests/${encodeURIComponent(id)}`),
  links: (entryId: string): Promise<{ links: ArTeaSourceLink[] }> => authedFetch(`${API_URL}/api/curate/ar-create/links?entryId=${encodeURIComponent(entryId)}`),
  sourceLinks: (sourceId: string): Promise<{ links: Array<Omit<ArTeaSourceLink, 'text'>> }> => authedFetch(`${API_URL}/api/curate/ar-create/links?sourceId=${encodeURIComponent(sourceId)}`),
  link: (input: ArTranscriptProof & { entryId: string; expectedHash?: string; update?: boolean }): Promise<{ link: ArTeaSourceLink }> => authedFetch(`${API_URL}/api/curate/ar-create/links`, { method: 'POST', body: JSON.stringify(input) }),
  remove: (id: string) => authedFetch(`${API_URL}/api/curate/ar-create/links/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};
