# A new tea, from its package to the shop

Adrian (2026-12-15): "use this as an opportunity to create the whole workflow, as
I will add other teas in the future this way. When it's finished, I want the tea
to be published and good to go." This is the one checklist for that. Each step
names the file that owns its detail; change the detail there, and change the step
here only when the order or the owner changes. Add what each new tea teaches.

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
| 5b The writing | The tea's ladders, leads and depths | [TEA_LADDERS.md](../TEA_LADDERS.md) |
| 6 His words | Three versions of his story, tasting words | [tea-story skill](../../.claude/skills/tea-story/SKILL.md) |
| 7 Photos | Asked for last, once everything else is ready | tea-story step 5 |
| 8 Publish | On his yes; live link back with T code, total and place | tea-story step 6 |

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
- Net weight is the pack size. A stamp such as 珍藏 (reserve) is a lot fact. A seal
  that names no maker, place or year (a scholar's phrase) is decoration: say what
  it says and leave it off the listing.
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
  faces up: `https://www.teajia.com/admin/compass?tab=library&entry=<curate id>&whose=1`
  (`WhoseTeaButton` in `src/components/curate/WhoseTeaButton.tsx` opens on `whose=1`). His tap saves
  the vendor on the tea; read it back with `curate_get_tea`.
- **The V number shows big beside every name** ("so over time I remember it just
  through the words"), and in chat a vendor is always named with it: "V34 Pin Zhi Jia".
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
- Write the description from the label and the seller's facts only: each name
  word explained in one plain sentence, then year, tree age and how it came.
  What the kind of tea is stays in Wisdom.
- Photos: the agent crops and orders them, never Adrian (Adrian, 2026-12-15: "if
  I'm sending photos that I haven't cropped, are you able to bring them to a
  similar cropping size... as well as a similar order?"). Every shop photo is a
  1200 px square webp, the subject centred and filling about three quarters of the
  frame, like Wild Bulang 1990 and the Liu Bao grades in `public/photos/shop-teas/`.
  Order: the dry leaf in its bowl first (the main photo), then a close-up of the
  leaf, then the cup, then anything else. The package or label photo stays in
  Curate as evidence, not in the shop gallery. Until the connector can upload,
  commit the files to `public/photos/shop-teas/<tea-slug>-<bowl|leaf|cup>.webp` and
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
The tea page's second figure (Wild trees, 300 year mother tree) and its one line
read them; a tea filed without them shows its form instead, and has to be
corrected later.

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

## 6 to 8. His words, photos, publish

Follow the [tea-story skill](../../.claude/skills/tea-story/SKILL.md) steps 2 to 7.
Ask for photos once the rest is done, so they are the last thing before the shop.
