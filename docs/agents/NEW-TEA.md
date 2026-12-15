# A new tea, from its package to the shop

Adrian (2026-12-15): "use this as an opportunity to create the whole workflow, as
I will add other teas in the future this way. When it's finished, I want the tea
to be published and good to go." This is the one checklist for that. Each step
names the file that owns its detail; change the detail there, and change the step
here only when the order or the owner changes. Add what each new tea teaches.

Adrian's part: a photo of the package, what he paid and for how much, how much he
has, how it travelled, his words about it, his photos, and his yes. Everything
else is looked up. Ask at most three plain questions at a time, no option lists.

| Step | What happens | Owner |
|---|---|---|
| 1 Read the label | Every mark: name, stamps, net weight, seals, stickers | below |
| 2 Whose tea | The vendor, picked by face | below; [system map](TEA-SYSTEM-MAP.md) step 2 |
| 3 Money and stock | Cost, grams, freight, price | [money.md](../claude/money.md) |
| 4 File it | Curate record, V..T.. code, shop product | [Curate intake](../claude/curate-intake.md) |
| 5 Wisdom first | Every word of the name has its page; what people notice | [TEA-WISDOM-AGENTS.md](TEA-WISDOM-AGENTS.md) |
| 5b The writing | The page's five parts and About this tea in layer order | [the schema](../PRODUCT_DESCRIPTION_STYLE.md#the-listing-part-by-part-the-schema) |
| 6 His words | Three versions of his story, tasting words | [tea-story skill](../../.claude/skills/tea-story/SKILL.md) |
| 7 Photos | Asked for last, once everything else is ready | tea-story step 5 |
| 8 Publish | On his yes; live link back with T code, total and place | tea-story step 6 |

## 1. Read the label

- **Three names, each in its place (Adrian, 2026-12-15).** The English name is the
  given name, the page's big title (*Aged Mother Tree Dancong*). The pinyin is the
  product name, in italics under it (*Chen Nian Mu Shu Dancong*), word by word,
  keeping the shop's spelling of words it already uses (Dancong, Shou). The
  characters go in the Chinese name field exactly as printed (陳年母樹單丛), and
  that is the only place they show.
- Give him each word's meaning in one line. Every word that sets the tea apart
  becomes a Wisdom need in step 5.
- Net weight is the pack size. A stamp such as 珍藏 (reserve) is a lot fact. A seal
  that names no maker, place or year (a scholar's phrase) is decoration: say what
  it says and leave it off the listing.
- Never read a year, place, aroma type or style into the label that it does not
  print (memory `gongfu-brewing-rule`: never infer a style from a region).

## 2. Whose tea: the vendor, by face

The vendor comes first: it sets the V code, the tea's T number and the currency.
Adrian remembers sellers by face and by the Chinese name on their card, not by name.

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

## 3. Money and stock

From his words only. Cost with its currency, the grams that cost bought, the grams
he has now, where they are kept, and how the tea travelled.

- Price per gram = cost per gram ×3 plus freight at cost, in USD, rounded up to
  the cent. A price he sets wins.
- Carried in his suitcase: put the tea on the **Suitcase** logistics service
  (0 a kilo) with `set_tea_freight_service`, never a typed zero.
- Repeat back T code, total and place for every number he gives.

## 4. File it

`curate_add_tea` under the vendor (`bought` with state `received`, `chinese_name`,
the pinyin as `name`, the English as `shop_name`, the price as quoted), which gives
it its V..T.. code; then `curate_promote_tea` for the shop product, and the names,
cost and stock on the product (`update_tea_catalog`, `update_tea_pricing`).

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

**Write it to the schema.** The lot's `description` and the composed About this
tea follow [the listing schema](../PRODUCT_DESCRIPTION_STYLE.md#the-listing-part-by-part-the-schema):
this lot, the name word by word, place, its years, the kind, then what people
notice. For an aged tea, ask the seller how and where it was kept; that is the
fact a careful buyer most wants and the one most often missing.

## 6 to 8. His words, photos, publish

Follow the [tea-story skill](../../.claude/skills/tea-story/SKILL.md) steps 2 to 7.
Ask for photos once the rest is done, so they are the last thing before the shop.
