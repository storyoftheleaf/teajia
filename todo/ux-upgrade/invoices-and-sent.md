# UX upgrade: invoices and Everything sent

## Where we are

Adrian picked 2 and 3 (2026-11-29). They are PR 714 (next move on Sent) and PR 716 ("I've paid" on the pay link), both one-way doors waiting for his owner-approved label. He found 1 not intuitive; Fable redid it on top of the same form (live message at the top, one "Send to Sam on WhatsApp · $64" button, 50 g default, WhatsApp number box), now version 1 of the preview, waiting for his try. Still to build with 1 if he picks it: the form in the address, last sold weight from the worker, shop or customer currency first, one message wording in `shared/` for page and agent, `make_invoice` returning `whatsapp_url` and `short_url`.

## The area

- **For:** getting a sale from "they took this" to "the money arrived", and seeing what happened to everything sent.
- **Who:** Adrian on his phone between jobs; a buyer opening a pay link from WhatsApp; another seller on their own account.
- **Main jobs:** make an invoice and send its pay link; confirm a buyer's "I've paid"; see who opened and who still owes; fix a mistake before sending; buy again later.
- **Moments that matter:** the send right after making it; the buyer saying they paid; knowing who still owes.

## What the testers found

**Adrian on his phone**
- Make and send takes about 12 taps: every invoice saves as a Draft, the pay link is hidden until "Accept & Make Order", and "Save + Share" shares a PDF, not the pay link (`QuickInvoiceModal.tsx`, `OrdersView.tsx`).
- The half-filled invoice form is not in the address: Back leaves Sales and loses it.
- Confirming "I've paid" is about 8 taps from Sales; Your Table already does it in 2.
- Everything sent can't confirm or record a payment, has no "still owed" view, and "Waiting on $X" counts part payments in full. Sent is only a small word in Sales, not in the Manage menu.
- `?edit=` only finds invoices among the 50 loaded.
- Agent: `make_invoice` works in one sentence but returns a Draft; no tool edits a line's price; `list_sends` has no still-owed filter; no reminder tool.

**Buyer from WhatsApp**
- Reading what is owed: 0 taps, good.
- No "I've sent payment" on the pay link at all; a signed-out buyer can only go back to WhatsApp.
- Keeping the invoice takes about 7 steps through "Log in" (not sign-up); a second keeper is silently not kept (`PayInvoiceGuide.tsx` swallows the 409).
- Buying again: no "order again"; checkout asks for the address again; Add to cart from the pay link goes to whichever shop is browsed.
- Page tier 'family' still breaks the pay page; the rail lights "tea table" on the pay page.

**Another seller**
- A pay link needs a published profile, which waits on Adrian's approval: a new seller can't get paid until then, and the message that says so has no link.
- The PDF says "TEAJIA / Fine Tea & Wares" and teajia.com for every seller; the invoice form is USD everywhere and never reads the account currency.
- `Number(x) || 0` on shipping and quantity in `QuickInvoiceModal.tsx` (money rule).
- Your Table Invoices has no "new invoice".
- Agent: no tool creates or publishes a profile; `make_invoice` is USD only.

Journey pass (todo/ux-upgrade/journeys.md, PR 708) found the same: Save + Share shares a PDF, no "I've sent payment", a refused invoice save is silent, no "new invoice" on Your Table, Sent hard to find, a voided /i/ code opens the generic not-found page.

## The three upgrades

1. **Make it and send it in one go** (quick win). Need: send the pay link the moment the invoice is made. Interaction: the form's main button becomes "Save and send"; saving mints the pay link and opens a "Send it to Sam · $64" sheet with one Send on WhatsApp (to their number when known) and Copy link. "Save for later" keeps today's draft. 12 taps to 2 after the form. Agent: "Make Sam an invoice for 50 g of the Red Robe and a teapot and give me the WhatsApp link" (`make_invoice`, add a ready `whatsapp_url` to its result).
2. **The next move on every sent invoice** (simpler). Need: settle or chase an invoice from Everything sent without opening it. Interaction: each unpaid invoice card carries one row: "Sam says $64 is sent" with Confirm received, then "Has $64 arrived? Yes, received" (Your Table's two taps); otherwise Remind (WhatsApp with a gentle reminder text) and Paid (record the whole amount after one question). Reported payments rise to the top; a Still owed chip filters. Agent: "Who still owes me, and confirm Sam's payment" (`list_sends` needs an owed filter; `confirm_payment` exists).
3. **"I've paid" on the pay link** (bold). Need: the buyer tells the seller they paid, right where they paid, with no account. Interaction: under the payment details, "Sent it? Let Mei know in one tap" and one button "I've paid $64.00"; it becomes "Thank you. Mei will check it has arrived and write to you." The seller sees "Payment reported, check it". Needs a public claim route keyed by the pay link token. Agent: the seller's side is `list_payment_claims` then `confirm_payment`.

Adrian's pick: 2 and 3; 1 redone with Fable and back in the preview.

## The preview

Link: `https://claude-project-thread-rp6dkq.teajiafinal.pages.dev/ux-preview/invoices` (Now / 1 / 2 / 3). Every API call is answered by `src/pages/preview/uxInvoices/stubApi.ts`; checked at 390 and 1280 with no request to the live API.

## Upgrade 1, round 3: adding teas by code (2026-11-29)

Adrian on round 2: "It looks like the right framework, it doesn't look like the right interface. Also adding the items is very hard... it should have the number somewhere for me, like V1T2. Maybe I can even add it based on that number."

Fable's design, in the preview as version 1 (`InvoiceAddField.tsx` plus the gated lines block in `QuickInvoiceModal.tsx`):
- One field at the end of the lines, "Add a tea: V1T2 or a name". V1T2 plus Enter adds that tea at 50 g (or all that is left); "V3T1 100" adds 100 g; "V1" lists that vendor's teas and stays open; words search names; anything else is "Add ... by hand".
- Each line leads with its code, then the name; 25 / 50 / 100 g chips beside the weight; pieces get minus and plus; price and line total on the next row. No ordinals, no gold dot, no explanation line.
- The "What Sam gets" message moved below Notes; on a phone the footer steps aside while the field is in use.
- To build for real: `/api/sales/eligible-products` returns `short_code` and `vendor_name` (join `products.source_compass_entry_id` to the tea's number and its vendor's code, the same SQL as `curate_find`).
- Placeholder words for Adrian: "Add a tea: V1T2 or a name", "Add a line by hand", "What is it?", "on this invoice", "none left". Open: chips 25/50/100, default 50 g, whether "V1" offers "Add all".

## Round 4: invoice lines as the shop row (Adrian picked option A, 2026-11-29)

Built in the preview as version 1. Each linked line is `TeaLedgerRow` (the shop's row) through `InvoiceLineRow.tsx`, with the shop's `TeaWeighControl` price box and `TeaQuantityPicker` list. Shared parts extended, not copied: `TeaSaveTile.actionLabel` ("Remove"), `TeaLedgerRow.tileAction` and `below`, `TeaWeighControl.onStep` (and the price box opens the list when there is no cart), `buildTeaAmountCells.seller` (5g sample, half a piece, two pieces, all that is left) and `quote` (the line's own flat price), `TeaQuantityPicker.onChooseGrams`, `totalUsd`, `sentence`. The add field is an empty shop row (dashed Add tile, Cormorant input) and its results are shop rows with the code under the year. Pictures of the three options: /mnt/project-files/invoice-options/.
Still open for Adrian: whether invoices follow the shop's price curve ($2 on weighed amounts); cakes need their piece weight set to offer "The cake"; placeholder words "a sample", "broken from the open cake", "all that is left", "Choose an amount for this line.", "Remove".
