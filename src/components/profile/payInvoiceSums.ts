/**
 * The sums under an invoice's teas on its pay page.
 *
 * The sheet used to print "Total" as the teas alone, beside a Pay button
 * asking for the teas plus shipping, less what had already come in: "Total
 * $14.98" next to "Pay $27.48". The worker now sends the invoice's own sums
 * (pay-access), and the lines here add up, top to bottom, to the amount the
 * page asks for.
 */

export interface InvoiceSums {
  shipping_usd?: number;
  total_usd?: number;
  paid_usd?: number;
  credit_usd?: number;
}

const amount = (value: unknown): number | undefined =>
  (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined);

/** The worker's figures as sent; one it did not send stays absent, never zero. */
export function invoiceSums(raw: object | null | undefined): InvoiceSums {
  const sent = (raw ?? {}) as Record<string, unknown>;
  return {
    shipping_usd: amount(sent.shipping_usd),
    total_usd: amount(sent.total_usd),
    paid_usd: amount(sent.paid_usd),
    credit_usd: amount(sent.credit_usd),
  };
}

const cents = (usd: number) => Math.round(usd * 100) / 100;

export interface InvoiceSumLines {
  /** Shipping, when the invoice charges any. */
  shippingUsd: number | null;
  /** Teas less any discount, plus shipping. */
  totalUsd: number;
  /** Money the seller has confirmed. */
  paidUsd: number | null;
  /** Tea credit the seller approved against it. */
  creditUsd: number | null;
  /** What the page asks for, shown once something has come off the total. */
  toPayUsd: number | null;
}

export function invoiceSumLines(input: {
  /** The tea lines added up, before the discount. */
  linesUsd: number;
  discountUsd: number;
  outstandingUsd?: number;
  sums?: InvoiceSums | null;
}): InvoiceSumLines {
  const teasUsd = cents(input.linesUsd - input.discountUsd);
  // Read through invoiceSums here, so a figure that did not arrive as a number is absent, never zero.
  const sums = invoiceSums(input.sums);
  const shipping = sums.shipping_usd ?? 0;
  const paid = sums.paid_usd ?? 0;
  const credit = sums.credit_usd ?? 0;
  const totalUsd = sums.total_usd ?? cents(teasUsd + shipping);
  const settled = paid > 0 || credit > 0;
  return {
    shippingUsd: shipping > 0 ? shipping : null,
    totalUsd,
    paidUsd: paid > 0 ? paid : null,
    creditUsd: credit > 0 ? credit : null,
    toPayUsd: settled ? input.outstandingUsd ?? Math.max(0, cents(totalUsd - paid - credit)) : null,
  };
}
