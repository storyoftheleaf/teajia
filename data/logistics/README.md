# Lanes: how Teajia's goods move, and where it could ship next

Each file in `lanes/` is one lane: goods leaving one country for another. The logistics map in Manage (Purchases > Map) reads these files and draws every lane, with what it can carry, what it costs, how long it takes, the duty and the papers. A lane's body is shown on the map when the lane is opened.

The goal (Adrian, 2026-12-15): a full, connected web of routes and distribution that lets the shop grow into new places. Some lanes are easy for teapots and hard for tea, some forwarders already do everything door to door, and some lanes nobody has tried yet. Each lane says which.

## Pick up here

Where shipping stands, what Adrian decided and the next steps in order: [todo/plans/shipping-routes.md](../../todo/plans/shipping-routes.md).

## Countries

[countries.md](countries.md) is the grid of where tea can go from Bali and China: for each country, whether a person buying for themselves needs any papers, what a shop there needs, and the smallest and biggest amount each way carries. Check a country there before opening a lane to it, and write what a real parcel taught under it.

## How a lane file is written

The block between the two `---` lines is read by the map. Keep each value to one line.

| Key | What it holds |
|---|---|
| `id` | Short name, the same as the file name |
| `from`, `to` | The countries, as words |
| `a`, `b` | The map places the line is drawn between (place ids in `src/admin/logisticsMap/mapData.ts`) |
| `from_country` | Shop routes from places in this country to `b` belong to this lane |
| `covers` | Other route ids that belong to it, comma separated |
| `status` | `running` (goods move on it today), `possible` (known to work, not used yet) or `unknown` |
| `tea`, `teaware` | `yes`, `maybe`, `hard` or `unknown` |
| `carrier`, `all_in`, `days`, `cost`, `duty`, `paperwork` | What is known, in plain words. Leave empty when nobody knows. |
| `min_order` | The smallest order worth sending along this lane (for example a seller posting straight to a buyer), in plain words. Shown on the lane card. |
| `next` | The one question that would teach the most about this lane |
| `way` | One way to send along the lane, one line each, parts split by a bar (\|): kind (`post`, `courier`, `forwarder`, `warehouse`, `carry`, `hand`), name, cost, days, minimum, challenge, contact (a web address, email or phone), checked (when and from what: "16 Dec 2026, their page"). Repeat the key for each way. |

The body is the notes: what was learnt, from whom, and the sources for any rule. A rule that may have changed says when it was checked.

## Lane names join regions

A lane's `id` is `<from>-<to>`, using the region ids in `shared/shipRegions.ts` (bali, australia, china, hongkong, taiwan, us, uk, eu, pickup). Each stock place says which region it is in (Edit places in a tea's stock panel, or `save_stock_place` with `region`), and a seller's region comes from their contact's country. So a tea finds every lane that leaves where it physically is: the stock panel's **Where it can go** lists, for each place a buyer can be, the places holding it and the seller, with the lane's lead way, cost, days and smallest order (`src/admin/logisticsMap/teaReach.ts`). A new lane must keep this naming, or it is never offered.

## Who has been used, and how it went

Research goes in the lane note; Adrian's own word goes in the shop. Each way on a lane card has **Used it? Say how it went**: what he writes there is kept for the shop (`way:<lane>:<way>:story` in the map's fills, owner only) and the way then reads as used. An agent never marks a way used.

## Scouting new routes

The `ship-scout` skill (`.claude/skills/ship-scout/SKILL.md`) researches one lane or one new country: who carries tea there, prices with dates, minimums, contacts, duty and papers. It writes ways as found, never contacts a company (a quote request is a message out, so Adrian sends or approves it), and opens a pull request.

## Ways and fulfilment

The same lane can be sent several ways, each with its own costs and troubles: the official post (Pos Indonesia, China Post ePacket, Australia Post), a courier (DHL, FedEx), a forwarder or logistics company (often with a minimum, sometimes all in), a fulfilment warehouse that holds stock and sends each order, or a suitcase. Write each as a `way`.

Orders can be fulfilled from more than one place: China (a seller or a warehouse there), Bali (the shop) or Australia (Teajia Australia). The map's Lanes switch to **Fulfil to** shows, for each destination, every place it can be served from.

## Adding a lane

Copy a lane, change the keys, write what is known and leave the rest empty. The map shows an empty value as a gap. When a lane's answer comes from a real shipment (a bill, a receipt, what the buyer paid at the door), write it in the body with the date.
