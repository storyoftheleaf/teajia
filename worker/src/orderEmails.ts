/**
 * The words of the emails an order sends, and the two helpers every one of
 * them needs: escaping text that came from a person, and printing money.
 *
 * Kept out of index.ts so an email can be rendered and read in a test without
 * running the route that sends it.
 */

/** Text a person wrote (a name, a tea, a note), made safe inside the email's HTML. */
export function emailEscape(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * The name a mail to the buyer's address greets. The address and the name are
 * both whatever the caller typed, so a "name" that is really a link or a
 * sentence is not repeated to it under the shop's letterhead: it is greeted
 * plainly instead.
 */
export function emailGreetingName(name: string): string {
  const clean = name.replace(/\s+/g, ' ').trim();
  const looksLikeAName = clean.length > 0 && clean.length <= 60
    && !/[\/\\@<>]|:\/\/|www\.|\.[a-z]{2,}(\b|$)/i.test(clean);
  return looksLikeAName ? clean : 'there';
}

export function formatMoney(amount: number, currency: string): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 2 }).format(safe);
  } catch {
    return `${currency} ${safe.toFixed(2)}`;
  }
}

/**
 * Lets a mail finish. A worker may be stopped the moment its answer is sent,
 * so a send that nobody waits for can be cut off part way: the order emails
 * were started and left, and some never went. With the request's context the
 * send is handed to waitUntil and the answer is not held up; without one (a
 * test, a caller with no context) it is awaited.
 */
export async function finishAfterResponse(
  ctx: { waitUntil?: (work: Promise<unknown>) => void } | undefined,
  work: Promise<unknown>,
): Promise<void> {
  // A mail failure must never fail the order, the report or the payment it follows.
  const settled = work.catch(() => undefined);
  if (typeof ctx?.waitUntil === 'function') ctx.waitUntil(settled);
  else await settled;
}

export interface FulfillmentEmailLine {
  name: string;
  quantity: number;
  unit: 'g' | 'piece';
}

/** "20 g", "1 piece", "3 pieces": an amount of tea or a count of teaware. */
export function orderLineAmount(line: Pick<FulfillmentEmailLine, 'quantity' | 'unit'>): string {
  const quantity = Number.isFinite(line.quantity) ? line.quantity : 0;
  if (line.unit === 'g') return `${quantity} g`;
  return `${quantity} ${quantity === 1 ? 'piece' : 'pieces'}`;
}

const CELL = 'padding:6px 0;border-bottom:1px solid #e8e0d4;font-size:14px';

/**
 * To the customer, when the seller fills their order: what is in it, what it
 * comes to, what has been paid and what is left.
 *
 * Until 2026-12-16 this read three name columns an invoice line does not have,
 * so every tea printed as "Item"; it printed 20 grams as "x20" and the
 * discount as one more "x1" line; names went into the HTML as typed; and the
 * total ignored money already received, so a paid order was asked for again.
 */
export function fulfillmentEmailHtml(input: {
  customerName: string;
  orderRef: string;
  lines: FulfillmentEmailLine[];
  discount?: { percent: number | null; amountUsd: number } | null;
  shippingUsd: number;
  totalUsd: number;
  paidUsd: number;
  creditUsd?: number;
  outstandingUsd: number;
  orderUrl: string;
  payUrl?: string | null;
}): string {
  const usd = (amount: number) => emailEscape(formatMoney(amount, 'USD'));
  const sumRow = (label: string, value: string, bold = false) =>
    `<tr><td style="padding:${bold ? '10px 0 0' : '6px 0 0'};font-size:14px;${bold ? 'font-weight:bold;' : ''}color:${bold ? '#3a2e24' : '#7a6a56'}">${emailEscape(label)}</td>` +
    `<td style="padding:${bold ? '10px 0 0' : '6px 0 0'};font-size:14px;${bold ? 'font-weight:bold;' : ''}color:${bold ? '#3a2e24' : '#7a6a56'};text-align:right">${value}</td></tr>`;
  const rows = input.lines.map(line =>
    `<tr><td style="${CELL};color:#3a2e24">${emailEscape(line.name)}</td>` +
    `<td style="${CELL};color:#7a6a56;text-align:right">${emailEscape(orderLineAmount(line))}</td></tr>`
  ).join('');
  const discount = input.discount && input.discount.amountUsd > 0
    ? sumRow(input.discount.percent ? `${input.discount.percent}% off` : 'Discount', `−${usd(input.discount.amountUsd)}`)
    : '';
  const shipping = input.shippingUsd > 0 ? sumRow('Shipping', usd(input.shippingUsd)) : '';
  const credit = (input.creditUsd ?? 0) > 0 ? sumRow('Tea credit', `−${usd(input.creditUsd ?? 0)}`) : '';
  const paid = input.paidUsd > 0 ? sumRow('Paid', `−${usd(input.paidUsd)}`) : '';
  const settled = input.paidUsd > 0 || (input.creditUsd ?? 0) > 0;
  const balance = settled
    ? sumRow('Still to pay', input.outstandingUsd > 0 ? usd(input.outstandingUsd) : 'Nothing', true)
    : '';
  // Only when money is still owed and the seller has published a way to pay.
  const payBlock = input.payUrl && input.outstandingUsd > 0
    ? `<p style="margin:0 0 24px">
    <a href="${emailEscape(input.payUrl)}" style="display:inline-block;padding:12px 24px;background:#a8874d;color:#f5f0eb;text-decoration:none;font-size:13px;letter-spacing:0.08em">
      Pay for this order
    </a>
    <span style="font-size:12px;color:#9a8672;padding-left:12px">Reference ${emailEscape(input.orderRef)}</span>
  </p>`
    : '';
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f5f0eb;font-family:Georgia,serif">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;margin:0 auto;padding:40px 24px">
<tr><td>
  <p style="font-size:22px;font-weight:bold;color:#3a2e24;margin:0 0 4px">Teajia</p>
  <p style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#9a8672;margin:0 0 32px">Order Confirmation</p>
  <p style="font-size:15px;color:#3a2e24;margin:0 0 8px">Hello ${emailEscape(input.customerName)},</p>
  <p style="font-size:14px;color:#7a6a56;line-height:1.6;margin:0 0 24px">
    Your order <strong style="color:#3a2e24">${emailEscape(input.orderRef)}</strong> has been confirmed. We'll be in touch shortly to arrange delivery.
  </p>
  <table width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e8e0d4;margin-bottom:24px">
    ${rows}${discount}${shipping}${sumRow('Total', usd(input.totalUsd), true)}${credit}${paid}${balance}
  </table>
  ${payBlock}
  <a href="${emailEscape(input.orderUrl)}" style="display:inline-block;padding:12px 24px;background:#a8874d;color:#f5f0eb;text-decoration:none;font-size:13px;letter-spacing:0.08em">
    View your orders
  </a>
  <p style="font-size:12px;color:#9a8672;margin-top:32px;line-height:1.6">
    Questions? Reply to this email or message us on WhatsApp.<br>
    — The Teajia Team
  </p>
</td></tr>
</table>
</body>
</html>`;
}
