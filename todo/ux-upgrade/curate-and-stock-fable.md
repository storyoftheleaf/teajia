# UX upgrade, second pass: Curate and Stock as additions

**Where we are (2026-11-29):** the first preview missed. Adrian: "What I have current for curate is significantly better still. This is much more confusing. Everything in my tasting and samples I put in there for a purpose and a reason." This page lists what he built and why, what the preview dropped, and three upgrades re-drawn as additions on his own screens. The preview is rebuilt on the real screens (/ux-preview/curate-stock); next he tries it and picks. First pass: [curate-and-stock.md](curate-and-stock.md).

## Why the preview missed

- It never showed today's Curate. "Now" was Stock only, so he could not set version 3 beside what he uses.
- "Supplier morning" was a new page with its own To taste, Decide, Running low and On the way lists. Waiting already is that list, in his groups and his order.
- It put a small card (slider, one text box, "Next sample") where his tasting opens. That card is not his tasting.
- It took the 1 to 10 slider from the Stock sample row, where he chose it, and used it in place of the tasting's own rating row.
- Version 2 added teas from a typed line in Stock. He settled on 2026-11-27 that every tea starts in the Library through Bring in.
- The speed it promised came mostly from leaving his parts out.

## Inventory: what he built, what it is for, what the preview did

### The tasting (`src/components/tasting/TastingSession.tsx`, one screen for Curate, the journal and sessions)

| Part | What it is for | Preview |
|---|---|---|
| Your impression: Love, Like, Neutral, Dislike | His verdict as a taster. Kept apart from the buying decision on purpose. | Dropped |
| "Want to purchase this", "Save in my collection" | Intent and his own shelf, said at the cup. | Dropped |
| Rating, ten number buttons, tap again to clear | The score. A rating alone can be saved. | Replaced by a slider |
| Notes, typed or spoken, one dated note a day, earlier notes kept below | His words over time. One tasting per tea, many notes. | One line, no mic, no dates |
| Texture, Effect, Taste (wheel), Storage with appearance | The shop's own terms with intensity, families, liquor colour. Feeds write-ups and Tea Wisdom. | Dropped |
| "Your tasting selections" recap, tap a word to go back to it | See and fix what was picked. | Dropped |
| Save with "Save this tasting?" on leaving with changes | Nothing entered is lost; nothing asked when nothing changed. | Dropped |
| Saved screen: Done, order, write description | The step after the cup. | Dropped |
| Tasting history per opening (`src/lib/curateTastingSave.ts`) | Each tasting is a record; an old one is never overwritten. | Dropped |
| "Tea 2 of 5" arrows (`TastingSequenceNav`, the `sequence` prop) | Move between teas inside the tasting. Used on the group session page. Curate does not pass it yet. | Rebuilt as "Next sample" |
| Leaf used, asked after the tasting, never during (`LeafUsedAfterTasting`) | Takes the grams off Stock as a tasting use. A Library sample is never weighed. | Dropped; samples shown as "25 g" |

### The Library (`src/components/TeaCompass/BrowseView.tsx`, `BrowseCard.tsx`)

| Part | What it is for | Preview |
|---|---|---|
| Tabs All, To taste, Chosen, Waiting, in the address as `?show=` | One line, no numbers, a gold dot on Waiting ("just a little dot"). | Replaced by its own page |
| Supplier line: face, V code inside the gold circle, folds the group | "I don't see the thumbnail of the person." | Kept the line, lost the teas' cards |
| Card: photo button, cup to taste, rating, short code (V1T12), per gram | Photo is one tap. The code can be said or typed. | Flat rows, no photo, no cup |
| Choose, Reject with an optional reason, Restore, the Rejected view | A rejected tea is kept and found again, with why. | Reject with no reason, no Rejected |
| Considering, Chosen, Rejected | Three states, not two. | Two |
| Sample status: Sample requested, Sample ready | Where the sample is. | Dropped |
| "Batch" link on the card, the Samples pill, Sample list and Sample batches | The list of samples to ask a supplier for, and each batch asked for. The pill shows only when the list has teas. | Dropped |
| View sheet: sort, Photos or List, Rejected, Transferred, Prices in, More filters, Review tasted teas, Sample batches | One sheet for everything that is not a tab. | Dropped |
| Search reads V17 and V17T5 | Find by code. | Kept, in a new place |

### Waiting (`src/components/curate/LibraryWaiting.tsx`, `WaitingRow.tsx`, `shared/needsYou/`)

| Part | What it is for | Preview |
|---|---|---|
| Eight tea groups in order: Arrivals to approve, Samples to taste, Tasted want it?, Chosen not in Stock yet, how much, what did it cost, To write up, no Tea Wisdom entry | Each tea once, under the step that is his. Follows a tea past tasting to the shop. | Four lists, stops at decide |
| Found for you, Shared with you, Imports to finish, To do, Suppliers to reach, Drive | What others left for him. | Dropped |
| One row, one fact, one action; after a tap the row stays and says the next step, with Undo | Carry one tea from sample to Stock without hunting for it. | Tick boxes and two buttons |
| One arrival sheet (`ArrivalReview`, `?arrival=`), Approve or Reject per line | "Nothing approved unseen." | "All came" in one tap |
| Same rule read by Today and by `whats_waiting` | One list everywhere. | A second list |

### Tea details, review and Stock's samples

| Part | What it is for | Preview |
|---|---|---|
| Tea details: one row with Next step, Choose, Reject and the cup; path line; Photos on top | The next step is the one gold button. | Not shown |
| `StockFromQuote`: quote grams and cost offered, saved only on his Save | A quote is not a count and not a paid cost. | Not shown |
| "Sort your tasting" (`SessionReview`): score, flavours, verdict row, then Considering, Selected, Passed on | "Verdict and sourcing decision are separate." The score only suggests a verdict. | Merged into tick, Choose, Reject |
| Stock sample row (`SampleDecide.tsx`): cost and grams tappable, slider, Taste, Reject, Want, then "how much" | Locked with him 2026-10-10 after four rounds. Samples are rows of the Stock list. Want asks how much first. | Slider lifted out; Want and "how much" dropped |
| Bring in sheet: "Sample, or bought?", New tea, Several teas at once, Import files | The one door in. | Passed by, with "new:" lines in Stock |

## Tester findings, checked against the code

| Finding | Verdict |
|---|---|
| A count split between places takes about 12 taps | Holds. The phone tea sheet counts the whole tea only. The split is in "Where it is kept" on the full panel. |
| Stock search ignores T codes | Holds. `parseShortCode` is used only by the Library. |
| "1000+485" is refused | Holds. The phone sheet greys Save with no word. Desktop Count mode says "Type the amount as a number". |
| The tasting never moves on to the next sample | Holds. `BrowseView` opens `TastingSession` without `sequence`. The session page passes it. |
| The V17 search is lost on Back | Holds. It is `useState` in `TeaCompass/index.tsx` and is cleared on a tab switch. |
| The batch review takes every untriaged tea | Holds. `untriaged` is built from the whole Library, not the list in view. |
| Reorder is three screens from the low line | Holds. "Reorder shop stock" is on Tea details, Orders. Waiting has no low group. |
| A score alone cannot be saved | Wrong. A rating counts as content. The screen says "Add a note, rating or tasting observation to save." |
| Nothing holds his morning in one place | Mostly wrong. Waiting is that place, and Today reads it. Only low stock is missing. |
| Bring in is not in the address | Wrong. It opens from `?bring=1`. The open tasting is the part that is not in the address. |
| Deciding several samples needs a batch step | Not found. A Waiting row is one tap, Reject or Want, with Undo. |

## The three upgrades, as additions

Names are placeholders for Adrian to choose.

### 1. "Count with a sum or a place" (placeholder). Quick win.

- **Attaches to:** the phone tea sheet in Stock, `src/admin/components/inventory/phone/PhoneTeaSheet.tsx`, the "On the shelf" line that opens when he taps the shelf number. Also the phone row in `PhoneStockList.tsx` and the Stock search.
- **Added:** the same box reads "1000+485" and "140 house". The quiet words beside it, where "leaves 320" shows today, say the result before Save: "1,485 g", or "140 at Adrian's house, 1,345 at The shop". A place word is one of his own stock places. The T code sits small under the tea's name on the row. Stock search reads V1T3 the way the Library does (`src/lib/shortCodes.ts`).
- **Untouched:** tap the row to open the sheet, minus, the number, plus, Year, price, cost, the Shop switch, "Where it is kept" on the full panel, the recount written to the ledger. Still a recount, never an add.
- **Taps:** plain count 3 before, 3 after. Count with a sum: 3 plus his own arithmetic before, 3 after. Count with a split: about 12 before, 3 after.
- **Address:** the open sheet and the open count line are steps.
- **Looks like:** today's sheet and its one form line, with `ItemCode` under the name in `text-ui-10 text-tea-text-dim` and the result in the existing `text-ui-12 text-tea-text-dim` slot.
- **Dropped from the preview:** the gold box in place of the number on the row. Tapping the row keeps meaning what it means today.
- **Agent:** `count_stock` reads sums, "rest" and T codes.

### 2. "Count mode on the phone" (placeholder). Bold.

- **Attaches to:** Stock's phone list and its View sheet (`StockBrowseBar.tsx`, `StockViewOptions.tsx`). It brings over his own Count mode, `src/admin/components/inventory/stock/StockCount.tsx` (Adrian, 2026-11-26: stand at the shelf, type, Enter, next tea), which today runs on the desktop only.
- **Added:** one row "Count" in the View sheet. The same count bar opens above the bottom bar and walks the teas in view, top to bottom, so a supplier or a search sets which teas. Its box reads sums and place words, with the reader from upgrade 1.
- **Untouched:** the list, the rows, the tea sheet, the supplier rail, Count mode's own rules (Enter saves, blank skips, a typed 0 is a count of zero, one ledger entry a tea).
- **Taps:** five teas before, about 15 taps and five sheets opened and closed. After, 2 taps to start, then a number and Enter for each tea, then Done.
- **Address:** Count mode is a step (`?count=<tea>`), so Back leaves it and returns to the list.
- **Looks like:** the existing `stock-count-bar` (`bg-tea-elevated`, `rounded-xl`, tea name in the display face, "On the books" in `text-tea-text-sec`) held above the nav with the `bottom-nav` class, the tea being counted marked by the existing `data-counting` row style.
- **Dropped from the preview:** the "Count or add" box over the list, lines matched by nickname, and "new:" lines. A new tea comes in through Bring in, where "Several teas at once" already takes a spoken or pasted list.
- **Agent:** one `count_stock` call with several lines and one preview to confirm.

### 3. "Stay with one supplier" (placeholder). Bold. Replaces "Supplier morning".

No new page. Four small additions to the Library he uses. His tasting is opened exactly as it is.

- **Attaches to:** the Library, `src/components/TeaCompass/BrowseView.tsx` and `index.tsx`; Waiting, `src/components/curate/LibraryWaiting.tsx` and `shared/needsYou/kinds.ts`.
- **Added, a:** the Library search lives in the address (`?q=V17`, a refinement). It survives Back, a tab switch and the tasting. Waiting with V17 typed is then everything waiting from that supplier, in his own groups.
- **Added, b:** the open tasting is a step in the address (`?taste=<tea>`), and the Library hands it the teas in view as `sequence`. His tasting then shows its own "Tea 2 of 5" arrows, as it does at a group session. Nothing inside the tasting changes: no auto-advance, no short card.
- **Added, c:** "Review tasted teas" in the View sheet hands "Sort your tasting" the teas in view, so with V17 typed it sorts V17's. The screen itself is untouched.
- **Added, d:** one more Waiting group, "Running low" (placeholder), placed after "Chosen, not in Stock yet". Each row is the same `WaitingRow` with the fact "180 g left" and one action, Reorder, which opens the "Reorder shop stock" he already has. Ask him first: Today already shows low stock, and one rule must feed both.
- **Untouched:** every part in the inventory above. Tabs, cards, Choose and Reject with a reason, the View sheet, the Samples pill, batches, the eight groups, the row that stays and says the next step, the arrival sheet, the leaf-used line, verdict apart from decision.
- **Taps:** taste five V17 samples, about 22 before, about 18 after (the close and reopen between teas becomes one arrow). After Back the search is still there: retyping goes from every time to never. Review V17's tasted teas: all teas listed before, V17's only after. Reorder from the low line: three screens before, one tap after.
- **Looks like:** today's Library with the search open in `ListControls`, the Waiting groups under the same `library-supplier-header`, the new group drawn with `WaitingRow` and a `secondary` small `Button`, and the tasting with its existing `TastingSequenceNav` row under the heading.
- **Dropped from the preview:** the supplier page, its four lists, the score card and slider, "A word or two", "Next sample", tick and decide together, "Same as last time" as a second order form, "All came" in one tap.
- **Held for later, not in this pick:** saying a short line on an arrival. It belongs on the arrival sheet's own row and needs the worker to take an amount.
- **Agent:** `whats_waiting` takes a supplier. No batch decide.

An honest note on speed: upgrade 3 saves fewer taps than the first preview claimed. The rest of that saving was his tasting, cut down.

## The rebuilt preview

- "Now" shows both today's Stock and today's Curate Library, Waiting and tasting, so each version sits beside what he uses.
- Each version renders the real components with made-up data, the way `preview/tea-ui/reference.tsx` already does for the Library card, Tea details and the full tasting. The addition is drawn on top. No screen is redrawn by hand.
- Every step is in the address. Nothing is sent.
- No counts at him, no streaks, no nudges. The Waiting dot stays a dot.

Pick: _waiting on Adrian_.
