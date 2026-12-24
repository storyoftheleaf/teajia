# Shipping routes: pick up here

Resumed 24 Dec 2026. The [US](../../data/logistics/lanes/bali-us.md), [Great Britain](../../data/logistics/lanes/bali-uk.md) and [Germany](../../data/logistics/lanes/bali-eu.md) notes now separate the services to check from a confirmed quote. None has a verified 500 g price.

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

1. **US counter check.** Ask about Pos Ekspor for a paid order of plain dried Chinese tea. The US row of the [service list](https://booking.posindonesia.co.id/posint) leaves EMS blank. The [US note](../../data/logistics/lanes/bali-us.md) has a question in Indonesian. Check the 500 g packed example and the real parcel’s weight, dimensions, ZIP code, minimum charge, food paperwork and buyer fees.
2. **Price before payment.** Show the buyer the tea, confirmed shipping and total before asking for payment. The shop’s inbound freight and carrier examples do not supply checkout rates. Keep automatic rates off until the owner approves a verified tariff, currency, weight rules and destinations.
3. **First US parcel.** Once authorised, use a sealed, accurately labelled pack, declaring its actual contents, origin, weight and sale value. Record the postage receipt, arrival date and any further charges. Only the owner marks a route used.
4. **Great Britain and Germany.** Research only. Confirm entry documents and fees before booking separate tests. Neither is an enabled checkout destination.
5. **China base.** Revisit when there is a shipper able to send individual orders with confirmed charges.
