/** Body for POST /api/wholesale/orders. */
export interface WholesaleOrderCreateBody {
  supplier_account_id: string;
  currency: string;
  shipping_address?: string | null;
  buyer_notes?: string | null;
  items?: Array<{
    supplier_listing_id: string;
    grams: number;
    unit_price_amount: number;
    unit_price_currency: string;
  }>;
}

/** Body for PUT /api/wholesale/orders/:id. */
export interface WholesaleOrderUpdateBody {
  expected_updated_at?: string;
  currency?: string; // applied with replacement items
  shipping_address?: string | null;
  buyer_notes?: string | null;
  items?: Array<{
    supplier_listing_id: string;
    grams: number;
    unit_price_amount: number;
    unit_price_currency: string;
  }>;
}

/** Body for POST /api/wholesale/orders/:id/transition. */
export interface WholesaleTransitionBody {
  expected_updated_at?: string;
  to: 'submitted' | 'replied' | 'confirmed' | 'shipped' | 'received' | 'invoiced' | 'cancelled';
  shipping_amount?: number;     // confirmed
  tracking_number?: string;     // shipped
  carrier?: string;             // shipped
  supplier_notes?: string;      // replied | confirmed
  cancel_reason?: string;       // cancelled
}
