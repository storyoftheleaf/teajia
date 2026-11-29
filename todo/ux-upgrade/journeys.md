# Journeys across areas (the whole-site pass)

**Where we are:** the five journeys are mapped from the code on 2026-11-29, with no redesign and no code changed. Next step: give each break below to the area run that owns it (Curate and Stock, Invoices and Sent, Home and the four doors), and put the Other breaks into `TODO.md`. The live site was read signed out only, for one made-up invoice code.

How to read this: each journey lists the areas it crosses, the steps, then the breaks. Each claim cites file:line. "Unconfirmed" means the code did not settle it.

## 1. Buyer: invoice link from WhatsApp to paying to reordering

Areas: the short link (Pages function), the pay page (`/people/:slug/pay`), sign-in, Your Table Orders, the shop.

Steps:
1. The buyer taps `teajia.com/i/<code>`. The bare domain sends them to www, and then the function sends them to the long pay link (`functions/i/[code].ts:31-34`, `shared/invoiceShortLink.ts:49-52`). That is two redirects, and they are quick.
2. The pay page shows "Invoice N · To name · date", the teas as shop rows, the gift line and the payment panel (`src/pages/ProfilePaymentPage.tsx:255-303`).
3. To save it: tap "Log in to save" or Save on any tea. That opens sign-in with the teas shown, using the emailed code (`ProfilePaymentPage.tsx:277-290`, `src/components/profile/PayInvoiceGuide.tsx:20-26`, `src/pages/SignInPage.tsx:39-43`). On the way back, `?keep=1` finishes the save and the scroll place comes back (`PayInvoiceGuide.tsx:76-85`, `src/hooks/useReturnPlace.ts:12-30`).
4. Paying: the payment panel shows the methods (`ProfilePaymentPage.tsx:237-240`).
5. "I've sent payment" is only in Orders (`src/pages/OrderHistoryPage.tsx:132`, `src/pages/OrderDetailPage.tsx:162`) and on `/order/:ref` (`src/pages/OrderStatusPage.tsx:332`).
6. Reordering: the shop marks each tea she bought (`/shop?bought=1`, `PayInvoiceGuide.tsx:100`). The tea's own page gets there through the shop.

Breaks:
- **"I've sent payment" is missing from the pay link itself.** `ProfilePaymentPage.tsx` never imports `ReportPaymentAction` (lines 1-21). A buyer who pays from the WhatsApp link has to save the invoice, open Your Table, tap Orders and find the row. That is three or more taps, and the buyer arrived without an account.
- **The line under the total says "Your teas" and goes to the shop** (`PayInvoiceGuide.tsx:100`), not to the order where Pay and "I've sent payment" live. So the saved invoice is one more hop away.
- **A refused save is silent.** The worker says "This invoice is for another email. Sign in with the email the shop has for you." (`worker/src/payInvoiceKeep.ts:66-67`), but the page drops every error (`PayInvoiceGuide.tsx:70`). The buyer signs in, comes back, and nothing is saved, with no word about why.
- **A shop that keeps payment details private sends a signed-out buyer to the password sign-in.** The gate uses `/signin?returnTo=` with no teaser (`ProfilePaymentPage.tsx:175`). Without a teaser, sign-in opens on the password form (`SignInPage.tsx:43`). The invoice's own path opens on the emailed code. These are two different sign-ins for one invoice.
- **An invoice code that is wrong, voided or deleted opens the site's generic not-found page** (`functions/i/[code].ts:31` falls through, and `src/App.tsx:1367` has no `/i/` route). Checked live with a made-up code: it returned the plain site shell. There is no way to WhatsApp the shop from there.
- **Order detail lists teas as plain names** (`OrderDetailPage.tsx:121-123`). There is no tap from a past order to that tea's page or to buying it again. Reordering means finding the tea in the shop.
- Connector: a buyer has `list_my_orders` (read only, `worker/src/mcpTools/personal.ts:18`). No tool saves an invoice to the buyer's account or reports a payment for the buyer. The seller's side is covered by `list_payment_claims` and `confirm_payment` (`worker/src/mcp.ts:7228,7242`).

## 2. Buyer: collection link to the first order

Areas: the collection link (`/c/:slug`), the shop's tea page over it, sign-up, the public cart, WhatsApp, the order page.

Steps:
1. `/c/:slug` shows the shop's rows for this one person (`src/pages/PublicCollectionPage.tsx:166`).
2. A tea opens as `LinkTeaPage`, kept in the address as `?tea=`. Back closes it (`src/components/shop/useOpenLinkTea.ts:36-58`, `PublicCollectionPage.tsx:378`).
3. Add goes to the shop's cart at the link's price (`PublicCollectionPage.tsx:215-228`, `src/App.tsx:561`).
4. The cart asks for delivery, reply by WhatsApp or email, name, number and the updates box (`src/components/shared/PublicCart.tsx:365-393`). Then "Place order request" (`PublicCart.tsx:417`).
5. Then a second button, "Discuss this order on WhatsApp", or "View order and pay" when there is a payment deadline (`PublicCart.tsx:409-410`).

Breaks:
- **The cart is not a step in the address.** It opens with `setIsCartOpen(true)` (`src/App.tsx:766-768`). On a phone, Back from an open cart leaves the collection page instead of closing the cart.
- **Ordering takes two taps on two screens.** "Place order request" saves it. Then "Discuss this order on WhatsApp" opens WhatsApp, where the buyer must still press send (`PublicCart.tsx:409-417`). A buyer who closes the panel after the first tap has an order the shop never hears about on WhatsApp.
- **Saving from a collection sends a signed-out person to sign-up**, which asks for name, email, password and then a code (`PublicCollectionPage.tsx:245`, `src/pages/SignUpPage.tsx:64-67`). Saving from an invoice sends them to the code-only sign-in (`ProfilePaymentPage.tsx:290`). Two kinds of link make two different ways to join.
- The order made at checkout belongs to a tracking link until the buyer taps "add this order" on `/order/:ref` (`OrderStatusPage.tsx:42`). If they signed up from the collection first, it is unconfirmed whether the order joins their account by itself.
- Connector: the seller has `create_collection`, `share_collection_link`, `list_order_requests` and `convert_order_request`. The buyer has none, which is expected.

## 3. Guest: a host's table link to coming, the sit, the recap, the tea table and the shop

Areas: the table page (`/event/:slug`), the seat sheet, the guest's seat page (`/m/:token`), the host's table (`/account/host/:id`), the thank-you (`/after-sit`), the sit link (`/sit/:code`), the recap (`/event/:slug/recap`), the Tea Table, the shop.

Steps:
1. The host copies the table link or sends it by WhatsApp from the table's head (`src/components/host/HostTableHeader.tsx:23-45`). The link is `/event/<slug>` (`worker/src/hostTable.ts:132`).
2. The guest opens it and taps to take a seat. At the "link" door a name is enough (`src/components/events/RSVPFormSheet.tsx:20`). Signing in from the sheet comes back to the table (`RSVPFormSheet.tsx:221`).
3. The seat page is `/m/<token>` (`src/components/events/EventLanding.tsx:653`).
4. After the table, the host marks who came, then copies each guest's thank-you link one at a time and sends it by hand (`src/components/host/HostTableAfter.tsx:30, 116-130`).
5. The thank-you lists the teas served. Each tea name links to the shop page (`src/components/events/ThanksTeas.tsx:24`).
6. The recap is written in Manage (`HostTableAfter.tsx:50-56` links to `/admin/events/:id?tab=post-session`). The recap page links to the Tea Table (`src/components/sessions/SitRecap.tsx:38`), and its teas are shop rows (`SitRecap.tsx:48`).

Breaks:
- **The seat sheet is not in the address.** `showRSVP` is `useState` (`EventLanding.tsx:223`), and `?rsvp=1` is wiped with `replace` (`EventLanding.tsx:224-231`). Back with the sheet open leaves the table page.
- **The table page shows the recap only once the table is marked closed** (`EventLanding.tsx:420, 771`). A table that has ended but is not closed shows only "Notify me of the next one". The guest reaches a dead end the day after.
- **Signing in from the thank-you loses it.** It says "sign in … then reopen the message from your host" (`src/pages/AfterSitPage.tsx:148`), and returns to a bare `/after-sit`.
- **There are three different after-pages for one sit, and each opens a tea its own way.** `/sit/:code` opens the shop's tea page over the link (`src/pages/SitLinkPage.tsx:165-186`). The thank-you leaves for the shop page (`ThanksTeas.tsx:24`). The recap uses shop rows (`SitRecap.tsx:48`). Only the first follows the rule that a tea opens in `LinkTeaPage`.
- **A host writes the recap in Manage.** The route needs the gather bundle (`src/admin/AdminApp.tsx:276, 590`). Whether a personal host who is not staff has it is unconfirmed. If they do not, "Write the recap" is a dead end for them.
- **Thank-you links go out one guest at a time by copy** (`HostTableAfter.tsx:116-130`). That is two taps for each guest.
- Connector: the host side is covered (`host_table`, `mark_who_came`, `get_guest_thanks_link`, `set_my_recap_on_tea_table`, `record_event_rsvp`, `worker/src/mcpTools/events.ts:1180`). For the guest there is `list_my_tables` and `release_my_seat`, but no tool to take a seat yourself.

## 4. Owner on his phone: Curate to Stock to the shop page to an invoice to sending it

Areas: Curate Library (`/admin/compass`), Stock (`/admin/stock`), the shop tea page, the invoice editor, Sales, Your Table Invoices, WhatsApp.

Steps:
1. On the Library card, Add to Stock makes the Draft product. The button then reads "View in Stock →" (`src/components/TeaCompass/CreateInventoryRecordAction.tsx:19-28`). It goes to `/admin/stock?panel=<id>` (`src/components/TeaCompass/index.tsx:1497`).
2. In Stock on the phone, a row opens the phone tea sheet: the counts, the price and the Shop switch (`src/admin/components/inventory/phone/PhoneTeaSheet.tsx:218-276`). Its tools are taste, journal, history, edit, count and delete (`src/admin/components/InventoryView.tsx:2855`).
3. To invoice: select the tea, then Invoice on the action rail (`InventoryView.tsx:3247`). The invoice editor opens with the tea filled in (`InventoryView.tsx:3463-3475`).
4. The editor's main button is "Save + Share" (`src/admin/components/QuickInvoiceModal.tsx:1078-1088`).
5. The pay link lives in Sales (`OrderPayLink`) and in Your Table Invoices (`src/components/AccountPanel/InvoiceInPlace.tsx`).

Breaks:
- **"Save + Share" shares a PDF, not the pay link.** It builds a PDF and hands it to the phone's share sheet (`QuickInvoiceModal.tsx:565-567, 611-628`). The short pay link that the buyer journey depends on is not offered at the moment of sending. Adrian has to go to Sales or Your Table, find the invoice and send it from there. That is more than two taps, and the buyer gets a file instead of a link.
- **Stock never links to the tea's shop page.** No admin screen links to `/shop/product/` (a search of `src/admin` finds nothing). The phone sheet has "Full page ›" to the editor only (`PhoneTeaSheet.tsx:190`). To see the tea as a buyer sees it, Adrian has to search the shop.
- **The shop tea page has nothing for the owner.** There is no invoice and no edit on it (`src/pages/ProductPage.tsx`, searched for invoice or admin). The step "from the shop page to an invoice" does not exist.
- **The phone tea sheet is not in the address.** `focusedId` is `useState` (`PhoneStockList.tsx:116`), and so is `phoneSheetId` (`src/admin/components/inventory/stock/StockRowEditing.tsx:75`). Back from a tea goes back out of Stock.
- **The invoice editor from Stock is not in the address either** (`InventoryView.tsx:644`), and neither is the one in Sales (`src/admin/components/OrdersView.tsx:191`). Back while writing an invoice leaves the page.
- **Invoicing from the phone sheet takes four or more taps:** close the sheet, start selecting, pick the tea, tap Invoice. The sheet's tools have no Invoice (`InventoryView.tsx:2855`).
- Unconfirmed: whether `?panel=` opens the phone sheet or the full editor on a phone (`InventoryView.tsx:211`).
- Connector: covered end to end (`curate_promote_tea`, `set_tea_visibility`, `make_invoice` returning the pay link, `worker/src/mcpTools/invoiceRequest.ts:504`). The connector already does in one sentence what the phone does in many taps.

## 5. Another seller on their own account: sign up to first sent invoice to Sent

Areas: sign-up, Your Table, Tea Chest or Manage Stock, approval by Adrian, the invoice editor, Sales and Sent.

Steps:
1. Sign up with name, email, password and the emailed code (`SignUpPage.tsx:64-89`). This lands on `/account` (`src/lib/authNavigation.ts:24`).
2. Add teas in the Tea Chest (`src/components/AccountPanel/CellarView.tsx`) or in Manage Stock.
3. Offer a tea for sale. Until Adrian approves the seller, they see "Selling opens once Teajia has approved you." (`shared/personalSeller.ts:2-3`, `src/admin/components/inventory/StockPersonalOffer.tsx:71`).
4. Make an invoice: there is no invoice button in Your Table. Invoices live in Manage Sales or Stock (`QuickInvoiceModal`).
5. See it in Sent: `/admin/sent` (`AdminApp.tsx:600`).

Breaks:
- **A new seller cannot ask to be approved.** The waiting line has no button, and approval is set only on Adrian's platform screen (`src/lib/api.ts:4312`). No connector tool sets it either: `setPersonalSellerApproval` is used only by `worker/src/index.ts`. The seller waits at a dead end until Adrian hears about it some other way.
- **Your Table's Invoices section has no "new invoice".** Its only way out is "All invoices", which goes to `/admin/activity` (`src/components/AccountPanel/InvoicesSection.tsx:165-172`). Whether a personal account passes that route's sell check is unconfirmed (`AdminApp.tsx:277, 601`, `src/components/AccountPanel/index.tsx:238-241`).
- **Sent is hard to find.** It is not in the Manage menu (`src/components/manageNav.ts` has no `sent`). It is reached only by a small "Sent" word in Sales' header (`OrdersView.tsx:529-536`). Your Table does not link to it.
- **A shop account is made only by the platform owner** (`src/admin/views/PlatformAdminView.tsx:829`). "Their own account" is therefore either a personal seller account or a shop Adrian sets up. There is no self-serve shop.
- **The first invoice has the same problem as journey 4:** "Save + Share" makes a PDF, not the pay link (`QuickInvoiceModal.tsx:565-628`).
- Connector: `make_invoice`, `list_sends` and `get_send` cover invoicing and Sent (`worker/src/mcpTools/sendRecords.ts:49,61`). Making a token needs owner tier (`AdminApp.tsx:657`), and whether a personal account has that is unconfirmed. Approval and sign-up have no tool.

## Broken handoffs by area

### Curate and Stock
- The phone tea sheet is not in the address, so Back leaves Stock (`PhoneStockList.tsx:116`, `StockRowEditing.tsx:75`).
- Stock has no link to the tea's shop page (no `/shop/product/` link anywhere in `src/admin`).
- The phone sheet has no Invoice. Invoicing takes four or more taps through select mode (`InventoryView.tsx:2855, 3247`).
- The invoice editor opened from Stock is not in the address (`InventoryView.tsx:644`).
- A new seller who wants to sell is stuck on "Selling opens once Teajia has approved you", with no way to ask (`StockPersonalOffer.tsx:71`).

### Invoices and Sent
- "Save + Share" sends a PDF, not the pay link (`QuickInvoiceModal.tsx:565-628`).
- The pay link has no "I've sent payment" (`ProfilePaymentPage.tsx`; the action exists only in `OrderHistoryPage.tsx:132`, `OrderDetailPage.tsx:162` and `OrderStatusPage.tsx:332`).
- A refused save on the invoice is silent (`PayInvoiceGuide.tsx:70` against `payInvoiceKeep.ts:66-67`).
- "Your teas" goes to the shop, not to the saved order (`PayInvoiceGuide.tsx:100`).
- The pay-details gate opens the password sign-in, while the invoice's own path opens the emailed code (`ProfilePaymentPage.tsx:175`, `SignInPage.tsx:43`).
- A wrong or voided `/i/` code opens the generic not-found page, with no way to reach the shop (`functions/i/[code].ts:31`, `App.tsx:1367`).
- Sent is not in the Manage menu and is not reached from Your Table (`manageNav.ts`, `OrdersView.tsx:529-536`, `InvoicesSection.tsx:165-172`).
- Your Table Invoices has no "new invoice" (`InvoicesSection.tsx:165-172`).
- The invoice editor in Sales is not in the address (`OrdersView.tsx:191`).

### Home and the four doors
- The shop cart is not in the address (`App.tsx:766-768`).
- Ordering is two taps on two screens, with WhatsApp last (`PublicCart.tsx:409-417`).
- Saving from a collection goes to the full sign-up, while saving from an invoice goes to the code sign-in (`PublicCollectionPage.tsx:245`, `ProfilePaymentPage.tsx:290`).
- Order detail does not link its teas to their shop pages, so there is no way to buy again (`OrderDetailPage.tsx:121-123`).
- The owner sees nothing of his own on the shop tea page (`ProductPage.tsx`).
- The Tea Table and the recap open teas as full shop pages (`TeaTablePage.tsx:169`, `SitRecap.tsx:48`). That is fine, but it is not the same as the sit link's `LinkTeaPage`.

### Other (tables and guests; for `TODO.md` unless an area takes them)
- The seat sheet is not in the address (`EventLanding.tsx:223-231`).
- The recap link shows only once the table is closed, so an ended table is a dead end (`EventLanding.tsx:420, 771`).
- Signing in from the thank-you loses it (`AfterSitPage.tsx:148`).
- There are three after-pages for one sit, each opening a tea differently (`SitLinkPage.tsx:186`, `ThanksTeas.tsx:24`, `SitRecap.tsx:48`).
- The recap is written in Manage, behind the gather bundle. Whether personal hosts can reach it is unconfirmed (`HostTableAfter.tsx:50-56`, `AdminApp.tsx:590`).
- Thank-you links are copied one guest at a time (`HostTableAfter.tsx:116-130`).
- Seller approval has no request and no connector tool (`api.ts:4312`, `worker/src/personalSellerApproval.ts`).
- No connector tool lets a guest take a seat, a buyer save an invoice, or a buyer report a payment.
