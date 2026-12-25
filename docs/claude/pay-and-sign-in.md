---
title: "Rules for payment privacy and sign-in"
kg:
  id: teajia:pay-and-sign-in
  type: document
  status: active
  audience: private
---

# Pay privacy and customer sign-in

> Moved verbatim from CLAUDE.md on 2026-11-03 so it loads only when needed. The short rules stay in [CLAUDE.md](../../CLAUDE.md).

## Pay is private, and approval is permanent

**Pressing Pay on a creator's page never shows a bank detail to the public.** The transfer details behind
`GET /api/public/people/:slug/payment-methods` open for exactly three viewers: the contributor, an account
they approved, and whoever holds a share link. Everyone else gets a 403 with the gate (`code: pay_private`)
and enough of the person to ask them. The rule is `decidePayAccess` in [worker/src/payAccessDomain.ts](../../worker/src/payAccessDomain.ts)
and it sits on the read itself, not on the page that renders it; migration `0022` holds the two tables.

- **An account is approved once, for good.** A visitor presses Pay, meets the gate, and asks (which needs an
  account, so the request carries a name). The request lands at the contributor's Your Table and under
  Payment on their profile page, Approve on the right, Decline on the left. There is no revoke and no expiry:
  the relationship is "has bought tea from me", which does not lapse. Decline removes the request; the person
  may ask again.
- **A link is a URL and simply opens.** `payment_share_links.token` rides on the pay URL as `?t=`. One per
  invoice (minted the first time the invoice earns a live pay link in `resolveInvoicePayments`, so every
  order shares the same URL and the amount is the balance still owed) and one open link per contributor,
  from Your Table. Opening a link while signed in records an approval for that account. There is no
  "I have a link" step anywhere; do not add one.
- **An invoice's link stops when the invoice does.** The link of a voided invoice (deleted afterwards or not)
  answers `409 invoice_void` ("This order has been cancelled") on `pay-access` and on the methods read, so it
  never shows transfer details or an amount to send, and the pay page says that sentence. An account the link
  already approved stays approved and opens the person's page without the old link (`resolvePayAccess`;
  `worker/tests/a-cancelled-invoice-link-asks-for-nothing.test.ts`).
- **An invoice's pay page adds up, and waits once the buyer has spoken (Adrian, 2026-12-16).** `pay-access` sends the invoice's `shipping_usd`, `total_usd`, `paid_usd`, `credit_usd` and `claims_pending` from the ledger. The sheet shows Shipping, Total, Paid and Still to pay under the teas (`payInvoiceSums.ts`), so the lines reach the amount the page asks for. After "I've paid", a reload reads "Waiting for the seller to confirm" and offers no second report (`PayInvoicePaid`). When the seller marks the order paid or records a payment, the buyer gets the same payment-received email a confirmed report sends (`sendPaymentConfirmedEmail`; guard `worker/tests/order-emails.test.ts`). The agent tools (`mark_invoice_paid`, `record_payment`, `confirm_payment`) do not send it yet.
- Mark paid and the discount on the seller's own pay link need what Manage needs: the invoice's seller or payee,
  the page's contributor, the owner, or staff who hold Sell (`sellsPayLinkInvoice`).
- The token is stored as typed, not hashed: the orders list has to print the same link on every read, and what
  it unlocks is the published methods, which a database leak exposes directly anyway.
- Enforced by [worker/tests/pay-is-private.test.ts](../../worker/tests/pay-is-private.test.ts) and
  `tests/creator-pay-gate.spec.ts`. Sandbox fixtures: Amara's account is approved for Kenji; Kenji's open
  link is printed by `npm run sandbox:seed-creators`.

## Emailed code: one box for new and returning people
A sign-in code (`POST /api/verify/request` then `/api/verify/confirm`, purpose `signin`) to an address with no user row makes the account, verified by that code, as Google's verified email does (`handleVerifyConfirm`). Any existing row for the address, finished or not, is never touched, so a half-finished password sign-up cannot be taken over. An invoice sends a signed-out person here (Save on a tea and "Log in to save", via `invoiceJoinPath`): the page shows the teas (`KeepTeaserHead`) and starts on the code. A Draft invoice the buyer saved from its pay link reads "Awaiting payment" in their Orders and offers Pay and "I've sent payment" (`kept_from_pay_link` in the journey, `offersOrderPayment` on the account pages); a Draft nobody saved stays "Order confirmed".

A code gets three guesses and the guess is counted before it is compared (`spendCodeAttempt`), so guesses sent together cannot all be checked. One address is sent at most 5 codes an hour and 15 a day (`VERIFICATION_CODES_PER_HOUR`, `VERIFICATION_CODES_PER_DAY`), counted from the stored rows, whoever asks. Guard: `worker/tests/signin-code-guessing.test.ts`.

## An email is proven before it is trusted
The tasting journal, a seat and the next Google or code sign-in are all found by email, so an address is never taken on someone's word. Changing the email in Settings needs the code sent to the new address (`PUT /api/auth/profile` with `email_code`; guard `worker/tests/email-change-needs-proof.test.ts`). When Google proves an address whose row was never proven (a sign-up nobody finished, a join-code guest), the person gets the row without the password or sessions a stranger may have left on it (`handleGoogleCallback`; guard in `worker/tests/google-login-alias.test.ts`).

## Customer sign-in surfaces (Google OAuth)
Code or password (Adrian, 2026-12-16): the sign-in page opens on the password from a plain `/signin` and on the emailed code from Keep or `?method=code`. On the code side the first press sends `password_first: true` to `POST /api/verify/request`; an address with a typed password and a verified email is answered `{ password: true }` and sent no code, and the page shows the password box with "Email me a code instead" under it (that press asks again without the flag, which sends the code). Any other address gets its code at once. The link itself is drawn by `GoogleDoor` (`src/components/auth/GoogleDoor.tsx`), Teajia's colours and mark.

"Continue with Google" must stay on the surfaces that carry it today — `src/pages/SignInPage.tsx` and `src/pages/SignUpPage.tsx` (find them with `grep -rln "auth/google" src`). Each links to `${API_URL}/api/auth/google?return=<path>` (never a bare relative `/api/auth/google` — the API is on a separate origin from the app, so a relative link 404s on teajia.com). The worker callback (`handleGoogleCallback` in `worker/src/index.ts`) redirects the user back to the **app** origin via `env.APP_URL` (defaults to `https://www.teajia.com`), NOT `url.origin` — `url.origin` is the worker and has no app routes. The frontend reads `#oauth_token=` on load (`src/App.tsx`). Two orphaned `LoginScreen.tsx` files (`admin/`, `admin-panel/`) are dead demo code — do not wire auth into them.

A web sign-in may send a browser `nonce` with `/api/auth/google`; it is signed into the state and comes back as `oauth_nonce` beside `oauth_token`, and the site refuses a token from a Google sign-in it did not start (`src/lib/googleSignInNonce.ts`: the Continue with Google link's address carries the tab's nonce, kept in its sessionStorage, so a new-tab open works too; `src/App.tsx` drops a token whose `oauth_nonce` does not match).

The iPhone app signs in with Google through Apple's sign-in sheet on `/api/auth/google?app_challenge=<PKCE challenge>`; the callback returns `teajia://signed-in?code=` (or `?error=`), and `POST /api/auth/app-exchange {code, verifier}` turns the two-minute sealed code into the session (`worker/src/appSignIn.ts`). With no `app_challenge` the web flow is untouched.

## Staying signed in
A sign-in lasts 30 days and slides forward while it is used (`TOKEN_TTL_SECONDS`, `maybeIssueRefreshedToken` in `worker/src/index.ts`), with a 7-day grace to refresh after that. Only `/api/auth/refresh` answering 401 ends a session on the device (`refreshTokenNow` in `src/lib/api.ts`). A route that still says 401 after a good refresh is refusing that request, not the person, so the token is kept (guard: `src/lib/api.sessionKeep.test.ts`). Changing a password, resetting it or changing the email ends every session that was open (`session_version`); the device that made the change is handed the one new session in the answer. Reset links still out end when one is used or the password is changed, and one person is sent three an hour (guard: `worker/tests/password-change-and-reset.test.ts`).
