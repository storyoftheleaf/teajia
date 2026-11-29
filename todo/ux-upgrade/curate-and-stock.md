# UX upgrade: Curate and Stock

**Where we are (2026-11-29):** testers done; three upgrades chosen; preview being built at `/ux-preview/curate-stock` on the thread branch. Next: Adrian tries and picks.

## The area

Curate is where teas and samples come in (photo, talk, paste), get tasted, chosen or rejected, ordered and approved on arrival. Stock is the shelf: grams by place (The shop, Adrian's house), cost with its currency, price, and whether the shop shows it. Adrian uses both on his phone, often mid-count; other sellers use them for teas they already own.

Main jobs, most frequent first: count a tea; find a tea and see what is left; bring in a sample and decide on it; put a tea on the shelf with cost; reorder and approve arrivals.

## What the testers found

**Adrian mid-count (phone):**
- A count with a split by place takes about 12 taps, 3 choices and a subtraction done by hand; the rest is left "Not placed yet".
- "Last counted" opened on Receive, so a weighed total was added, not set. Fixed in PR 708.
- Stock search does not read T codes (V1T3) and rows do not show them; "1000+485" in the amount field is refused silently.
- Putting a chosen Library sample on the shelf crosses into Curate and is prefilled with the cake's quote, not the sample.
- Bring in, capture, tasting and the stock panel are not in the address, so Back leaves the page.
- Agent: count_stock does one tea and one place per confirm; three teas with a split is 8 calls and 4 approvals.

**Adrian the daily regular (desk):**
- Nothing holds his morning in one place: low stock is on Today, tasting in Curate, deliveries in Purchases; Curate Waiting has no low stock.
- Tasting five V17 samples is about 22 taps; a score alone cannot be saved; the tasting never moves on to the next sample; the V17 search is lost on Back or a tab switch.
- Reorder lives in the Ledger, three screens from the low line, defaults to the quote's grams and the card price, not last time.
- A short line on an arrival cannot be said in Curate's arrival sheet; in Purchases a forgotten "Cancel remaining" leaves it Coming forever.
- Agent: whats_waiting leaves out low stock and parcels; no batch decide; curate_approve_arrival takes no amount.

**Another seller, first time:**
- Adding a tea they already own goes through Curate as a quote, then Add to Stock, then Save to Stock: weight and cost asked twice, about 11 taps a tea.
- Currency starts on yuan whatever the account's currency; price only as USD per gram.
- Going on sale is three buttons in a modal, then a Settings checkbox, then payment details; the tea says "Visible to customers" while the shop is closed.
- New accounts fall back to Adrian's 85 yuan/kg freight, so a gift at cost 0 lists for pennies.
- Owner words throughout ("tasting", "quote", "Approve listing", "Adrian" in connector text).
- Agent: create_tea works per tea; no bulk; no tool opens the shop.

## The three upgrades

1. **Count from the row** (quick win). Need: set a tea's weight in one move from the list, splits and sums included. Tap the number on the row, type "1000+485" or "140 house" (the rest goes to the shop), and it is always a recount, with Undo on the same line. T codes on rows and in search. Agent: "V1T3 is 1000 plus 485" through count_stock taking sums, "rest" and T codes.
2. **One line per tea** (bold). Need: count or add many teas in one go, the way he says them. One box at the top of Stock: type, paste or say lines ("V1T3 1947", "V37T1 140 house rest shop", "new: Jasmine pearls 250 g cost 120 yuan"); each line shows the tea it matched (tap to change) and the result; one Save. Same box serves a seller's first twelve teas. Agent: one count_stock call with lines, one preview to confirm (missing today).
3. **Supplier morning** (bold). Need: do everything waiting from one supplier in one place. Tap V17: samples to taste one after another (a score alone saves), tick and choose or reject together, low teas with "Same as last time" reorder, parcels on the way with "All came" or "this one short". Agent: "What's waiting from V17?" then "T3 and T5 yes, the rest no" (whats_waiting by supplier and a batch decide, both missing).

Pick: _waiting on Adrian_.

## The preview

`/ux-preview/curate-stock` on the thread branch's Cloudflare preview, fake data only, every API call stubbed.
