# Shipping routes: pick up here

Paused by Adrian on 2026-12-16: "I want to lay out the structure so I can resume at any point." Everything below is ready to resume from any step, by Adrian or any agent.

## What Adrian decided

- Bali is home base. Most stock is there, he sells locally and he likes it on hand (2026-12-16).
- The buyers that matter are the US, UK and EU; Australia a few; Hong Kong, Taiwan and Japan maybe. Small amounts, no food certificates, better packaging.
- The tea is Chinese tea, so every country treats it as Chinese tea wherever it is posted from.
- A China base may come later for teas found there. There is no China shipper yet: "will have to work out one day or hire someone to" (2026-12-16). China lanes stay a researched option, not an active route.
- No shipping price at checkout until each tea's place and route are known (2026-12-16). Checkout price is a one-way door: it waits for his yes.

## Where it all lives

| What | Where |
|---|---|
| The grid: buyer places down, origins across, each square opens its route | Manage > Purchases > Map, "Where a parcel can go", **Grid** (`/admin/purchase-orders/map?routes=grid`, owner only) |
| One route's ways, costs, days, contacts, duty, papers, next question | Its lane note, `data/logistics/lanes/<from>-<to>.md` (format: `data/logistics/README.md`) |
| What each country needs for a small parcel of tea | `data/logistics/countries.md` |
| Where a tea physically is, and where it can go from there | A tea's stock panel, "Where it can go" (stock places carry a region) |
| How a way went, in Adrian's words | "Used it? Say how it went" on each way in the route card |
| Researching a new route or country | The `ship-scout` skill (`.claude/skills/ship-scout/SKILL.md`): research only, never contacts a company |

## Next steps, in order

1. **Ask the Pos Indonesia counter once** (Adrian, in person): EMS to the US, UK and Germany, 500 g of tea: the price, and is any paper needed? Write the answer into bali-us, bali-uk and bali-eu.
2. **Three test parcels from Bali** to the US, UK and EU. Write the real cost, the days and any bill at the buyer's door into each lane; mark the way used on the map.
3. **Fill the empty squares that matter**: EMS price Bali to UK and EU; whether Pos Indonesia still takes US parcels (many posts paused in Aug 2025). Run `ship-scout` on bali-uk and bali-eu.
4. **Packaging**: sealed, labelled "tea, product of China, 100 g", value written honestly. Design it once, use it for every parcel.
5. **Tax numbers** (UK VAT, EU IOSS) only once a few orders a month go there.
6. **Checkout shipping price** per buyer place, read from the same lanes (one-way door, Adrian's yes).
7. **China base**, when Adrian finds or hires someone: one seller or warehouse posting single orders on a tax-paid line (lanes china-us, china-uk, china-eu hold the research).
