---
title: "The messages sent when shipping is priced"
kg:
  id: teajia:payment-notices
  type: document
  status: active
  audience: private
  relations:
    depends_on: ["teajia:us-shipping"]
---

# Shipping payment notifications

Saving a positive quote queues the existing private order page for the eligible buyer. A draft stays private. On acceptance the sender checks the current charge, remaining balance and invoice selection. A new US order includes tea and shipping in the balance. A previous tea payment reduces the balance. Sending a notice never records a payment.

## Channel and consent

Explicitly consented WhatsApp contact takes precedence. Otherwise a valid email receives a transactional email. A generic phone number without WhatsApp permission is insufficient. Checkout keeps consent unchecked and explicitly names order and shipping-payment updates. WhatsApp configuration failures remain visible rather than silently changing channels or claiming delivery.

New website orders store their contact choice and encrypted tracking capability atomically with the inquiry and invoice. Existing private links can be recovered when their capability is next validated on the order page, using only the stored inquiry email or previously recorded WhatsApp consent. Older orders without contact permission or a recoverable private capability are flagged; no lookup by public order number grants access, no existing link is rotated, and no raw token is stored in the new tables or returned by the operator status endpoint.

## Operator behavior

In Orders, open Shipping, enter the agreed amount in USD and select **Save shipping**. For a [US request](US_SHIPPING.md), review the total and select **Accept order** to start the 24-hour hold. Saving alone leaves a draft unreserved. A stale revision cannot accept another operator’s change.

The quote and notification intent commit together. Changing a quote or confirming it for the first time advances its revision. Saving the same quote again does not resend it. Free shipping sends no payment request. Tell the buyer when the order is accepted so they can use their private order page before the reservation ends. The sender waits for acceptance and skips closed, paid, pickup and superseded requests. A US checkout with an expired or missing reservation cannot send a payment reminder, including on a retry. Email includes the reservation deadline in GMT and links to the buyer’s local time on the order page. It rechecks the balance and quote under the invoice lease. A later payment on an older order never deducts stock a second time.

The status beside Shipping distinguishes queued, sending, sent to the provider, retry scheduled, missing contact, setup required and uncertain outcomes requiring review. Provider acceptance is not a delivery/read receipt. A background tick recovers queued work; the quote-save request starts it immediately with waitUntil. Do not manually resend an uncertain WhatsApp attempt before inspecting the provider record.

## Activation

The owner authorized email publication and automatic WhatsApp activation on 20 November 2026. Keep credentials in Infisical and install them on the Worker through the secure release path. Required:

- `SHIPPING_PAYMENT_NOTIFICATIONS_ENABLED=true` and `SHIPPING_PAYMENT_NOTIFICATIONS_ACCOUNT_ID=acc_teajia_bali`.
- Existing `KEY_ENCRYPTION_SECRET`; do not rotate it to enable this feature.
- `APP_URL=https://www.teajia.com` (or canonical teajia.com).
- Email: existing `RESEND_API_KEY`, verified `SENDER_EMAIL`, optional `SENDER_NAME`.
- `SHIPPING_PAYMENT_BUSINESS_ACCOUNT_ID`: the connected number’s verified business account.
- WhatsApp: existing connected number, account opt-in, exact `WHATSAPP_ORDER_ACCOUNT_ID`, matching `WHATSAPP_SENDER_NUMBER`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TRANSPORT=kapso`, `KAPSO_API_KEY`, `WHATSAPP_GRAPH_API_VERSION=v24.0`, `WHATSAPP_ORDER_TEMPLATE_LANGUAGE=en_US` and dedicated `SHIPPING_PAYMENT_TEMPLATE_NAME`.

The old `WHATSAPP_CUSTOMER_CONFIRMATIONS_ENABLED` switch is deliberately independent. Leave it disabled; enabling shipping notices must not drain an old confirmation queue.

The shipping template is `teajia_shipping_payment_v1`, category UTILITY, language en_US, with five positional body values: customer name, invoice number, shipping USD, outstanding USD, private URL. On 20 November 2026 the existing Teajia number was verified CONNECTED in Kapso, the old order template was APPROVED, and the dedicated shipping template was submitted and remained PENDING at the last read. No customer message was sent during setup or testing. Email sending is independent of WhatsApp approval. The server verifies the exact template name, en_US language, UTILITY category, APPROVED state and five body parameters before allowing WhatsApp requests. The existing hourly tick rechecks even when no orders are queued; a new request also refreshes evidence older than 15 minutes. Pending requests resume automatically after approval without another quote save or deployment. Rejected, paused, stale or unavailable evidence never grants sending.

## Safety and recovery

Migrations 0071 and 0072 are DDL-only. The latter records provider approval evidence without changing customer rows. Migration 0071 adds: a quote-revision counter, encrypted notification targets and a separate shipping outbox. Existing confirmation rows are unchanged. Unique account/invoice/revision keys prevent duplicate sends. The decrypted token must match the inquiry’s stored SHA-256 hash, and invoice/account/source-inquiry bindings are rechecked before constructing a customer URL. Split invoice links preserve `?invoice=<id>`.

Resend uses a stable Idempotency-Key per request with a bounded retry window below its 24-hour retention. Ambiguous WhatsApp outcomes pause for review; provider rate-limit refusals can retry with bounded attempts. Pending requests are revalidated before every attempt, and the current balance cannot silently change under the same provider idempotency key.

Official provider contracts: [Kapso template creation and sending](https://docs.kapso.ai/docs/whatsapp/templates/simple-text), [Kapso connected phone numbers](https://docs.kapso.ai/api/platform/v1/phone-numbers/list-phone-numbers).

## Live readiness and notification

`GET /api/public/shipping-notifications` is a read-only, coarse availability endpoint for the release observer: `email_enabled`, `whatsapp_state` and `checked_at`. It exposes no recipients, links or credentials and never triggers provider metadata requests. WhatsApp readiness requires fresh evidence and the matching runtime account, template, business, transport and graph version.

The durable release observer reports email activation only after the exact Worker and Pages revision is independently proven live. A lightweight, non-LLM desktop observer then reports approved WhatsApp readiness separately. It checks only this public status, stores its state outside the checkout, deduplicates notifications and does not publish or send customer messages.
