/**
 * Body of the two payment-claim endpoints. Every field is optional: an omitted
 * amount defaults to the whole outstanding balance. An amount above the balance
 * by more than a cent is refused.
 */
export interface PaymentClaimInput {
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
