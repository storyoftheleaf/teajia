# The shared parts: look here before building anything

Teajia is one connected system. Every screen is built from the same shared
parts, so when Adrian tunes one of them (the photo editor, the shop's tea
page, the cart) the change lands everywhere at once. This file is the list of
those parts and where each one lives. (Adrian, 2026-11-27: "I would rather
have it be one module that everything links to and as I update that module it
updates site-wide.")

## The rule

1. **Before building a screen, part or feature, find it here first**, then
   search the code (`rg -l "<what it does>" src`) for anything that already
   does the job.
2. **Use the shared part.** If it is close but not quite right, extend the
   shared part (a new prop, a slot, an option) so every page gets the change.
   Never copy it into your feature and edit the copy.
3. **Show the original with an add-on on top**, never a rebuild of its
   content. A page that needs to show a tea opens the shop's own tea card and
   adds its one extra thing through a slot (see "A tea, as the shop shows
   it" below).
4. **A new shared part goes in this file** in the same commit that makes it.
5. **Something unused leaves.** A shared part nothing imports is deleted, so
   this list and the code agree.

The `review-pr` skill checks every pull request against this file (step 2b).
`src/admin/guards/onePhotoEditor.test.ts` fails a build that adds a second
cropper or a photo picker that skips the editor.

## Photos

| Need | Use | Lives in |
|---|---|---|
| Anyone adds a photo: crop, drag, zoom, straighten, turn, light and colour | `usePhotoEditor()`: `editPhoto(file)` / `editPhotos(files)` and render `{photoEditor}` | `src/components/shared/usePhotoEditor.tsx` |
| Hold a line and drag it up or down to set the order | `useDragReorder(keys, onReorder)`: spread `itemProps(key)` on each line; `inSavedOrder` and `moveKey` apply and move a saved order | `src/components/shared/useDragReorder.ts` |
| A link a person passes on themselves: Send on WhatsApp (the link written in, they pick who) and Copy link | `ShareLinkRow` | `src/components/shared/ShareLinkRow.tsx`, on a session's invitation and its seat sheet |
| The editor itself (only reach for it when the hook can't do it, such as reframing a photo already saved) | `SquareCropModal` | `src/components/shared/SquareCropModal.tsx` |
| Open on the face | automatic for fixed shapes; the `centreFace` option | `src/components/shared/usePhotoEditor.tsx`, finder in `src/lib/faceFrame.ts` |
| A photo shown at its own shape (events, posts, teaware, shop photos) | `editPhoto(file, { freeShape: true })` | same hook |
| Any photo area on a page (home doors, Start here, About, Lessons, Advise, Read stories): Adrian drops a photo from Photos onto it, sets its focus dot, and edits it; the site file shows until he does | `EditablePhoto` (`slot`, `defaultPhoto`, `fill`, `compact` for a small thumbnail, `readOnly` inside a link) in a `StoryEditProvider` with `StoryEditorBar`; a row that is a link becomes a plain box while editing (`useLiveStoryEdit()`) | `src/pages/read/EditablePhoto.tsx`, `src/pages/read/storyEdit.tsx` |
| The point that must stay in view: a ring on the whole photo, tap, drag or arrow keys | `FocusPicker`, `focusToCss`, `cssToFocus` | `src/components/shared/FocusPicker.tsx` |
| Light, Contrast, Warmth and Colour in the editor (one colour matrix for preview and saved picture) | `PhotoAdjust`, `adjustMatrix`, `applyAdjust`; saved on the frame as `adjust` | `src/lib/photoAdjust.ts` |
| A person's photograph: thumbnail, zoom, shape choice, Crop | `PhotographThumb`, `PhotographZoom`, `PhotographShapeChoice`, `PhotographCrop` | `src/components/shared/Photographs.tsx` |
| Where a staff-placed photo is uploaded to: a tea's photo goes under the shop's products; a person's portrait, face or gallery picture (Manage) goes under that person, handed to the editor by `PhotoUploadContext` | `personPhotoUploader(personId)`, `PhotoUploadContext`, `usePhotoUploader`; server side `uploadImageKey` | `src/admin/components/contributorEditor/photoUpload.ts`, `worker/src/uploadImageKey.ts` |
| Crop maths, framed output size | `cropToSquareBlob`, `framedOutputSize` | `src/lib/cropImage.ts` |
| Any stored image URL | `mediaUrl(url)` | `src/lib/mediaUrl.ts` |
| Shrinking before upload | `compressImage` | `src/lib/imageCompressor.ts` |
| A YouTube film or Instagram reel: thumbnail, play button, embed loads on tap from youtube-nocookie; `play` starts it from a button elsewhere. Read stories place one with a `film` block | `VideoEmbed` (`videoId` or `instagramId`) | `src/components/shared/VideoEmbed.tsx` |

Photos the shop's analysis reads whole (package scans, imports, receipts,
evidence) skip the editor; the guard above lists each one with its reason.

## What a pasted link shows

| Need | Use | Lives in |
|---|---|---|
| The site's title, line, preview picture and Instagram address | `SITE_TITLE`, `SITE_DESCRIPTION`, `SITE_PREVIEW_IMAGE_PATH`, `INSTAGRAM_URL` (index.html carries the same words; a test holds them together) | `src/lib/siteMeta.ts` |
| A page's own preview for chat apps and search (Read, articles, products, collections, sessions, invoices, sits, /mcp) | one more branch in the edge function, and its path in `public/_routes.json` | `functions/_middleware.ts` |
| A preview picture | one more entry in `CARDS`, then `npm run share:site` | `scripts/share-site-cards.mjs` |

## A tea, as the shop shows it

| Need | Use | Lives in |
|---|---|---|
| A tea's full page or card: photo, facts, writing, tasting, amount, Add | `AlcoveCard` (and `ProductDetailContent`) | `src/components/shop/AlcoveCard.tsx`, parts in `src/components/shop/alcove/` |
| The same card over the current page | `AlcoveModal` | `src/components/shop/AlcoveModal.tsx` |
| **The shop's own tea page with an add-on on top** (the pattern for any other page that shows a tea) | `LinkTeaPage` with `top`, `footer`, `yoursLine`; it renders `ProductPage` itself | `src/components/shop/LinkTeaPage.tsx`, used by `PublicCollectionPage` and `PayInvoiceTeas` |
| The shop's card with a page's own footer instead of the shop's Add | `AlcoveCard` / `AlcoveModal` with `linkFooter` | `src/components/shop/AlcoveCard.tsx` |
| A tea on a private link (collection, invoice): photo, meta line, Wisdom writing | `useLinkTeaWriting`, `LinkTeaPhoto`, `LinkTeaEntry`, `linkTeaInventoryItem`, `useOpenLinkTea` | `src/components/shop/linkTea.tsx` (the plain item in `linkTeaItem.ts`, so pages that need only it skip the Wisdom writing), `useOpenLinkTea.ts` |
| A Curate or Stock record shown as the shop's card | `productToInventoryItem` then `AlcoveCard` | `src/admin/utils.ts`, `src/admin/components/TeaDetailsModal.tsx` |
| A tea's code (V1T12, V13O2 for teaware) that opens the tea when tapped, on Curate's Library cards, Stock's rows (laptop and phone) and the count bar | `TeaCodeButton`; the code itself from `useTeaShortCode(product)` (pure `teaShortCodeOf`) | `src/components/shared/TeaCodeButton.tsx`, `src/admin/hooks/useTeaShortCode.ts` |
| The facts box under a tea's photos: region large and centred, the places above it, the Chinese name, then two figures (the year, and the plant that sets it apart via `plantFigure()`, or the form), then for a tea one line built from the records by `teaIntroduction()` (kind, place, plant, what the name words mean) that carries the facts as links (no ledger; teaware keeps the ledger), then the `cup` slot | `TeaFactsBox` | `src/components/shop/TeaFactsBox.tsx` |
| The tasting place that closes a tea's facts box: "In the cup" (the shop's own tasting, then words two or more tasters found, via `cupWords()`), and Add your tasting | `TeaCup` | `src/components/shop/TeaCup.tsx` |
| The notes above a tea's facts (his note folded to three lines, his name linking to his page, taste words, then guests' quotes) | `AlcoveCharacterBand` `part="lot"` (renders `TeaNotes`) | `src/components/shop/alcove/AlcoveCharacterBand.tsx` |
| Guest words the shop published for a tea; `foldAfter` folds the rest behind "More notes", `bare` drops the frame | `ProductImpressions`, `useProductImpressions` | `src/components/shop/ProductImpressions.tsx` |
| Who signs the shop's own notes and where his page is | `CURATOR` | `src/lib/curator.ts` |
| How deep a tea page goes: a section's line, paragraph and why, what opens under a marked term, and which whys open by themselves to fill the 200 to 400 word span | `deeperFor`, `openOnLoad`, `ABOUT_WORDS`, `isExtraDepth` | `src/wisdom/reference/depths.ts` |
| The heading over "what people often notice" on a tea page ("<kind> in general"), from a kind name or a Wisdom label | `styleInGeneral`, `teaPageLabel` | `src/wisdom/reference/noticeHeading.ts` |
| The type illustration when a tea has no photo | `TeaPlaceholder` | `src/components/shop/TeaPlaceholder.tsx` |
| Teaware's card | `TeawareAlcoveCard`, `TeawareGlyph` | `src/components/shop/` |
| Where a tea sits (its own kind, or under a type) from its name, so every surface agrees | `teaPlacement`, `namePagesFor`, `ownKindLabel` | `src/wisdom/reference/teaPlacement.ts`, `src/components/shop/productDetailFields.tsx`; read by `listingFacts` |
| A tea's writing (types, places, producers) | the Wisdom Base, never text written on the page | `docs/TEA_WISDOM_BASE.md` |
| A tea on a list or order | `TeaCard`, `TeaCardTitle`, `TeaCardMetric`, `TeaCardControlRow` | `src/components/tea/TeaCard.tsx` |
| One quiet guide line on top of a tea card: what the tea waits for, and its one action as a gold word (a button or a link); `lead` lights the card's own Reject and Want pair or its cup as the action instead of adding a word. `TeaCard` takes it as `guide`; the Library card (`BrowseCard`) takes a `guide` step and draws it, which is how Waiting shows a tea as its real Library card. A step may carry `below` (choices drawn under the sentence) and `answer` (drawn where the card's own pair is) | `TeaCardGuide`, `TeaCardGuideStep` | `src/components/tea/TeaCard.tsx` |
| Tea identity as a framed card at the top of an admin panel | `TeaPanelSummary` | `src/components/tea/TeaPanelSummary.tsx` |

A page that needs a tea's description opens the shop's own page through
`LinkTeaPage` (or the card through `AlcoveModal`) and adds only its extra
through `top` or `footer`. If the slot it needs does not exist, add the slot
there, so the shop page keeps being the one place the tea is drawn.

## Prices, amounts, the cart

| Need | Use | Lives in |
|---|---|---|
| A price in the viewer's currency | `useShopPrice()` | `src/components/shop/shopPrice.ts` |
| Currency names and aliases (CNY is `Yuan`, TWD is `NT`) | `canonicalCurrency`, `knownCurrency`, `rateToUsd` | `src/lib/currency.ts` |
| Freight, markup, cost guard (server) | `shippingRate.ts`, `markup.ts`, `costCurrency.ts` | `worker/src/`; read `docs/claude/money.md` |
| Price rounding (both builds) | `roundPriceUp` in `src/lib/markup.ts` | every worked-out retail price, rounded up to the cent; `worker/src/productPricing.ts` and `src/admin/utils.ts` read it |
| An admin number field | `enteredNumber()`, `enteredCostCell()` | `src/admin/productUpdatePayload.ts` |
| Taking poured grams out of stock from where the tea is used: the Pour number pad, and the one Pour button that opens it on a table, a tea space or a session (`pourPath`) | `PourView` (pad and shelf); `TablePourLink`, `SpacePourLink`, `SessionPourLink` | `src/admin/views/PourView.tsx`, `src/components/host/PourLink.tsx` |
| Changing a tea's stock in Manage (receive, use, gift, waste, recount, transfer), at a storage place or not | `StockMovementPanel` (one door, through `POST /api/products/:id/movements`) | `src/admin/components/inventory/StockMovementPanel.tsx` |
| Where each tea on an invoice is taken from (the chosen place, else the one holding most), one tap to change until paid | `InvoiceStockPlaces` (Orders sheet, Your Table invoice), `GET /api/invoices/:id/stock-places`, rule `placeHoldingMost`/`takeForSale` in `shared/stockSplit.ts` | `src/admin/components/inventory/InvoiceStockPlaces.tsx` |
| Undo the tea's latest stock change for 15 minutes after it (same amount back, same place) | `StockUndoLine` inside `StockMovementPanel`, rule in `shared/stockUndo.ts`, `POST /api/stock-movements/:id/undo` | `src/admin/components/inventory/StockUndoLine.tsx` |
| Where a tea's stock is kept: the one total split privately by the shop's own places | `StockPlacesSection` (in the stock panel); the arithmetic `shared/stockSplit.ts`; server rules and every write `worker/src/stockPlaces.ts` | `src/admin/components/inventory/StockPlacesSection.tsx` |
| Suppliers matching what is typed in Stock's search, under the field (laptop field and phone line) | `SourceSuggestions` | `src/admin/components/inventory/stock/SourceSuggestions.tsx` |
| Stock's phone list: groups in a two-line rail that folds away (kept on the device), supplier line, tea rows; optional `codeOf` (T code small on the row's second line), `sheet` (the open tea sheet held by the caller, for the address) and `sheetCount` (passed to the sheet) | `PhoneStockList` | `src/admin/components/inventory/phone/PhoneStockList.tsx` |
| The phone tea sheet: name, kind, supplier, Shelf with minus, the count and plus, Year, price, cost, Shop; optional `readCount` (the On the shelf line reads a sum or a place word and says the result under it) and `countStep` (that line as a step) | `PhoneTeaSheet` | `src/admin/components/inventory/phone/PhoneTeaSheet.tsx` |
| Count mode: type, Enter, the next tea; one recount a tea | `StockCountBar`; optional `phone` (above the bottom bar), `rows` (what a tea's line is), `readAmount` (sums and place words) and `onAt` (the tea counted, for the address) | `src/admin/components/inventory/stock/StockCount.tsx` |
| Stock's View options sheet | `StockViewOptions`; optional `onCount` (a Count row that starts Count mode) | `src/admin/components/inventory/stock/StockViewOptions.tsx` |
| Choosing grams or packs and adding to the cart; a seller choosing an invoice line's amount (`onChooseGrams` on the picker adds a 5 g sample, half a piece, two pieces and all that is left; `onStep` on the control) | `TeaQuantityPicker`, `TeaWeighControl` | `src/components/shop/` |
| Making an invoice on one page (`QuickInvoiceModal`): the teas by type or seller as tiles three a row, the open shelf drawn as Stock's room with a strip of the other tiles above it and All first; one line of the invoice that opens in place; the words line; opening an unpaid invoice by its number and adding to it (its number and pay link stay) | `InvoiceTeaGrid` (`invoiceTeaGroups`), `InvoiceLineStrip`, `InvoiceWordsLine` (`readInvoiceWords`, which finds a tea by code V1T2, vendor V1 or name with `invoiceAddMatches`), `OpenInvoiceSheet`; amounts from `invoiceAmountOptions` | `src/admin/components/`; the next number `GET /api/invoices/next-number` |
| What an amount of a tea costs at any rate, exactly as the cart prices it | `teaAmountTotalUsd` | `src/lib/shopPurchase.ts` |
| The cart's contents and actions | the cart in the store | `src/lib/store.ts` |
| An invoice's pay link to hand to someone (short, `teajia.com/i/<number>-<12 of the token>`) | `short_url` on the invoice's `payment`; built by `invoiceShortPath()` | `shared/invoiceShortLink.ts` |
| The cart panel (shop, owner order, buying basket, in process) | `CartPanel` with `mode` | `src/components/shared/CartPanel.tsx` (`PublicCart`, `AdminCart`, `BuyingBasket`, `InProcess` sit behind it) |
| One cart line | `CartItemRow` | `src/components/shared/CartItem.tsx` |
| The cart pill and the "added" moment | `CartIndicator`, `CartToast`, `CartFlyAnimation` | `src/components/shared/` |
| Send saved teas as a collection, or make one from the Likes shelf's "New" (`startOpen`, `onMade`, `onClose`) | `SendAsCollection` | `src/components/shop/SendAsCollection.tsx` |
| The signed-in person's own collections, and the teas in one of them | `useMyCollections`, `useCollectionProductIds` | `src/hooks/useMyCollections.ts` |
| Which shelf column a product's stock lives in (grams for tea, whole pieces for teaware), and its ledger unit; every fill, void and MCP fulfil asks here | `stockUnitOf`, `isNegativeStockError` | `worker/src/stockUnit.ts` |
| Returning a voided invoice's stock to the shelf (grams for tea, pieces for teaware) | `voidStockReturnStatements` | `worker/src/voidStockReturn.ts`; both void doors use it |
| Back and Forward return to the reader's place on a page (any route, keyed by the history entry; waits for late-loading words and photos) | `restoreWindowScroll`; `useRouteScroll` (every route, from `App.tsx`); `useScrollRestoration` for a page's own saved place | `src/lib/restoreWindowScroll.ts` |
| Collection cart prices (server) | `collectionCart.ts` | `worker/src/collectionCart.ts` |
| What happened to a sent invoice or collection link (opened, teas looked at, saved, tasted, ordered, paid) | `SendRecordPanel` (Manage; `plain` inside a sheet), `sendsApi`; record a moment with `recordLinkSignal` | `src/admin/components/SendRecordPanel.tsx`, `src/lib/sendsApi.ts`, `worker/src/sendRecords.ts` |
| A framed index in Manage, as Everything sent and Sales set their lists: one row (the shop's tile, a name in the display face, a figure, a line of what happened, a state) and what goes round it | `IndexRow` (the whole look of a row; `onToggle` opens it, `nameLink` is a way through to the name's own page, `press` and `aside` hold words to press beside it), `Figure`, `Settled`, `IndexFrame`, `GroupHead`, `SubHead` (with `onFold` a settled group put away until pressed), `Book` with `SheetUnder` (the sheet beside the index on a wide screen, under its row on a phone), `useIsWide`; one sheet that keeps what is typed while it moves between the two places `useSheetHost` with `SheetSlot` | `src/admin/components/IndexRow.tsx` |
| The groups of a long index as words to jump by, each with its count | `JumpLine` | `src/admin/components/IndexRow.tsx` |
| One thing written out the way an invoice reads, beside the index or under its row | `Sheet` (the `next` band holds the move on something that waits; `titleLink` leads to the person's page), `SheetSection`, `SheetLine`, `SheetFoot`; an action as a word `ActionWord`, the one boxed control `BoxAction` | `src/admin/components/Sheet.tsx` |
| Something did not go through: the sentence, then "Try again". The one failure line in Sales | `Trouble` | `src/admin/components/Sheet.tsx` |
| The theme's name where there may be no provider (a part rendered alone in a test) | `useThemeName` | `src/context/ThemeContext.tsx` |
| Sales (`/admin/activity`): Waiting, Orders, Wholesale and the Ledger, all in the framed index and the sheet | `ActivityView`; `PendingView` (what waits, with the RSVP sheet), `TeaCreditSection`, `OrdersView` (the index and the invoice sheet), `WholesaleOrdersList`, `RecordsView` (Archive, Log, Stock Ledger); approve, waitlist or deny one RSVP `useRsvpDecision` | `src/admin/components/ActivityView.tsx`, `PendingView.tsx`, `TeaCreditSection.tsx`, `OrdersView.tsx`, `SoldItemsView.tsx`, `ApprovalCard.tsx`, `src/admin/views/WholesaleOrdersList.tsx` |
| Everything sent (`/admin/sent`): the index and the sheet beside it | `SentView`; one index row `SentIndexRow` (a caller of `IndexRow`); one send written out with its actions and the `nextMove` slot `SendSheet` (a caller of `Sheet`), filled by `SendNextMove` (confirm, remind, paid); the states in words `sendStates`; its small type `sendType` | `src/admin/views/SentView.tsx`, `src/admin/components/SentIndexRow.tsx`, `SendSheet.tsx`, `sendStates.ts`, `sendType.tsx` |
| The shop's small framed tile on a row: a year, a kind or a word, over Save (or another word, `actionLabel`, such as an invoice's Remove) or over a `caption` on a tile that does not save | `TeaSaveTile` | `src/components/shop/TeaSaveTile.tsx` |
| Today, on Your Table's "Your shop" for the owner tier (`/admin/dashboard` redirects to `/account`): what waits on the owner in groups (payments, to send, requests, orders to finish, refunds, to count, Curate as one line of to taste, arrivals and to decide opening its Waiting groups, running low), three a group with a "more" line, longest first, each row carrying its one move (confirm a report, take stock, mark sent, make order, accept, set price, refund, count) with one question under the row before a move that cannot be undone; a tapped row opens under itself (an order through `InvoiceInPlace`, whose Edit invoice opens `EditOrderModal` over the list via `onEdit`; a request with its teas, words, WhatsApp reply and Close); teas to count sit one line a supplier (or kind, `?count_by=type`) with a Count that walks them on Stock's own `StockCountBar`, asked by `needsCount` (`groupStock.ts`), which is Stock's own uncounted rule `isUnchecked` plus teas marked to check and teas on sale with no amount; the numbers (sales chart loaded only when its fold opens), people to reconnect with, teas worth revisiting and stock value fold one line each (`?fold=`) | `ShopWaiting` (the list with the shop's teas to count and running low) and `ShopFolds`; the list `TodayList`; the chart `SalesChart`; its words and questions `todayWords` (reads the facts `GET /api/attention` sends with each item) | `src/admin/components/today/ShopToday.tsx`, `TodayList.tsx`, `SalesChart.tsx`, `todayWords.ts` |
| Your Table itself, the Ledger (one page that grows by what the person does: the site, their shop, hosting, then their own seats, orders, sits, teas kept and journal); a block whose contents have a full page wears its label as the door (`LedgerBlock` `to`, or `onOpen` for a door that acts first, as the Tea Chest heading opening Stock's Tea chest side through `useOpenTeaChestStock`) | `LedgerView`; its rows, labels, door lines and tea photographs `LedgerRow`, `LedgerBlock`, `LedgerDoors`, `LedgerTeas` | `src/components/AccountPanel/ledger/` |
| A person's own seats at every table, next and past | `fetchMySeats()` (`GET /api/me/seats`), key `MY_SEATS_KEY` | `worker/src/mySeats.ts`, `src/lib/mySeatsApi.ts`, `src/lib/mySeatsTypes.ts` |
| Your sits (`/account/sits`, what Journey became): the tables a person sat at in the Ledger's own rows, their private sits and hosted tables, saved setups, private reflections, and the words and teas from those tables; `/account/journey` sends here | `YourSitsPage`, composing `MemberSitsJourney`, `KeptSetupsArchive`, `SessionReflectionArchive` and `LedgerBlock` / `LedgerRow` | `src/pages/YourSitsPage.tsx`, `src/components/account/` |
| Settings (`/account/settings`), the one page: the You step for everyone (details, sign-in, appearance, email answers, then Your page), and for the owner tier a Your shop step (`?step=shop`) that is one door to the shop's settings in Manage | `AccountSettingsPage`; Your page, the public profile editor (`/account/profile` sends to `#your-page`) `YourPage` | `src/pages/AccountSettingsPage.tsx`, `src/components/profile/YourPage.tsx` |
| A seller's waiting invoices in Your Table: the sum owed, a report confirmed on its row, an invoice opened in place; on the Ledger (`openOnly`) only the invoices still open, its heading opening Sales Sent for the rest | `InvoicesSection` (it composes `OrderPayLink`, `SendRecordPanel` and `OrderPaymentsPanel`; never a second payments form); one invoice row as they read it `waitingInvoiceOf` | `src/components/AccountPanel/InvoicesSection.tsx`, `InvoiceInPlace.tsx`, `invoicesWaiting.ts` |
| An address into Everything sent: one invoice, one invoice with its delete question asked, the paid invoices | `sentInvoicePath(id, 'delete'?)`, `SENT_PAID_PATH` | `src/lib/sentPaths.ts` |
| Mark paid: the seller's one tap that settles what an invoice still owes (confirms the buyer's fitting reports, records the rest). On every place a seller sees their own invoice: its pay link, each row of Everything sent, each waiting invoice in Your Table, and the invoice itself (the Payments panel `OrderPaymentsPanel`, in Sales and opened in place) | `MarkPaidButton` (`invoiceId`, or `payLink` on the pay page) | `src/components/shared/MarkPaidButton.tsx`; server `POST /api/invoices/:id/mark-paid` and `POST /api/public/people/:slug/pay-access/mark-paid`, both `settleInvoiceAsPaid` in `worker/src/index.ts` |
| Fixing an invoice: name, date, notes, lines, prices, discount, shipping (any account that sells; opens from Sales as `?edit=<id>`) | `EditOrderModal` | `src/admin/components/EditOrderModal.tsx`; server `PUT /api/invoices/:id/details` and `/items`, edit words in `worker/src/invoiceEdit.ts` |

There is one cart. A collection's or invoice's Add goes into it.

## Tasting

| Need | Use | Lives in |
|---|---|---|
| A tasting, or a longer continuation | `TastingSession` | `src/components/tasting/TastingSession.tsx` |
| The impression fields | `YourImpression` | `src/components/tasting/YourImpression.tsx` |
| The tasting a tea shows (owner, community, source) | `useProductTasting` | `src/hooks/useProductTasting.ts` |
| Tasting photographs | `TastingPhotographRow` | `src/components/tasting/TastingPhotographRow.tsx` |
| A table's hours and its plan (Adrian, 2026-12-15, "From and until"): the hour line opens "It begins at" (six warm hours) and "and ends at" (1, 1½, 2 or 3 hours, or another time); the line reads as a range (`rangeWords`). The plan is optional, on a quiet "A plan, if you like" line: a few moments, each a time and a few words (ready made: arrive and settle, first tea, a last cup), or "Guests may come and go", with when those pouring arrive by. A table with an end and no plan simply ends (`kind` null). Shown on the guest page and, to someone asked to pour, on the pour invite (`pourer`, `pourersBy`) | `PlanTray`, `GatheringTimingShown`, `timingPayload`, `readyMoments`, `planWords`; words `rangeWords`, `clockPlus`, `TABLE_LENGTHS`, `flowWords`, `flowMoments` | `src/components/host/tableCard/GatheringTiming.tsx`, `src/lib/tableWords.ts`; server `worker/src/gatheringTiming.ts` (`PUT /api/me/tables/:id/timing`) |
| Asking someone to share their teas at a gathering (Adrian, 2026-12-13): the host makes a link per person, sees each answer and the hours they locked in, takes one back; the person opens it, says yes with their hours and an email code, or not this time | `PourInvites`, `pourerWords`; the invite page `PourInvitePage` (`firstWindow`, `windowProblem`) | `src/components/host/PourInvites.tsx` (Guests part of `/account/host/:id`), `src/pages/PourInvitePage.tsx` at `/pour/:token`; server `worker/src/gatheringPourers.ts`; a yes joins the guest page's "Pouring:" line |
| Your place on Your Table (Adrian, 2026-12-13): the gatherings someone said yes to pour at, then the one next useful step (a tea, who they are), each with why, nothing counted; under each gathering the teas they bring (`PouringTeas`): a name (matched to their Tea Chest), and on each tea the door "Would you like guests to be able to buy this?" that alone asks for a price, grams and WhatsApp (`offerWords`) | `YourPlace`, `placeSteps`, `pouringMeta` | `src/components/AccountPanel/ledger/YourPlace.tsx` (top of the Ledger's own column); server `GET /api/me/pouring` (`readMyPourings`, `worker/src/gatheringPourers.ts`); steps read `usePersonReadiness` |
| A guest asks the host for a tea (from their seat link) | `AskForATea` | `src/components/events/AskForATea.tsx` |
| A session's invitation as one pass: photo, when, where, host, seats taken, the ask under a tear line | `InvitationPass`, `SeatDots` | `src/components/events/InvitationPass.tsx` |
| The ask for a seat on a page, not in a sheet (name, WhatsApp, opt-in, sign-in) | `RSVPFormSheet` with `inline` | `src/components/events/RSVPFormSheet.tsx` |
| A phone number a person types (country picker, then the number; value is the whole number) | `PhoneNumberInput` | `src/components/shared/PhoneNumberInput.tsx` |
| Country calling codes for a phone field (list, the browser's region) | `DIAL_COUNTRIES`, `guessDialCountry`, `dialCountryFor` | `src/lib/dialCodes.ts` |
| The guest's own pass once asked: seat state, bring someone, keep it in the account | `YourPass` | `src/components/events/YourPass.tsx` |
| The teas of a sit (sit link, after-sit page; `look="cards"` on the Tea table draws each as a porcelain card, `SessionTeaCard`: picture, name, characters, then Taste, Save (held for collections) and Order, or Ask the pourer for a tea not for sale, no price; with `host` the teas group under each pourer when more than one poured, `byPourer`): each poured tea in the shop's own row (`SessionTeaRow` on `TeaLedgerRow`): Save plate (hold for collections), name, kind and place, price box, and a quiet Taste (`onTaste`, opens the tea's page on its tasting, `useOpenLinkTea` `open(id, { taste: true })`); a tap on the row opens the shop's own page over the page; a tea with no shop row shows by name with "Brought by" and, when its pourer offered it, `AskAboutTea` with the price and "Ask {name}" on WhatsApp | `SessionTeas`, `AskAboutTea` | `src/components/sessions/SessionTeas.tsx`, `src/components/sessions/SessionTeaRow.tsx` |
| After the sit: the teas served in the shop's own rows (`SessionTeas`, from the recap's `served`), Save in place of the old Keep, a note, the Guest Book and photos, opened by a host's thank-you link (`/after-sit`) and by the guest's own seat link (`/m/<token>`) once the host marked them as come to a finished sit; a seat no account holds yet (asked with a name and a number) offers Keep this sit, which opens the email code and links the seat to her account on the way back (`POST /api/after-sit/claim`, `linkAfterSitSeat`; the pass does the same from `POST /api/rsvp/:token/keep`, and both carry her name and number into an empty account with `carrySeatContact`) | `AfterSitContent`; `afterSitFromSeat`; `keepSitInAccount` | `src/pages/AfterSitPage.tsx`, `src/lib/afterSitAccess.ts`, `worker/src/afterSitAccess.ts` |
| The host answers guests' tea requests (Manage > Events > Tea menu) | `GuestTeaRequests` | `src/admin/components/GuestTeaRequests.tsx` |

The interactive reference for cards, panels and tasting is `/preview/tea-ui/`
(`npm run dev:test`), described in
[DESIGN_SYSTEM.md](DESIGN_SYSTEM.md#tea-cards-detail-panels-and-tasting).

## Sign in, sign up, and coming back

| Need | Use | Lives in |
|---|---|---|
| A link to sign in or sign up that brings the person back | `authPagePath('signin' \| 'signup', returnTo)` | `src/lib/authNavigation.ts` |
| Coming back to the tasting after joining | `tastingReturnPath` | same file |
| Continue with Google | `${API_URL}/api/auth/google?return=<path>` | `SignInPage.tsx`, `SignUpPage.tsx` |
| Who is signed in | `useAuth()` | `src/hooks/useAuth.ts` |
| The teas an invoice sent someone to keep, at the head of sign-in and sign-up | `KeepTeaserHead` with `keepTeaserFor(destination)` | `src/components/auth/KeepTeaserHead.tsx`, `src/lib/keepTeaser.ts` |
| An invoice's teas as one row a tea (two packs added up) | `invoiceKeepTeas(lines)` | `src/components/profile/PayInvoiceGuide.tsx` |
| Asking whether Teajia or a host may email someone about tea (a box, its words, the saved answer) | `EmailConsentBox`, words in `src/lib/emailConsent.ts`, `emailConsentApi`; senders ask `mayEmailAboutTea` | `src/components/shared/EmailConsentBox.tsx`, `src/lib/emailConsentApi.ts`, `worker/src/emailConsent.ts` |

Never write `/signin?returnTo=...` by hand.

## Page frame, navigation, history

| Need | Use | Lives in |
|---|---|---|
| The words on the rail and the bottom bar | `navSections` (ask Adrian before changing) | `src/components/navSections.ts` |
| Manage rooms | `manageNav` | `src/components/manageNav.ts` |
| The fade behind the phone's bottom bars (the page's ground rising behind the capsule, taller under the bar's upper storey) | `.edge-fade`, mounted once beside `BottomTabBar`; its reach is `--edge-fade-reach` | `src/App.tsx`, `src/styles/card-utilities.css` |
| The phone bottom bar's upper bar: a second capsule of the navigation's exact shape (same width, round ends and keyline), 8px above it (`--nav-storey-gap`), in the price list's dark ground; the navigation capsule stays whole; the fade, footer and cart toast clear it by `--nav-storey-top` | `.nav-storey` (phone only); used by the order bar and the shop's search line, never a second storey | `src/styles/card-utilities.css`, sizes in `src/styles/tokens.css` (`--nav-storey-*`) |
| A shop page's order bar: on a phone the storey's one line of type (keep and share, amount opening the price list, total, Add as a gold field filling the bar's round right end; "Add" alone under 375px); on the desk the long bar. No stock line on the bar; the session-reserve sentence is in the opened price list | `AlcoveCommerceFooter` `variant="docked"` with `onChooseAmount`, inside `ProductDetailLayout`'s `order` slot (`.commerce-dock.nav-storey`) | `src/components/shop/alcove/AlcoveCommerceFooter.tsx`, `src/components/shop/ProductDetailLayout.tsx` |
| The shop's search line on a phone ("Search the shop" and the filter glyph, in the bar's storey): opens the shelf's own search or the site's search, and the filters drawer | `ShopBar` (drawn with its `head`; `head.find` opens the site's search) | `src/components/shop/ShopBar.tsx` |
| The foot of every page but Home: photograph, Teajia's line, "Come to a table", the four sections' pages on the desk, About / Start here / Instagram / Write to us, Privacy and Manage | `Footer` (section words and shelves come from `navSections.ts`) | `src/components/shared/Footer.tsx` |
| A Read room (Stories, Lessons, Wisdom): the top bar, the Stories · Lessons · Wisdom row and the masthead with the faint 茶 | `ReadRoomBar`, `ReadShelves`, `ReadRoomMasthead` (`flush` for a column that already has the gutter); every /wisdom page sits in `WisdomRoom` | `src/pages/read/immersive.tsx`, `src/components/shared/ReadShelves.tsx`, `src/pages/wisdom/WisdomRoom.tsx` |
| A Your tea space page (Open a tea space, Tea for your business, Open a tea shop, Visit a tea space, the Tea spaces front page, Ideas for your own space): full-bleed cover with the title over it, edge-to-edge bands alternating photograph and line drawing (sides swap on desktop inside a run), large italic step numerals, a band's doors as picture cards, short records between hairlines, full-bleed closing action | `TeaSpaceRoot` (`padNav` clears the bottom bar), `CoverBand` (`short` for a section front whose doors start on the first screen, `credit` for one line naming the photograph), `Band`, `BandRun`, `SplitBand` (`photoFirst` puts the picture before the words on a phone) with `BandPhoto` or `BandDrawing`, `BandLine`, `BandList`, `BandDoors`, `BandRows`, `ActionBand`; `BandImage` also plays a short silent looping `.mp4`/`.webm` in place of a photograph (still on its first frame for reduced motion), `isBandFilm(src)` tells them apart; the gold line drawings, whose teapot is the shop's own round clay pot (`TEAPOT_LINE` from `TeawareGlyph`) (`FiveStepsPath`, `RoomPlans`, `TeaTableDrawing`, `TwoCupsDrawing`, `KettleDrawing`, `ShelfDrawing`, `SpaceGlyph`); sizes are the `--fs-band-*` / `--band-*` tokens | `src/components/teaSpace/TeaSpaceBands.tsx`, `src/components/teaSpace/drawings.tsx`, `src/components/teaSpace/teaSpace.css` |
| The shown tea spaces as rooms, one photographed band each (area, name, its line, whose it is, "See the space"), on Tea table, the tea spaces page and, as the spaces Teajia set up, on Open a tea space; also the split of shown spaces into rooms to sit in and Teajia's work | `TeaSpaceRoomBands` (`work` for a space Teajia set up, `bare` inside another `BandRun`), `TeajiaWorkBands`, `useTeaSpaceRooms()` (`rooms`, `work`) | `src/components/teaSpace/TeaSpaceRooms.tsx`; the hook in `useTeaSpaceRooms.ts` |
| A contact sheet of photographs: the first two by two, the rest in rows of four, always ending on a full row (5, 9 or 13), edge to edge on a phone, nothing written on a photograph; a tap opens the shared zoom with its credit (Tea table pieces) | `PhotoSheet`, `SheetPhoto`, `sheetCount` | `src/components/teaTable/PhotoSheet.tsx` |
| A Tea table piece: kicker, title, sheet, one italic line, one name line, its doors; the sit (photos from its public recap, its teas as porcelain cards), the tasting, and while the table is quiet a tea space (one framed plate: lead photo, three beneath, name, line, "See the space" as its foot, all one link) and the people | `TablePiece`, `SitPiece`, `TastingPiece`, `SpacePiece`, `PeoplePiece` | `src/components/teaTable/TablePieces.tsx` |
| What a guest's photograph of a sit says when opened: their one line, what is in it (tea, space, people by first name), who took it | `PhotoWords` | `src/components/teaTable/TablePieces.tsx` |
| "Add a photo" for someone who sat at a sit: the one photo editor, then "What's in it?" chips (the sit's teas, its space, the people on the host's list), one line, shown at once (worker: `sitTablePhotos.ts`) | `AddSitPhoto`, `AddSitPhotoButton`, `useAddSitPhotos` | `src/components/sessions/AddSitPhoto.tsx`, `src/lib/publicSitRecap.ts` |
| A photograph that is a door: the whole card one link, numeral, kicker, title and line over the picture, a gold Enter cue, hover ease-in and keyline (the ways in on Offerings) | `PhotoCard` (`heightClass`, `cueShown`, `lightShade`), `PHOTO_CARD_IMG` for its picture | `src/components/shared/PhotoCard.tsx` |
| A lesson on the Lessons shelf: the cover, the reading column, a numbered step, a quote, a photo frame that shows a line drawing until a photo is placed, and the visitor's "coming soon" | `LessonPage`, `Prose`, `LessonStep`, `LessonQuote`, `LessonPhoto`, `LessonDrawing`, `LessonComingSoon` | `src/pages/lessons/lessonFrame.tsx` |
| A Wisdom passage quoted on another page, by claim id, with the way into its Wisdom page (never a copy of the words) | `WisdomPassage`, `WisdomLink`, `wisdomClaim`, `wisdomLinkFor`, `wisdomSource` | `src/pages/lessons/wisdomPassage.tsx` |
| Moving between a shop's Stock and your own Tea Chest (the Stock header's Stock · Tea chest toggle; Open Stock and Open Sales on the Tea Chest page; Your Table's Tea Chest heading for someone who keeps stock) | `TeaChestStockSwitch`, `TeaChestStockLinks`, `useTeaChestStockAccount`, `useOpenTeaChestStock` | `src/components/AccountPanel/TeaChestStockLinks.tsx` |
| Anything fixed to the phone's foot staying above iOS Safari's toolbar (never a bare `env(safe-area-inset-bottom)`): rest on `--bottom-nav-floor`, `.bottom-nav` or `.bottom-nav-gap`; they add `--vv-lift`, set by `useBottomBarLift` (mounted once in `BottomTabBar`) | `useBottomBarLift`, `toolbarCover` | `src/lib/useKeyboardInset.ts` |
| A tab, screen or open panel in the address | `useStepParam` | `src/hooks/useStepParam.ts` |
| An old address that moved: redirect keeping its query and hash (a default hash when it had none) | `MovedTo` (`to` a path, or a function of the route params) | `src/components/shared/MovedTo.tsx` |
| A typed search asked once the person pauses | `useSettled` | `src/hooks/useSettled.ts` |
| Back in admin | `useAdminBack(fallback)`, `AdminHistoryBar` | `src/admin/hooks/useAdminBack.ts`, `src/admin/components/AdminHistoryBar.tsx` |
| Page header | `PageHeader`, `PageHeaderActions`, `PageHeaderTabs` | `src/components/shared/` |
| The shop's one top bar: shelves (Tea, Teaware, Saved), search, filters, currency and price weight, store, cart, each behind a mark that opens a drawer. Shop.tsx gives the `head` through `ShopBarHeadContext`; the shelf that is showing draws it with its own `filters` or `ware`. A storefront draws it with no head | `ShopBar`, `ShopBarHeadContext` | `src/components/shop/ShopBar.tsx` |
| Tabs | `TabList`, `TabPanel` | `src/components/shared/Tabs.tsx` |
| A tea space's own page, edited where it is read: its owner writes the line and the three answers in place (`SpaceWords`, saved on leaving), drops photographs onto it, several at once, each through the photo editor (`SpacePhotos`, the first is the cover), reopens any photograph in the same editor from its Edit photo button over the cover, beside a line, or in More (`useSpacePhotoEdit`, `SpacePhotoEditButton`; the edited one takes its place), and shows it on Tea spaces from the bar over it (`SpaceOwnerBar`); `?as=guest` shows the plain page. The hosting page's foot (`HostFoot`: your tables, your tea space, keep a copy of your record, make a circle) shows each space as `TeaSpaceCard`, a quiet row with its photograph or drawing, name and area, which opens it, and a session held in a shown space names it as a link on its invitation (`tea_space` on the session page, set by `update_event` `tea_space_id` or the event form). Its area shows, never the address (`/tea-houses/space/:id`) | `useTeaSpaceOwner`, `SpaceWords`, `SpaceOwnerBar`, `SpacePhotos`, `useSpacePhotoEdit`, `SpacePhotoEditButton`, `TeaSpaceCard`; `TeaSpacePage` and `teaSpacePath`; `useTeaSpace`, `PublicTeaSpace` (`keeper`, `keeper_links` name a space that is a house of its own, `keeperLinkLabel` words each link; `teajia` is written only by the site's own people) | `src/components/host/TeaSpacePageEditor.tsx`, `src/pages/teaHouses/TeaSpacePage.tsx`, `src/pages/teaHouses/teaSpacePath.ts`, `src/lib/teaHousesApi.ts` |
| A tea table written as its card (Host a table, `/account/host`): the tea space's photograph with the name and area typed onto it, three written lines (day, hours from and until, cups) that open their choices in place, an optional plan line, a "Name your tea space" tile that names a new space inside the card (`NameSpaceTile`), and who gets a seat always open as three ways, each saying what happens; the host's own cup leads every row of cups, set apart; sealed, the table as made, a gold keyline drawn round it and the cups steaming; on the table's own guest page (`/event/:slug`), the same card with a cup poured for each taken seat and the doors (Join, WhatsApp the host for a confirmed guest, See the space). Its choosers stand alone too: the moon calendar (a whole month with its arrows, each day's moon, the new and full moon marked without moving the grid, true to a few minutes), six warm hours, the seats as cups (N seats for guests, held to run or typed; the host's own cup always filled), the three drawn doors. Words from `src/lib/tableWords.ts` | `TableCardEditor`, `TableCardSealed`, `TableGuestCard`, `MoonCalendar`, `WarmHours`, `HourRange`, `CupSeats`, `CupRow`, `DoorChoice`; drawings `SeatCup`, `DoorDrawing`, `CUP` | `src/components/host/tableCard/TableCard.tsx`, `src/components/host/tableCard/tableCard.css`, `src/components/teaSpace/drawings.tsx`, `src/lib/tableWords.ts` |
| A row of choices in spaced capitals with a gold hairline under the chosen one (the shop's views, the kinds on Everything sent, the tabs of Sales); `count` sets a figure after a word | `CapsTabs` | `src/components/shared/CapsTabs.tsx` |

## Building blocks

| Need | Use | Lives in |
|---|---|---|
| A part the page can live without (search, background sync) that must never take the page down if its file fails to load | `ErrorBoundary fallback={null}` (the shared one, not the admin one that reloads) around its `Suspense` | `src/components/shared/ErrorBoundary.tsx` |
| Every style value (colours, sizes, corners, the seven button looks) | tokens | `src/styles/tokens.css` (read `docs/COLOR_RULES.md`) |
| Heading and body text | `TYPOGRAPHY_CLASSES` | `src/designTokens.ts` |
| A button | `Button` with `variant` | `src/components/shared/Button.tsx` |
| A centred dialog | `Modal` | `src/components/shared/Modal.tsx` |
| A sheet from the bottom, its options (`quiet` leaves the page behind undimmed; `full` opens to the top of the screen and hides the bottom bars while open; `slim` puts the X and drag handle in one thin row, for a record whose own top names it) | `BottomSheet`, `SheetOption`, `SheetRow` (label left, value and › right; `to` makes it a link, `hint` a small line under the value) | `src/components/shared/BottomSheet.tsx` |
| A phone list's one row of controls: tabs or chips, then search (opens in place), view (gold when changed) and + as icons | `ListControls` | `src/components/shared/ListControls.tsx` |
| A supplier as one wide line over their teas: code inside the face, name on one line, folds the group; `plain` drops the face and shows the code as a small tag beside the name (Stock) | `SupplierLine` (face is `VendorFace` with `label`) | `src/components/shared/SupplierLine.tsx` |
| Picking a vendor by face: every vendor as a photo tile with the V code large beside the name, Chinese name and shop under, narrowed by name, Chinese name, shop, country or V code; `title` asks the question and `skip` gives a way on without one ("Not sure yet"). Used by the capture card and by Bring in ("Whose tea is it?") | `VendorFaceSheet` with `useFaceVendors`, `filterFaceVendors`, `faceVendorLine` | `src/components/vendors/` |
| A tea's vendor: "Whose tea is it?" opening the faces, and the link that lands on them (`?whose=1`); `look="field"` is the vendor box with face, V code and tea code; `look="word"` is the name inside a sentence on the Tea details sheet | `WhoseTeaButton` | `src/components/curate/WhoseTeaButton.tsx` |
| The top of Tea details: the shop's label plate with the three names (title, pinyin, characters), each one tap to change, and boxes for vendor, type and grade (picked from lists) and the tea's year (never a quoted age in other words). `look="card"` is the first card of the sheet: the names large and centred, then Type, Year and Grade as one line of tappable words | `TeaRecordTop` | `src/components/curate/TeaRecordTop.tsx` |
| The Tea details sheet as tinted cards, one per question: `TeaSheetCard` (the question as an italic serif title, an `aside` at its right), `TeaSheetFact` (a small capital label and a sentence, a right arrow when it opens its own page), `TeaSheetWord` (a word that opens a pick sheet: dotted, solid once its Wisdom page is written, a gold Add when empty) and `Figures` (every digit in the UI font with lining, tabular figures on one baseline, never Cormorant's old-style digits) | `TeaSheetCard`, `TeaSheetFact`, `TeaSheetWord`, `Figures` | `src/components/curate/TeaSheetCard.tsx` |
| A tea's sorting words picked from fixed lists, one tap each, as steps in the address (`?pick=`): Type and Form from the controlled words, Grade from the Wisdom Base's grade pages for the tea's type (`gradeChoices()` in `src/wisdom/reference/teaPlacement.ts`); the plant (mother tree to garden bush, its age) and the mountain or area (a Wisdom area or region page), each the seller's word unless marked checked (`plantWords()`, `usePlaceLabel()`; values in `PLANT_KINDS`, `FACT_SOURCES`) | `TeaPickSheets`, `useTeaPick()`, `TeaTypeDot`, `plantWords()`, `usePlaceLabel()` | `src/components/curate/TeaPickSheets.tsx` |
| What a tea stands on, as the fact rows of the Tea details sheet: Plant, Place, Making, Age (and Flavor, Story), each the tea's own facts as tappable words (`facts`) then the Wisdom pages it stands on, narrow to broad, a written one linked and an unwritten one in gold; then words in the name still to research. `ladderCountWords()` gives "2 written · 1 to write" (`teaLadders()` in `src/wisdom/reference/ladders.ts`, from `wisdomNeeds()`) | `TeaLadders`, `ladderCountWords()` | `src/components/curate/TeaLadders.tsx` |
| A supplier's card (page, V code, face) found for a tea group by its link or, for shelf teas that carry only the name, by a name that belongs to one card | `useSupplierCards` | `src/admin/components/inventory/useSupplierCards.ts` |
| Are you sure | `ConfirmDialog` | `src/components/shared/ConfirmDialog.tsx` |
| A menu that opens from a button | `AnchoredMenu` | `src/components/shared/AnchoredMenu.tsx` |
| Save and collections together: a tap on Save saves, and for a signed-in person a line opens in the tea's own row for four seconds ("Saved · Add to a collection"; a Save button outside a row gets the quiet toast). That line, holding Save (450ms), a right-click or Shift+Enter open one list titled with the tea: Likes, the person's own collections with a tick and Share, "New collection", and "Your collections". A sheet on a phone, a panel on the button on a desk. Wrap any Save button in it (`TeaSaveTile` does through `collectId`, the product page's ribbon does); a guest gets none of it | `SaveCollectionPicker`, `createHold`, `afterSaveTap` | `src/components/shop/SaveCollectionPicker.tsx`, `src/components/shop/holdPress.ts`, `src/components/shop/saveNote.ts` |
| Share a collection's link: the phone's share sheet, or the link copied with "Link copied". The quiet button beside a collection's name (the picker, the Saved drawer) and the hook `SendAsCollection` uses | `ShareCollectionButton`, `useShareLink`, `collectionLink` | `src/components/shop/ShareCollection.tsx` |
| Whether the screen is desk-wide, for a part that must exist once and be placed by width | `useIsWide` | `src/hooks/useIsWide.ts` |
| Nothing here yet | `EmptyState` | `src/components/shared/EmptyState.tsx` |
| Something didn't load | `LoadFailed` | `src/components/shared/LoadFailed.tsx` |
| Loading | `PageOutline`, `TeaOutline`, `ArticleOutline` in `SectionSkeleton` (every page change and page-level wait: the outline of what is coming, softly shimmering, held back a moment so a fast open shows nothing; Adrian, 2026-12-15), `SectionSkeleton` (shop, list and grid outlines), `EmblemLoader` (only waits that are not a page: the cart, the photo editor, a tea-tag scan, Atlas), `LoadingSpinner`, `SkeletonLoader` | `src/components/shared/` |
| Opening a page | `PageLinks` / `glideTo` in `src/lib/pageLinks.ts` (mounted once in `src/index.tsx`: a plain `<a href="/...">` opens inside the app instead of reloading the site; a link with `data-glide` carries its title, or the element marked `data-glide="title"`, and its photo onto the new page's h1 and first photo; Adrian, 2026-12-15) | `src/lib/` |
| A page's code loaded on demand, fetched ahead of the tap | `lazyPreload` (a lazy page with `.preload()`), `preloadWhenIdle` (fetch only what is always in view, while idle) | `src/lib/lazyWithRetry.ts` |
| A page's code loaded the moment someone reaches for its link (touch, press, focus, 65 ms hover) | `registerRoutePreloads`, `installIntentPreload`, `preloadRoute`; a button that navigates carries `data-preload="/path"` | `src/lib/routePreload.ts` |
| A short message, with one `action` to press where it needs one; the `note` type is the quiet one. It stands above the cart's confirmation when both are up | `useToast`, `ToastContainer` | `src/hooks/useToast.ts`, `src/components/shared/Toast.tsx` |
| A tooltip | `Tooltip` | `src/components/shared/Tooltip.tsx` |
| The tea cup icon (never a coffee cup) | `TeaCup` | `src/components/TeaCupIcon.tsx` |
| Every other icon | `Icons` or `lucide-react` | `src/components/Icons.tsx` |
| Search across the site (the desktop rail, Cmd+K, and Home's find row `HomeFind`, which opens App's one instance with `?find=1` through `useFindStep`) | `GlobalSearch` | `src/components/shared/GlobalSearch.tsx` |
| The account glyph on the rail and the phone bar (the person's head and shoulders) | `AccountMark` | `src/components/AccountMark.tsx` |
| Notes with voice | `NoteThread`, `useVoiceRecorder` | `src/components/shared/NoteThread.tsx`, `src/hooks/useVoiceRecorder.ts` |
| "Record a note": one tap starts, the same tap stops, drawn from a recorder's state (`useVoiceRecorder`); used by Source's notes and the Reject sheet | `RecordNoteButton` | `src/components/shared/RecordNoteButton.tsx` |
| Rendered Markdown | `MarkdownView` | `src/components/shared/MarkdownView.tsx` |
| Supplier facts in a sheet | `SupplierSheet` | `src/components/shared/SupplierSheet.tsx` |

## What needs you

| Need | Use | Lives in |
|---|---|---|
| What waits on the owner across the Library, each tea once under its next step (one rule for the site and the worker) | `needsYou()`, `teaPath()`, group titles and order in `kinds.ts` | `shared/needsYou/` |
| The Library's Waiting groups from the phone's teas, Stock and arrivals | `libraryWaiting()` | `src/components/curate/libraryWaiting.ts` |
| One tea's path as a line of steps (`lead`: one quiet row, the next step opening the path, `children` beside the gold action) | `TeaPathLine` | `src/components/curate/TeaPathLine.tsx` |
| The same path line on the Stock panel, for a Stock tea with a Library card | `StockPathLine` | `src/components/curate/StockPathLine.tsx` |
| The tea's ways around the world: a globe that zooms into a sea chart, the route log, a parcel to weigh and every gap to fill (Purchases > Map, `/admin/purchase-orders/map`). Fed only from the shop's records; a seller's city saves to their contact, a typed rate is a what-if on the device | `mountLogisticsMap` (plain-JS engine), `buildMapData` | `src/admin/logisticsMap/`, `src/admin/views/LogisticsMapPage.tsx` |
| One tea's path worked out one way for the Library page and the Stock panel (same inputs to `teaPath()`) | `useTeaPath()` | `src/components/curate/useTeaPath.ts` |
| Which shop teas already have an approved Tea Wisdom entry (one built list of product ids, read by the Library, the Stock panel, Today, and the `create_tea` / `curate_promote_tea` answers) | `wisdomEntryIds.json` (built by `build-pages.mjs`), `useWisdomEntryIds()`, `hasWisdomEntry()` / `wisdomEntryPrompt()` | `shared/needsYou/wisdomEntryIds.json`, `src/components/curate/useWisdomEntryIds.ts`, `worker/src/wisdomEntryPrompt.ts` |
| What came, line by line, each approved or rejected on its own; the one arrival sheet for every door (`?arrival=tea:<id>` or `order:<id>`) | `ArrivalReview`, `useArrivalStep()` | `src/components/curate/ArrivalReview.tsx` |
| A sheet held by a part the page draws twice (phone and desktop) opens only from the copy on screen | `useOnScreen()` | `src/components/curate/ArrivalReview.tsx` |
| A wanted tea and its supplier's next order (the Curate redesign): where it stands (`nextOrderFacts`), onto the supplier's draft order for an amount through Buy's own door (`addToNextOrder`), off it and still wanted (`takeOffNextOrder`); the weights strip, the gold action, Take it off and the amount sheet (`?amount=<id>`). Weights are Source's (`quoteWeightsFor`). An ordered tea says which leg it is on, from the shop's own logistics rows (`orderLeg`, `orderLegRows`), with a slim supplier, boat, you mark | `WantedWeights`, `WantedAdd`, `TakeOffOrder`, `OrderAmountSheet`, `OrderLegMark`, `ReviewLanded` | `src/components/curate/nextOrder.ts`, `src/components/curate/NextOrderRow.tsx` |
| The Library's Waiting tab: the groups in order, one line a tea, a tapped tea kept in place until Waiting is left; optional `extraGroup` (one more group drawn with the same rows, placed after a path group) | `LibraryWaiting` | `src/components/curate/LibraryWaiting.tsx` |
| One tea in Waiting: photo, name, supplier, code, the step's one fact and its one action; after a tap it says the next step in place; optional `fact` and `action` for a group that is not a path step | `WaitingRow`, `waitingFact()`; `waitingGuide()` is the same step as a guide line for the tea's Library card | `src/components/curate/WaitingRow.tsx` |
| The Curate Library: tabs, supplier lines, cards, Waiting, the View sheet, Sort your tasting and the tasting it opens; optional `tastingStep` (the open tasting held by the parent), `sequenceInView` (the teas in view as the tasting's `sequence`), `reviewInView` (Review tasted teas sorts the teas in view) and `runningLow` (a Waiting group with Reorder) | `BrowseView` | `src/components/TeaCompass/BrowseView.tsx` |
| Save a change to one Library tea and wait for the shop to have it | `saveCompassEntry()` | `src/components/curate/saveCompassEntry.ts` |
| What agents left (finds, to-dos), shares from other shops, imports to finish and suppliers with no way to reach them, as Waiting groups; `&group=<id>` scrolls Waiting to a group. Every group's heading and rows are `WaitingGroupSection`. In the Curate redesign each tea is its Library card with a guide line (`LibraryWaiting`'s `renderCard`), long groups show three and "Show all" (`WaitingRows`), and the rows that are not teas lead with `WaitingFace`, a supplier's face or a tea's photo | `WaitingGroupSection`, `WaitingFace`, `WaitingFinds`, `WaitingShares`, `WaitingImports`, `WaitingTodos`, `WaitingSuppliers`, `WaitingAgentFailed`, `WaitingScrollToGroup`, `WaitingRows`; reads `useAgentLists()`; the supplier rule `suppliersToReach()` in `shared/needsYou/` | `src/components/curate/WaitingFromOthers.tsx` |
| Where Curate photos are copied: connect, reconnect, open the folder, copy now (shown in Settings; Waiting shows only a broken link) | `DriveLine`, `DRIVE_KEY`; Waiting's row `WaitingDrive` with `useDriveBroken()` | `src/components/curate/DriveLine.tsx`, `src/components/curate/WaitingFromOthers.tsx` |
| A Stock tea with no Library card, as a Waiting row (Open in Stock) | `StockOnlyWaitingRow`; the rule is `stockOnlyTea()` in `shared/needsYou/needsYou.ts` | `src/components/curate/StockOnlyWaitingRow.tsx` |

### The Curate redesign (behind one switch)

Off, with no provider, is today's Curate exactly. The admin Curate (`/admin/compass`) wears it: `CompassWithMode` in `AdminApp.tsx` wraps it in `CurateRedesignProvider` with `NEW_CURATE`, which also sets the page's `data-curate-*` attributes that `src/styles/curate-directions.css` reads. The UX preview (`/ux-preview/curate-stock`, development only) shows it beside today's. One flag per question in `todo/ux-upgrade/curate-redesign.md`.

| Need | Use | Lives in |
|---|---|---|
| The redesign's answers, one flag per question; `null` is today's Curate. The slider's marks are the standard weights for the form (loose 50 g to 1 kg with both jin, cakes at their pressed sizes); `weightWord()` reads 1000 as 1 kg | `CurateRedesignProvider`, `useCurateRedesign()`, `NEW_CURATE`, `quoteWeightsFor()`, `weightWord()` | `src/components/curate/curateRedesign.tsx` |
| One Reject and Want pair on a tea: one tap; the line under it says Rejected or Wanted, with Undo and "Add a reason"; looks 1 to 3. `have` adds a third word, Have, lit once the tea is in Stock and opening it there. `pairAnswerOf()` and `pairPatch()` turn it to and from the card's decision | `DecisionPair`, `PAIR_WORDS`, `pairAnswerOf()`, `pairPatch()`, `rejectReasonNotes()` | `src/components/curate/DecisionControl.tsx` |
| The "Reject tea" sheet: seven reasons in two groups of boxed cells, The cup and The deal (`REJECT_REASON_GROUPS`), and a note recorded by voice or typed after "Type", saved as one line (`rejectReasonText()`), used by the card, the capture card, Waiting and the tea panel | `RejectReasonSheet` | `src/components/curate/RejectReasonSheet.tsx` |
| Curate Source's notes, written high and read low: `SourceNotes` is the photo (its photos on it, each framed on a tap with a corner X, then the camera) with Record a note and Type beside it; `SourceNoteList` is the foot of the card, newest first, three shown then "Show all" (`?notes=all`), each note two small lines and an ellipsis under its time and Voice or Typed, a tap opens it in full | `SourceNotes`, `SourceNoteList` | `src/components/curate/SourceNotes.tsx` |
| Save a Curate tea as the person leaves it (another tab or screen, back, the panel closing, another tea, the app going to the background), through the Save button's own save, once, only when something changed | `useAutosaveOnLeave` | `src/components/curate/useAutosaveOnLeave.ts` |
| The ways a person leaves without a tap (tab closing, browser back or forward, app to the background), for any autosave; the tasting's own leave-save uses it | `listenForLeave` | `src/components/curate/useAutosaveOnLeave.ts` |
| A sheet of QR labels to print (Avery 5160): pick which; `labelsToPrint()` repeats each by its count. Sample batches print with it. Its tea tag layout is Curate's printed tea tag (Clean 2, Side, 38 x 17 mm, 80 to an A4 sheet): `TeaTag` (QR of `HTTPS://TEAJIA.COM/Q/<CODE>`, the whole name shrunk to fit, the code large under it), `TeaTagPages` (A4 sheets with cut marks) and `TeaTagPrintRoot` (what the printer gets). Measures: "Tea tags" in `tokens.css`; the address: `teaTagShortUrl()` in `src/lib/teaTagUrl.ts` | `SampleLabelSheet`, `labelsToPrint()`, `TeaTag`, `TeaTagPages`, `TeaTagPrintRoot` | `src/samples/SampleLabelSheet.tsx` |
| Tags to print: Curate's one list of teas for the next tag sheet, with how many of each (`?tab=library&tags=1`), added from a tea's panel (the tag button) or an order's More › Print tea tags; kept on the device for now | `TeaTagList`, `useTeaTagList`, `TAG_LIST_HREF` | `src/components/curate/TeaTagList.tsx`, `src/components/curate/teaTagList.ts` |
| Samples at a fair: a maker's card, then one tap a bag with its code, a kind letter and that kind's running number (D4, W1; `FAIR_KINDS`, never given twice, even at the next fair), written on the bag and carried into the tea's notes as "Fair bag D4", then Next maker; every shot kept on the phone (IndexedDB) and sent when the Wi-Fi allows, one Curate import per maker, then that import's analysis; a shot taken out after it was sent is hidden and a note tells the analysis to leave it out, a maker taken out has its import set aside | `FairCapture` (`/admin/compass/fair`, from `FairDoor` on Curate's top row or Bring in's At a fair), `fairShots`, `sendFairShots`, `fairGuidance` | `src/components/curate/fair/` |
| A sample's two ways in: "Ask for one" (onto the Sample list, with its gram chips) or "It is here" (received, weighing optional) | `SampleChoice` | `src/components/curate/SampleChoice.tsx` |
| The tasting's one added row after Save: "Do you want it?" (Want to purchase lights Want). Passed to `TastingSession` as `endQuestion` | `TastingEndQuestion` | `src/components/curate/TastingEndQuestion.tsx` |

New optional props on shared parts, all off by default: `GramSlider` `tapMarks` (evenly spaced marks you tap), `PricingRow` `weights` (the marks; the ruler and its sheet go), `TastingSession` `endQuestion` and `closeRequest`, `NoteThread` `keepDraftRef` (Save keeps what is typed), `autoFocus`, and `newestFirst`, `limit` and `brief` (with `useThreadNotes()`, `notesInOrder()` and `noteWhen()`, for Source's notes), `CaptureFlowLayout` `sourceNotes` and `sourceNoteList`, `PhotoCapture` `iconButton` (the photos on the photo spot, no strip), `SyncIndicator` and `CaptureContextChips` `beforeSave` and `autosaves` (no Save at the top, only Retry after a failed save), `CaptureFlowLayout` `panel` and `save`, and `SampleSetCreator` `onOpenBatch` and `onBackToList` (the Samples sheet keeps the open batch in the address, `?samples=1&batch=<id>`).

## Server side

| Need | Use | Lives in |
|---|---|---|
| A site problem for the builder | `recordHealthProblem`, `clearHealthProblem` | `worker/src/incidents.ts` |
| An agent tool | a module in `worker/src/mcpTools/`, tickets from `tickets.ts` | `docs/claude/mcp.md` |
| A product insert with its money columns | `nameProductColumns` | `docs/claude/money.md` |
| A guest's tea request on a sit, and the host's answer | `teaRequestRoutes` | `worker/src/teaRequests.ts` |
| A seat asked for without an account kept by the account that signs in | `seatKeepRoutes` | `worker/src/seatKeep.ts` |
| Voice transcription words | `shared/words.ts`, `shared/teaWords.ts` | `shared/` |

## Known second copies, being replaced

- **Curate** has one old folder, `src/components/TeaCompass/` (live at
  `/admin/compass`), frozen to fixes by `src/admin/guards/curateFoldersFrozen.test.ts`.
  New Curate work goes in `src/components/curate/`. Don't copy from it.
  Curate version 2 was deleted on 2026-11-28; its old addresses land on the
  live Curate (`curateV2Target()` in `src/admin/curateV2Address.ts`).
