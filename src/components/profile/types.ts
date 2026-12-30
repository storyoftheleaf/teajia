import type { LinkTeaDetailFields } from '../shop/linkTea';
export type ProfilePublicationState = 'draft' | 'awaiting_approval' | 'published' | 'unpublished';
export type ProfileApprovalState = 'pending' | 'approved' | 'changes_requested';

// Mirrors worker/src/profileDomain.ts's ContributorLink (migration 0021):
// a platform-typed link rather than a flat {label,url} pair, so a WeChat
// entry can carry an id plus an optional QR image instead of a URL.
export const CONTRIBUTOR_LINK_PLATFORMS = ['wechat', 'instagram', 'website', 'other'] as const;
export type ContributorLinkPlatform = typeof CONTRIBUTOR_LINK_PLATFORMS[number];

export interface ProfileLink {
  platform: ContributorLinkPlatform;
  value: string;
  label?: string;
  qr_image_url: string | null;
}

export interface ProfileGalleryImage {
  id?: string;
  image_url: string;
  caption: string | null;
  position?: number;
}

export interface ProfileAssociation {
  account_id: string;
  account_slug: string;
  account_name: string;
  public_role: string | null;
  is_host: boolean;
  display_order?: number;
  account_kind?: 'platform' | 'location' | 'master';
}

import type { FamilyPageTier } from '../../lib/familyContract';

export interface SelfProfile {
  id: string;
  /** Teajia family, tea creator or tea master. Family pages go live without review and have no Pay. Empty for a page from before the family. */
  page_tier?: FamilyPageTier | null;
  slug: string;
  display_name: string;
  business_name: string | null;
  chinese_name: string | null;
  /** What they do, printed above their name on the cover: "Porcelain restorer". */
  role: string | null;
  beginnings: string | null;
  now_text: string | null;
  /** Who taught me: teachers, mountains, a cup that changed my mind. The public page reads it as the third paragraph. */
  inspirations: string | null;
  /** The last line, at the foot of the public page. 200 characters at most. */
  closing: string | null;
  location_line: string | null;
  languages: string[];
  avatar_url: string | null;
  portrait_url: string | null;
  /** Where the face is in the portrait, as the page crops it: "50% 36%". */
  portrait_focus: string | null;
  links: ProfileLink[];
  gallery_images: ProfileGalleryImage[];
  publication_state: ProfilePublicationState;
  approval_state: ProfileApprovalState;
  has_pending_draft?: boolean;
  reviewer_note?: string | null;
  is_published: boolean;
  associations: ProfileAssociation[];
  selection_count?: number;
  article_count?: number;
  shelf_slug?: string | null;
  /** The named collection the profile's tea section points at, once the tea master has named one. */
  collection?: { slug: string; title: string; item_count: number } | null;
}

export type SelfProfileUpdate = Pick<
  SelfProfile,
  | 'display_name'
  | 'business_name'
  | 'chinese_name'
  | 'role'
  | 'beginnings'
  | 'now_text'
  | 'inspirations'
  | 'closing'
  | 'location_line'
  | 'languages'
  | 'avatar_url'
  | 'portrait_url'
  | 'portrait_focus'
  | 'links'
>;

export interface FavoriteTea {
  id: string;
  name: string;
  chinese_name?: string | null;
  type?: string | null;
  year?: number | null;
  origin?: string | null;
  image_url?: string | null;
  public_path?: string | null;
  /** The shop tea behind this favourite, and whether it has sold out. */
  product_id?: string | null;
  sold_out?: boolean;
  is_public: boolean;
  source_account_id?: string | null;
  source_product_id?: string | null;
  source_listing_id?: string | null;
}

export interface ProfileFavorite {
  tea_profile_id: string;
  source_account_id?: string | null;
  source_product_id?: string | null;
  source_listing_id?: string | null;
  note: string | null;
  position: number;
  is_public: boolean;
  tea: FavoriteTea;
}

export interface FavoriteWrite {
  tea_profile_id: string;
  source_account_id?: string | null;
  source_product_id?: string | null;
  source_listing_id?: string | null;
  note?: string | null;
  is_public: boolean;
}

export type PaymentMethodType = 'bank_transfer' | 'payment_link' | 'provider_qr' | 'other';

export interface PaymentMethod {
  id: string;
  account_id: string | null;
  method_type: PaymentMethodType;
  label: string;
  recipient_name: string;
  account_identifier: string | null;
  instructions: string | null;
  external_url: string | null;
  qr_image_url: string | null;
  position: number;
  is_published: boolean;
}

export type PaymentMethodWrite = Omit<PaymentMethod, 'id' | 'position'> & { id?: string; position?: number };

export interface PaymentContext {
  amount: string | null;
  currency: string | null;
  reference: string | null;
  /**
   * The currency the customer actually transfers in, off `&display=` on the pay
   * link. Never the currency the order is owed in, which stays `currency` and
   * stays authoritative. Null when the link carried none, when it carried one
   * that is not supported, or when it carried the same currency the order is
   * already priced in.
   */
  display: string | null;
  errors: string[];
}

/**
 * The worker's conversion of the amount owed into the customer's own currency.
 *
 * An approximation, and labelled as one wherever it is rendered. `rate` and
 * `as_of` are what make that claim honest rather than a disclaimer: the figure
 * came from a rate that was true at a stated moment and has been drifting since.
 */
export interface PaymentLocalAmount {
  currency: string;
  amount: string;
  rate: number;
  as_of: string;
}

export interface PublicFavoritesResponse {
  contributor: { slug: string; display_name: string; portrait_url?: string | null; associations?: ProfileAssociation[] };
  favorites: ProfileFavorite[];
}

export interface PublicPaymentMethodsResponse {
  contributor: { slug: string; display_name: string; portrait_url?: string | null; associations?: ProfileAssociation[] };
  account: { slug: string; name: string } | null;
  resolution?: 'account' | 'default';
  hasAnyMethod?: boolean;
  methods: PaymentMethod[];
  /**
   * What the worker made of the payment details on the link it was called with.
   * `local` is null whenever the conversion could not honestly be made: an
   * unknown or unsupported currency, no live rate, or a link already priced in
   * the currency the customer would transfer in.
   */
  context?: { local: PaymentLocalAmount | null } | null;
}

export interface SelfProfileResponse {
  profile: SelfProfile | null;
  can_publish?: boolean;
}

export interface ProfileFavoritesResponse {
  favorites: ProfileFavorite[];
  available_teas?: FavoriteTea[];
}

export interface PaymentMethodsResponse {
  methods: PaymentMethod[];
}

export interface PaymentOrderLine {
  name: string;
  /** Already formatted for display: "100g" for tea, "×2" for anything else. */
  quantity: string;
}

export interface PaymentOrderSummaryData {
  lines: PaymentOrderLine[];
  placedOn: string | null;
}

// ── Pay is private, and approval is permanent (migration 0022) ──────────────

/** One row of payment_access_grants as Your Table reads it. */
export interface PayAccessGrant {
  id: string;
  status: 'pending' | 'approved';
  granted_via: 'request' | 'link';
  invoice_id: string | null;
  requested_at: string;
  approved_at: string | null;
  user_name: string;
  user_since: string | null;
}

export interface PayAccessTable {
  pending: PayAccessGrant[];
  approved: PayAccessGrant[];
  /** The contributor's open share link, once minted. Null until then. */
  share_link: string | null;
}

/** What the pay page learns before it asks for a single method. */
export interface PayAccessResponse {
  access: 'open' | 'gate';
  via: 'owner' | 'approved' | 'link' | null;
  contributor: { id: string; display_name: string; business_name: string | null; portrait_url: string | null };
  viewer: { signed_in: boolean; is_owner: boolean; request_status: 'pending' | 'approved' | null };
  /** The ways to pay, carried with an open sheet so the page waits on one read. */
  payment?: PublicPaymentMethodsResponse | null;
  /** Set when the link came from an invoice: the sheet names the order. */
  invoice: { bali?: import('../../lib/baliOrder').BaliOrder; invoice_number: string | null; shop_slug?: string | null; shop_name?: string | null; /** Who the invoice is to, and the day it was written. */ customer_name?: string | null; date?: string | null; /** Once the order is sent: the day, and the carrier's number when there is one. */ sent?: { at: string; tracking_number: string | null } | null; /** When the buyer said it reached them. */ received_at?: string | null; /** When it was paid. */ paid_at?: string | null; /** What the buyer wrote about each tea, by orderTeaKey. */ words?: Record<string, string>; /** How to write to the shop. */ contact?: { whatsapp: string | null; email: string | null }; outstanding_usd: number; /** The invoice's sums from the ledger: shipping, the whole total, money received and tea credit used. */ shipping_usd?: number; total_usd?: number; paid_usd?: number; credit_usd?: number; /** Reports of payment the seller has not answered yet. */ claims_pending?: number; /** Nothing left to pay, and the worker said so; a missing figure is never read as paid. */ settled?: boolean; /** Money came in and nothing is owed (a $0 invoice is settled, not paid): the link is the buyer's receipt. */ paid?: boolean; lines?: PayLinkTeaLine[]; kept?: boolean; yours_to_send?: boolean; /** The shop's own view only: the invoice, and whether it can still be deleted. */ id?: string; deletable?: boolean; collection?: { title: string; path: string } | null;
    discount?: { percent: number; amount_usd: number; subtotal_usd: number } | null; discount_editable?: boolean } | null;
}

/** One tea on an invoice, as its pay page shows it. */
export interface PayLinkTeaLine extends LinkTeaDetailFields {
  product_id: string | null;
  name: string;
  type: string | null;
  chinese_name: string | null;
  year: number | null;
  origin_region: string | null;
  origin_country: string | null;
  form: string | null;
  image_url: string | null;
  quantity: number;
  unit: 'g' | 'piece';
  line_total_usd: number;
}

/** The admin's share sheet, from an invoice. */
export interface InvoicePayLinkShare {
  url: string;
  /** True when the invoice is paid, so the link opens as a receipt. */
  receipt?: boolean;
  invoice_number: string | null;
  customer_name: string | null;
  customer_whatsapp: string | null;
  recipient_name: string | null;
  outstanding_usd: number;
  display_currency: string | null;
}
