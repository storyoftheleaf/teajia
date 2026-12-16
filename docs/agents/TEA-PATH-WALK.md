# A tea's whole path, walked as Adrian

Written 2026-12-16 from the code on `main`, for Adrian's request: "How a tea I come into contact with ends up eventually being sold and published on the site and all the steps in between. What I am looking to do is reduce some of the redundancies. And make it even easier."

**Keep it true.** The [system map](TEA-SYSTEM-MAP.md) owns the code facts for each step: its screens, tools and owner docs. This walk owns Adrian's side: his moments, what he cannot see, the redundancies and the simpler path. When a step changes, update both in the same piece of work, and tick a proposal off here when it ships. The package-to-shop checklist an agent follows is [NEW-TEA.md](NEW-TEA.md); this walk does not repeat its rules.

## The short answer

Every step works. The path is long because the same fact is asked for in more than one place and because three things are hidden from Adrian at the moment he needs them:

1. **The price.** The shop price is the leaf's cost times three plus freight at cost, and it only appears once the tea is in Stock with a cost and the weight that cost bought. Before that, at a stand or over a sample, he sees a different preview or none. The sums on the Stock page do not show the freight on its own line.
2. **The writing.** A tea page has three kinds of words, each with a different writer: the lot's facts (the record), "About this tea" (the Tea Wisdom entry, composed by an agent chain as repo files), and his own note (the tea-story skill, in chat). No screen says this. The button "Write it up" opens a page that cannot be written on.
3. **What is still missing.** The Library's Waiting stops following a tea at its write-up. Price, photos and going public are left as "his choice", so a tea that only lacks photos is on no list.

Today a tea needs Adrian at about eleven points. Six of them truly need him: meeting it, tasting it and saying yes, saying how much to buy, saying what came and what he paid, giving his photos and words, and saying yes to publish. The rest can be carried by the site or an agent. The ranked builds at the end get there.

## The path today

Each step says: his hands, where it happens, what an agent does, what he cannot tell from the screen, and what is doubled.

### 1. First contact (a fair, a seller's message, a visit)

- **His hands.** At a fair: the maker's card, one tap per bag with its handwritten code, an optional typed price ("80 a jin"), then Next maker. From a message: paste the WeChat list or talk it through. One tea alone: photo, name, a spoken note.
- **Where.** Curate's Bring in sheet asks "Sample, or bought?" once, then New tea, New teaware, Several teas at once (Curate Import) or At a fair (`src/components/curate/BringInSheet.tsx`, `src/components/curate/fair/FairCapture.tsx` at `/admin/compass/fair`). Stock's Add tea opens the same sheet.
- **An agent.** In chat he sends the package photo or his words. The agent files it with `curate_add_tea`, or runs an import with `intake_start` to `intake_finalize`, and sends the vendor faces link when the vendor is not named (`WhoseTeaButton`, `?whose=1`).
- **He cannot see.** What it would sell for. Fair capture keeps the quoted price as text and shows no shop price. The one-tea capture card does show a shelf preview, but it is worked out with the shop rate of 85 yuan a kilo (`curateShelfPreview` in `src/components/curate/curatePricing.ts`), not the boat service the shop prices by, so it can differ from the price the shop will charge.
- **Doubled.** Seven ways in for one job: the Bring in sheet, fair capture, Curate Import, Stock Bulk intake (`/admin/intake`), `curate_add_tea`, the `intake_*` tools and `create_tea`. `create_tea` makes a Stock tea with no Library card, which is the one door that skips the vendor, the V code and the tasting history.

### 2. The sample

- **His hands.** "Ask for one" or "It is here" on the tea's Sample panel (`src/components/curate/SampleChoice.tsx`). A sample is never asked its weight.
- **Where.** The tea's page in Curate's Library (`/admin/compass?tab=library&entry=<id>`), and Stock's Samples only filter.
- **An agent.** `curate_update_tea` with `sample_state`, and `sample_grams` only when he has weighed it.
- **He cannot see.** That a sample is not a tea the shop carries. Nothing on the sample says "not for sale until you say so". It is true in the data (a sample holding is kept apart from saleable stock and a promoted tea starts as a private draft), but the screen does not say it.
- **Doubled.** The sample shows in two rooms, Curate's card and Stock's Samples only list, each with its own tasting button.

### 3. The tasting

- **His hands.** Taste on the card: score, words, a note. After Save one row asks "Do you want it?" (`TastingEndQuestion.tsx`).
- **Where.** The shared tasting sheet opened from the Curate card, the Waiting row or the Stock page.
- **An agent.** `set_tasting`, with the taste words he actually used.
- **He cannot see.** That these taste words are what later allow his note to show on the shop page. The page shows curator's notes only when the tasting is the shop's own (`set_curator_notes` refuses otherwise), so a tea with only the seller's taste words cannot carry his note yet.
- **Doubled.** Tasting has four doors: the Curate card, Waiting's "Taste it", Stock's "Open tasting" and Stock Samples' "Log tasting" (which also asks grams used).

### 4. Deciding to carry it

- **His hands.** Want or Reject on the card's pair. A reject takes one tap for the reason (`RejectReasonSheet`). A wanted tea then asks how many grams for the vendor's next order (`NextOrderRow.tsx`).
- **Where.** The card, the Waiting row, or the row after a tasting.
- **An agent.** `curate_update_tea` with `wants`.
- **He cannot see.** What the wanted grams will cost him landed, or what the tea would then sell for, at the moment he picks the amount.
- **Doubled.** Nothing serious. This is the cleanest step.

### 5. The order and its freight

- **His hands.** Tap the grams, open the vendor's draft order, send the message to the vendor (`OrderMessageSheet.tsx`, Copy or WhatsApp), and place it. Each line can travel by air or by boat; a mixed draft becomes two orders when placed (`splitDraftByRoute` in `src/components/curate/placeOrder.ts`).
- **Where.** The Curate card and its order screen, then Purchases (`/admin/purchase-orders`) and Logistics for each leg.
- **An agent.** `curate_order` writes the purchase with the vendor message and a landed-cost estimate. `set_purchase_logistics`, `mark_logistics_arrival` and `create_logistics_shipment` follow the parcel. `curate_record_freight` keeps what a leg actually cost.
- **He cannot see.** The draft order lives on the phone or computer it was made on (`src/lib/ledgerStore.ts` is kept on the device), so an agent, and his other device, cannot see it until it is placed. Which freight the tea will be priced by is also out of sight here: the shop prices by its default service (boat) unless the tea is given another, and a shipment made with a service sets that service on its teas only when they have none (`worker/src/logistics.ts`).
- **Doubled.** Two ways to make the same order: the on-device draft and `curate_order`. The route is said twice: air or boat on the order line, and the logistics service on the tea for pricing.

### 6. The arrival and the count

- **His hands.** One look at what came, line by line, Approve or Reject (`ArrivalReview.tsx`, `?arrival=`). Then, in Stock, how much is there and where it is kept.
- **Where.** The arrival sheet from Waiting's Review, the tea's page or an order's Receive. Stock's page for the count and "Where it is kept".
- **An agent.** `curate_list_arrivals`, `curate_approve_arrival`, `curate_reject_arrival`; `count_stock`, `add_stock`, `move_stock_between_places`. A tea he already holds is filed in one go with `bought` and state `received`.
- **He cannot see.** Whether the cost came along. An approved arrival carries the cost and bought grams only when it matches an exact order line. A per-kilo quote alone does not carry over, so the tea can land in Stock with grams and no cost, and the next thing Waiting says is "what did it cost?".
- **Doubled.** Arrivals have four screens (the sheet, Manage delivery on the card, Stock's Received and incoming, the Ledger) and three agent doors (`record_arrival`, `curate_approve_arrival`, the logistics receive tools). The amount is said at arrival and again at the count. The cost is said on the quote, on the order line and on the Stock page; `StockFromQuote.tsx` offers the quote's figures to confirm, which helps, but it is a third typing place.

### 7. Cost and price

- **His hands.** On the Stock page's Price part: "It cost", its currency, "For a batch of" grams, and how it travels. "Sells for" stays empty to follow the rule, or he types his own price. In Curate, the Tea details sheet shows the shop price large with minus and plus (`TeaShopPrice.tsx`).
- **Where.** `/admin/stock?panel=<product id>`, Price part (`src/admin/components/ProductEditPanel.tsx`, `TeaFreight.tsx`).
- **An agent.** `update_tea_pricing` for cost, currency and bought grams; `set_tea_freight_service` for boat or air. The price is never typed unless he sets one.
- **How the number is made.** Cost divided by the grams it bought gives the leaf's cost a gram, converted to dollars at today's rate. That is multiplied by three (`worker/src/markup.ts`). Freight for one gram is added once, at cost: the tea's own old rate if it has one, else its service's last confirmed shipment bill, else that service's quote (a boat quote per cubic metre goes through the tea's packed size), else the shop rate of 85 yuan a kilo (`src/lib/freightSource.ts`, `worker/src/shippingRate.ts`). The result is rounded up to the cent. The boat is the default unless he quotes an air cost, and that covers a tea carried in his suitcase.
- **He cannot see.** The sums. The Stock page's note reads "Cost and freight, times 3, comes to", which is the old rule's wording, and "Show the sums" lists source cost, exchange rate, true cost and "3x markup" with no line for freight. So he cannot check leaf times three plus freight from the screen. A tea with a cost but no batch weight has no price; Waiting says "no bag weight yet", but the Stock page's Price part only shows "Set a price".
- **Doubled.** Three previews of one price with different freight behind them: Curate's capture preview (shop rate), the Stock page (service aware) and the shop itself (the worker). Two docs also disagree on the default: [money.md](../claude/money.md) still says everything is air freighted at 85 yuan a kilo, and [NEW-TEA.md](NEW-TEA.md) says boat.

### 8. Photos

- **His hands.** He sends his own photos of the tea. The agent crops and orders them: dry leaf in its bowl first, then a close-up, then the cup, then the rest. The seller's bag stays in Curate as evidence and never goes on the shop.
- **Where.** On the site there are three places. A Curate photo is private until he opens it and taps Review for Shop, then Approve Shop photo, which sets the main photo only (`CapturePhotoApproval.tsx`). The Stock page's photo part holds the main photo and gallery (`ImageManager`). The phone's Photo sheet fills the main photo and two more slots (`QuickPhotoSheet.tsx`). Guests' photographs of the tea can be brought on with one tap (`TeaPhotosFromOthers.tsx`).
- **An agent.** `curate_add_photo` (private evidence), `set_tea_image` and `add_tea_images` with `copy_to_shop: true`, or `upload_tea_gallery` (one to three JPEGs, only for a tea with no gallery yet).
- **He cannot see.** Which photos the shop wants and in what order, that a photo taken in Curate does not reach the shop by itself, and that the bag photo is deliberately held back. None of this is on a screen; it lives in NEW-TEA.md.
- **Doubled.** Three site doors and four agent tools for one gallery. The two agent guides also give different routes for getting a photo to the shop: NEW-TEA.md says commit files under `public/photos/shop-teas/`, and the tea-story skill says a temporary commit and `copy_to_shop`.

### 9. The writing

There are three writings, and each has its own writer.

- **The lot's facts and the introduction.** Year, place, line, tree, storage and a short description of this lot only. Typed on the Stock page under Later, "Introduction" and "More story", or written by an agent with `update_tea_catalog`.
- **About this tea (the Tea Wisdom entry).** What the kind of tea is, what each word of its name means, and what people notice, composed from the Wisdom Base. It is written only by the `/tea-wisdom` chain: check what pages are missing (`needs.mjs`), research and draft them, the judge approves, the composer writes the entry, checks run, and it is pushed as repo files. Adrian sees only what the judge held, on the Wisdom Review page.
- **His note.** His own words at the top of the page, signed. He talks or types in chat; the `tea-story` skill gives three versions built only from his sentences, he picks one, and `set_curator_notes` saves it.

- **His hands.** Talk about the tea, pick a version, answer at most three plain questions.
- **Where.** Chat, for his note and the entry. The Stock page for the introduction. The Stock page's Wisdom Base fold (`WisdomNeedsList.tsx`) lists which pages are written and which are not.
- **He cannot see.** How the writing happens or who does it. "Write it up" in Waiting, on the path line and from `tea_path` opens `/admin/products/:id/story`, which is a read-only page ("This is not an edit form", `src/admin/views/ProductStoryView.tsx`); the field that satisfies the step is somewhere else. The entry step says "Pages ready for the Tea Wisdom chain" with no way to start it from the site. His note has no place on the site at all: it can only be set through an agent. And the step counts as done the moment the introduction holds any text, whether or not his note or the entry exist.
- **Doubled.** A spoken note recorded on the tea in Curate (`SourceNotes.tsx`) and the story told later in chat are the same words told twice; the skill does not read the first. The description can be written in three places: Stock's Introduction, Curate's "Review Curate description", and an agent.

### 10. The publish gate

- **His hands.** His yes, after seeing the whole listing read back.
- **Where.** In chat, or the Stock page's Listed part ("Mark ready", "List in Shop", "Show in this shop", `StockPublication.tsx`).
- **An agent.** `set_tea_visibility`. It refuses a tea with no composed entry (`no_wisdom_entry`, `worker/src/wisdomEntryPrompt.ts`) unless he has said in his own words to list it first.
- **He cannot see.** That the gate exists only at the agent's door. The refusal is called from `worker/src/mcp.ts` and nowhere else, so the buttons on the Stock page will list a tea with no entry, and its page then shows a bare description. He also sees two different "what's missing" lists on the same Stock page: the path line (eleven steps, `shared/needsYou/teaPath.ts`) and "What's missing" (photo, type, price, count, description, from `getTeaReadiness` in `src/admin/components/inventory/domain.ts`). They can disagree.
- **Doubled.** Two gates with different rules, and three lists of what a tea lacks: Waiting (eight groups), the path line (eleven steps) and the Stock page's What's missing (five items). `curate_whats_missing` and `whats_waiting` are a fourth and fifth for agents.

### 11. The shop and collections

- **His hands.** Nothing more is required: a tea that is public, shown in the shop and Active is on `/shop`. Putting it in a collection or the Featured strip is a separate choice.
- **Where.** `/shop/product/<id>`; the Stock page's Listed part (Collections); collection links at `/c/<slug>`.
- **An agent.** `add_tea_to_collection`, `publish_collection`, `share_collection_link`. Featured is one collection, so adding a tea there features it.
- **He cannot see.** Whether a new tea sits in any collection. The path ends at "On the site" and says nothing about collections.
- **Doubled.** None found.

## Redundancies

1. **Three lists of what a tea still needs.** Waiting, the path line and the Stock page's What's missing use different rules. One rule (`teaPath`) should feed all three.
2. **"Write it up" points at the wrong place.** The link opens the read-only Story page; the writing is on the Stock page or in chat.
3. **One gallery, seven doors.** Three site places and four agent tools, with two guides giving different photo routes.
4. **The cost is typed up to three times.** Quote, order line, Stock page. It carries forward only through an exact order line.
5. **The amount is said twice.** At the arrival and again at the count, even when nothing changed.
6. **The names are kept twice.** Name, given name and Chinese name sit on the Curate record and on the Stock record, and the checklist has the agent write both. The vendor and the plant fields are copied by a trigger; the names are not, as far as the code shows.
7. **Three price previews.** Curate's capture preview uses the shop rate; the Stock page and the shop use the tea's service. Same tea, possibly two figures.
8. **Two publish gates.** The agent's door checks for the entry; the site's buttons do not.
9. **Seven ways in.** One of them, `create_tea`, skips the Library card.
10. **Two order records until placed.** The on-device draft and the agent's `curate_order`.
11. **Arrivals have four screens and three agent doors.** The one arrival sheet exists; the older places still stand beside it.
12. **Tasting has four doors.**
13. **His story can be told twice.** Once as a spoken note in Curate, again in chat for the shop.
14. **Four descriptions of the same order of steps.** NEW-TEA.md, the tea-story skill, the system map and `tea_path`'s own table. They agree today; they will drift.
15. **Two Curate code folders.** `src/components/curate/` and `src/components/TeaCompass/` hold 21 files with the same names and different contents (for one, `curatePricing.ts`). This is for builders, not something he sees, but it is why a fix can land in one copy and not the other.
16. **Two docs on the freight default.** money.md says air at 85 yuan a kilo; NEW-TEA.md says boat.

## What he can't see

1. What a tea would sell for while he is still at the stand or holding a sample.
2. How the shop price is made: the leaf times three, the freight added once, and which freight (boat, air, a past shipment's bill, or the shop rate).
3. On the Stock page, why a tea has no price yet when the reason is a missing batch weight (Waiting does say it).
4. That a sample is not carried, and what "carrying it" will set in motion.
5. What the grams he wants will cost him landed.
6. Where a tea is once it is written up: Waiting goes quiet while price, photos and listing may all be open.
7. Which photos the shop wants, in what order, and that Curate photos stay private until approved.
8. Who writes what: the record, the Wisdom chain, and his own note, and where each stands for this tea.
9. Whether the Tea Wisdom entry exists, and that listing from the Stock page skips the check.
10. That his note can show only once the tasting is the shop's own.
11. Whether a published tea is in any collection.

## The simpler path

### The moments that need him

| Moment | What he does | What the site or an agent carries |
|---|---|---|
| 1. Meet it | A photo of the card and the bag, or a few spoken words, and the quoted price if he heard one | Vendor by face, V and T code, the three names, the translation, the record, and a would-be shop price shown at once |
| 2. Taste and say | Taste it, then Want or Reject | Sample bookkeeping, the reject reason, the taste words kept as the shop's own tasting |
| 3. How much | The grams, and "air" only when it is not the boat | The vendor's order and its message, the purchase, the logistics legs, the expected arrival |
| 4. It is here | One look at the arrival: what came and what he paid | Stock, the place, cost with its currency, the batch weight, the freight service, the price worked out and shown with its sums |
| 5. His photos and words | Sends his photos, talks about the tea, picks one of three versions | Crop and order, the lot's facts, the Wisdom pages and the entry, the tasting words, the note |
| 6. His yes | Reads the listing as a buyer will see it, with the price, and says yes | The gate, the listing, the collection, the live link back with code, total and place |

Everything between these is either a fact the site already holds or work an agent does. A tea he already holds (bought at the stand, carried home) starts at moment 4 with moment 1's photo.

### Ranked builds

Each names what to merge or add, where, its size, and whether Adrian would see a change. Visible ones need his plan and before and after, as usual.

1. **Show the sums, the same everywhere.** One price line used by the Stock page, Curate's Tea details sheet and the capture preview: leaf cost a gram, times three, plus freight a gram and by what, equals the price. Fix the Stock note's old wording, add the freight line, say "needs the batch weight" when that is the gap, and make Curate's preview read the same freight the shop does (the default service) instead of the shop rate. Files: `src/admin/components/ProductEditPanel.tsx` (price note), `src/admin/utils.ts` (`calculatePricing` already separates leaf and freight), `src/components/curate/curatePricing.ts`, `src/components/curate/TeaShopPrice.tsx`, `src/lib/freightSource.ts`; correct the air line in `docs/claude/money.md`. Size: small to medium. Visible: yes.
2. **Make "Write it up" open the writing.** Point the step at the Stock page's words, and show there the three writings with who writes each and where it stands: lot facts (the record), About this tea (entry: not started, pages missing, composed, shipped), his note (none, or its first line). Reuse `WisdomNeedsList` and the path line; no new store. Files: `src/components/curate/WaitingRow.tsx`, `StockPathLine.tsx`, `src/components/TeaCompass/CompassEntryDetailPanel.tsx`, `worker/src/mcpTools/teaPathTool.ts` (the `HOW` table), `src/admin/components/ProductEditPanel.tsx`. Size: small for the link, medium with the three-line status. Visible: yes.
3. **One rule for what is missing.** Replace the Stock page's What's missing (`getTeaReadiness`) with the path's own steps so the two lists on one page cannot disagree, and let the path carry "his note" and "its collection" as quiet steps if he wants them (see the questions). Files: `shared/needsYou/teaPath.ts`, `src/admin/components/inventory/domain.ts`, `src/admin/components/inventory/stock/TeaPage.tsx`, `ProductEditPanel.tsx`. Size: medium. Visible: yes.
4. **One publish gate.** Run the same entry check behind the Stock page's listing buttons that `set_tea_visibility` runs, with his explicit "list it anyway" as the one way through, said in the button's own words. Files: `worker/src/wisdomEntryPrompt.ts`, the product update route in `worker/src/index.ts`, `src/admin/components/inventory/StockPublication.tsx`. Size: small. Visible: yes, one refusal line. It changes what can go public, so it wants his yes first.
5. **One photo tray.** On the tea, show its Curate photos and its shop gallery together; a tap sends a photo to the shop gallery (not only the main slot), drag sets the order, and the bag or label role is held back by rule. For agents, settle on `add_tea_images` with `copy_to_shop` and retire the two repo-commit routes from the guides. Files: `src/components/curate/CapturePhotoApproval.tsx`, `src/lib/capturePhotoApi.ts`, the `ImageManager` in `ProductEditPanel.tsx`, `src/admin/components/inventory/stock/QuickPhotoSheet.tsx`, `worker/src/mcpTools/curation.ts`, NEW-TEA.md step 3, tea-story step 5. Every photo still opens in the one photo editor. Size: medium to large. Visible: yes.
6. **Carry the facts forward.** When a tea goes into Stock, bring the names, the cost with its currency, the grams it bought and the route from what Curate already holds, shown once for his yes (extend `StockFromQuote.tsx` and the arrival sheet rather than adding a screen), so the count and the cost are confirmed instead of retyped. Files: `worker/src/curateAcquisition.ts`, the arrival acceptance service, `src/components/curate/StockFromQuote.tsx`, `ArrivalReview.tsx`. Size: medium. Visible: a little.
7. **Use the words he already said.** Have the tea-story skill read the tea's spoken notes in Curate (`curate_get_tea`, `curate_history`) before asking him to tell it, and offer versions from those. Files: `.claude/skills/tea-story/SKILL.md`, NEW-TEA.md. Size: small. Visible: no.
8. **One checklist for agents.** Make `tea_path` the only ordered list: NEW-TEA.md and the tea-story skill keep their rules and point at its steps instead of each restating the order. Add the photo order and "bag stays in Curate" to the `photo` step's words. Files: `worker/src/mcpTools/teaPathTool.ts`, the two guides. Size: small. Visible: no.
9. **Close the side door.** Have `create_tea` make or link a Library card (or answer with the Bring in route) so every tea has a vendor, a code and a history. Files: `worker/src/mcp.ts` (`create_tea`), `worker/src/mcpTools/curateIntake.ts`. Size: medium. Visible: no.
10. **Draft orders on the server.** Keep the vendor's draft order in the shop's records so the phone, the computer and an agent see the same one. Files: `src/lib/ledgerStore.ts`, `src/components/curate/orderBuy.ts`, `placeOrder.ts`, a small table and route in the worker. Size: large. Visible: no, apart from the order appearing on his other device.
11. **A collection in the same yes.** At publish, the agent names the collections the tea fits and adds it on his word; the Stock page's Listed part already has the control. Files: tea-story step 6, NEW-TEA.md step 8. Size: small. Visible: no.
12. **Fold the two Curate folders.** Move what is live into `src/components/curate/` and delete the twins in `src/components/TeaCompass/`, file by file. Size: large. Visible: no.

## Adrian's answers (2026-12-16)

1. **Waiting holds a tea until it is live** ("Waiting is where things live until it's published"). Built: after its write-up a tea in Stock waits under About this tea to write, To price, Needs photos and Ready to publish, each with its one link into the Stock page's part (`?part=`).
2. **List in Shop waits for the entry, but starting it must be easy** ("it needs to be easy to activate and write it out rather than waiting forever"). The button offers to start the writing in one tap, and "list it anyway" stays the way through.
3. **His note starts from words he already spoke** (he went with the recommendation). The tea-story skill reads the tea's spoken notes first; he still picks the version.

Shipped from the ranked builds:
- 1, the sums: the Stock page's price note is the sum itself ("Leaf $a × 3 + shipping $b = $c / g"), says when the batch weight is what is missing, and Curate's preview prices by the shop's default service (the boat), as the shelf does (`useNewTeaFreight`).
- 2: "Write it up" opens the Stock page's Introduction with the cursor in it (`?part=story`).
- 4, one gate: the Stock page's listing buttons keep set_tea_visibility's rule, with Write it now and List it anyway (`worker/src/wisdomEntryRequests.ts`).
- 7: the tea-story skill starts his note from his Curate notes.
