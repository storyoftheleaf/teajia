# Curate, redesigned around one panel

**Built into the admin Curate (2026-12-01).** Adrian's pick, "New, look B, card 4, guided Waiting", is what Stock shows wherever it opens Curate's parts (Curate's own page closed on 2026-12-27): they are wrapped in `CurateRedesignProvider` with `NEW_CURATE`, and the look lives in `src/styles/curate-directions.css`. The other drafts (looks A and C, cards 0 to 3, Waiting 0 to 3) are deleted with their switches. The preview at `/ux-preview/curate-stock` stays, in development only, showing today's Curate beside the new one. Still to do: a wanted tea's grams go onto the supplier's draft order, which is kept on this device in the ledger store; the shop should keep it on the server so another device sees it.

**Adrian's 43 answers (2026-12-02).** Each question's answer and decision: `/mnt/project-files/ux-upgrade/curate-questions/decisions.md`. Built from them (PR `claude/curate-answers`): the slider's marks are standard weights per form (loose 50 g to 1 kg with both jin, cakes 75 to 400 with 357), the reject sheet has five reasons to tap and a note, a card rejected in the Library stays in view with Undo and Add a reason, Print tea tags makes a sheet of QR labels with how many of each and a scan opens the tea (since 2026-12-03 the tags are Adrian's pick from the tea tags design, Clean 2, Side, with the code printed large: an order or a tea's panel adds to Tags to print in the Library, and a tag's QR opens `teajia.com/q/<code>`), and the words New sitting, Trip and Kept as. Waiting on Adrian's yes: removing Save in my collection from Curate's tasting, folding a batch's FAVORITE into Want, folding Rapid entry into Several teas at once, removing Follow-up from the share sheet and the Photos layout. Still to do: draft supplier orders on the server (a new table, no rows rewritten), so another device sees them.

The proposal as Adrian read it follows. It rests on [the map of today's Curate](curate-map.md) and the screenshots in `/mnt/project-files/ux-upgrade/curate-map/`.

The idea in one line: Source is the model, so every tea opens as the same control panel, and one Reject and Want pair is on every tea row. "Want" and "Reject" are placeholder words. Adrian names the pair (question 1).

Taps are counted the way the map counts them, from opening Curate. Source is 0. The rule after: from the room you are in, nothing is more than two taps away.

## 1. The structure

Three rooms, as today: Source, Library, Orders. No nav word changes.

| Screen | What it is | Address step |
|---|---|---|
| Source | The control panel for a new tea, teaware or an import. Rows put in his table order: enter and note, want it, taste. | `?tab=source`, `&panel=order` or `sample` |
| Library | Tabs All, To taste, Chosen, Waiting. Supplier lines and cards. Search, View, +. | `?show=`, `?q=` (refine), `?view=1` |
| Tea panel | Today's Tea details, laid out like Source. One page, no hidden tabs. Opens from any tea row. | `?tea=<id>`, `&at=notes` (refine) |
| Tasting | His tasting, untouched. One row added after Save: "Do you want it?" | `?taste=<id>` |
| Samples sheet | Sample list on top, sample batches under it. One sheet from the Samples pill. | `?samples=1`, `&batch=<id>` |
| Orders | Drafts and saved supplier orders. | `?tab=orders`, `&order=<id>` |
| Small sheets | Bring in, View, More filters, Context, Vendor, Scan, Share, Reason, Arrival, Supplier page. All as today. | one `useStepParam` each |

### Where every part went

| Today's part | Where it is after | Taps before | Taps after |
|---|---|---|---|
| **Top.** Back, Source / Library / Orders, header mic, "saved to the shop" line, Recover older local work | Same | 0 to 1 | same |
| "Samples N" pill | Same place. Shows when the list has teas or a batch exists. Opens the Samples sheet | 1 | 1 |
| Orders row: "New entry" | Question 8. The Source tab is beside it | 2 | 1 |
| Orders row: "Search transactions" | Same | 1 | 1 |
| **Source.** Vendor chip: type a name, Faces, New | Same | 1 to 2 | same |
| Context chip: drafts from this sitting, Rapid entry, New session, trips, visits, Clear, Apply | Same sheet | 1 to 2 | same |
| "New entry" inside Context | Question 8. The "+" beside the Context chip | 2 | 1 |
| "+", small Save, Tea name and suggestions, Scan, Origin, Type, Year, Currency, Price, Grams, Form, shelf line | Same rows, same order | 0 to 1 | same |
| Gram slider | Same. Its marks become tappable | 0 | 0 |
| Ruler, "Quoted weight" sheet | Question 6. Folded into the slider's marks | 2 | 1 |
| Photo | Camera button at the left of the note row | 1 | 1 |
| Note box and its mic | Moves up, right under the facts. Save keeps what is typed | 1, plus "+" | 1 |
| "+" Add note | Stays, for a second note on the same tea | 1 | 1 |
| Considering / Selected / Passed on | Reject and Want. No answer yet is what Considering was (question 1) | 1 | 1 |
| Taste, "Edit tasting", "Tasting 8/10" | First button of the action row | 1 | 1 |
| Order and its panel: amount, chips, Working / Sample / Personal, Purchase / Free sample / Gift / Transfer / Other, Add to order draft | Same panel, opens under the action row | 1, add 2 | same |
| Sample and its panel: grams, review, confirm | Same panel. Grams optional. One more choice, "Ask for one" | 1, record 3 | 1, record 2 |
| Save | Bottom row, right | 1 | 1 |
| Tea details fold: 中文名, Quoted age, Grade, Pack weight, Pack description, Vendor item number, Supplier record, freight, Store settings | Same fold, bottom row, left | 1 | 1 |
| Share icon and its sheet: Account, Link, Follow-up | Same, bottom row | 1 | 1 |
| Existing tea in Source: Library link, rating row, tasting words | Same | 0 | 0 |
| Teaware tab | Same, with the two-word pair | 1 | 1 |
| Import tab, all of it | Same | 1 | 1 |
| Bring in: "Sample, or bought?", New tea, New teaware, Several teas at once, unfinished imports | Same | 2 to 3 | same |
| Bring in: "Import files" | Question 8. Same panel as "Several teas at once" | 3 | 3 |
| **Yes or no.** Card: Choose / Chosen | Want, in the shared pair | 2 | 2 |
| Card: Reject, then the reason sheet | Reject acts at once. "Undo" and "Add a reason" show on the card (question 2) | 3, plus typing | 2 |
| Card: Restore | Tap the lit Reject again, or Undo | 3 | 3 |
| Card status word | Same slot. Sample requested, Sample ready stay. The pair shows the rest | 2 | 2 |
| Waiting, "Samples to taste": Taste only | Taste, Reject, Want | none | 3 |
| Waiting, "Tasted, want it?": Reject, Want, Undo | Same, plus "Add a reason" | 3 | 3 |
| Tea details: Choose, Reject, Restore | Same pair, now with Undo and "Add a reason" | 3 | 3 |
| "Sort your tasting", "Review N tasted teas" | Question 3. Waiting's "Tasted, want it?" group | 3, decide 4 | 2, decide 3 |
| Stock sample row: slider, Taste, Reject, Want, how much | Same control, same words | n/a | same |
| **Tasting.** Top bar, impression, rating, notes and history, selections, capsule, centre button, texture, effect, wheel, storage, save prompt | Same. Nothing cut | 1 to 3 | same |
| After Save: straight back to the list | One row first: "Do you want it?" Then back, or the next tea | none | 1 |
| Leaf used, asked after | Same, after the question | same | same |
| **Library.** Tabs, gold dot, search, View, "+" | Same. Search is kept in the address | 1 to 2 | same |
| Supplier line: gold circle, name, fold, pencil | Same | 2 | 2 |
| Card: name, code, mic, given name, type, rating, year, camera, cup, per gram, quote, weight sheet, Batch link, "Add information" | Same | 2 | 2 |
| "Showing Rejected x", filter line, "Clean up", empty words | Same. "encounters" reads "teas" | 1 | 1 |
| View: Sort, Photos / List, Rejected, Transferred, Prices in, More filters | Same | 2 to 3 | same |
| More filters: Decision, Verdict | Same. Decision reads No answer, Want, Reject. Verdict uses the tasting's words | 4 | 4 |
| View: "Sample batches" | Question 8. Lower half of the Samples sheet | 3 | 2 |
| Photos layout, "Add a note" on a tile | Same | 3 | 3 |
| Waiting: "+ A to-do", the eight groups, what others left, "In Stock, no Library card" | Same groups, same order | 2 to 3 | same |
| Sample list: gram chips, remove, Clear all, Save as sample batch, Print, WhatsApp | Top of the Samples sheet | 1 | 1 |
| Sample batches: list, "+ New batch" | Lower half of the Samples sheet | 3 | 1 |
| Open batch: counts, search, filters, status chip, edit, taste, delete, labels, Import from Library | Same screen. TO ORDER and PASSED read as the pair | 4 | 2 |
| **Tea details.** Name, supplier, type, year, code | Top of the tea panel | 2 | 2 |
| "Next: ..." and the path of nine steps | Same row | 2, open 3 | same |
| Quote, Weight, Per gram | Same line of figures | 3 | 3 |
| Cup, "Tasted" | "Taste" in the action row | 3 | 3 |
| Tea tab: Scan, Photo, Given name, Origin, Tea type, Form | "Photo" in the action row. The rest in the Tea section | 3 | 3 |
| "More fields" | Open in the Tea section. No fold | 4 | 3 |
| Notes tab: note box, Add note, Record, Photo / scan, Build this tea, Description, source notes, Source attribution | Notes section. "Talk" in the action row | 4 | 3 |
| Orders tab: state, gold next action, Ordered / Received / Incoming, Receive, Reorder | Orders section. "Order" in the action row | 4 | 3 |
| Files tab: "Add to Sample list" | "Sample" in the action row | 4 | 3 |
| Files tab: Share | Share icon at the top right of the panel | 4 | 3 |
| Files tab: Choose file, kind, Attach, Change history, Undo last change, Preview undo, Delete | Files section. Delete is last | 4 to 5 | 3 to 4 |
| Files tab: star, "Queue" | Question 5 | 4 | removed |
| Bottom bar: ADD TO STOCK, the from-the-quote form, "View in Stock", Collection pill | "Stock" in the action row. Same form opens in place | 3, save 4 | same |
| **Orders.** Purchase Order Builder and its sheet | Same | 2 | 2 |
| QUICK NOTE, QUICK SALE, SALES filter | Question 7 | 2 | see question |
| ALL / DRAFTS / PURCHASES, supplier card, lines, minus and plus, Remove item | Same | 1 to 2 | same |
| More: Add photo, Print tea tags, Share as PDF, Delete draft | Same sheet | 3 | 3 |
| Save supplier order, "Open supplier order" | Same | 2 | 2 |
| Saved line: book, cube, Ordered / Received / Due / Total, Record as sent | Same | 2 | 2 |
| "Receive 100g", and Receive in Tea details | Opens the one arrival sheet on that line. He approves there | 2 | 3 |
| Arrival sheet, supplier page, quotes on the supplier page | Same | same | same |

## 2. Phone layouts

Build notes for all of them. New parts go in `src/components/curate/`; `TeaCompass/` is frozen to fixes. Every sheet is a `BottomSheet` opened by `useStepParam`. Buttons are `Button` with `variant`. Rows are `--tap-min` high with `--space-2` between buttons and `--space-4` at the sides. Nothing scrolls sideways; rows wrap.

### The pair (one shared part)

Extend `src/components/curate/DecisionControl.tsx`. Today it draws Considering, Selected, Passed on.

- Two words in one thin frame, the `.mode-switch` look: Reject on the left, Want on the right. Primary on the right, as in Stock's sample row.
- Neither lit means no answer yet. A lit word has the look of today's lit "Chosen": `bg-tea-elevated` with the gold underline. Tap a lit word to clear it.
- After a tap the row stays where it is and says so in one quiet line under it, `text-ui-12 text-tea-text-sec`: "Rejected. Undo. Add a reason" or "Wanted. Undo". This is `WaitingRow`'s own behaviour, used everywhere.
- "Add a reason" opens today's "Reject tea" sheet. The reason is saved to the notes as "Rejected (date): reason", as today.
- Used by: Source, Teaware, the Library card, Waiting rows, the tea panel, the tasting's end row, sample batch rows. Stock's `SampleDecide` keeps its own control and its "how much" step, with the same two words.

### Source [01] [02]

`CaptureFlowLayout`, one card, same look as today. Nine rows, where today has ten.

1. Vendor chip. Context chip. "+". Small Save once something is typed. Unchanged.
2. Tea name. Scan button at the right. Unchanged.
3. Origin. Type. Year. Unchanged.
4. Currency chip and Price. Grams. Form. Unchanged.
5. Gram slider. Its marks are tappable words at `text-ui-12`, each with `tap-target`: 50, 100, 150, 250, 357, 500. The ruler button is gone. An odd weight is typed in Grams. The shelf line sits under it once price and grams are known.
6. Camera button (`btn-icon`, shows a thumbnail and a count once there are photos). Note box "Impressions or vendor story…". Mic. The "+" shows once text is typed.
7. The pair, full width: Reject, Want.
8. Three equal `secondary` buttons: Taste, Sample, Order. Taste reads "Tasting 8/10" after one. Sample and Order open their panel under this row, as today.
9. "Tea details" fold at the left. Share icon. Save at the right, `primary`, off until there is a name or a photo.

- Save, top or bottom, first keeps any text still in the note box. The box clears for the next tea.
- Sample panel: two choices, "Ask for one" (puts the tea on the Sample list with the 5 to 50 g chips) and "It is here" (grams optional, then "Record sample"). No grams means unknown, never a made-up weight.
- Order panel: unchanged. Its chips use the same weights as row 5.
- Teaware and Import tabs: unchanged, apart from the pair on Teaware.

### Library [13] [20] [16]

Row 2 is `ListControls`, unchanged. Supplier lines are `SupplierLine`, unchanged.

The card keeps its four lines. Only the last line changes:

- Lines 1 to 3 unchanged: name, code, mic. Given name, type, rating, year. Camera, cup, per gram, quote, weight. Then the Batch line when there is one.
- Last line: the pair at the left (Reject, Want), "Add information" at the right. The quiet line with Undo shows under it after a tap.

Waiting rows are `WaitingRow`:

- Photo, name, then supplier, code and the one fact. Unchanged.
- Action line, right aligned. "Arrivals to approve": Review. "Samples to taste": Taste, Reject, Want. "Tasted, want it?": Reject, Want.
- Later groups are teas he already wants. They keep their one action (Add to Stock, Count, Add cost, Write it up, See). Tapping the row opens the tea panel, where the pair is.

View sheet: Sort chips, Show chips, then `SheetRow`s "Prices in" and "More filters". Two rows shorter than today.

### Tea panel [41] [43] [45] [47]

One `BottomSheet`, one scrolling page. Opens from "Add information", a Waiting row, a batch row or a saved order line.

1. Close X top left. Share icon top right. `TeaPanelSummary plain`: name (tap to edit), supplier in gold (opens `SupplierSheet`), then type, year, code.
2. `TeaPathLine lead`: "Next: Want it?" with the fold arrow, and the one gold action at the right (`.btn-face`). Unchanged.
3. The pair, full width.
4. Figures in one line: Quote, Weight, Per gram. Tap to edit, as today.
5. Action row, Source's rhythm. Six `secondary` buttons in two rows of three: Taste, Photo, Talk. Sample, Order, Stock.
   - Taste opens the tasting and reads "Tasted 8/10" after one. Photo opens the phone's photo screen. Talk starts recording into Notes.
   - Sample opens the same two-choice panel as Source, in place. Reads "On Sample list" once added.
   - Order opens the same order panel as Source, in place.
   - Stock opens `StockFromQuote` in place. Reads "In Stock ›" once there, with the Collection pill beside it.
6. Jump row that stays at the top while scrolling (`TabList`, underline look): Tea, Notes, Orders, Files. A tap scrolls to that section. It changes `&at=` in the address as a refinement.
7. Tea section: photo strip and Scan. Given name, Origin. Tea type, Form. Then the more fields, open, two to a row: Quoted age, Grade, Pack weight, Pack description, Vendor item number, Supplier record, freight default, Store settings.
8. Notes section: `NoteThread` box with Record and "Photo / scan". Closing the panel keeps typed text as a note. "Build this tea". Description. Each dated note with who and when. Source attribution.
9. Orders section: the order's state, Ordered / Received / Incoming, Receive (opens `ArrivalReview`), "Reorder shop stock".
10. Files section: Choose file, kind, Attach. Change history with "Undo last change" and "Preview undo". Delete last, `quiet` with `.btn-danger`, then `ConfirmDialog`. Section headings use the spaced gold capitals of "CHANGE HISTORY".

### Tasting [33] [34] [40]

`TastingSession` is opened exactly as it is. Three additions, each a new optional prop so sessions and the journal are untouched.

- It is a step in the address. Browser Back leaves it and asks to save if there are changes.
- The Library passes the teas in view as `sequence`, so his own "Tea 2 of 5" arrows show.
- After Save, where "Saved" shows, one row under the top bar: "Do you want it?" then the pair and a quiet "Not yet". One tap answers and goes back to where he came from, or on to the next tea in the sequence. If "Want to purchase this" is ticked, Want is already lit and one tap confirms it.

The leaf-used line follows as today. Nothing shows during the tasting.

### Samples sheet [29] [30]

- Opened by the "Samples N" pill. Top: the Sample list, its rows and gram chips, then "Clear all", "Save as sample batch", "Print", "WhatsApp".
- Under a hairline: "Sample batches" (today's word "Operational" is dropped), "+ New batch", and one row per batch.
- A batch row opens today's batch screen, unchanged apart from the pair's words.

### Orders [49]

- "Search transactions". Filter chips ALL, DRAFTS, PURCHASES. Supplier cards with their lines, "More" and "Save supplier order". Unchanged.
- One gold button under the list: "Purchase Order Builder".
- Empty words: "No orders yet. Tap Order on a tea."

## 3. Questions for Adrian

**Answered 2026-11-29 10:41 UTC: yes to all eight.** 1: fold into the pair, words "Want" and "Reject" (his "go with your lean"). 2: Reject is one tap, a reason is possible after. 6: yes, "make sure you fold it in" (the slider marks carry every weight the ruler had). Next: three looks on this structure (one close to today, polished; two very different), by Fable.

1. **Considering / Selected / Passed on.** What do you have "Considering" for? I'm thinking of folding the three into one Reject and Want pair, with "no answer yet" standing for Considering. Would that work? Better because Choose, Chosen, Want, Selected, Passed on, Reject, TO ORDER and PASSED become two words, the same on every tea. Still one tap, on every row and at the top of the panel. And what do you want the two words to be?
2. **The reason on Reject.** What do you have the reason box coming first for? I'm thinking of making Reject one tap everywhere, with "Add a reason" and "Undo" showing on the row right after. Would that work? Better because a no at the table is one tap, where the card takes three today. The reason is still one tap away and still saved in the notes.
3. **"Sort your tasting".** What do you have this for? I'm thinking of folding it into Waiting's "Tasted, want it?" group. Would that work? Better because it is the same list of tasted teas with no answer, one tap closer, with Undo. Love and Like stay in the tasting, which the row's cup opens.
4. **The four tabs in Tea details.** What do you have Tea, Notes, Orders and Files as separate tabs for? I'm thinking of folding them into one page laid out like Source, with a row of six buttons on top and the four names as a jump row. Would that work? Better because nothing hides behind a tab. Every part is on the one panel, a tap or a scroll away.
5. **The "Queue" star.** What do you have this for? I'm thinking of removing it. Would that work? In today's Curate nothing reads it: the list does not sort or filter by it. "To taste" and the Sample list already hold what you mean to taste.
6. **The ruler and its "Quoted weight" sheet.** What do you have this for, next to the slider and the Grams box? I'm thinking of folding it into the slider, whose marks become the weights you tap. Would that work? Better because a weight is one tap where it is two today, and Source, the card and the order panel share one list of weights.
7. **QUICK NOTE and QUICK SALE in Orders.** What do you have these for? I'm thinking of removing Quick sale and the SALES filter, since Sales is its own room on the bar, and folding Quick note into "Purchase Order Builder". Would that work? Better because Orders then holds supplier orders only, with one way to start one.
8. **Second copies of the same button.** What do you have these for? I'm thinking of removing four. "New entry" in the Context sheet (the "+" is beside it). "New entry" in Orders (the Source tab is beside it). "Import files" in Bring in (it opens the same panel as "Several teas at once"). "Sample batches" in View (it moves under the Sample list, behind the pill). Would that work? Each job keeps its closer door.

### Settled without asking, from the code and his own words

- Table order is enter and note, want it, taste. Source's rows follow it.
- A sample never has to be weighed. The receipt takes no grams as unknown.
- Every Receive opens the arrival sheet: "Nothing is approved unseen."
- "Want to purchase this" in the tasting answers the end question as Want. "Save in my collection" is his own shelf and stays apart.
- Orders must read the shop's orders. Today the list is kept on one device. That is a fault to fix, not a design choice.
- A "sourcing run" in Import is a trip. A "session" is one sitting. "Transferred" is a tea already in Stock. "Graduated" reads "in Stock". Filters use the tasting's Love, Like, Neutral, Dislike.

## Three looks

Built for Adrian's pick, on the structure above, with nothing removed. He picked B with card 4 and Waiting guided; A and C were deleted once B was built in. The look is one file, `src/styles/curate-directions.css`. Pictures of Source, the Library cards, the tea panel, the tasting and Waiting, each as today, A, B and C: `/mnt/project-files/ux-upgrade/curate-directions/`.

- **A. Today, polished.** Today's cards and places. Every button is one height; the pair, the three actions and Save sit on the same columns; "Tea details" and "Add information" line up with the fields above them.
- **B. Flat rows, like the shop.** No boxes. Rows run edge to edge on hairlines, words you tap are the shop's spaced capitals, an empty field reads as its own word, the note is italic serif on a gold rule. Origin, Type, Year and Price, Grams, Form share three columns with Taste, Sample, Order; a card ends in Reject, Want, Add information.
- **C. Every answer under the thumb.** Source and the tea panel keep the answers in a bar at the bottom: Taste, Sample, Order over Reject, Want, Save, on three columns. In the Library every tap of a tea is in one column at the right (Talk, Photo, Taste; Reject and Want; Add information). The tasting's question rests on top of its own bar.

## 4. What stays exactly as it is

- The tasting: impression, "Want to purchase this", "Save in my collection", the ten rating buttons, notes with dated history, "Save notes", his selections, the capsule and centre button, texture, effect, the wheel with its taste and aroma halves, storage and appearance, the save prompt, one record per tasting.
- Source's look and its top five rows, the vendor picker with faces, Context with Rapid entry, sessions, trips and visits, Scan, the shelf line, the Order panel, the Share sheet, Teaware, Import.
- Bring in as the one door, with "Sample, or bought?".
- The Library's tabs and gold dot, search by code, supplier lines, the card's first three lines, the Photos layout, Rejected and Transferred, Prices in, More filters.
- Waiting's eight groups in their order, what others left, the row that stays and says the next step.
- The Sample list, batches and the batch screen. The Stock sample row with its slider and "how much".
- The path of nine steps, Add to Stock from the quote, Build this tea, change history and undo, the arrival sheet, the supplier page and quotes.
- The three rooms and every word on the bar.
- Before any build: a phone preview on the real components, beside today's screens, with three looks for the pair, for his pick.
