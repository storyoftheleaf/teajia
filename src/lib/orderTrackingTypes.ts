import type { AgreedOrderItem } from './orderTrackingDomain';
import type { InvoicePayment, OrderJourney } from './api';
import type { BaliOrder } from './baliOrder';

/** The private order receipt, shared by tracking and sandbox checkout. */
export interface TrackedOrder {
      invoices?: Array<{ invoice_id: string; invoice_number: string; status: string }>;
      ref_number: string;
      invoice_id?: string | null;
      invoice_number?: string | null;
      order?: {
        invoice_id: string;
        invoice_number: string;
        status: string;
        fulfillment_method?: 'bali_pickup' | 'us_shipping' | null;
        bali?: BaliOrder;
        /** An unaccepted US request, including a cancellation before the shop confirmed it. */
        quote_before_payment?: boolean;
        order_payment_deadline?: string | null;
        shipping_cost_usd?: number | null;
        shipping_quote_status?: 'requested' | 'confirmed' | null;
        shipping_status?: string | null;
        shipped_at?: string | null;
        shipping_destination?: string | null;
        tracking_number?: string | null;
        payment_status?: string | null;
        fulfilled_at?: string | null;
        refund_required?: boolean;
        refunded_usd?: number;
        refund_due_usd?: number;
      } | null;
      payment_status?: 'unpaid' | 'partial' | 'paid';
      shipping_destination?: string | null;
      tracking_number?: string | null;
      fulfilled_at?: string | null;
      notification_status?: string | null;
      contact?: { whatsapp: string | null; email?: string | null };
      invoice_items?: AgreedOrderItem[];
      items_json: string;
      status: string;
      total_estimate_usd: number;
      currency: string;
      created_at: string;
      // Null until the request has been priced into an invoice. There is
      // nothing to pay before that.
      payment: InvoicePayment | null;
      // Where the order stands, derived. `status` above is still the operator's
      // own filing word and is NOT what the customer should be shown.
      journey: OrderJourney;
    }

export interface CustomerOrderDetail {
  id: string;
  bali?: BaliOrder;
  invoice_number: string;
  /** The shop the order was placed with, so a tea opens in that shop. */
  shop_slug?: string | null;
  status: string;
  created_at: string;
  payment_date: string | null;
  fulfilled_at: string | null;
  /** Where the shop is sending it and the carrier's number, once the shop wrote them. */
  shipping_destination?: string | null;
  tracking_number?: string | null;
  refund_required?: boolean;
  refunded_usd?: number;
  refund_due_usd?: number;
  currency: string;
  items: Array<{
    id: string;
    product_id: string | null;
    name: string;
    quantity: number;
    quantity_unit?: 'g' | 'unit';
    unit_price_usd: number;
    line_total_usd: number;
    /** The shop has more of this tea now. */
    available?: boolean;
    /** What the shop's own row shows of the tea: kind, year and place. */
    type?: string | null;
    year?: string | number | null;
    origin_region?: string | null;
    origin_country?: string | null;
    /** The tea's dry-leaf photo, laid behind its row as the shop's list does. */
    leaf_photo?: string | null;
    /** Launch 1, only while it is open: the Tea Chest row this line became, and whether one tap may add it. */
    chest_item_id?: string | null;
    can_keep?: boolean;
  }>;
  subtotal_amount_usd: number;
  quote_before_payment?: boolean;
  shipping_amount_usd: number;
  shipping_quote_status?: 'requested' | 'confirmed' | null;
  total_amount_usd: number;
  contact: { whatsapp: string | null; email: string | null };
}
