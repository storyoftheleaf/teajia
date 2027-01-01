---
title: "A new tea, from its package to the shop"
kg:
  id: teajia:new-tea-steps
  type: document
  status: active
  audience: public
  relations:
    depends_on: ["teajia:money-rules", "teajia:curate-intake", "teajia:wisdom-steps", "teajia:tea-ladders", "teajia:tea-writing-style"]
---

# A new tea, from its package to the shop

Adrian (2026-12-15): "use this as an opportunity to create the whole workflow, as
I will add other teas in the future this way. When it's finished, I want the tea
to be published and good to go." This is the one checklist for that. Each step
names the file that owns its detail; change the detail there, and change the step
here only when the order or the owner changes. Add what each new tea teaches.

The whole path from first contact to the shop, seen from Adrian's side, is in [the tea path walk](TEA-PATH-WALK.md).

Adrian's part: a photo of the package, what he paid and for how much, how much he
has, how it travelled, his words about it, his photos, and his yes. Everything
else is looked up. Ask at most three plain questions at a time, no option lists.

**You decide the naming and the write-up (Adrian, 2026-12-15: "You need to be the
one to recommend how to do it and how to write it up. And all these decisions
should be in the thing that can be applied to each tea for the future").** Make
each call by the rules below, say what you chose in one line, and write any new
rule here in the same change. Ask him only for what only he or the seller knows:
the cost, the amount, his words, his photos, and the seller's answers.

| Step | What happens | Owner |
|---|---|---|
| 0 Where it stands | `tea_path` with its code, id or a word of its name: every step done or to do, the tool for the next, the screen link for Adrian | `worker/src/mcpTools/teaPathTool.ts` |
| 1 Read the label | Every mark: name, stamps, net weight, seals, stickers | below |
| 2 Whose tea | The vendor, picked by face | below; [system map](TEA-SYSTEM-MAP.md) step 2 |
| 3 Money and stock | Cost, grams, freight, price | [money.md](../claude/money.md) |
| 4 File it | Curate record, V..T.. code, shop product | [Curate intake](../claude/curate-intake.md) |
| 5 Wisdom first | Every word of the name has its page; what people notice | [TEA-WISDOM-AGENTS.md](TEA-WISDOM-AGENTS.md) |
| 5b The writing | The tea told through the schema: its composed entry, its ladders, chips and box | [TEA_LADDERS.md](../TEA_LADDERS.md), [the schema](../PRODUCT_DESCRIPTION_STYLE.md#the-listing-part-by-part-the-schema) |
| 6 His words | Three versions of his story, built first from what he already said about it (Curate notes from the stand or the tasting), tasting words | [tea-story skill](../../.claude/skills/tea-story/SKILL.md) |
| 7 Photos | Every photo he sent of the tea, never the seller's bag | tea-story step 5 |
| 8 Publish | Only once its entry is shipped and the tea is counted by hand (`count_stock` with its place; an arrival is not a count, Adrian 2026-12-16); on his yes; live link back with T code, total and place | tea-story step 6 |

**Any ask about one tea finishes its whole path (Adrian, 2026-12-23: "first we have
to understand where it went wrong in the process so we can create the right
constraints").** Photos for V1T15 Bingdao red were asked for alone and added
alone, so the tea sat with no research, no write-up and no plant or place fields.
Whatever he asks about a tea (photos, a name, a price), start with `tea_path`, do
the asked part, then carry every open step an agent can do (research, Wisdom pages,
the entry, the records) and ask him only for what only he has (cost, count, his
words). The page shows him the tea as it will look, with what it waits for on top
(`/shop/product/<slug>` signed in), long before it is public.

**The seller's bag is identification, nothing more (Adrian, 2026-12-16: "This is
just how the tea seller bagged it when he sold it to me. You need to talk about the
tea, not the label... I bag my own tea and I sell my own tea").** Read the package
to name the tea and find its record, then leave it. No page, line or description
mentions the seller's bag, paper, handwriting, label, stamp, seal or pack size,
where the seller brought it from, or what the photos show. The buyer gets
Adrian's bag, so the seller's is never theirs.

**A tea goes on the shop only through the schema (Adrian, 2026-12-16: "You need to
be using the structure").** Its page shows the ladders, the step paragraphs, the
chips and the box line only once its Tea Wisdom entry is composed and shipped;
before that it shows a bare description. So the entry comes before the shop:
`tea_path` puts it straight after the write-up, and `set_tea_visibility` refuses a
tea with no entry (`no_wisdom_entry`) unless Adrian has said in his own words to
list it first (`without_entry: true`). V1T13 and V1T14 (2026-12-15) went live on a
description written from the seller's label; this is why.

## 1. Read the label

- **A tea has three names and nothing more (Adrian, 2026-12-15: "There's the
  name, and then there's the name that I give it, and then you can have the
  Chinese name. Nothing more than that").** No name is a title over the others
  and none is set bigger or smaller than the rest.
  1. **Name** (`product_name`): the tea's own name, the label read aloud, exactly
     as printed, word by word, keeping the shop's spelling of words it already uses
     (Dancong, Shou). Nothing added, nothing dropped. *Chen Nian Mu Shu Dancong*.
  2. **Given name** (`given_name`): the name Adrian gives it. His word wins. Until
     he gives one, propose it by this rule and say it in one line: what sets this
     lot apart, most specific word first, ending with the kind of tea, three to
     five words, no age or praise words (aged, vintage, premium, old: the year
     shows beside it). *Jilong Kan Mother Tree Dancong*.
  3. **Chinese name** (`chinese_name`): exactly as printed (陳年母樹單丛).
  `tea_path` reads all three back in one answer.
- Give him each word's meaning in one line. Every word that sets the tea apart
  becomes a Wisdom need in step 5.
- Net weight, stamps (珍藏, reserve) and seals on the seller's bag are how that
  seller packed it: read them to identify the tea and leave them off the listing.
  The grams Adrian has come from his words, never from the bag.
- **A word that names a scent (香, as in 蔘香 ginseng aroma, 樟香 camphor, 荷香
  lotus, 芝兰香 orchid) is an aroma type.** File it on the record's cultivar line
  as "<Name> aroma type" (`Shen Xiang aroma type`), with its Wisdom record holding
  the meaning, so the box can raise it as the tea's second figure.
- **Ask the seller, through him, in one message:** the year it was made, the
  aroma type (香型), the line or named bush (名丛), the village or micro-area
  (产区), and the tree's age (树龄). For the first tea the seller answered
  是微小产区鸡笼刊的母树 / 香型属于芝兰香 树龄300年左右: line Jilong Kan, aroma
  type Zhi Lan Xiang, tree about 300 years.
- **The line goes in the given name when the seller names it** (Adrian, 2026-12-15):
  *Jilong Kan Mother Tree Dancong*. The name and the Chinese name stay as printed.
  Seller's facts go in the Curate record (`cultivar` for line and aroma type,
  `age_quoted` for tree age, with "(seller)").
- **A word on the label is a source description, not a variety, until research
  says otherwise.** Mu shu, mother tree, is the first bush a line was grown from;
  every line has its own, so it names no aroma type. Research each word (Chinese
  and English, three places agreeing) before filing it as a variety.
- Never read a year, place, aroma type or style into the label that it does not
  print (memory `gongfu-brewing-rule`: never infer a style from a region).

## 2. Whose tea: the vendor, by face

The vendor comes first: it sets the V code, the tea's T number and the currency.
Adrian remembers sellers by face and by the Chinese name on their card, not by name.

- **The picker goes up at once whenever he has not named the vendor**, before
  any other step or question (Adrian, 2026-12-15: "if I don't say the source name,
  you just pop it up and I click it").
- **Never ask in words; send the faces (Adrian, 2026-12-15: "If you want me to
  pick the vendor, instead of asking me, give me the pop-up").** File the tea in
  Curate without a vendor, then send him one link that opens the tea with the
  faces up: `https://www.teajia.com/admin/stock?view=samples&panel=curate:<curate id>&whose=1`
  (`WhoseTeaButton` in `src/components/curate/WhoseTeaButton.tsx` opens on `whose=1`). His tap saves
  the vendor on the tea; read it back with `curate_get_tea`.
- **The V number shows big beside every name** ("so over time I remember it just
  through the words"), and in chat a vendor is always named with it, the V number first (the name stays in chat, never in a file here).
- **On the site:** a Curate tea with no vendor shows "Whose tea is it?" where
  the supplier goes, and Curate's New tea and New teaware open the same faces
  first (`BringInSheet` with `VendorFaceSheet`): every vendor's face, Chinese name
  and V code, searchable by any of them, or "Not sure yet". The same faces are
  beside every vendor field (Faces button) and all together at People › Suppliers
  › Faces (`/admin/people?tab=sources&layout=faces`).
- A vendor with no face yet: ask for a photo and place it through the Faces tray.
- **Take storage and origin from the vendor before asking anyone** (Adrian,
  2026-12-15: "you know where he is from, then you would know the storage, and
  you can pull from that"). Once the vendor is picked, read `curate_get_vendor`:
  its city and address say where the tea was kept, and `knows.storage` says how.
  Fill the tea's storage from it. When the record has no storage, write "Dry,
  <vendor's city>" and do not ask: storage is optional (Adrian, 2026-12-15: "You
  don't have to ask me about that, unless I say something about the storage. We
  can say it was stored dry in Guangzhou"). Take his words over it when he gives them.
  The vendor's city says only where the seller keeps the tea now, never how long
  it was there: the page says "stored dry in Guangzhou", never "kept there ever
  since" or "since 2006" (Adrian, 2026-12-15: "That's not necessarily true. It
  could have came there a year ago"). How long it was kept where is a fact only
  the seller can give.

## 3. Money and stock

From his words only. Cost with its currency, the grams that cost bought, the grams
he has now, where they are kept, and how the tea travelled.

- Price per gram = cost per gram ×3 plus freight at cost, in USD, rounded up to
  the cent. A price he sets wins.
- **Freight is the boat rate unless he quotes an air cost** (Adrian, 2026-12-15:
  "Always assume that traveling is at the price per ship, unless I quote it at
  air cost"). That covers a tea carried in his suitcase too, so its price matches
  what the next lot will cost to bring. Put the tea on the shop's boat service
  ("Boat, Shenzhen to Bali", Suibo Logistics, charged per cubic metre) with
  `set_tea_freight_service`. Only when he gives an air cost does it go on an air
  service. Never the Suitcase service's zero, and never a typed rate.
- The description is this lot's facts only, in the schema's words (the lot
  paragraph of [About this tea](../PRODUCT_DESCRIPTION_STYLE.md#the-listing-part-by-part-the-schema)):
  what the tea is and what sets it apart, most specific first, never the seller's
  package or the photos. What the kind of tea is, and what each name word means,
  is told by the composed entry from Wisdom (step 5b).
- Photos: every photo Adrian sends of the tea goes on its page, not just three
  (Adrian, 2026-12-16), except the seller's bag. The agent crops and orders them, never Adrian (Adrian, 2026-12-15: "if
  I'm sending photos that I haven't cropped, are you able to bring them to a
  similar cropping size... as well as a similar order?"). Every shop photo is a
  1200 px square webp, the subject centred and filling the frame as Wild Bulang 1990's
  bowl does. Crop only with `scripts/shop-photo-crop.py` (`bowl`, `cup` or `leaf`): it
  finds the rim and lays the square around it, never by eye (Adrian, 2026-12-23, on
  the Bingdao red: "cropped in too much... the circle is not exactly in the
  center"). Open the `.proof.png` it writes: the rim must sit on the red cross. If the
  finder picked the wrong circle, pass the rim's measured box with `--rim CX,CY,DIAMETER`.
  For a side-angle bowl with table showing behind the cloth, pass `--top Y`. Then look
  at the result beside Wild Bulang before committing.
  Order: the dry leaf in its bowl first (the main photo), then a close-up of the
  leaf, then the cup, then anything else. The package or label photo stays in
  Curate as evidence, not in the shop gallery. Until the connector can upload,
  commit the files to `public/photos/shop-teas/<tea-slug>-<bowl|leaf|cup>.webp`, run
  `python3 scripts/shop-photo-small.py` (it makes the small copies the shop's list and the Wisdom map show) and
  set them with `set_tea_image` and `add_tea_images` as root-relative paths.
- Repeat back T code, total and place for every number he gives.

## 4. File it

`curate_add_tea` under the vendor (`bought` with state `received`, `chinese_name`,
the name as `name`, the given name as `shop_name`, the price as quoted), which gives
it its V..T.. code; then `curate_promote_tea` for the shop product, and the names,
cost and stock on the product (`update_tea_catalog`, `update_tea_pricing`).

Then the tree and the mountain, every time the label or seller gives them:
`curate_correct` (entity tea, action edit) with `plant_kind` (wild, old_tree,
mother_tree, single_bush, garden), `plant_age_years`, `place_mountain` and their
`*_source` (internal only, never shown). A trigger copies them to the product.
The tea page's second figure and its one line read them. The figure is the
highest rung the record holds on the ladder in
[TEA_LADDERS.md, "The second figure"](../TEA_LADDERS.md#the-second-figure): one
plant, old or wild trees, the aroma the name gives, the strain, a grade word, a
pressed piece. Loose leaf is never a figure. File every rung the label or seller
gives, or the page has nothing to raise.

**A really old cake, brick or tuo sells by its parts** (Adrian, 2026-12-27): whole,
half, quarter or eighth, by approximate weight and with no price a gram. Add its
product id to `OLD_PRESSED_TEAS` in `src/lib/oldPressedTea.ts` and enter what one
piece weighs now, not what it was pressed at, as its piece weight.

**A cake kept unbroken in one place and open in another** (Adrian, 2027-01-02) also
goes in `TWO_PLACE_TEAS` in `src/lib/twoPlaceTea.ts`: a whole cake ships from Hong
Kong, one to an order, and parts are handed over in Bali. Count the open cake as what
it weighs now, always less than a whole, because the page reads the two from one
stock number.

## 5. Wisdom before words

Run `node scripts/tea-wisdom-compose/needs.mjs` for the tea: every name word, place
and style it lacks is a page to write through the `/tea-wisdom` chain. The tea's
description holds only this lot's facts; what a kind of tea is lives in Wisdom.

**What people notice is said for the narrowest kind the tea is (Adrian,
2026-12-15):** "ideally it's in the specific variety, not all Dancong, because all
of them are different." A tea of its own speaks through its own page's notice
(`composeInputs.ts`); an aged tea through its type's `notice-aged`; a named aroma
type or variety through its own `notice-<variety>` section on the type page
(`notice-zhi-lan-xiang` on `dancong.md`, scoped like the variety's section), which
comes before the type's own lines. When a variety has no notice yet, write one
through the chain before composing. The type's general line is the last resort.

**Write it to the ladders.** Which ladders the tea stands on, which one leads and
how deep each goes decide what its page says: [TEA_LADDERS.md](../TEA_LADDERS.md).
For an aged tea, how and where it was kept is the fact a careful buyer most wants:
take it from the vendor's record first (step 2), else "Dry, <vendor's city>",
which says where it is kept now and nothing about how long; never ask him for it.

### 5b. The writing, before the shop

Compose its entry through the `/tea-wisdom` chain (steps 4 to 6 of
[TEA-WISDOM-AGENTS.md](TEA-WISDOM-AGENTS.md)) while the tea is still a draft: build
its row for `compose.mjs --products` from `get_tea` when it is not in the public
list yet. `entryProblems` and the judge check it; ship it; then publish. The
defining trait leads the reading as it leads the box (the ginseng aroma of an aged
Gong Ting, not its being loose).

## 6 to 8. His words, photos, publish

Follow the [tea-story skill](../../.claude/skills/tea-story/SKILL.md) steps 2 to 7.
Ask for photos once the rest is done, so they are the last thing before the shop.
