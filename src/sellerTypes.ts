// Teas sold by other people through Teajia (src/lib/sellerShop.ts).

/** Someone who sells their own teas here, through their own shop's checkout. */
export interface TeaSeller {
  slug: string;
  name: string;
  /** Their page, once it is open. */
  personSlug: string | null;
  /** Two-letter countries. Empty when their shop did not say. */
  shipsTo: string[];
  shipsFrom: string | null;
}

/** One size a seller's shop has, at its own price in its own money. */
export interface SellerPack {
  id: string;
  label: string;
  /** Null for teaware. */
  grams: number | null;
  amount: number;
  currency: string;
  usd: number;
  available: boolean;
}

/** One size of one tea in a seller's order. Kept apart from CartItem, which is an order Teajia itself takes. */
export interface SellerCartLine {
  packId: string;
  quantity: number;
  label: string;
  amount: number;
  currency: string;
  productId: string;
  slug?: string;
  name: string;
  image?: string;
  category: 'tea' | 'ware';
  seller: TeaSeller;
}

/** What a tea sold by someone else carries, as an InventoryItem and as a PublicProduct. */
export interface SoldBySeller {
  seller?: TeaSeller;
  /** Who found this tea. Where they found it is theirs and is never sent. */
  foundBy?: { slug: string; name: string };
  packs?: SellerPack[];
}
