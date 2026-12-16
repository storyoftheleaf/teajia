---
name: ship-scout
description: Research one shipping lane or one new country for Teajia (who carries tea there, prices with dates, minimums, contacts, duty, papers) and write it into the lane notes the logistics map reads. Use for "scout shipping to X", "find shippers from A to B", "expand my routes", or /ship-scout <lane or country>.
---

# Scout a shipping lane

Adrian (2026-12-16): "agents go out and research... to make connections and
expand my shipping routes to different places... get some quotes and contacts
and listings and say which ones I've used, which ones I haven't, how it worked.
Eventually I would like global logistics."

The lanes live in `data/logistics/lanes/<from>-<to>.md`; the format is
`data/logistics/README.md`. Read both before writing. A tea finds its lanes
from where it physically sits (`shared/shipRegions.ts`,
`src/admin/logisticsMap/teaReach.ts`), so a lane is only offered when its id
joins two region ids.

This skill runs anywhere: a cloud session, or Codex on Adrian's Mac. It needs
web search and the repository, nothing else.

## 1. Pick the lane

- Given a lane id (`bali-australia`): open that file and fill its gaps.
- Given a country with no lane: add its region to `SHIP_REGIONS` in
  `shared/shipRegions.ts` (id in lower case, no spaces; `holds: true` only if
  tea can be kept there; `buyers: true` if buyers live there), add a
  destination place for the map in `src/admin/logisticsMap/mapData.ts` (copy
  the `us` or `australia` entry: id, name, `to`, sub, `kind: 'dest'`, `ll`
  as longitude and latitude, label side), then copy a lane file to
  `<from>-<to>.md` with `a` and `b` set to the map place ids.
- Scout from every place tea can leave for that destination: Bali (the shop),
  China (sellers post straight), Australia (Teajia Australia).

## 2. Research, with dates

For each lane find, and check each against a second source where you can:

- **Ways**: the national post (EMS, ePacket), couriers (DHL, FedEx, UPS),
  forwarders and consolidators, fulfilment warehouses. For each: cost (with
  the weight it is for), days, minimum, the main trouble, a contact (their own
  page, an email or a phone; never a made-up address), and when and from what
  you checked it.
- **The border**: duty and tax thresholds, whether tea is food there (prior
  notice, permits), what is refused (peel, fruit, bark, unglazed clay), and
  where each rule is published. Official pages first.
- **The smallest order** worth sending, worked from the cost of one parcel.
- **The one question** that would teach the most (`next:`).

Rate sites and forwarders' own pages are marketing: say so in `checked`
("rate site", "their page", "a year old"). Never invent a price, a contact or
a URL. An empty field is honest; the map shows it as a gap.

## 3. Write it

- One `way:` line per way, all eight parts in order:
  `kind | name | cost | days | minimum | challenge | contact | checked`.
- What you learnt and its sources go in the body, dated.
- Never mark a way as used, and never write how one went. That is Adrian's
  word, kept in the shop from the lane card ("Used it? Say how it went").
- Never contact a company, ask for a quote or fill a form. A quote request is
  a message out: list who to ask under **Quotes to ask for** in the body, and
  tell Adrian in one line; he sends it or says yes to a drafted one.

## 4. Check and ship

1. `npx vitest run src/admin/logisticsMap shared` (the lane parser, the
   region names and the reach tests).
2. `npm run preflight`, then the repo's ship-fast path: draft PR, `review-pr`,
   ready, auto-merge. A lane note is a two-way door.
3. Tell Adrian in one or two lines what the lane can now do, with a screenshot
   of its lane card on Purchases > Map (`?lane=<id>`), and who to ask for
   quotes.
