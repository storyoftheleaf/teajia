import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { CartItem as AdminCartItem, Currency, Product } from '../admin/types';
import { Account, AccountMembership, CartItem as PublicCartItem, CustomerTasting, InventoryItem, PlatformRole, SellerCartLine } from '../types';
import { cartPricingOf, catalogueCanPrice } from './cartPricing';
import type { TeaDiscoveryProfile } from '../components/TeaDiscovery/types';
import { canAddToStoreCart } from './publicCartDomain';
import { firstVisitCurrency } from './firstVisitCurrency';
import { maximumCartPackGrams, minimumOrderGrams, quoteGrams, warePieceUsd } from './teaPricing';
import { capTastingJournal } from './tastingJournalCap';
import { matchesEventTastingEntry } from './tastingAccessors';
import { listenForOtherTabJournal } from './tastingJournalTabs';
import { setPendingFavorite } from './favoriteEdits';

/**
 * What one cart line costs.
 *
 * Every path here used to write `pricePerGram * grams`, which is not the price:
 * the curve folds a handling fee into everything except an unbroken piece, so
 * the shop quoted $42 for 200g and the cart stored $40, and a second add or a
 * quantity change silently rewrote a correct total into a wrong one. Teaware is
 * priced per piece and has no curve: each piece at its whole-dollar price.
 */
/**
 * What one pack of this tea costs, at that pack's weight.
 *
 * The curve is applied per PACK, not to the line's total weight, and that is
 * the whole point of packing: the discount is for a bigger pack, so two 25 g
 * packs cost two 25 g prices. Running the combined 50 g through the curve is
 * what quietly turned a two-pack order into a one-pack price.
 */
function packTotal(item: PublicCartItem, packGrams: number): number {
  if (item.category !== 'tea') return warePieceUsd(item.pricePerGram) * packGrams;
  // A tea from a collection link that quoted its own rate is priced on the
  // same ladder as the shop, as the order prices it (worker/src/collectionCart.ts).
  return Math.ceil(quoteGrams(item.pricePerGram, packGrams, { wholePieceGrams: item.wholePieceGrams }).totalUsd);
}

function lineTotal(item: PublicCartItem, packGrams: number, packs: number): number {
  return packTotal(item, packGrams) * packs;
}

/** The pack size of a line, defaulting a pre-packing line to its whole weight. */
const packSizeOf = (item: PublicCartItem) => item.packGrams ?? item.quantityGrams;
/** How many packs, defaulting a pre-packing line to one. */
const packCountOf = (item: PublicCartItem) => item.packs ?? 1;

/**
 * What makes an order line itself.
 *
 * The tea alone no longer does: 25 g and 100 g of one tea are two different
 * things to send, so they are two rows. A line saved before packing carries no
 * key and is still found by its tea's id, which is what it was.
 */
export const cartLineKey = (id: string, packGrams: number) => `${id}|${packGrams}`;
export const lineKeyOf = (item: PublicCartItem) => item.lineKey ?? cartLineKey(item.id, packSizeOf(item));

/** The amount the editor shows must be the same amount the cart commits. */
export function normalizeCartPackGrams(item: Pick<PublicCartItem, 'category' | 'unitGrams'>, packGrams: number): number {
  const minimum = item.category === 'tea' ? minimumOrderGrams(item.unitGrams) : 1;
  const requested = Number.isFinite(packGrams) ? Math.round(packGrams) : minimum;
  const unit = item.category === 'tea' ? item.unitGrams : undefined;
  const maximum = maximumCartPackGrams(unit);
  return unit && unit > 0 ? Math.min(maximum, Math.max(1, Math.ceil(requested / unit)) * unit) : Math.min(maximum, Math.max(minimum, requested));
}

/** A line rebuilt around a pack size and a count, with every derived figure redone. */
function withPacking(item: PublicCartItem, packGrams: number, packs: number): PublicCartItem {
  const exactPack = item.exactPackPriceUsd != null && item.unitGrams;
  const count = exactPack ? 1 : Math.min(99, Math.max(1, Math.round(packs)));
  const size = exactPack || normalizeCartPackGrams(item, packGrams);
  return {
    ...item,
    packGrams: size,
    packs: count,
    lineKey: cartLineKey(item.id, size),
    quantityGrams: size * count,
    totalPrice: item.exactPackPriceUsd ?? lineTotal(item, size, count),
  };
}

export interface AuthUser {
  email: string;
  username: string | null;
  name: string;
  role: string;
  phone?: string | null;
  canCreateCollections?: boolean;
}

/** A half-filled product captured by the AddProductModal auto-save. */
export type DraftProduct = Partial<Product>;

/**
 * The two rooms of the desktop sidebar. 'browse' is the storefront (the same
 * four sections the mobile tab bar carries); 'manage' is the workshop. Only
 * one is visible at a time, which is what keeps the column from stacking two
 * navigation systems on top of each other.
 */
export type SidebarRoom = 'browse' | 'manage';

interface InventoryViewConfig {
  id: string;
  name: string;
  icon?: string | null;
  columns: string[];
  sortConfig: { key: string; direction: 'asc' | 'desc' }[];
  filterType: string;
  groupBy: string | null;
}

interface AppState {
  // Admin Cart / Transaction Builder (for invoice builder + purchase orders)
  cart: AdminCartItem[];
  isCartOpen: boolean;
  cartDirection: 'sale' | 'purchase';
  cartVendorName: string;
  cartSourceEventId: string | null;
  addToCart: (product: Product, quantity: number) => void;
  removeFromCart: (productId: string) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  clearCart: () => void;
  setCart: (cart: AdminCartItem[]) => void;
  setIsCartOpen: (isOpen: boolean) => void;
  setCartDirection: (direction: 'sale' | 'purchase') => void;
  setCartVendorName: (name: string) => void;
  setCartSourceEventId: (eventId: string | null) => void;
  openPurchaseOrder: (vendorName?: string) => void;

  // Public Cart (for customer checkout)
  publicCart: PublicCartItem[];
  /** Sizes chosen from people who sell here themselves. One order per seller, each at their own checkout. */
  sellerCart: SellerCartLine[];
  /** Where this person has things sent, chosen once. */
  shipCountry: string | null;
  /** Which order the cart opens on: a seller's slug, or null for the shop's own. Not kept. */
  cartSeller: string | null;
  /** Sellers whose checkout they went on to with this order, so the cart can ask how it went. */
  sentToSeller: string[];
  addSellerLine: (line: SellerCartLine) => void;
  /** Zero takes it out. */
  setSellerLineQuantity: (packId: string, quantity: number) => void;
  clearSellerOrder: (sellerSlug: string) => void;
  setShipCountry: (country: string) => void;
  setCartSeller: (sellerSlug: string | null) => void;
  markSentToSeller: (sellerSlug: string) => void;
  isPublicCartOpen: boolean;
  addToPublicCart: (item: PublicCartItem) => void;
  /** How many packs on one line. Keyed by line, not by tea: see cartLineKey. */
  updatePublicCartPacks: (key: string, packs: number) => void;
  removeFromPublicCart: (key: string) => void;
  /** Sets the PACK size on a line, leaving the number of packs alone. */
  updatePublicCartQuantity: (key: string, grams: number) => void;
  clearPublicCart: () => void;
  /**
   * Prices every line again from the shop's catalogue as it stands now, and
   * answers with the ids of the teas whose line total moved. The basket lives
   * in the browser, so without this a line keeps the price of the day it was
   * added while the order is charged at today's.
   */
  repricePublicCart: (catalogue: InventoryItem[]) => string[];
  setIsPublicCartOpen: (isOpen: boolean) => void;

  // Global Settings
  currency: Currency;
  setCurrency: (currency: Currency) => void;
  hasCurrencyPreference: boolean;
  initializeShopCurrency: (storeSlug: string) => void;

  // Admin State
  isDevAdmin: boolean;
  toggleDevAdmin: () => void;
  setDevAdmin: (isAdmin: boolean) => void;

  // AI Settings
  aiPromptTemplate: string;
  setAiPromptTemplate: (prompt: string) => void;

  // Favorite Teas (shareable collection)
  favoriteTeas: string[];
  toggleFavoriteTea: (id: string) => void;
  setFavoriteTea: (id: string, saved: boolean) => void;

  // Sidebar
  sidebarCollapsed: boolean;
  toggleSidebarCollapsed: () => void;
  // Which room the desktop sidebar is showing: the storefront a visitor
  // browses, or the workshop the business is run from. Only one hierarchy is
  // visible at a time; the switch lives under the account row.
  sidebarRoom: SidebarRoom;
  setSidebarRoom: (room: SidebarRoom) => void;

  // Shop display preferences
  shopPriceWeight: 25 | 50 | 100;
  setShopPriceWeight: (grams: 25 | 50 | 100) => void;
  shopSort: 'featured' | 'price_asc' | 'price_desc' | 'recent' | 'tasted';
  setShopSort: (sort: 'featured' | 'price_asc' | 'price_desc' | 'recent' | 'tasted') => void;
  shopSavedOnly: boolean;
  /** The shop's tea list as rows or as squares (Adrian, 2026-12-19). */
  shopTeaView: 'list' | 'squares';
  setShopTeaView: (view: 'list' | 'squares') => void;
  setShopSavedOnly: (v: boolean) => void;

  // Recently Viewed
  recentlyViewed: string[];
  addRecentlyViewed: (id: string) => void;

  // Tea Discovery profile (onboarding quiz, client-side in v1; see docs/TEA_DISCOVERY.md)
  teaDiscoveryProfile: TeaDiscoveryProfile | null;
  setTeaDiscoveryProfile: (profile: TeaDiscoveryProfile) => void;
  clearTeaDiscoveryProfile: () => void;

  // Product Comparison
  compareItems: string[];
  toggleCompare: (id: string) => void;
  clearCompare: () => void;
  removeCompareItem: (id: string) => void;

  // Tasting Journal (customer)
  tastingJournal: CustomerTasting[];
  /** Insert a new entry. Use upsertTastingByProductId for the normal save path. */
  addTasting: (tasting: CustomerTasting) => void;
  removeTasting: (id: string) => void;
  updateTasting: (id: string, updates: Partial<CustomerTasting>) => void;
  /**
   * Save a tasting for a product. If an entry exists for (productId), edit it
   * in place when the record id matches. Curate openings, new sessions, and
   * explicitly fresh tastings can append multiple records. Returns the entry id.
   */
  upsertTastingByProductId: (
    productId: string,
    productName: string,
    productType: string,
    productImage: string | undefined,
    record: import('../types').TastingRecord,
    noteUpdates?: Partial<CustomerTasting['note']>,
    accountId?: string,
  ) => string;

  // Inventory view management
  inventoryColumns: string[];
  savedViews: InventoryViewConfig[];
  activeViewId: string | null;
  inventoryGroupBy: string | null;
  /** Your usual take-out amounts in grams, shown as chips under Took out in Change stock. */
  pourPresets: number[];
  inventorySortConfig: { key: string; direction: 'asc' | 'desc' }[];
  inventoryPriceMode: 'cost' | 'retail';
  /** Mobile swipe-table per-column pixel widths, keyed by column key. Persisted
   *  so a drag-resize survives reload. Absent keys fall back to MOBILE_COL_PX. */
  inventoryMobileColWidths: Record<string, number>;
  setInventoryColumns: (columns: string[]) => void;
  setInventoryMobileColWidth: (key: string, px: number) => void;
  toggleInventoryColumn: (column: string) => void;
  saveView: (view: InventoryViewConfig) => void;
  deleteView: (viewId: string) => void;
  setActiveView: (viewId: string | null) => void;
  setInventoryGroupBy: (groupBy: string | null) => void;
  setPourPresets: (grams: number[]) => void;
  setInventorySortConfig: (sortConfig: { key: string; direction: 'asc' | 'desc' }[]) => void;
  setInventoryPriceMode: (mode: 'cost' | 'retail') => void;

  // Draft Product (auto-save for AddProductModal), scoped per account so
  // operators can context-switch between stores without losing a half-drafted
  // product. Keyed by `activeAccountId`.
  draftProductByAccountId: Record<string, DraftProduct>;
  /** Sets the draft for the currently active account. No-op if no active account. */
  setDraftProduct: (draft: DraftProduct | null) => void;
  /** Clears the draft for the currently active account. */
  clearDraftProduct: () => void;

  // Public shop, selected store location (null = default Bali)
  shopStoreSlug: string | null;
  setShopStoreSlug: (slug: string | null) => void;

  // Multi-Account (Multi-Store) state
  memberships: AccountMembership[];
  activeUserId: string | null;
  activeAccountId: string | null;
  activeAccount: Account | null;
  platformRole: PlatformRole;
  setMemberships: (m: AccountMembership[]) => void;
  setActiveUserId: (id: string | null) => void;
  setActiveAccountId: (id: string | null) => void;
  setActiveAccount: (a: Account | null) => void;
  setPlatformRole: (role: PlatformRole) => void;
  clearAccountState: () => void;

  // Auth, shared across all components. NOT persisted (JWT is source of truth).
  authUser: AuthUser | null;
  isSessionReady: boolean;
  setAuthUser: (u: AuthUser | null) => void;
  setIsSessionReady: (ready: boolean) => void;

  // Notification state (for bottom nav dot + cart badge)
  upcomingEventsCount: number;
  setUpcomingEventsCount: (count: number) => void;
  cartLastAddedAt: number | null;

  // True while a full-screen product detail overlay (AlcoveModal /
  // TeawareAlcoveModal) is open. The bar stays visible (it does not hide
  // when an alcove opens), but other surfaces may want to know. Set by the
  // modals on open/close.
  productOverlayOpen: boolean;
  setProductOverlayOpen: (open: boolean) => void;
}

// ── Members & Access selectors ────────────────────────────────────────────────
// Use these in components to keep bundle checks consistent. Platform tier
// (platform_owner / platform_admin) always returns true regardless of bundle,
// they have all six bundles on every account by definition.
export function selectHasBundle(state: Pick<AppState, 'memberships' | 'activeAccountId' | 'platformRole'>, bundle: import('../types').Bundle): boolean {
  if (state.platformRole === 'platform_owner' || state.platformRole === 'platform_admin') return true;
  const active = state.memberships.find(m => m.account_id === state.activeAccountId);
  if (!active) return false;
  return Array.isArray(active.bundles) && active.bundles.includes(bundle);
}

// True if the caller is the active account's owner-tier (or platform tier acting in it).
// Used for actions reserved beyond Members bundle: transfer ownership, set per-partner
// margin overrides, etc.
export function selectIsOwnerTier(state: Pick<AppState, 'memberships' | 'activeAccountId' | 'platformRole'>): boolean {
  if (state.platformRole === 'platform_owner' || state.platformRole === 'platform_admin') return true;
  const active = state.memberships.find(m => m.account_id === state.activeAccountId);
  return active?.role === 'owner';
}

// Returns the active account's in-progress product draft, or null if none exists
// (or no account is active). Drafts are scoped per account so operators don't
// lose work when switching stores.
export function selectActiveDraftProduct(
  state: Pick<AppState, 'draftProductByAccountId' | 'activeAccountId'>,
): DraftProduct | null {
  if (!state.activeAccountId) return null;
  return state.draftProductByAccountId[state.activeAccountId] ?? null;
}

const DEFAULT_INVENTORY_COLUMNS = ['productName', 'type', 'year', 'originRegion', 'stockGrams', 'costAmount', 'shippingRatePerKg', 'pricePerGramUSD', 'vendor', 'form'];
const DEFAULT_INVENTORY_SORT_CONFIG = [{ key: 'type', direction: 'asc' as const }];

const scopedStateReset = () => ({
  cart: [],
  isCartOpen: false,
  cartDirection: 'sale' as const,
  cartVendorName: '',
  cartSourceEventId: null,
  publicCart: [],
  sellerCart: [],
  sentToSeller: [],
  cartSeller: null,
  isPublicCartOpen: false,
  favoriteTeas: [],
  tastingJournal: [],
  recentlyViewed: [],
  compareItems: [],
  inventoryColumns: [...DEFAULT_INVENTORY_COLUMNS],
  savedViews: [],
  activeViewId: null,
  inventoryGroupBy: 'vendor',
  inventorySortConfig: [...DEFAULT_INVENTORY_SORT_CONFIG],
  inventoryPriceMode: 'retail' as const,
  // NOTE: draftProductByAccountId is intentionally NOT reset here. Drafts are
  // scoped per account and must survive account switches.
  upcomingEventsCount: 0,
  cartLastAddedAt: null,
});

/** Everything in the cart, the shop's own and every seller's. */
export const itemsInCart = (state: Pick<AppState, 'publicCart' | 'sellerCart'>) => state.publicCart.length + state.sellerCart.length;

/** The localStorage key the store persists under. */
const APP_STORAGE_KEY = 'teajia-storage';

const createdAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      // Admin Cart / Transaction Builder
      cart: [],
      isCartOpen: false,
      cartDirection: 'sale' as 'sale' | 'purchase',
      cartVendorName: '',
      cartSourceEventId: null as string | null,

      addToCart: (product, quantity) =>
        set((state) => {
          const price = product.fixedRetailPriceUSD ?? product.pricePerGramUSD;
          if (price === null || !Number.isFinite(price)) return state;
          const existingItem = state.cart.find((item) => item.productId === product.id);
          if (existingItem) {
            return {
              cart: state.cart.map((item) =>
                item.productId === product.id
                  ? { ...item, quantity: item.quantity + quantity }
                  : item
              ),
            };
          }
          return {
            cart: [
              ...state.cart,
              {
                productId: product.id,
                quantity,
                priceAtSale: price,
                product: { ...product },
              },
            ],
          };
        }),

      removeFromCart: (productId) =>
        set((state) => ({
          cart: state.cart.filter((item) => item.productId !== productId),
        })),

      updateQuantity: (productId, quantity) =>
        set((state) => ({
          cart: state.cart.map((item) =>
            item.productId === productId ? { ...item, quantity } : item
          ),
        })),

      clearCart: () => set({ cart: [] }),
      setCart: (cart) => set({ cart }),
      setIsCartOpen: (isOpen) => set({ isCartOpen: isOpen }),
      setCartDirection: (direction) => set({ cartDirection: direction }),
      setCartVendorName: (name) => set({ cartVendorName: name }),
      setCartSourceEventId: (eventId) => set({ cartSourceEventId: eventId }),
      openPurchaseOrder: (vendorName) => set({
        cartDirection: 'purchase',
        cartVendorName: vendorName || '',
        isCartOpen: true,
      }),

      // Public Cart
      publicCart: [],
      isPublicCartOpen: false,

      addToPublicCart: (item) =>
        set((state) => {
          if (!canAddToStoreCart(state.publicCart, item).allowed) {
            return state;
          }
          /* Adding the same tea at the same pack size is asking for another
             pack of it, not for a heavier one. At a different size it is a
             different thing to send, so it opens its own row. */
          const packed = withPacking(item, packSizeOf(item), packCountOf(item));
          const size = packSizeOf(packed);
          const key = lineKeyOf(packed);
          const existing = state.publicCart.find((c) => lineKeyOf(c) === key);
          if (existing) {
            return {
              publicCart: state.publicCart.map((c) =>
                lineKeyOf(c) === key
                  ? withPacking({ ...c, pricePerGram: item.pricePerGram, exactPackPriceUsd: item.exactPackPriceUsd, unitGrams: item.unitGrams ?? c.unitGrams }, size, packCountOf(c) + packCountOf(item))
                  : c
              ),
              cartSeller: null,
              cartLastAddedAt: Date.now(),
            };
          }
          return {
            cartSeller: null,
            publicCart: [...state.publicCart, withPacking(item, size, packCountOf(item))],
            cartLastAddedAt: Date.now(),
          };
        }),

      removeFromPublicCart: (key) =>
        set((state) => ({
          publicCart: state.publicCart.filter((item) => lineKeyOf(item) !== key),
        })),

      /* Changing the weight changes the PACK, and says nothing about how many
         packs. Someone moving 2 x 25 g up to 50 g is asking for two 50 g
         packs; if they wanted one they can say so on the count beside it. */
      updatePublicCartQuantity: (key, grams) =>
        set((state) => {
          const target = state.publicCart.find((item) => lineKeyOf(item) === key);
          if (!target) return state;
          const repacked = withPacking(target, grams, packCountOf(target));
          /* Resizing onto a size this tea is already on the order at is one
             row, not two rows the reader has to reconcile by hand. */
          const collision = state.publicCart.find(
            (item) => lineKeyOf(item) !== key && lineKeyOf(item) === repacked.lineKey,
          );
          if (collision) {
            return {
              publicCart: state.publicCart
                .filter((item) => lineKeyOf(item) !== key)
                .map((item) =>
                  lineKeyOf(item) === repacked.lineKey
                    ? withPacking(item, packSizeOf(repacked), packCountOf(item) + packCountOf(repacked))
                    : item,
                ),
            };
          }
          return {
            publicCart: state.publicCart.map((item) => (lineKeyOf(item) === key ? repacked : item)),
          };
        }),

      updatePublicCartPacks: (key, packs) =>
        set((state) => ({
          publicCart: state.publicCart.map((item) =>
            lineKeyOf(item) === key ? withPacking(item, packSizeOf(item), packs) : item
          ),
        })),

      clearPublicCart: () => set({ publicCart: [] }),

      sellerCart: [],
      shipCountry: null,
      cartSeller: null,
      sentToSeller: [],
      addSellerLine: (line) => set((state) => {
        const had = state.sellerCart.find((other) => other.packId === line.packId);
        return {
          cartSeller: line.seller.slug,
          // Something new is a new order, whatever they did with the last one.
          sentToSeller: state.sentToSeller.filter((slug) => slug !== line.seller.slug),
          sellerCart: had
            ? state.sellerCart.map((other) => other === had ? { ...line, quantity: Math.min(99, had.quantity + line.quantity) } : other)
            : [...state.sellerCart, line],
        };
      }),
      setSellerLineQuantity: (packId, quantity) => set((state) => ({
        sellerCart: quantity < 1
          ? state.sellerCart.filter((line) => line.packId !== packId)
          : state.sellerCart.map((line) => line.packId === packId ? { ...line, quantity: Math.min(99, quantity) } : line),
      })),
      clearSellerOrder: (slug) => set((state) => ({
        sellerCart: state.sellerCart.filter((line) => line.seller.slug !== slug),
        sentToSeller: state.sentToSeller.filter((other) => other !== slug),
      })),
      setShipCountry: (shipCountry) => set({ shipCountry }),
      setCartSeller: (cartSeller) => set({ cartSeller }),
      markSentToSeller: (slug) => set((state) => ({ sentToSeller: [...state.sentToSeller.filter((other) => other !== slug), slug] })),
      repricePublicCart: (catalogue) => {
        const moved = new Set<string>();
        set((state) => {
          const byId = new Map(catalogue.map((entry) => [entry.id, entry]));
          const repriced = state.publicCart.map((line) => {
            const entry = byId.get(line.id);
            // A tea from a link that quoted its own price keeps that price; a
            // tea the catalogue no longer lists or prices is the order's to refuse.
            if (!entry || (line.collectionSlug && line.linkQuoted) || !catalogueCanPrice(entry)) return line;
            const next = withPacking({ ...line, ...cartPricingOf(entry) }, packSizeOf(line), packCountOf(line));
            if (Math.abs(next.totalPrice - line.totalPrice) < 0.005 && next.quantityGrams === line.quantityGrams) return line;
            moved.add(line.id);
            return next;
          });
          return moved.size ? { publicCart: repriced } : state;
        });
        return [...moved];
      },
      setIsPublicCartOpen: (isOpen) => set({ isPublicCartOpen: isOpen }),

      // Global Settings
      currency: 'USD',
      hasCurrencyPreference: false,
      setCurrency: (currency) => set({ currency, hasCurrencyPreference: true }),
      // Until a person picks a currency, the shop quotes by where they are,
      // the same on every page: rupiah in Indonesia, dollars anywhere else.
      // It used to turn on the first page opened (home kept dollars for good,
      // a tea link gave rupiah), so one tea had two prices (2026-12-15).
      initializeShopCurrency: (storeSlug) => set((state) => state.hasCurrencyPreference ? state : {
        currency: storeSlug === 'teajia-bali' ? firstVisitCurrency() : state.currency,
      }),

      // Admin State
      isDevAdmin: false,
      toggleDevAdmin: () => set((state) => ({ isDevAdmin: !state.isDevAdmin })),
      setDevAdmin: (isAdmin) => set({ isDevAdmin: isAdmin }),

      // AI Settings
      aiPromptTemplate: 'You are a poetic but grounded tea master. Write 2-3 short paragraphs of historical or geographical lore about the tea named "{{productName}}" of type "{{type}}". Each paragraph should be 1-2 sentences, separated by double newlines. Cover origin story, terroir significance, and cultural context. Provide exactly 3-4 distinct sensory tasting notes. Also, provide the traditional Chinese name for this tea (if applicable) and its specific origin region (e.g., "Anxi, Fujian, China" or "Alishan, Taiwan"). Additionally, provide processing notes (e.g. "Heavy charcoal roast over pine wood."), a mood (e.g. "Grounding & Meditative"), an experience description (e.g. "A deeply centering tea..."), and a liquor color (e.g. "Deep Amber"). Do not be overly pretentious; focus on terroir, history, and clear flavors. Return the response in JSON format.',
      setAiPromptTemplate: (prompt) => set({ aiPromptTemplate: prompt }),

      // Favorite Teas
      favoriteTeas: [],
      toggleFavoriteTea: (id) => get().setFavoriteTea(id, !get().favoriteTeas.includes(id)),
      setFavoriteTea: (id, saved) =>
        set((state) => {
          const { activeUserId, activeAccountId, favoriteTeas } = state;
          if (activeUserId) setPendingFavorite({ userId: activeUserId, accountId: activeAccountId }, id, saved);
          return {
            favoriteTeas: saved ? [...new Set([...favoriteTeas, id])] : favoriteTeas.filter(favorite => favorite !== id),
          };
        }),

      // Sidebar
      sidebarCollapsed: false,
      toggleSidebarCollapsed: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
      sidebarRoom: 'browse',
      setSidebarRoom: (sidebarRoom) => set({ sidebarRoom }),

      // The shop quotes 50 g by default; the toolbar toggle switches to 100 g.
      // Adrian's call (2026-09-09): 50 g is the amount most people actually
      // buy, so it is the figure the shelf should lead with.
      shopPriceWeight: 50,
      setShopPriceWeight: (grams) => set({ shopPriceWeight: grams }),
      shopSort: 'featured',
      setShopSort: (sort) => set({ shopSort: sort }),
      shopSavedOnly: false,
      shopTeaView: 'list',
      setShopTeaView: (view) => set({ shopTeaView: view }),
      setShopSavedOnly: (v) => set({ shopSavedOnly: v }),

      // Recently Viewed
      recentlyViewed: [],
      addRecentlyViewed: (id) =>
        set((state) => ({
          recentlyViewed: [id, ...state.recentlyViewed.filter((rid) => rid !== id)].slice(0, 10),
        })),

      // Tea Discovery profile
      teaDiscoveryProfile: null,
      setTeaDiscoveryProfile: (teaDiscoveryProfile) => set({ teaDiscoveryProfile }),
      clearTeaDiscoveryProfile: () => set({ teaDiscoveryProfile: null }),

      // Product Comparison
      compareItems: [],
      toggleCompare: (id) =>
        set((state) => {
          if (state.compareItems.includes(id)) {
            return { compareItems: state.compareItems.filter((cid) => cid !== id) };
          }
          if (state.compareItems.length >= 4) return state; // max 4
          return { compareItems: [...state.compareItems, id] };
        }),
      clearCompare: () => set({ compareItems: [] }),
      removeCompareItem: (id) =>
        set((state) => ({
          compareItems: state.compareItems.filter((cid) => cid !== id),
        })),

      // Tasting Journal
      tastingJournal: [],
      addTasting: (tasting) =>
        set((state) => ({
          tastingJournal: capTastingJournal([tasting, ...state.tastingJournal]),
        })),
      removeTasting: (id) =>
        set((state) => ({
          tastingJournal: state.tastingJournal.filter((t) => t.id !== id),
        })),
      updateTasting: (id, updates) =>
        set((state) => ({
          tastingJournal: state.tastingJournal.map((t) =>
            t.id === id ? { ...t, ...updates, synced: false } : t
          ),
        })),
      upsertTastingByProductId: (productId, productName, productType, productImage, record, noteUpdates, accountId) => {
        const now = new Date().toISOString();
        let entryId = '';
        set((state) => {
          const matchingEntries = state.tastingJournal.filter(e => record.sourceType === 'event'
            ? matchesEventTastingEntry(e, productId, accountId)
            : e.productId === productId && !e.archived);
          const existing = record.sourceType === 'event'
            ? matchingEntries.find(entry => entry.tastings.some(tasting => tasting.id === record.id)) ?? matchingEntries[0]
            : matchingEntries[0];
          if (existing) {
            entryId = existing.id;
            const prior = existing.tastings;
            let index = prior.findIndex(tasting => tasting.id === record.id);
            if (index < 0 && record.sourceType === 'session' && record.eventId) {
              index = prior.findIndex(tasting => tasting.sourceType === 'session' && tasting.eventId === record.eventId);
            }
            if (index < 0 && !record.reason && record.sourceType !== 'session' && record.sourceType !== 'event' && record.sourceType !== 'compass') {
              // Keep group session history when opening a solo tasting.
              const latestSource = prior.at(-1)?.sourceType;
              if (latestSource !== 'session' && latestSource !== 'event') index = prior.length - 1;
            }
            const updatedTastings = index < 0
              ? [...prior, record]
              : prior.map((tasting, i) => i === index ? { ...tasting, ...record, id: tasting.id, createdAt: tasting.createdAt } : tasting);
            const savingLatest = index < 0 || index === prior.length - 1;
            return {
              tastingJournal: state.tastingJournal.map((t) =>
                t.id === existing.id
                  ? {
                      ...t,
                      productName,
                      productType,
                      productImage: productImage ?? t.productImage,
                      accountId: t.accountId ?? (record.sourceType === 'event' ? accountId : undefined),
                      tastings: updatedTastings,
                      note: savingLatest ? {
                        ...t.note,
                        tasting: record.tasting,
                        ...noteUpdates,
                        updatedAt: now,
                      } : t.note,
                      synced: false,
                    }
                  : t
              ),
            };
          }
          entryId = crypto.randomUUID();
          const newEntry: CustomerTasting = {
            id: entryId,
            productId,
            productName,
            productType,
            productImage,
            note: {
              tasting: record.tasting,
              personalNote: noteUpdates?.personalNote,
              rating: noteUpdates?.rating,
              verdict: noteUpdates?.verdict,
              wouldBuy: noteUpdates?.wouldBuy,
              updatedAt: now,
            },
            tastings: [{ ...record, reason: undefined }],
            createdAt: now,
            accountId,
            synced: false,
          };
          return {
            tastingJournal: capTastingJournal([newEntry, ...state.tastingJournal]),
          };
        });
        return entryId;
      },

      // Inventory view management
      inventoryColumns: [...DEFAULT_INVENTORY_COLUMNS],
      savedViews: [],
      activeViewId: null,
      inventoryGroupBy: 'vendor',
      pourPresets: [5, 10, 20],
      inventorySortConfig: [...DEFAULT_INVENTORY_SORT_CONFIG],
      inventoryPriceMode: 'retail' as 'cost' | 'retail',
      inventoryMobileColWidths: {},

      setInventoryColumns: (columns) => set({ inventoryColumns: columns }),
      setInventoryMobileColWidth: (key, px) =>
        set((state) => ({
          inventoryMobileColWidths: { ...state.inventoryMobileColWidths, [key]: Math.round(px) },
        })),
      toggleInventoryColumn: (column) =>
        set((state) => ({
          inventoryColumns: state.inventoryColumns.includes(column)
            ? state.inventoryColumns.filter((c) => c !== column)
            : [...state.inventoryColumns, column],
        })),
      saveView: (view) =>
        set((state) => ({
          savedViews: state.savedViews.some((v) => v.id === view.id)
            ? state.savedViews.map((v) => (v.id === view.id ? view : v))
            : [...state.savedViews, view],
        })),
      deleteView: (viewId) =>
        set((state) => ({
          savedViews: state.savedViews.filter((v) => v.id !== viewId),
          activeViewId: state.activeViewId === viewId ? null : state.activeViewId,
        })),
      setActiveView: (viewId) => set({ activeViewId: viewId }),
      setInventoryGroupBy: (groupBy) => set({ inventoryGroupBy: groupBy }),
      setPourPresets: (grams) => set({ pourPresets: grams }),
      setInventorySortConfig: (sortConfig) => set({ inventorySortConfig: sortConfig }),
      setInventoryPriceMode: (mode) => set({ inventoryPriceMode: mode }),

      // Draft Product, per-account so operators don't lose drafts on switch
      draftProductByAccountId: {},
      setDraftProduct: (draft) =>
        set((state) => {
          const accountId = state.activeAccountId;
          if (!accountId) return state;
          // A null/empty draft means "clear", drop the key entirely so we
          // don't keep stale entries hanging around.
          if (!draft || Object.keys(draft).length === 0) {
            if (!(accountId in state.draftProductByAccountId)) return state;
            const next = { ...state.draftProductByAccountId };
            delete next[accountId];
            return { draftProductByAccountId: next };
          }
          return {
            draftProductByAccountId: {
              ...state.draftProductByAccountId,
              [accountId]: draft,
            },
          };
        }),
      clearDraftProduct: () =>
        set((state) => {
          const accountId = state.activeAccountId;
          if (!accountId || !(accountId in state.draftProductByAccountId)) return state;
          const next = { ...state.draftProductByAccountId };
          delete next[accountId];
          return { draftProductByAccountId: next };
        }),


      // Public shop location
      shopStoreSlug: null,
      setShopStoreSlug: (slug) => set({ shopStoreSlug: slug }),

      // Multi-Account state
      memberships: [],
      activeUserId: null,
      activeAccountId: null,
      activeAccount: null,
      platformRole: null,
      setMemberships: (memberships) => set({ memberships }),
      setActiveUserId: (activeUserId) =>
        set((state) => (
          state.activeUserId === activeUserId
            ? { activeUserId }
            // A different person on this device starts clean. A guest who
            // has just joined or signed in is the same person: the teas they
            // saved and the order they were building come with them (Adrian,
            // 2026-11-27: "so they don't lose where they were").
            : state.activeUserId === null
              ? { ...scopedStateReset(), activeUserId, favoriteTeas: state.favoriteTeas, publicCart: state.publicCart, sellerCart: state.sellerCart, sentToSeller: state.sentToSeller }
              : { ...scopedStateReset(), activeUserId }
        )),
      setActiveAccountId: (activeAccountId) =>
        set((state) => (
          state.activeAccountId === activeAccountId
            ? { activeAccountId }
            : { ...scopedStateReset(), activeAccountId, activeAccount: null }
        )),
      setActiveAccount: (activeAccount) => set({ activeAccount }),
      setPlatformRole: (platformRole) => set({ platformRole }),
      clearAccountState: () =>
        set({
          ...scopedStateReset(),
          memberships: [],
          activeUserId: null,
          activeAccountId: null,
          activeAccount: null,
          platformRole: null,
        }),

      // Auth (shared; not persisted, see partialize)
      authUser: null,
      isSessionReady: false,
      setAuthUser: (authUser) => set({ authUser }),
      setIsSessionReady: (isSessionReady) => set({ isSessionReady }),

      // Notifications
      upcomingEventsCount: 0,
      setUpcomingEventsCount: (count) => set({ upcomingEventsCount: count }),
      cartLastAddedAt: null,

      // Product overlay flag (transient, never persisted)
      productOverlayOpen: false,
      setProductOverlayOpen: (open) => set({ productOverlayOpen: open }),
    }),
    {
      name: APP_STORAGE_KEY,
      merge: (persisted, current) => {
        const saved = persisted as Partial<AppState> | undefined;
        // Stock opens grouped by supplier (Adrian, 2026-11-25). A saved null was
        // the old implicit "stage groups" default, never a choice, so it moves to
        // the new default; Stage and None are now explicit, remembered values.
        const inventoryGroupBy = saved?.inventoryGroupBy == null ? current.inventoryGroupBy : saved.inventoryGroupBy;
        // Only a picked currency is a preference. Storage written before the
        // pick was saved holds the default every page wrote; a third currency
        // there can only have been chosen, dollars and rupiah cannot be told.
        const pickedCurrency = saved?.hasCurrencyPreference ?? (!!saved?.currency && saved.currency !== 'USD' && saved.currency !== 'IDR');
        return { ...current, ...saved, inventoryGroupBy, hasCurrencyPreference: pickedCurrency };
      },
      partialize: (state) => ({
        cart: state.cart,
        cartDirection: state.cartDirection,
        cartVendorName: state.cartVendorName,
        publicCart: state.publicCart,
        sellerCart: state.sellerCart,
        sentToSeller: state.sentToSeller,
        shipCountry: state.shipCountry,
        currency: state.currency,
        hasCurrencyPreference: state.hasCurrencyPreference,
        aiPromptTemplate: state.aiPromptTemplate,
        favoriteTeas: state.favoriteTeas,
        tastingJournal: state.tastingJournal,
        recentlyViewed: state.recentlyViewed,
        teaDiscoveryProfile: state.teaDiscoveryProfile,
        compareItems: state.compareItems,
        inventoryColumns: state.inventoryColumns,
        savedViews: state.savedViews,
        activeViewId: state.activeViewId,
        inventoryGroupBy: state.inventoryGroupBy,
        pourPresets: state.pourPresets,
        inventorySortConfig: state.inventorySortConfig,
        inventoryPriceMode: state.inventoryPriceMode,
        inventoryMobileColWidths: state.inventoryMobileColWidths,
        draftProductByAccountId: state.draftProductByAccountId,
        shopStoreSlug: state.shopStoreSlug,
        memberships: state.memberships,
        activeUserId: state.activeUserId,
        activeAccountId: state.activeAccountId,
        // isDevAdmin intentionally excluded, never persisted to localStorage (security fix)
        sidebarCollapsed: state.sidebarCollapsed,
        sidebarRoom: state.sidebarRoom,
        shopPriceWeight: state.shopPriceWeight,
        shopSort: state.shopSort,
        shopSavedOnly: state.shopSavedOnly,
        shopTeaView: state.shopTeaView,
        upcomingEventsCount: state.upcomingEventsCount,
        cartLastAddedAt: state.cartLastAddedAt,
      }),
      // v1: introduced `draftProductByAccountId` (was `draftProduct`).
      //     Lift any existing single-slot draft into the active account's slot
      //     so operators don't lose work on the rollout.
      // v2: the Source (vendor) and Leaf (form) inventory columns were added to
      //     the column set. They never existed before, so a persisted column
      //     list / saved view from v1 simply omits them and they can never
      //     render. Append them (never reorder or remove) to any persisted
      //     `inventoryColumns` and to each saved view's `columns` so a returning
      //     operator's stored layout picks up the new columns without losing any
      //     deliberate customization.
      // v3: public cart rows became store-bound. Ambiguous legacy rows are
      //     discarded rather than silently assigning them to a store.
      // v5: the inventory gained a freight column. It never existed before, so
      //     a persisted column list from an earlier version simply omits it and
      //     it can never render. Appended, never reordered, like v2 did.
      // v4: the shop's price basis moved from 50 g to 100 g. A stored 50 is
      //     almost always the old default rather than a choice, since the
      //     control is two buttons most readers never touch, so it is lifted
      //     once. Anyone who did choose 50 clicks it again and it sticks.
      // v6: reverses v4. The shelf leads with 50 g again, and by the same
      //     reasoning a stored 100 is the old default rather than a choice,
      //     so it is lowered once. The toggle is still one click either way.
      version: 6,
      migrate: (persistedState, version) => {
        if (!persistedState || typeof persistedState !== 'object') return persistedState as AppState;
        if (version < 1) {
          const prev = persistedState as Record<string, unknown> & {
            draftProduct?: DraftProduct | null;
            activeAccountId?: string | null;
            draftProductByAccountId?: Record<string, DraftProduct>;
          };
          const { draftProduct, activeAccountId } = prev;
          const byAccount: Record<string, DraftProduct> = { ...(prev.draftProductByAccountId ?? {}) };
          if (draftProduct && activeAccountId && Object.keys(draftProduct).length > 0) {
            byAccount[activeAccountId] = draftProduct;
          }
          delete prev.draftProduct;
          prev.draftProductByAccountId = byAccount;
        }
        if (version < 2) {
          const prev = persistedState as Record<string, unknown> & {
            inventoryColumns?: string[];
            savedViews?: InventoryViewConfig[];
          };
          const ADDED = ['vendor', 'form'];
          const withAdded = (cols: string[] | undefined): string[] => {
            const base = Array.isArray(cols) ? [...cols] : [...DEFAULT_INVENTORY_COLUMNS];
            for (const key of ADDED) if (!base.includes(key)) base.push(key);
            return base;
          };
          prev.inventoryColumns = withAdded(prev.inventoryColumns);
          if (Array.isArray(prev.savedViews)) {
            // Only the tea "All" view should gain the new columns automatically;
            // teaware and the filtered tea views (Selling, Alerts, etc.) keep
            // their intentionally narrower sets.
            prev.savedViews = prev.savedViews.map((v) =>
              v.filterType === 'All' && !v.id.includes('teaware')
                ? { ...v, columns: withAdded(v.columns) }
                : v
            );
          }
        }
        if (version < 3) {
          const prev = persistedState as { publicCart?: Array<Partial<PublicCartItem>> };
          prev.publicCart = Array.isArray(prev.publicCart)
            ? prev.publicCart.filter(
                (item): item is PublicCartItem =>
                  typeof item.storeSlug === 'string' && item.storeSlug.length > 0,
              )
            : [];
        }
        if (version < 5) {
          const prev = persistedState as Record<string, unknown> & {
            inventoryColumns?: string[];
            savedViews?: InventoryViewConfig[];
          };
          const withShipping = (cols: string[] | undefined): string[] => {
            const base = Array.isArray(cols) ? [...cols] : [...DEFAULT_INVENTORY_COLUMNS];
            if (!base.includes('shippingRatePerKg')) base.push('shippingRatePerKg');
            return base;
          };
          prev.inventoryColumns = withShipping(prev.inventoryColumns);
          if (Array.isArray(prev.savedViews)) {
            prev.savedViews = prev.savedViews.map((v) =>
              v.filterType === 'All' && !v.id.includes('teaware')
                ? { ...v, columns: withShipping(v.columns) }
                : v
            );
          }
        }
        if (version < 6) {
          const prev = persistedState as { shopPriceWeight?: number };
          if (prev.shopPriceWeight === 100) prev.shopPriceWeight = 50;
        }
        return persistedState as AppState;
      },
    }
  )
);


/**
 * One store per page, however many times this module is evaluated.
 *
 * Vite serves a hot-updated module under a new URL (`?t=<timestamp>`), so a
 * second evaluation is a second store with its own empty state. The app keeps
 * whichever copy it loaded first; anything reaching the module by its plain
 * path afterwards gets the other one, writes into it, and watches the screen
 * not change. Binding the store to the page rather than to the module
 * evaluation makes every copy the same store.
 */
const USEAPPSTORE_KEY = '__teajia_useAppStore';
type UseAppStoreHandle = typeof createdAppStore;
const useAppStoreScope = globalThis as unknown as Record<string, UseAppStoreHandle | undefined>;
export const useAppStore: UseAppStoreHandle =
  useAppStoreScope[USEAPPSTORE_KEY] ?? (useAppStoreScope[USEAPPSTORE_KEY] = createdAppStore);

/**
 * Another tab writing the stored journal is joined into this tab's journal
 * (only the journal), so neither tab erases the other's tastings on its next
 * write. Once per page, like the store itself.
 */
const TAB_JOURNAL_LISTENER_KEY = '__teajia_tabJournalListener';
const tabJournalScope = globalThis as unknown as Record<string, boolean | undefined>;
if (!tabJournalScope[TAB_JOURNAL_LISTENER_KEY]) {
  tabJournalScope[TAB_JOURNAL_LISTENER_KEY] = true;
  listenForOtherTabJournal(useAppStore, APP_STORAGE_KEY);
}
