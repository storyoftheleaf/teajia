import type { FreightSourceKind } from '../lib/freightSource';
import type { BaliOrder } from '../lib/baliOrder';
import type { TeawareDetails } from '../types';
import type { TeaType, TeaForm as WisdomTeaForm } from '../wisdom';

// Non-tea categories (Teaware, Misc) plus the "type not yet set" sentinel are
// composed on top of the wisdom vocabulary rather than redeclared. See
// docs/TEA_WISDOM_BASE.md.
export type ProductType = TeaType | 'Sheng Puer' | 'Shou Puer' | 'Teaware' | 'Misc' | 'MISSING_TYPE';

// Admin inventory tracks a few physical forms the shared wisdom vocabulary
// doesn't (Rolled, Powder, Other), composed on top rather than redeclared.
export type TeaForm = WisdomTeaForm | 'Rolled' | 'Powder' | 'Other';

/** The keys the shop's exchange table uses. Not ISO codes: CNY is 'Yuan'. */
export type Currency = 'USD' | 'NT' | 'Yuan' | 'IDR' | 'JPY' | 'MYR' | 'HKD' | 'AUD' | 'UNK';

/**
 * What a stored cost currency column can actually hold.
 *
 * `Currency` is the list of nine keys the exchange table uses. The database
 * holds more than nine: teas written by doors that uppercased a currency
 * instead of canonicalising it carry 'CNY' and 'YUAN', which name the same
 * money as 'Yuan' and match none of the nine. Typing those columns as
 * `Currency` was a claim the data does not support, and it showed: every call
 * site that touched one had to cast, and the exact `===` lookups underneath
 * quietly resolved them to a rate of 1.
 *
 * So the type says the true thing, and `canonicalCurrency` in
 * `src/lib/currency.ts` is how you get from a stored spelling to a shop key.
 * Never compare one of these to a `Currency` with `===`.
 */
export type StoredCurrency = Currency | (string & {});

export type InventoryPurpose = 'working' | 'sample' | 'personal';
export type ReceiptAcquisitionKind = 'purchase' | 'free_sample' | 'gift' | 'transfer' | 'other';
export interface CurateReceiptProposal {
  id: string; account_id: string; compass_entry_id?: string | null; import_id?: string | null;
  import_item_id?: string | null; product_id?: string | null; batch_id?: string | null;
  product_name?: string | null; product_type?: string | null; purpose: InventoryPurpose;
  quantity: number; unit: 'g' | 'unit'; acquisition_kind: ReceiptAcquisitionKind;
  status: 'pending' | 'accepted' | 'rejected'; idempotency_key: string; ledger_id?: string | null;
  proposed_by_user_id: string; reviewed_by_user_id?: string | null; reviewed_at?: string | null;
  created_at: string; updated_at: string;
}
export type InventoryReceiptState = 'planned' | 'ordered' | 'in_transit' | 'partially_received' | 'received' | 'cancelled';
export interface InventoryReceiptLine { id: string; product_id: string; product_name: string; expected_quantity: number; received_quantity: number; cancelled_quantity: number; current_on_hand?: number; unit: 'g' | 'unit'; intended_purpose: InventoryPurpose; source_kind?: string; source_ref?: string | null; }
export type ReceiptTransportMode = 'air' | 'sea' | 'land' | 'courier';
export interface InventoryReceipt { id: string; state: InventoryReceiptState; vendor_name?: string | null; source_kind: string; source_ref?: string | null; eta?: string | null; transport_mode?: ReceiptTransportMode | null; legacy?: boolean; lines: InventoryReceiptLine[]; }

import type { TastingData } from '../types';

export interface Product {
  ordersPaused?: boolean;
  id: string;
  /** The readable end of its shop address (/shop/product/<slug>). */
  slug?: string;
  type: ProductType;
  form?: TeaForm; // Physical form: Loose, Cake, Tuo, Brick, etc.
  /**
   * What one pressed piece weighs, in grams.
   *
   * The shop used to read this off the form alone: a Tuo was 100 g. Tuos run
   * from about 5 g to 250 g, and the shop's own 1998 Small Tuo is 5 g, so its
   * page offered a 100 g piece nobody could buy at a price the curve had
   * already discounted. Whoever buys the tea enters this; blank means the shop
   * offers no whole piece rather than guessing one.
   */
  pieceWeightG?: number;
  /**
   * Sold only as whole units of `pieceWeightG`. The 1993 Y562 is a sealed
   * 100 g box: there is no 25 g of it, so the shop must not offer one.
   */
  soldInWholeUnits?: boolean;
  givenName: string;
  chineseName?: string;
  productName: string; // The botanical/cultivar name
  year?: number;
  originCountry: string;
  originRegion: string;
  pricePerGramUSD: number | null; // Retail price (calculated or fixed)
  costPerGramUSD: number | null; // Private cost calculated per gram
  costAmount: number | null; // Raw total batch cost; null means not recorded
  stockGrams: number;
  lowStockThreshold: number;
  recheckStock?: boolean; // Flag to revisit stock count when unknown
  stockVerifiedAt?: string | null; // ISO timestamp of last physical stock verification
  /** The day its writing was done to the schema (shared/needsYou/wisdomWrittenOn.json), or null. */
  writtenOn?: string | null;
  description: string;
  tastingNotes: string[];
  imageUrl: string;
  vendor?: string;
  vendorId?: string;
  status: 'Active' | 'Archived' | 'Sold Out' | 'Draft';
  /* Whatever the row says, which is not always one of the shop's nine keys.
     Resolve it with `canonicalCurrency` before comparing or looking up a rate. */
  costCurrency: StoredCurrency;
  /* NULL means nobody ever stated what this cost was paid in, so `costCurrency`
     may only be the column's DEFAULT of 'USD' rather than an answer. See
     migration 0014 and the freight/currency sections of CLAUDE.md. */
  costCurrencySource?: 'stated' | 'recovered' | null;
  quantityPurchased: number; // The amount purchased corresponding to the costAmount
  /* Shipping cost per kg in the tea's own cost currency. NULL means nobody
     entered one and the tea follows the shop rate; a number means Adrian
     entered it and it is obeyed, zero included. The two must stay tellable
     apart here, because the gold dot in the inventory list is drawn from
     exactly this being null or not. */
  shippingRatePerKg?: number | null;
  /* The logistics service the tea travels by (migration 0148). NULL keeps the
     shop rate. The rate lives on the service, never here: src/lib/freightSource.ts. */
  freightServiceId?: string | null;
  /** What the server priced this tea's freight at when it has no rate of its own, USD a kilo. */
  freightFallbackPerKgUsd?: number | null;
  /** Where that figure came from: the shop rate, the service's quote, or its last shipment. */
  freightSource?: FreightSourceKind;
  /** Why a chosen service did not price it. */
  freightFellBack?: 'fixed' | 'gone' | null;
  /** The date of the shipment the figure came from. */
  freightDated?: string | null;
  fixedRetailPriceUSD?: number | null; // Explicit override price
  isPersonal: boolean; // Personal collection flag
  canReorder: boolean; // Restockable flag
  isPublic: boolean; // Publicly visible flag (operator's "list this at all")
  shownInShop: boolean; // Stock spine step 2, location owner's curation gate; storefront requires isPublic && shownInShop
  ownerUserId?: string | null; // Stock spine step 1, whose stock this is; null = owned by the location
  personalOfferSourceId?: string;
  isFeatured?: boolean; // Suggested/Featured flag
  isCurated?: boolean; // Curated selection flag
  isSample?: boolean; // Sample/trial tea not yet committed to inventory
  inventoryPurpose?: InventoryPurpose | null; // Canonical purpose; legacy flags remain during migration
  stockKnownAt?: string | null; // Set when the on-hand quantity is known, including a known zero
  inventoryLocation?: string | null; // Physical shelf/bin; blank holdings surface in Missing location
  inTransit?: boolean; // Stock ordered but not yet physically arrived
  inTransitGrams?: number; // Quantity currently in transit (grams)
  inTransitEta?: string; // Expected arrival date (ISO date string)
  lore?: string; // AI or handcrafted history/story
  isCustomWisdom?: boolean; // True if manually edited
  showWisdom?: boolean; // Toggle to display on public card
  processingNotes?: string; // e.g. "Heavy charcoal roast over pine wood."
  /** The narrowest kind under the type: aroma type, line or cultivar ("Zhi Lan Xiang, Jilong Kan line"). */
  cultivar?: string;
  terroir?: string; // e.g. "High-altitude granite soils above 1200m, with dramatic day-night temperature swings."
  mood?: string; // e.g. "Grounding & Meditative"
  experience?: string; // e.g. "A deeply centering tea..."
  additionalImages?: string[]; // Extra photos (different angles, detail shots)
  bagPhotoUrl?: string; // Original bag shot from capture, kept apart from product imagery so it's never displaced; replaceable deliberately
  // Teaware-specific fields (null/undefined for tea)
  material?: string; // e.g. "Yixing clay", "porcelain", "silver"
  capacityMl?: number; // Vessel capacity in ml
  teawareCategory?: 'pot' | 'cup' | 'tray' | 'storage' | 'accessory' | 'decorative';
  quantityUnits?: number; // Unit count (used instead of stockGrams for teaware)
  teawareDetails?: TeawareDetails;
  moodTags?: string[];       // structured feeling/state term ids from taxonomy
  flavorTags?: string[];     // structured flavor term ids from taxonomy
  tasting?: TastingData;
  tastingSource?: 'common' | 'owner' | 'community' | 'source';
  sourceCompassEntryId?: string; // Persistent link to the Tea Compass entry that sourced this product
  teaKey?: string; // Normalised tea identity key, shared across accounts for cross-store review aggregation
  wholesalePrice?: number;
  catalogVisible?: boolean;
  sessionReserveGrams?: number; // Stock below this threshold shows a soft low-availability warning on the public shop
}

/**
 * Who a customer pays for one invoice, resolved server-side.
 *
 * Adrian runs a network of tea masters, so the transfer details a customer
 * lands on belong to whoever sold the tea, not to the platform. The worker
 * walks the recipient chain and builds the link once, so every surface renders
 * the same URL. `pay_url` is null whenever `has_methods` is false: a recipient
 * with no published transfer details carries no link, and no surface may
 * render a dead one.
 */
export interface InvoicePayment {
  recipient_slug: string | null;
  recipient_name: string | null;
  pay_url: string | null;
  /** The same link, short (teajia.com/i/TJB-00007-c6c1e92016bf): what is handed to a person. */
  short_url?: string | null;
  has_methods: boolean;
  /** Line items plus shipping, in USD. */
  total_usd: number;
  /** Sum of CONFIRMED payments only. A customer's report is never counted here. */
  paid_usd: number;
  /** Total minus paid, never below zero. What the pay link now asks for. */
  outstanding_usd: number;
  /** How many customer reports are still waiting for Adrian to confirm them. */
  claims_pending: number;
  /** Distinct teas on the invoice, teaware excluded. Older responses may lack it. */
  tea_line_count?: number;
  /** The current checkout stock reservation, when applicable. */
  payment_deadline?: string;
  hold_expired?: boolean;
}

/**
 * One row of `invoice_payments`, the record of a single payment against an order.
 *
 * Two kinds of row land here and the difference is the point of the feature.
 * `claimed_by: 'customer'` with `status: 'claimed'` is a REPORT: the customer
 * pressed "I've sent payment" and nothing about what the order is owed has
 * changed. `claimed_by: 'operator'` with `status: 'confirmed'` is money Adrian
 * saw arrive. Only confirmed rows count toward `paid_usd`, and no surface may
 * render a claim as though it were settled.
 */
export type InvoicePaymentStatus = 'claimed' | 'confirmed' | 'rejected';
export type InvoicePaymentSource = 'customer' | 'operator';

export interface InvoicePaymentRecord {
  id: string;
  invoice_id: string;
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

/** Body of POST /api/invoices/:id/payments, an operator recording money by hand. */
export interface RecordPaymentInput {
  amount_usd: number;
  request_id?: string;
  method_label?: string;
  reference?: string;
  note?: string;
}

export interface Invoice {
  id: string;
  invoice_number: string;
  customer_name: string;
  customer_whatsapp?: string;
  customer_id?: string;
  display_currency: string;
  shipping_cost_usd?: number;
  shipping_destination?: string | null;
  delivery_address?: string | null;
  tracking_number?: string | null;
  source_inquiry_id?: string | null;
  website_order_reference?: string | null;
  /** The email they left with a website order, when they chose email. */
  buyer_email?: string | null;
  /** Only a local checkout with a locked rupiah price carries this. */
  bali?: BaliOrder;
  fulfillment_method?: 'bali_pickup' | 'us_shipping' | null;
  /** The shop must save shipping separately before accepting this website draft. */
  quote_before_payment?: boolean;
  shipping_quote_status?: 'requested' | 'confirmed' | null;
  shipping_quote_revision?: number;
  notification_status?: string | null;
  notification_purpose?: string | null;
  fulfilled_at?: string | null;
  cancelled_at?: string | null;
  refund_required?: boolean | number;
  refunded_usd?: number;
  refund_due_usd?: number;
  stock_exception?: string | null;
  status: 'Draft' | 'Pending' | 'Filled' | 'Void';
  payment_status: 'unpaid' | 'partial' | 'paid';
  payment_date?: string;
  payment_method?: string;
  inventory_deducted: boolean;
  notes?: string;
  source_event_id?: string;
  source_event_title?: string;
  source_collection_id?: string | null;
  source_publication_id?: string | null;
  deleted_at?: string;
  created_at: string;
  /** Null when no recipient could be resolved for this invoice at all. */
  payment?: InvoicePayment | null;
}

export interface InvoiceItem {
  productId?: string;
  customName?: string;
  quantity: number; // Grams or Units
  quantity_unit?: 'g' | 'unit';
  priceAtSale: number;
}

export interface InvoiceDisplayItem extends InvoiceItem {
  id?: string;
  unit?: 'g' | 'pcs';
  product?: Product;
}

export interface ExchangeRate {
  currency: Currency;
  rateToUSD: number; // 1 USD = X Currency
  /**
   * When this rate was last refreshed, ISO. Null means it was never refreshed:
   * a seeded figure standing in for a live one.
   *
   * Carried because a stale rate looks exactly like a current one, and every
   * price in the shop is computed through it. The shop's freight rate is
   * quoted in yuan and converted on every request, so a yuan rate nobody has
   * updated quietly moves what the shelf charges away from what the freight
   * actually costs.
   */
  lastUpdated?: string | null;
}

export interface CartItem extends InvoiceDisplayItem {
  product: Product;
}

export interface InvoiceWithItems extends Invoice {
  customer_phone?: string;
  items?: Array<{
    product_name?: string;
    quantity: number;
    product?: { givenName?: string; type?: string };
  }>;
}

export type CustomerTag = 'wholesale' | 'retail' | 'friend' | 'vendor' | 'vip' | 'inactive';
export type ContactType = 'customer' | 'supplier';
export type ContactRelationshipKind =
  | 'buyer'
  | 'vendor'
  | 'event_guest'
  | 'collection_recipient'
  | 'contributor'
  | 'personal_connection';

export type ContactChannel = 'phone' | 'email' | 'whatsapp' | 'wechat' | 'line' | 'instagram' | 'telegram' | 'signal' | 'fax' | 'facebook' | 'website' | 'other';

export interface ContactEntry {
  id?: string;
  label?: string;
  person_id?: string;
  channel: ContactChannel;
  handle: string;
}

export interface Customer {
  id: string;
  type: ContactType;
  name: string;
  company?: string;
  contacts: ContactEntry[];
  // Legacy flat fields: kept for backwards compat, contacts is the source of truth
  email?: string;
  phone?: string;
  whatsapp?: string;
  address?: string;
  city?: string;
  country?: string;
  preferredCurrency: Currency;
  tags: CustomerTag[];
  /** Freeform contact tags (admin-only, lowercase). Joined from customer_tags. */
  contact_tags?: string[];
  relationshipKinds?: ContactRelationshipKind[];
  notes?: string;
  source?: string;
  // Vendor storefront + location (added migration 097). Returned by the customer
  // list/get as snake_case; used for the Sources thumbnail and map link.
  business_card_photo?: string;
  storefront_photo?: string;
  /** A photo of the vendor's face (migration 0082), shown first wherever a
   *  vendor is picked, so a vendor remembered by face can be found by face. */
  /** The code shown by the vendor's name: typed on the vendor page, else V1. */
  vendorCode?: string;
  /** The vendor's automatic V code (migration 0155); finds the vendor too. */
  vendorShortCode?: string;
  /** The vendor's name in Chinese (migration 0035), as on their card or shop sign. */
  chinese_name?: string;
  face_photo?: string;
  /** The whole photo the face was cut from, for reframing (migration 0153). */
  face_photo_original?: string;
  latitude?: number;
  longitude?: number;
  createdAt: string;
  updatedAt: string;
  userId?: string;
  userLinkedAt?: string;
  // Computed from joined invoice data
  orderCount?: number;
  totalSpentUSD?: number;
  lastOrderDate?: string;
  // Computed from event_attendees join
  eventCount?: number;
}

export type {
  ParagraphVariant,
  ImageVariant,
  QuoteVariant,
  CoverVariant,
  ChapterVariant,
  PoemVariant,
  BackMatterVariant,
  ArticleBlock,
  DbArticle,
} from '../types';

/** One invoice or collection link sent, in a list: worker/src/sendRecords.ts. */
export interface SendSummary {
  kind: 'invoice' | 'collection';
  id: string;
  title: string;
  to: string | null;
  sent_at: string | null;
  live: boolean;
  teas: number;
  total_usd: number | null;
  payment_status: string | null;
  /** When the buyer said the parcel arrived. */
  received_at?: string | null;
  opened_times: number;
  first_opened_at: string | null;
  last_opened_at: string | null;
  teas_opened: number;
  counted_before: number;
  orders: number;
  /** A collection link's own address; an invoice's is minted when copied. */
  link: string | null;
  collection_id: string | null;
  /** The invoice's status (Draft, Pending, Filled, Void); null for a link. */
  status: string | null;
  payment_reported: boolean;
}

/** One send in full: who, when, what, and what the person did with it. */
export interface SendRecord {
  kind: 'invoice' | 'collection';
  id: string;
  title: string;
  to: string | null;
  sent_at: string | null;
  link: string | null;
  live: boolean;
  teas: Array<{
    product_id: string | null;
    name: string;
    amount: string | null;
    price_usd: number | null;
    times_opened: number;
    saved_by: string[];
    tasted_by: Array<{ name: string; at: string | null }>;
    ordered: boolean;
    /** What the buyer wrote about it on their invoice's link, for the shop alone. */
    said?: string | null;
  }>;
  opens: {
    times: number;
    visitors: number;
    first_at: string | null;
    last_at: string | null;
    signed_in: string[];
    by_you: number;
    counted_before: { times: number; last_at: string | null } | null;
  };
  kept_by: Array<{ name: string; at: string | null }>;
  money: {
    subtotal_usd: number;
    discount_percent: number | null;
    discount_usd: number;
    shipping_usd: number;
    total_usd: number;
    paid_usd: number;
    claimed_usd: number;
    payment_status: string | null;
    payments: Array<{ amount_usd: number; status: string; by: string; method: string | null; claimed_at: string | null; confirmed_at: string | null }>;
  } | null;
  orders: Array<{ id: string; invoice_number: string | null; created_at: string | null; status: string | null; payment_status: string | null; total_usd: number }>;
  status: string | null;
  /** When the buyer said the parcel reached them. */
  received_at?: string | null;
}
