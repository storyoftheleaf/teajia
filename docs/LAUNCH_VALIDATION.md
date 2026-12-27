---
title: "What has been proven with real people, and what is still open"
kg:
  id: teajia:launch-evidence
  type: document
  status: active
  audience: private
  relations:
    depends_on: ["teajia:direction"]
---

# Launch Validation

> **This is the evidence record for human, operator, editorial and deployed-environment checks.** Direction sets the order and the conditions for exercising the checks below.

**Created:** 2026-07-13  
**Launch status:** Incomplete

## Bali order trial

**Awaiting a real transfer and handoff.** The isolated shop checks cover a quoted trip, the switch to free pickup, a simulated transfer, cash at collection, one stock deduction and a private receipt. No live payment, driver or delivery is implied.

1. In [Payment methods](https://www.teajia.com/account/settings#your-page) verify the account can receive the exact rupiah total before publishing it with IDR in its label. A Wisetag alone does not establish what currency the shop receives. A cash pickup can be tested without a bank.
2. Have a willing buyer choose a nearby area for one small in-stock tea, check the delivery estimate and enter a private address or pin. They should owe nothing on submission. Keep the private order link between the buyer and shop.
3. Open [Sales → Orders](https://www.teajia.com/admin/activity?tab=orders). Check the exact route from Mario Antiques in Gojek. Use the area estimate if it matches or enter the actual fare in whole rupiah. Amed, Lovina and other unlisted areas need a separate check. Check the total and select **Confirm fare & accept**. For an unavailable trip choose **GoSend unavailable** so the buyer can retry or switch to pickup.
4. Check that the buyer received the private quote. Use **Copy reply** for a personal follow-up as needed. The buyer checks the total, transfers it once and taps **I’ve paid**. Match the deposit and reference in the bank, enter the amount received and confirm it in Sales. Verify one deduction from stock.
5. Confirm the recipient’s contact and availability. Check the fare again before booking in Gojek. Keep the accepted buyer total fixed. Enter the tracking reference at handoff and confirm the buyer received the tea. If the paid trip cannot proceed, contact the buyer before cancelling. Record a full refund only after returning the funds through the bank.
6. Check a cash pickup separately. Agree a time in Ubud, select **Accept pickup** with Rp0 delivery and check the hold deadline. Collect the full rupiah amount, enter it in **Cash received (IDR)** and select **Record cash**. Verify one payment and one stock deduction. Select **Mark picked up** when the buyer has the tea. If a transfer was reported, check that report before accepting cash.

Record the date, order reference, matching amount, inventory change and delivery outcome here. Leave private links, bank details, address and telephone out of this record.

## Flagship journeys

Record dated results here as people complete the journeys in [Direction](CONSOLIDATED_DIRECTION.md). Keep evidence references private where appropriate.

| Journey | Real-world evidence to record |
|---|---|
| One flagship sale | Physical lot and count, reconciled payment and movement, dispatch, buyer-confirmed delivery and access to their own receipt. |
| One hosted table | Consenting guest followed the invitation, returned to the same tea, kept or withdrew their contribution, and confirmed the intended audience. |
| One published edition | Rights and byline approved, exact edition published, reader followed a tea and returned, replacement and withdrawal checked. |

**One flagship sale, done 2026-12-05 (Adrian's word: "We have a flagship sale").** Max's invoice TJB-00008, written 29 Nov 2026, $319.25: Shuixian Dancong 100 g, Y562 1993 box 100 g, six White Porcelain Cups and the Heart Sutra Teapot. Paid in full by Wise tag and confirmed on 2 Dec. Max has every item, including the Y562 box (Adrian, 2026-12-05). Adrian sent him the link (`teajia.com/i/TJB-00008-…`), and on the live site it opens as his receipt, "Paid to Adrian Rasmussen" (PR 860, checked 2026-12-05). The stock was counted out by hand at the hand-over: Shuixian 100 g by manual adjustment, the cups and teapot recounted to 0, and the Y562 box was outside counted stock. Confirming the payment therefore stopped at "stock needs attention". PR 857 settles such an order without taking stock again, after which it is marked handed over. Remaining stock after the sale: Shuixian 4,850 g (after a later 50 g sale on TJB-00009), cups and teapot 0, Y562 as counted before the sale.

**One published edition, 2026-12-02.** Porcelain and Tea (`/read/porcelain-and-tea`), a conversation with Yan Jinwen by Adrian Rasmussen, is the chosen edition and is live with both bylines. Checked on the live site at 390 and 1280 px: both bylines open the person's page, and Yan Jinwen's page links back to the story. Back from a byline returned the reader near the top until PR 812; with it, a reader 3000 px in returns to 3000 px (checked on the branch, 2026-12-02). Still to record: one real reader following the story and its bylines unassisted.

**One hosted table, first run 2026-12-15 (not yet complete).** "The return from China", Adrian's table at Heart of the Bonsai, booked by talking (`host_table`, 13 Dec) and held on 15 Dec at 11:00 Bali time. Guests came through WhatsApp; nobody took a seat through the link, so the site held no guests when it ended. What it showed was fixed the same day (PR 1009): the finished page now opens on the space's photograph, the host's own table page carries a Your table strip (who came and thank-yous, teas poured), and the host can add a guest who came without a seat by name and WhatsApp so they get the same thank-you. Still to record: a guest who opens their thank-you, keeps a tea and comes back to it. Adrian chose (16 Dec) to leave adding this sit's guests and teas for later.

**Before launch:** when Adrian says to run it, the whole site is walked once more by strangers and then by real people, from the [run-through plan](../todo/plans/launch-run-through.md). Its real-people results are recorded here.

## A. Launch-required validation

Select the checks that support the release or operating claim being made. The second-shop checks belong to that rollout. Fixtures, local mocks, and code inspection cannot complete them.

- [ ] **A real table's one link.** After the next table, the host opens its thank-you link, sends it in the guests' WhatsApp group, and records what guests did: a tea ordered, someone who would come again, a photograph added, an account made. Code and tests: `worker/src/tableThanks.ts`, `worker/tests/table-thanks.test.ts`.
- [ ] **An evening on the Tea table.** After a real table, its host chooses photographs, puts the evening up, and it reads right on the Tea table signed out; taking it off removes it. Code and tests: `worker/src/tablePost.ts`, `worker/tests/table-thanks.test.ts`.
- [ ] **See a real send's record.** After the next real invoice or collection link goes out, open it in Sales › Orders, a collection link under Links: the person's opening, the teas they looked at, and any save, tasting, order or payment show under their name, and the sender's own previews count only as "yours". Tia's TJB-00007 and Daniel's samples show their earlier open counts. Code and tests: `worker/src/sendRecords.ts`, `worker/tests/every-send-is-recorded.test.ts`.
- [ ] **Deploy and verify the production boundary.** Publish the implementation branch through the normal `teajiafinal` path. On the deployed site, verify same-origin browser API access, CSP behavior, service-worker registration/update behavior, and absence of retired stock-media or prohibited hardcoded-origin requests.
- [ ] **Receive a real Resend OTP.** Request a sign-in code in the deployed environment, receive it in a real inbox, complete verification, and confirm failures/retries remain explicit without exposing the code in logs. Check the guest/event verification path through the same delivery abstraction. Include an address with no account, starting from Save on an invoice: the code makes the account and lands back on the invoice with the tea saved and the invoice in the buyer's Orders.
- [ ] **Decide the production invoice repair.** Run the read-only repair preview against production business data, review every proposed invoice/line change, and record Adrian's explicit decision to apply or decline. If approved, apply through the confirmation-protected endpoint and verify the reported changes and resulting totals. Never mutate first and inspect afterward.
- [ ] **Fix a real invoice mistake from the phone.** Built and tested in PR 666 (`worker/tests/invoice-editor.test.ts`). Still to see once live: a seller opens Sales on a phone, taps the pencil on a real invoice, corrects a name, a line or the discount, and the invoice's own pay link shows the change while the timeline says what it was before. Then, from Your Table's Invoices list, they open an invoice a buyer has paid and record the payment.
- [ ] **Run the Australia/Jesse operator flow.** Jesse claims the real owner access, confirms the active Australia account, completes the account/contact profile, loads and checks opening stock, verifies staff access, and reviews the storefront on desktop and mobile.
- [ ] **Make the public-empty storefront decision.** Before enabling or sharing the Australia storefront, Adrian and Jesse explicitly choose whether an empty or minimally stocked storefront stays private, receives a deliberate quiet state, or is ready to be public. Record the decision; do not let `public_enabled` drift by accident.
- [ ] **Rehearse the two-account wholesale lifecycle.** Using two controlled accounts, create and submit a wholesale order, reply or confirm it, and ship it. As buyer Stock, record receipt and verify the supplier stock decrease, buyer stock increase and zero invoices. As buyer Sell, confirm invoicing and check one unpaid invoice per shop. Retry each step and check the same balances and invoice IDs. Verify account isolation and the timeline throughout.
- [ ] **Complete one real inquiry → order → fulfillment loop.** A real customer starts through WhatsApp or email; Jesse confirms quantities, prices, and delivery/pickup; the order is recorded and fulfilled; stock movement and customer-visible detail are checked; customer and operator feedback is captured.
- [ ] **Test from actual mainland China.** On a mainland network, test public pages, Read, Shop/contact fallback, sign-in OTP, Curate capture/sync, uploads, and service-worker behavior. Include real voice capture/transcription through the configured Groq path; a non-mainland VPN simulation does not close this item. Afterward, read recent `incident_ledger` rows to correlate any transport, timeout, server, or chunk-recovery failures with the observed flow.
- [ ] **Approve Barry's real material.** Adrian supplies or approves Barry's contributor profile, article attribution, pull quotes, and personal voice. Exercise the real contributor → article → public profile path without inventing or silently rewriting Barry's words.
- [ ] **Join with the email box on the deployed site.** A real newcomer joins once by email and password and once by Google or an invoice's emailed code. From outside Europe the box opens ticked, from a European connection it opens empty. Each answer shows in Account settings, Email, and changing it there sticks. A guest who sat with a host sees that host listed.
- [ ] **Perform the manual editorial-boundary and smoke walkthrough.** On the deployed build, walk commerce, authentication, account switching, Read, Curate, events, Journal/Favorites/Cellar, contributor publishing, public bylines, and contact fallback. Confirm drafts do not leak, legacy author fallback remains readable, account boundaries hold in visible behavior, mobile bottom navigation does not cover actions, and only confirmed, known-stock orders can proceed to automatic checkout while uncertain orders retain review.

## Curate inventory data review

- [ ] **Verify the live Curate owner and backfill preview.** Confirm the MCP user/account matches Adrian's app; run the [read-only review](CURATE_INVENTORY_REVIEW.md) and approve missing shelf samples, including the three handoff V30 received assertions, before confirming writes. Review empty unnamed sets and repeated portions separately; do not delete them automatically.
- [ ] **Decide freight allocation.** Choose weight or purchase-value allocation, how air/sea costs apply, and whether a proposed per-tea rate replaces the shop freight setting. Recorded shipment costs do not change shelf pricing until this decision is implemented and reviewed.

## Curate release and integration evidence — 2026-10-09

The owned Curate release is independently proven live at `629a2327fb8acaa734eb0ceb3061fb8965b4b7ca`, build `mv05870o`. [Release run 37856972396](https://github.com/storyoftheleaf/teajia/actions/runs/37856972396) recorded Pages deployment `a4d9ef7f-7db5-404d-a096-9e072efac76f` and Worker version `9686a82e-73b6-4b96-84da-0ded9daefd9d`, with live-byte proof completed at 2026-10-09 07:05:39 Asia/Shanghai. The durable local receipt is `$CODEX_HOME/releases/teajia/workspace-629a2327/observer-state.json`. A subsequent read of the public API release endpoint returned the same revision with runtime version `2bf372f6-cfea-43b3-bf00-5be6238d584e`; that reading is distinct from the original recorded deployment proof.

This release includes vendor dependency warnings, selected history undo, direct private product promotion, and explicit Drive trash/restore. Verification included 2,241 Worker tests, eight desktop/mobile browser workflows, frontend checks/build, color lint and Worker bundling. Drive lifecycle tests used controlled Google responses; verification did not trash a production Drive file. The [consumer contract](CURATE_CONSUMER_CONTRACT.md) records IDs, permissions and private/public boundaries.

Integration snapshot, not a combined release:

| Consumer | Exact inspected state | Boundary |
| --- | --- | --- |
| Remote `main` | `629a2327fb8acaa734eb0ceb3061fb8965b4b7ca` | Owned live candidate |
| Claude `curate-section-optimizations-1d5a77` | HEAD `bcd3f5ce597862e707f86f102d4b7453e3cc7dde`, with uncommitted CurateV2 order/UI and test changes | Server-backed v2 Orders; working changes are not part of the release |
| [Samples PR #381](https://github.com/storyoftheleaf/teajia/pull/381) | Open, head `5afc8fc111436291687fe9681d4efdaa592eb9e6`, branch `claude/samples-phone-look` | Phone Samples/Stock UI; not merged |
| Invoice recovery | `e99e0bc85cb287b1a0cadeafb9373fb0323c1230` | Adds `0038_invoice_create_idempotency.sql` and `0039_intake_commit_recovery.sql`; separate candidate |
| Claude `determined-spence-8d898f` | HEAD `629a2327fb8acaa734eb0ceb3061fb8965b4b7ca`, with uncommitted `0040_purchase_order_total_can_be_unknown.sql`, API/schema and test changes | Nullable purchase-order totals; no immutable final candidate yet |

The exact Drive `0038_curate_drive_photo_operations.sql` and invoice recovery migrations were rehearsed against the migration ledger through 0037 in both orders: Drive → invoice → intake, and invoice → intake → Drive. Both passed with zero foreign-key violations. A three-way merge with invoice recovery was clean in all four shared files (`docs/CHANGELOG.md`, `src/lib/api.ts`, `worker/schema.sql`, `worker/src/index.ts`); the merged schema also loaded with all required new columns. Preserve both distinct 0038 filenames and the already-applied Drive migration. This is schema and text-merge evidence, not a full combined API test or deployment. The uncommitted 0040 change was inspected but not included in that rehearsal.

## B. Editorial decisions and work

These are real launch-quality inputs, not engineering substitutions.

- [ ] **Choose editorial references and keeper templates.** Adrian selects 1–3 reference magazines, curates roughly 20 keeper templates, and approves the final editorial layout language before broad publication.
- [ ] **Prepare and publish the interview archive.** Review the existing interviews and imagery, preserve quoted voice, assign contributors/subjects, select pull quotes deliberately, and publish only material that meets the approved editorial standard.
- [ ] **Supply Advise photography.** Select or create approved, owned photographs for the Advise work/portfolio surfaces; do not reintroduce stock-media runtime dependencies or invent documentary imagery.

## C. Optional decisions

These do not block launch unless Adrian explicitly promotes one into section A.

- [ ] **Homepage CTA:** decide whether the homepage needs a persistent explore-the-shop action above the fold while preserving the grounding lines' editorial voice.
- [ ] **Route grammar and `/start`:** decide whether account-route nouns and orphaned `/start` entry points need one explicit linking/renaming pass. Any navigation-label or route change requires confirmation before implementation.
- [ ] **iPhone MCP OAuth:** verify the connected-app OAuth flow on a real iPhone if mobile MCP operation matters for the first operator cohort.
- [ ] **Maps key:** provide and configure a maps API key only if the event map preview is worth activating now.

## Recording evidence

When an item closes, append a short indented evidence note beneath it containing the date, environment/person, and observable result. Link a deployment, screenshot, log, or business record when appropriate, but never paste secrets, OTP values, private customer details, or personal contributor material into this file.

If a check fails, leave it unchecked and link the observed failure to the affected journey in Direction. Do not create another launch checklist.

## Link previews on the live site: 2026-11-28

PR 665 live on www.teajia.com, read with a WhatsApp user agent: the home shell carries "Teajia · A home for tea", Home's two lines and `share/teajia.png` (200, image/png); `/people/<slug>/pay` and `/sit/<code>` carry their own generic previews with `X-Robots-Tag: noindex, nofollow`; `/i/<code>` still redirects to the pay page. A collection fell back to the homepage because its public read took about 3 s against a 2.5 s limit; the follow-up raises the limit for collections and sessions.

- [ ] Paste teajia.com, a collection link and a session link into WhatsApp after the cache clears and confirm each card. _(band: you-required)_
- [ ] On or after 2026-01-09, read Search Console's queries and click rate for the homepage title and description set on 2026-11-28, and change one phrase at a time. [Homepage search text](HOMEPAGE_SEARCH_TEXT.md)

## US checkout update · 24 December 2026

For a new flagship [US request](US_SHIPPING.md), confirm availability and shipping before accepting. The 24-hour hold starts on acceptance. The buyer then sees one total. Local tests cover drafts, revised quotes, free shipping, payment and credit eligibility, old tea-first orders, and the original deadline on retries. These tests use synthetic orders. The earlier PayPal evidence below predates this change.

## US checkout and PayPal acceptance: 2026-11-19

Adrian authorized US-only shipping and live PayPal activation after an actual USD14 Sandbox capture was automatically confirmed against a disposable order. The separate live app authenticated successfully, its receiving merchant ID was read from the existing PayPal Business account, and the three payment webhooks were registered. The owner completed PayPal’s contact-information confirmation personally. Credentials are held in Infisical and must be installed securely on the Worker before activation. No real customer payment was created or charged during acceptance.

At that release, local tests covered US address collection, immediate tea payment for confirmed stock, review holds, separate shipping balances, duplicate receipts, signed webhook confirmation without a browser return, and refusal to dispatch before shipping is confirmed and paid. Customer screenshots marked TEST-PREVIEW use mocked production payment responses. Sandbox acceptance is real provider evidence; mocked live checkout is not evidence of a real-money capture. Production publication is tracked by the immutable release runner, not this checklist.

The outbound rate remains unconfirmed. Continue quoting shipping manually in Orders. Current notification eligibility and recovery are documented in [Shipping payment notifications](SHIPPING_PAYMENT_NOTIFICATIONS.md). Refunds must be performed in PayPal and recorded in Teajia.
