# Curate as it works today

A map for Adrian to check before anything is redesigned. Nothing here is a proposal.

Read from the code on main and from a local sandbox on a phone-sized screen (390 by 844). The teas and suppliers in the screenshots are made up for the sandbox.

Screenshots: `/mnt/project-files/ux-upgrade/curate-map/` (52 files, listed at the end). A number in brackets like [13] points to a screenshot.

"Taps" means taps from opening Curate. Opening Curate lands on Source, so Source is 0 taps.

Live Curate is `src/components/TeaCompass/` with newer parts in `src/components/curate/`. Curate version 2 (`src/components/CurateV2`) is not what the shop uses.

---

## The top of every Curate screen

File: `src/components/TeaCompass/index.tsx`

- **Back arrow.** Goes to the Curate screen you were on before. If there is none it leaves Curate.
- **Source / Library / Orders.** The three rooms of Curate. Source is where a tea is entered. Library is every tea entered. Orders is supplier orders.
- **"Samples N" pill.** Shows only when the Sample list has teas in it. Opens the Sample list. [28]
- **Second row on Source: Tea / Teaware / Import.** Three kinds of entry.
- **Mic in the header ("Record voice note").** Shows only for the platform owner's account. 1 tap.
- **Second row on Orders: "New entry" and "Search transactions…".** "New entry" starts a new tea in Source.
- **After a save: "<name> saved to the shop" with "Open Library".** Says "saved on this device" when the shop could not be reached. [04]
- **"Recover older local work".** Platform owner only. Brings back teas kept on the device by an older version.

---

## Step 1. Enter a tea (Source)

Files: `src/components/TeaCompass/CaptureCard.tsx`, `src/components/curate/CaptureFlowLayout.tsx`. 0 taps. [01]

The system map calls this step "Find it". Adrian: "the curate is where I'm sitting in person giving notes in a tea shop."

### The form, top to bottom

- **Vendor chip.** Who you are sitting with. Opens "Type a name", "Faces" and "New". [05]
  - Typing shows matches, marks some "recent", and offers `New vendor "…"`.
  - "Faces" opens "Pick a vendor by face" with a search "Name, shop or country". [06] Adrian's words in the code: "I don't see the thumbnail of the person."
  - "New" asks for "Vendor name" and "Add".
- **Context chip.** Opens "Source context". [07]
  - "Captures from this sitting": unfinished teas as chips (an unnamed one says "Untitled"), each with an x to discard.
  - "New entry". Starts another tea.
  - "Rapid entry" switch. Adds a quick row: "Quick add tea name…", a Type picker and an add button.
  - "New session".
  - "Sourcing context": TRIP with "New trip" (Trip name, Season, Year, "Save trip"). SUPPLIER VISIT with "New visit" (vendor, Place, "Save visit"). "Clear context". "Apply context".
- **"+" ("Start a new entry").** Same job as "New entry" in the Context sheet.
- **Small "Save" at the top.** Appears once something is typed.
- **Tea name.** Shows suggestions as you type. Each has an x, "Remove suggestion".
- **Scan (sparkle button).** Opens "Scan label": "Choose label photo", "Use camera". Reads the package and fills the fields. Extra words go to the notes. Owner only. 1 tap. [08]
- **Origin.** Where the tea is from.
- **Type.** Green, White, Yellow, Oolong, Red, Dark, Sheng, Shou, Herbal.
- **Year.**
- **Currency chip (CN¥).** Opens "Quote currency": NT$ TWD, $ USD, CN¥ CNY, RM MYR, Rp IDR, JP¥ JPY, HK$ HKD, A$ AUD.
- **Price.** What the supplier quoted.
- **Grams.** The weight the quote covers.
- **Form.** Loose, Rolled, Cake, Brick, Tuo, Ball, Bag.
- **Gram slider.** Marks at 50, 150, 300, 600.
- **Ruler button ("Choose preset weight").** Opens "Quoted weight": 50, 75, 100, 150, 300, 600 g, "Other weight", "Use weight".
- **Shelf line.** Example: "CN¥3.2/g · freight CN¥85/kg ≈ $1.37/g on the shelf". Appears once price and grams are known. It is cost times three plus freight.
- **Photo.** Opens the phone's photo picker. 1 tap.
- **Taste.** Opens the tasting (Step 3). After a tasting it reads "Edit tasting" and shows "Tasting · 8/10". 1 tap.
- **Note box ("Impressions or vendor story…").** Has a mic ("Tap to record a note") and, once text is typed, a "+" ("Add note").
  - Checked in the sandbox: a typed note is only saved if "+" is tapped. Tapping Save without "+" saves the tea with no note, and the words stay in the box for the next tea.
- **Considering / Selected / Passed on.** The decision, in Source's words. "Selected" saves the tea as chosen.
- **Order ("Draft supplier order").** Opens the order panel below. [02]
- **Sample ("Record received sample").** Opens the sample panel below. [03]
- **Save ("Save tea").** Off until there is a name or a photo.
- **Tea details fold.** [09]
  - 中文名 with "Suggest Chinese name".
  - Quoted age, Grade, Pack weight (g), Pack description, Vendor item number.
  - "Pack weight is per cake, can or piece…" (a cake, can or piece needs its weight).
  - Sourcing: Supplier record link.
  - "Orders & shipping": "Shipping is set on the supplier order when you purchase." "Store freight default 85 CNY / kg". "Store settings" link.
- **Share icon.** Opens "This card" with tabs Account, Link, Follow-up, and "Generate link".

### Order panel (inside Source)

- "Supplier order", minus and plus for the amount, a total such as "= 320 Yuan".
- Amount chips: 50g, 100g, 150g, 250g, 357g, 500g.
- "Inventory purpose": Working, Sample, Personal.
- "Acquisition": Purchase, Free sample, Gift, Transfer, Other.
- "Add to order draft". Then "Added to supplier order draft · Review supplier order".

### Sample panel (inside Source)

- "Received quantity g" and "Review sample receipt". The button is off until grams are typed.
- Then "Confirm sample receipt": tea name, Cancel, "Record 20 g", "Confirm only what you received. This sample stays private."

### When an existing tea is opened in Source

- A "Library" link back.
- A rating row 1 to 10 and the tasting words as chips you can remove (for example Silky, Orchid, Honey).

### Teaware tab [10]

Teaware name, Scan, Share, Category, Material, Era, Origin, currency and Price, a count with minus and plus, Photo, note box with mic, Considering / Selected / Passed on, Order, Save. No Taste and no Sample.

### Import tab, also called "Several teas at once" [11]

- "Add vendor record". "Draft saved".
- Text box: "Paste WeChat fragments, a vendor list, or invoice lines, or tap Talk and say the teas one after another…"
- "SOURCING RUN · OPTIONAL", "No sourcing run", "Add".
- "Add photos", "Add files", "Talk".
- Three small paragraphs: which file types, up to 50 records, privacy and AI providers.
- "Start import".

### Bring in

File: `src/components/curate/BringInSheet.tsx`. Opened by the "+" in Library. 2 taps. [12]

The code calls it "the one way in" (Adrian, 2026-11-27).

- Title: "Bring in · A tea, a sample or a list".
- "SAMPLE, OR BOUGHT?"
  - "Just noting it": not bought, no sample yet.
  - "A sample is here": "Taste it when you like; it never has to be weighed". This opens Source's Sample panel, which does ask for grams before it will go on.
  - "Bought it": ordered, on the way or here. The amount and cost go with it.
- "HOW IT COMES IN": "New tea", "New teaware", "Several teas at once", "Import files". The last two open the same Import panel. 3 taps to reach the form.
- Unfinished imports are listed underneath.
- Also opens from Stock's Add tea.

---

## Step 2. Say if you want it

Adrian: "Tasted it, do I want it?"

This job sits in several places. The words are not the same in each. The table in "Same job, more than one place" lays them side by side.

### On a Library card

File: `src/components/TeaCompass/BrowseCard.tsx`. 2 taps. [20]

- **Choose / Chosen.** One tap. Says "Chosen" or "Removed from chosen". If the tea is already ordered it opens Tea details instead.
- **Reject.** Opens "Reject tea · Keep this tea in Rejected, where you can find and restore it." with "Reason (optional)" and "Reject". [22] The reason is added to the tea's notes as "Rejected (date): reason". Then "Moved to Rejected" with "Undo". 3 taps plus typing.
- **Restore.** Shows in place of Reject when you are looking at Rejected.
- A status word shows on the card and cannot be tapped: Rejected, Chosen, Sample requested, Sample ready or Considering.

### In Waiting

File: `src/components/curate/WaitingRow.tsx`. 3 taps. [16]

- "Samples to taste" rows carry **Taste** only. There is no Want or Reject on a tea not yet tasted.
- "Tasted, want it?" rows carry **Reject** and **Want**. Both act at once. No reason is asked. The row stays and shows "Next: …" with "Undo".

### In Tea details

File: `src/components/TeaCompass/CompassEntryDetailPanel.tsx`. [41]

- **Choose / Chosen** and **Reject / Restore**. No reason is asked here and there is no Undo.

### In Source

- **Considering / Selected / Passed on** (above).

### In "Sort your tasting"

File: `src/components/TeaCompass/SessionReview.tsx`. Opened from View, "Review N tasted teas". Shows only when two or more tasted teas have no decision. [27]

- Title: "Sort your tasting · 0/7 tasted · sourcing decisions stay explicit".
- Each tea: Love / Like / Meh / Pass, then Considering / Selected / Passed on.
- Footer: "Verdict and sourcing decision are separate." and "Done".

### Outside Curate: the sample row in Stock

File: `src/admin/components/inventory/phone/SampleDecide.tsx`

- A slider 1 to 10, then Taste | Reject | Want as one control. Want asks how much. Restore brings it back.

---

## Step 3. Taste it

Files: `src/components/tasting/TastingSession.tsx`, `TastingNavigation.tsx`, `YourImpression.tsx`, `TastingFlow.tsx`, wheel in `src/components/tasting/approvedWheel/`.

Opens full screen. From Source: 1 tap. From a Library card (cup): 2 taps. From Waiting "Taste": 3 taps. Also from Tea details and from a sample batch row.

Adrian: "Everything in my tasting and samples I put in there for a purpose and a reason."

### Top bar

- **X.** Close. If there are changes it asks "Save this tasting? You have changes that are not saved yet." with Cancel / Discard / Save. [40]
- **Tea name with an arrow.** "Open your impression".
- **Mic.** "Record into your notes".
- **Save.** Turns to "Saved". If nothing was entered: "Add a note, rating or tasting observation to save."

### Your impression [32] [33]

- **Love / Like / Neutral / Dislike.**
- **"Want to purchase this".**
- **"Save in my collection".**
- **YOUR RATING.** Buttons 1 to 10. Shows "− / 10" until one is picked.
- **YOUR NOTES.** "In one sentence, what stood out while drinking this tea?" The question changes with the answers above, for example "What made you want to drink it again?"
- Line under it: "Notes may be used to help describe the tea and help others learn about it."
- **"Save notes".**
- **YOUR TASTING SELECTIONS.** What was picked so far, for example Texture Silky, Taste Orchid, Aroma Orchid. Tap one to go back to it.

### Bottom capsule

Four places and a centre button: texture, effect, centre, taste, storage.

- **Centre button (the emblem).** "Leave tasting".
- **Texture, "How does it feel?"** [37] Throat feel, Texture, Weight, After the sip, Local sensation, Persistence. Each has a "?" that explains it. A picked word gets a slider, for example "Intensity for Silky". "Your own words…" with add.
- **Effect, "How do you feel?"** [38] MOOD, ENERGY, MIND, BODY, CHANGE NOTICED with "No clear change". Own words.
- **Taste, the wheel.** [34] [35] [36] Twelve families: Floral, Fresh fruit, Dried fruit, Roast & cocoa, Nuts & grain, Wood & resin, Vegetal, Herbs & spice, Stone & metal, Earth & fungi, Sweet–creamy, The five tastes.
  - Tap a family and the outer ring shows its notes. Each note has a TASTE half and an AROMA half.
  - The centre says "Home" and goes back to the families.
  - Line: "Resembling fresh or dried flowers. The family is enough. Specific notes are optional."
  - "Record Floral" records the family alone.
  - 3 taps to reach the wheel (Library, cup, taste).
- **Storage.** [39] A Character slider from parched to near mouldy. "Unwanted notes": Incense, Musty, Stale, Sour off-note, Foreign odor, Cardboard, Moldy, Mildewy, Dusty, Plastic-like, Perfumed, each with a "?". Appearance: Liquor color swatches. Clarity: Clear, Bright, Hazy, Cloudy.

### After saving

- From the Library the tasting closes back to the Library. No "saved" screen follows.
- Each tasting is kept as its own entry in the tea's history.
- The tasting is not in the address, so browser Back does not step through it.

### Leaf used

In Tea details, after saving a tasting of a tea that is in working Stock: "Leaf used in that tasting, to take off Stock", grams, "None" / "Take off Stock".

---

## Step 4. Find it again (Library)

File: `src/components/TeaCompass/BrowseView.tsx`. 1 tap. [13]

### The row of controls

- **All / To taste / Chosen / Waiting.** A tab is 2 taps. No numbers on the tabs. Waiting shows a gold dot when something waits. Adrian: "just a little dot".
- **Search icon.** Opens "Search Library" in place. Reads short codes such as V2T3 or V2. [25] The search clears when you change room.
- **View icon ("View and sort").** Turns gold when anything is changed from the usual.
- **"+" ("Add to Library").** Opens Bring in.

### Supplier line [21]

- Gold circle with the supplier's code (V2). Opens the supplier's page.
- Supplier name. Tap to fold or unfold their teas.
- A pencil shows only for a supplier with no page yet.

### A card [20]

- **Name.** Tap to edit.
- **Short code (V2T3).** "Say or type it to find this tea."
- **Mic, "Talk about <tea>".** Opens Tea details on Notes and starts recording.
- **"Name of the tea".** The given name. Tap to edit.
- **Type.** Tap opens "Tea type".
- **Rating**, for example "8/10".
- **Year.** Tap to edit, or "Add year".
- **Camera.** Opens the phone's photo screen at once. Takes several. Shows a thumbnail and a count when there are photos.
- **Cup.** Taste. Lit when tasted.
- **Per gram.** A dash until the weight is known.
- **Quote.** Tap to edit. Shown in the supplier's currency.
- **Weight (g).** Tap opens "What does the quote cover?": Grams / Jin / Cake / Brick / Tuo, 75g / 100g / 150g / 500g / 1,000g, "Total approximate grams covered by the quote", "Used for pricing, not received stock.", Cancel / "Confirm weight". [26]
- **"Batch · <name>".** Opens the sample batch the tea is in.
- **Choose / Reject / Restore** (Step 2).
- **"Add information".** Opens Tea details.

### Other lines in the Library

- "Showing Rejected x" and "Showing Transferred x" when those are switched on.
- A line listing the filters in use.
- "N entries have no name, notes, or tasting data · Clean up".
- Empty words: "No active encounters match this view." "Nothing chosen yet." "No teas waiting to be tasted." "Nothing is waiting on you." "No tea encounters yet…" with "Begin".

### View sheet

2 taps. [23]

- **Sort:** Most recent, Highest score, Price · low to high, Name · A–Z.
- **Show:** Photos, List, Rejected, Transferred. Rejected is 3 taps. [19]
- **"Prices in USD".** Original currency, USD, CNY, and others. A currency with no rate says "Rate unavailable".
- **"More filters".** Opens "Filter Library · Narrow by any detail you remember". [24]
  - Encounter: Journey, Vendor, Place, Date.
  - Tea: Category, Type, Origin, Year, Price.
  - State: Decision (No decision / Considering / Selected / Passed on), Verdict (Love / Like / Neutral / Pass).
  - Samples & Inventory: Possession (None / Sample / Working / Personal), Sample state (Requested / Received / Tasted).
  - Completeness: Photos, Missing information.
  - "Clear", "Apply filters".
- **"Review N tasted teas".** Opens "Sort your tasting" (Step 2).
- **"Sample batches".** 3 taps.

### Photos layout

Tiles with a "Sample" badge, the name, supplier and date, and "Add a note" on the tile.

### Waiting

Files: `src/components/curate/LibraryWaiting.tsx`, `WaitingRow.tsx`, `WaitingFromOthers.tsx`, `StockOnlyWaitingRow.tsx`. 2 taps. [16] [17] [18]

- **"+ A to-do".** A box "Ask Wang about the 2018…" and "Add".
- Groups, in this order:
  1. "Arrivals to approve": Review.
  2. "Samples to taste" ("Sample in hand"): Taste.
  3. "Tasted, want it?" ("Scored 7"): Reject / Want.
  4. "Chosen, not in Stock yet" ("Yuan 1200 for 1000 g"): Add to Stock. Opens Tea details.
  5. "In Stock, how much is there?": Count.
  6. "In Stock, what did it cost?": Add cost.
  7. "To write up": Write it up.
  8. "Public, no Tea Wisdom entry yet": See.
- "In Stock, no Library card · Open in Stock" for teas that exist only in Stock.
- From other people: "Found for you" (Pick). "Shared with you" (Not now / Take it). "Imports to finish" (Continue). "To do" (Done / Undo). "Suppliers to reach": "No WeChat, WhatsApp or phone yet · Add a way to reach them". "Google Drive needs connecting again" (Reconnect in Settings).
- "Reading Stock…" shows while it loads.

### Samples

Files: `src/components/TeaCompass/SampleOrderAction.tsx`, `SampleCartPanel.tsx`, `SampleSetCreator.tsx`

The Samples tab was removed on 2026-11-29 and became the pill, because four rows at the top were too many.

- **Sample list.** [29] Teas you mean to ask for. Each has 5g / 10g / 15g / 25g / 50g and a remove. "Clear all", "Save as sample batch", "Print", "WhatsApp". Empty: "Your Sample list is empty · Tap the flask icon on any tea to add it here." with "Capture tea" / "Browse Library".
- **Sample batches.** [30] "Operational batches · 3 batches · All →". "+ New batch" ("Batch name"). Rows like "Huang Wei samples · Sourcing · 3 / 3 tasted". A batch is made by itself for a supplier when one of their teas gets a sample state.
- **An open batch.** [31] Back, name, print labels, "Import from Library", "SELECT", "+ ADD", supplier chip with face picker, "Batch details".
  - Counts: requested, received, untasted, tasted, favorite, to order, passed, graduated.
  - Search, and filters ALL / REQUESTED / RECEIVED / UNTASTED / TASTED / FAVORITE / TO ORDER / ORDERED / PASSED.
  - Each row: a status chip (tap to change), edit, a compass icon "Open in Curate to taste", delete.

---

## Step 5. Tea details

File: `src/components/TeaCompass/CompassEntryDetailPanel.tsx`. A sheet from the bottom. 2 taps (Library, "Add information"). [41]

- **Name.** Tap to edit. **Supplier name.** Opens the supplier edit. **Type · year · code.**
- **"Next: Want it?".** Tap to open the whole path, "Step 2 of 9": Tasted, Want it?, Add to Stock, How much is there, What it cost, Write it up, Give it a price, Add a main photo, Put it on the site. [42]
- **Choose / Reject / Restore** (Step 2). A small Taste shows when tasting is the next step.
- **Quote** (tap opens "Supplier quote"), **Weight**, **Per gram**, and a cup that says Tasted or Tasting.

### Tea tab

- Photos: "Scan", "Photo".
- Given name, Origin, Tea type, Form.
- "More fields": Quoted age, Grade, Pack weight, Pack description, Vendor item number, Sourcing, Supplier record, freight default, Store settings. [46]

### Notes tab [43]

- "Add a note about this tea…", "Add note", "Record", "Photo / scan".
- "Build this tea".
- Description.
- "Source material": Notes, then each saved note marked Voice, Tasting or Supplier note, with who and when.
- SOURCE ATTRIBUTION.

### Orders tab [44]

- "No supplier order yet", or the order's state.
- One gold next action: "Order shop stock", "Review supplier order", "Open supplier order" or "View in Stock".
- Ordered / Received / Incoming.
- Receive buttons for an order on its way.
- "Reorder shop stock".

### Files tab [45]

- A star, "Queue".
- "Add to Sample list" / "In Sample list".
- "Share".
- "Delete", then "Confirm delete".
- Files: "Choose file", a kind (Leaf, Liquor, Wrapper, Label, Price list, Source document), "Attach".
- CHANGE HISTORY (n), "Undo last change", and "Preview undo" on each change.

### The bottom of the sheet

- "Add it to Stock, private until you list it" with **ADD TO STOCK**. 3 taps. [47]
- It opens "From the supplier quote. Change anything before you save.": "Grams here", "What it cost" with currency and amount, "Save to Stock". 4 taps.
- Once in Stock it reads "Stock & listing · View in Stock", with a Collection pill.

---

## Step 6. Orders, arrivals, Stock

### Orders

File: `src/components/TeaCompass/LedgerView.tsx`. 1 tap. [48]

- Empty: "No transactions yet · Mark items as "Buy" in the Compass, or start a new purchase or sale here." Nothing in Curate is called "Buy" or "Compass" today.
- "Purchase Order Builder". Opens "Purchase Order · ORDERING FROM VENDOR": a Sale switch, Vendor Name, Contact, "Browse Stock", CURRENCY, SHIPPING, "Send Purchase Order".
- "QUICK NOTE". Makes a draft for "Unnamed supplier".
- "QUICK SALE". Makes "Unnamed · SELLING TO · 0 ITEMS" with Add photo, PDF and DELETE.
- With a draft: ALL / DRAFTS / PURCHASES / SALES with counts. [49]
- A supplier card: "Draft", total, each line with name, minus and plus, "Total · CNY", "Remove item".
- "More": "Add photo", "Print tea tags", "Share as PDF", "Delete draft" or "Remove local order". [51]
- "Save supplier order". Then "Saved · 1 item" and "Open supplier order ↗", which goes to the purchase orders page. [50]
- A saved line shows a book (Open in Library), a cube (Open in Stock), Ordered / Received / Due / Total, "Awaiting arrival", "Receive 100g", "Record as sent".
- "Receive 100g" receives in one tap. No review sheet comes first.
- Checked in the sandbox: this list is kept on the device. A different browser showed "No transactions yet" after an order was saved.

The path from Source to a saved order is: Order, "Add to order draft", "Review supplier order", "Save supplier order".

### Quotes

Quotes are not in Curate's three rooms. They are on the supplier's page under "QUOTES" (`src/admin/views/VendorProfileView.tsx`). Reached from the gold circle on a supplier line.

### Supplier page [52]

Back, name, Code, "Add face photo", DETAILS (Name, Chinese name, Shop, Vendor code, Address), CONTACTS with "Add contact", At a glance, Products supplied, In Curate, Bought from them, Their teas sold, MORE PEOPLE AND ADDRESSES, QUOTES, Business cards and price lists, CHANGE HISTORY.

### Arrivals

File: `src/components/curate/ArrivalReview.tsx`. Opened by "Review" in Waiting.

- Approve or Reject on each line. Empty: "Nothing here is waiting for your yes." The code says "Nothing is approved unseen".
- Not screenshotted. The sandbox had no arrival waiting.
- Other ways to receive still exist beside it: "Receive 100g" in Orders, the receive buttons in Tea details, and Stock's Received & incoming.

### Add to Stock

Covered in Step 5. Also reached from Waiting, "Chosen, not in Stock yet".

---

## Same job, more than one place

### Saying yes or no to a tea

| Place | Yes | No | Reason asked | Undo |
|---|---|---|---|---|
| Library card | Choose / Chosen | Reject | Yes, optional | Yes |
| Tea details | Choose / Chosen | Reject | No | No. Restore instead |
| Waiting, "Tasted, want it?" | Want | Reject | No | Yes |
| Waiting, "Samples to taste" | none | none | | |
| Source | Selected | Passed on | No | |
| Sort your tasting | Selected | Passed on | No | |
| More filters | Selected | Passed on | | |
| Tasting, impression | "Want to purchase this" | none | | |
| Sample batch | TO ORDER, FAVORITE | PASSED | | |
| Stock sample row | Want (asks how much) | Reject | No | Restore |

The words do not match. Yes is Choose, Chosen, Want, Selected, "Want to purchase this" or TO ORDER. No is Reject, Passed on or PASSED. "Considering" appears in Source, Sort your tasting, More filters and as a card's status word.

### How much you liked it

| Place | Words |
|---|---|
| Tasting | Love / Like / Neutral / Dislike |
| Sort your tasting | Love / Like / Meh / Pass |
| More filters | Love / Like / Neutral / Pass |

### Rating

Buttons 1 to 10 in the tasting and in Source. A slider 1 to 10 on Stock's sample row. Shown as "8/10" on the card and "Scored 7" in Waiting.

### Notes

Five places: the Source note box, YOUR NOTES in the tasting, the Notes tab in Tea details, the mic on a card, and "Add a note" on a Photos tile. Only Source needs a "+" before the note is kept.

### Voice

Five mics: header (owner only), Source note box, tasting top bar, card ("Talk about"), Tea details ("Record"). Plus "Talk" in Import.

### Photo and scan

Photo: Source, the card's camera, Tea details. Scan: Source and Tea details. Tea details also has "Photo / scan" on the Notes tab.

### Starting a tasting

Source "Taste", the card's cup, Waiting "Taste", Tea details, a sample batch row.

### Adding a tea

Source, the "+" in Source, "New entry" in Context, "Rapid entry", Bring in "New tea", Import / "Several teas at once", "New entry" in Orders, Stock's Add tea.

### Choosing a weight

Three lists that differ. Source's slider (50, 150, 300, 600) and its presets (50, 75, 100, 150, 300, 600). The card's quote weight (75, 100, 150, 500, 1,000). The order panel (50, 100, 150, 250, 357, 500). The Sample list has its own (5, 10, 15, 25, 50).

### Receiving

The arrival sheet, "Receive 100g" in Orders, the receive buttons in Tea details, the Source sample receipt, and Stock's Received & incoming. Only the arrival sheet and the sample receipt ask before they record.

### Fields that appear twice

Quoted age, Grade, Pack weight, Pack description and Vendor item number are in Source's "Tea details" fold and again under "More fields" in Tea details. Type, Origin, Year, Quote and Weight can be edited on the card, in Tea details and in Source.

---

## What the two previews left out or changed

### Round 2, the live preview

File: `src/pages/preview/uxCurateStock/CurateScreen.tsx`. It shows only the Library, Tea details and Bring in.

Left out:

- The Source / Library / Orders row.
- The Source form. In Bring in, "New tea" and the import choices only close the sheet. This is the "place they actually get entered" that Adrian could not find.
- The header mic.
- Teaware.
- The Import panel.
- Orders, with its drafts, saved orders and Receive.
- The Samples pill, the Sample list and Sample batches.
- The supplier page and quotes.
- The arrival sheet.
- The Context sheet (trips, visits, Rapid entry).

Kept or changed:

- Library cards keep Choose and Reject.
- Waiting rows for a sample not yet tasted have Taste only. That is the same as today.
- The new "Running low" rows have Reorder only.

### Round 1 and the written brief

Files: `https://github.com/storyoftheleaf/teajia/blob/50123511214471a5b13cdd1550418893f7d5db92/todo/ux-upgrade/curate-and-stock.md`, `https://github.com/storyoftheleaf/teajia/blob/50123511214471a5b13cdd1550418893f7d5db92/todo/ux-upgrade/curate-and-stock-fable.md`

- "Supplier morning" replaced the tasting with a card and a slider. The wheel, texture, effect, storage and the impression page were not there.
- The brief says Curate shows a saved screen after a tasting with Done, order and write description. Today's Library does not.
- The brief gives the Stock sample row's file as `inventory/SampleDecide.tsx`. It is `inventory/phone/SampleDecide.tsx`.
- Its own table lists the rest of what round 1 dropped.

---

## Screenshots

All in `/mnt/project-files/ux-upgrade/curate-map/`, 390 by 844.

01-source-empty, 02-source-filled-order-panel, 03-source-sample-receipt, 04-source-saved, 05-source-vendor-picker, 06-source-vendor-faces, 07-source-context-sheet, 08-source-scan-label, 09-source-tea-details-sheet, 10-source-teaware, 11-source-import-several-teas, 12-bring-in, 13-library-all, 14-library-to-taste, 15-library-chosen, 16-library-waiting-1, 17-library-waiting-2, 18-library-waiting-3, 19-library-rejected, 20-library-card, 21-library-supplier-line, 22-reject-with-reason, 23-view-sheet, 24-more-filters, 25-search-by-code, 26-card-quote-weight-sheet, 27-sort-your-tasting, 28-samples-pill, 29-sample-list, 30-sample-batches, 31-sample-batch-open, 32-tasting-impression, 33-tasting-impression-filled, 34-tasting-wheel, 35-tasting-wheel-floral, 36-tasting-wheel-picked, 37-tasting-texture, 38-tasting-effect, 39-tasting-storage, 40-tasting-save-prompt, 41-tea-details, 42-tea-details-next-step-open, 43-tea-details-notes, 44-tea-details-orders, 45-tea-details-files, 46-tea-details-more-fields, 47-add-to-stock, 48-orders-empty, 49-orders-draft, 50-orders-saved, 51-orders-more, 52-supplier-page.

Not captured: the arrival sheet with something waiting, and the photo viewer.

---

## Questions for Adrian

Each is an item whose purpose could not be confirmed from the code, the docs or your earlier words.

### The order of the steps

1. You said: number one is entering, number two is saying what I want, number three is tasting. But you also said "Tasted it, do I want it?" Which comes first for you at the table, tasting or wanting?
2. "Why are you removing the want and reject from the other ones?" Which ones did you mean: the "Samples to taste" rows in Waiting, which have only "Taste" today, or the sample rows in Stock?

### Source

3. Note box "Impressions or vendor story…": a typed note is lost from the tea unless "+" is tapped before "Save". Is that how you want it?
4. Context sheet, "Rapid entry": when do you use this instead of the normal form?
5. Context sheet, "New session": what does a session mean to you, next to "New trip" and "New visit"?
6. Context sheet, "New trip" and "New visit": do you set these when you sit down, or not at all?
7. Gram slider, the ruler's "Quoted weight" and the Grams box all set the same number. Do you use all three?
8. "Considering / Selected / Passed on": are these the same thing as "Choose" and "Reject" in the Library, in older words?
9. Order panel, "Working / Sample / Personal": what is each one for?
10. Order panel, "Purchase / Free sample / Gift / Transfer / Other": what is each one for?
11. Sample panel, "Received quantity g": Bring in says a sample "never has to be weighed", but this panel will not go on without grams. Which is right?
12. Share sheet, "Account" and "Follow-up" tabs: who do you send a card to, and what is "Follow-up" for?
13. Teaware tab: there is no "Taste" and no "Sample" for teaware. Is that right?
14. Import, "SOURCING RUN · OPTIONAL": is a sourcing run the same thing as a trip?

### Library

15. Card status "Considering": how does a tea become Considering from the Library, when the card only has "Choose" and "Reject"?
16. View sheet, "Transferred": what is a transferred tea?
17. View sheet, "Photos" layout: do you use it?
18. View sheet, "Prices in USD": who is this for?
19. More filters, "Journey" and "Possession": do these words mean what you would call them?
20. "No active encounters match this view.": is "encounter" your word for a tea you met?
21. Reject on the card asks for a reason. Reject in Tea details and in Waiting does not. Should all three ask?
22. Tea details, "Reject" has no Undo. The card and Waiting do. Is that meant?

### Tasting

23. Impression, "Save in my collection": which collection, and how is it different from "Want to purchase this"?
24. Impression, "Want to purchase this": should ticking it make the tea Chosen in the Library?
25. "Love / Like / Neutral / Dislike" in the tasting, "Love / Like / Meh / Pass" in Sort your tasting: one set of words, or two on purpose?
26. Wheel, "Record Floral": is recording only the family something you do?
27. After saving a tasting from the Library, nothing asks "do you want it?". You go back to the list. Is that what you expect?

### Samples

28. Sample batches, "Operational batches": what does "Operational" mean here?
29. Open batch, "graduated": what is a graduated sample?
30. Open batch, "FAVORITE" and "TO ORDER": are these the same as "Chosen"?
31. Sample list, the 5g / 10g / 15g / 25g / 50g chips: is this the amount you ask the supplier for?

### Tea details

32. Files tab, the star "Queue": what is the queue for?
33. Notes tab, "Build this tea": what should this do for you?
34. Notes tab, "SOURCE ATTRIBUTION": what goes here?
35. Files tab holds "Queue", "Add to Sample list", "Share" and "Delete" as well as files. Is that where you look for them?

### Orders

36. "QUICK NOTE": what is it for?
37. "QUICK SALE" and the "SALES" filter: do you sell from inside Curate?
38. "Mark items as "Buy" in the Compass": nothing is called "Buy" or "Compass" now. What should this say?
39. "Print tea tags": when do you use it?
40. "Receive 100g" records the arrival in one tap. The arrival sheet makes you approve first. Which do you want?
41. "Record as sent": sent by whom, to whom?
42. The Orders list is kept on the one device. Did you know, and is that all right?
43. Quotes live on the supplier's page, not in Curate. Is that where you look for them?
