---
name: tea-story
description: Turn a new tea (a photo of its package, what it cost) or Adrian's spoken or written story about a tea into its shop listing. Label read and named, vendor picked by face, priced, Wisdom pages written, three versions of his own words to pick from, a few plain questions, and the listing published on his word. Use when Adrian sends a tea's package or label, talks about a new or existing tea, sends a voice transcript or a tea photo with words, or says /tea-story.
---

# A tea told in Adrian's words, put on the shop

Adrian (2026-12-13): "I would like to be able just to talk ... and describe it
myself, just tell a little story about it, and know that you will structure it
in a highly articulate, enjoyable way that does not read as AI, that is taking
my words and just slightly structuring them without majorly changing them ...
a minimum of 3 examples of structuring so I can pick what looks good and create
consistency ... adding it or modifying the listing, looking up all the other
elements of the listing ... asking me questions ... so that I can dial in the
actual publishing."

His words arrive however he speaks them: a voice note or dictation in this chat,
a transcript pasted from another app, typed lines, with or without a photo. Treat
them all the same. Every write goes through the Teajia connector tools (two-step
preview, then confirm); never a browser.

Read first, every time: [house-style.md](house-style.md) (his chosen shape and
past picks), then `docs/PRODUCT_DESCRIPTION_STYLE.md` (the "no fabrication" and
"no em dash" rules) and the project memory notes `own-words-tone`,
`tea-description-voice`, `tea-wisdom-type-knowledge` and `tea-page-mood-experience`.

## Where his story goes on the page

His story is **his note on the tea**: the curator's notes, shown at the top of the
tea page above the facts, three lines then Read more, signed with his name
(`TeaNotes` in `src/components/shop/alcove/AlcoveCharacterBand.tsx`). Each
paragraph is one note, in order (`set_curator_notes`). It is not the "About this
tea" description, which holds only this lot's own facts, and not Wisdom, which holds
what a kind of tea is. The page shows curator's notes only when the tasting is the
shop's own, so any taste words go in first with `set_tasting`.

| What he says | Where it goes | Tool |
|---|---|---|
| How it tastes, smells, feels, what it did to him, where he drank it, who with | His note | `set_curator_notes` |
| Taste, body, finish, feeling or liquor words he actually used | The tasting, as taxonomy ids | `set_tasting` |
| Facts of this lot (year, where picked, roast, how long stored, who made it) | Lot facts | `update_tea_catalog`, `update_tea_pricing` (`description`, `processing_notes`) |
| What the kind of tea is, what a name word means | Wisdom, never the listing | `/tea-wisdom` chain |
| Cost, price, how much he has, where it is kept | Money and stock | `update_tea_pricing`, `add_stock`, `curate_update_tea` |

## 0. A new tea from its package

Adrian (2026-12-15): "use this as an opportunity to create the whole workflow,
as I will add other teas in the future this way. When it's finished, I want the
tea to be published and good to go." He sends a photo of the package and says
what he paid, how much he has and how it came. Run these steps, then steps 1 to 7.

1. **Read the label.** Every mark on it: the name, red stamps, net weight, seals,
   stickers. Characters go in the **Chinese name** field exactly as printed (that
   field is the only place they show). Two names, both shown (Adrian, 2026-12-15):
   the **English name** is the given name, the page's big title (*Aged Mother Tree
   Dancong*), and the **pinyin** is the product name, shown in italics under it
   (*Chen Nian Mu Shu Dancong*), word by word, keeping the shop's spelling of words
   it already uses (Dancong, Shou). Give him the meaning of each word in one line. A seal or stamp that names no maker, place or year is
   decoration; say what it says and leave it off the listing.
2. **The vendor, by face, first.** The vendor sets the V code, the T number and the
   currency, so it comes before anything is filed. Never ask him for a name: he
   remembers sellers by face and by the Chinese name on their card. `curate_find`
   the vendors, pick the two or three likely ones (same city or region as the tea,
   the same kinds of tea in their Curate list) and ask "Was it X (中文, V34) or Y?"
   with a face if they have one. In the admin the same choice is the Faces button
   beside every vendor field (`VendorFaceSheet`), which shows each vendor's face,
   Chinese name and V code and finds them by any of the three; all vendors with
   their faces are at People > Suppliers > Faces
   (`/admin/people?tab=sources&layout=faces`). A vendor with no face yet: ask for
   a photo and put it on through the Faces tray (memory `vendor-faces`).
3. **Money and stock, from his words only.** Cost with its currency, the grams the
   cost bought, the grams he has now, and how it travelled. Carried in his suitcase
   means the tea goes on the **My suitcase** logistics service (free by the kilo,
   `set_tea_freight_service`), never a typed zero. Price = cost per gram ×3 plus
   freight at cost, in USD per gram, rounded up to the cent.
4. **File it in Curate** under that vendor (`curate_add_tea` with `bought`, state
   `received`, `chinese_name`, the pinyin as `name`, the English as `shop_name`,
   the quoted price), so it gets its V..T..
   code, then `curate_promote_tea` for the shop product.
5. **Wisdom before words.** Every word of the name is a need (`needs.mjs`); write
   the missing pages through the `/tea-wisdom` chain. The listing's description
   holds only this lot's facts and the label's words.
6. **His story** (steps 2 to 4 below), then **ask for his photos** once everything
   else is ready, so they are the last thing between the tea and the shop.
7. **Publish** (step 6 below), send him the live link and keep the T code, total
   and place in the reply.

## 1. Find the tea

1. `search_tea` with each word of the name he used, one at a time, and with likely
   misspellings (memory `tea-name-search-wide`). One matching word is a candidate.
   Also `curate_find` for teas still in Curate. Pick the best match and say which in
   one line; ask only if two candidates are equally good.
2. `get_tea` on the match (and `get_tea` with `source: curate` for its Curate
   record, `curate_get_vendor` for the seller). Note what the listing already has.
3. No match at all: it is a new tea. Say so, and ask him for what only he knows
   (cost and its currency, how much came, from whom). Never create a tea without
   its cost (`createMissingCost` refuses it).

## 2. Three versions of his words

Clean the transcript first: drop the ums, false starts and repeats; fix spelling and
the tea and place names (check them against the record and `shared/words.snapshot.json`);
ask about a word you cannot make out rather than guessing.

Then give **at least three versions**, each built only from his sentences. If
`house-style.md` names a chosen shape, version 1 is that shape; the others are the
nearest alternatives. The starting shapes:

- **As told.** His sentences in his order, split into two or three short paragraphs
  where his thought turns. The least change.
- **Cup by cup.** The same sentences regrouped in the order of a sitting: the dry
  leaf and first pour, the middle steeps, the late ones, how it left him. Only when
  his story has that arc.
- **Opening line.** His single most striking sentence first (it is what shows
  before Read more), then the rest as told.
- **Short.** Two or three of his strongest sentences, for a tea he only touched on.

What a version may change: order, paragraph breaks, joining two of his sentences
with a plain word (and, but, then, so), turning spoken grammar into a whole sentence.
What it may not:

- No word of praise or description he did not say. No grandiose adjectives
  ("exquisite", "profound", "remarkable"). Tea is subtle; humble without trying.
- No sales: no "perfect for", "you'll love", calls to buy, or exclamation marks.
- Nothing that reads as AI: no "a testament to", "dance", "symphony", "journey",
  "tapestry", "notes of", "elevate", "invites you", no lists of three adjectives,
  no rhetorical questions, no colon before a reveal, no em dashes.
- No fact he did not state (no year, region, process or type from your own
  knowledge). Never infer a style from a region (a Yunnan red is not Dian Hong).
- No brewing advice in the note. If he gives brewing it is gongfu only and stays
  in his words.
- First person stays first person. His story is his; it is signed Adrian Rasmussen.

Show the versions numbered, each as it would read on the page, with nothing else
between them. Ask: "Which one, or what would you change?"

## 3. Look up everything else

While he picks, fill the rest of the listing from records, never from guesses:

- **Name, Chinese name, type, form, year, origin, cultivar, altitude:** the Curate
  record, the vendor, the package scan, his words. Only what one of those says.
- **Price:** if it has none, cost ×3 plus freight at cost (85 yuan/kg, or the
  tea's logistics rate), per gram rounded up ([money.md](../../../docs/claude/money.md)). A price he
  set stays.
- **Wisdom:** `wisdom_records_for_tea` and `node scripts/tea-wisdom-compose/needs.mjs`
  for every word in the name. A missing page or entry is written through the
  `/tea-wisdom` chain (`docs/agents/TEA-WISDOM-AGENTS.md`), not in the listing.
- **Photo:** see step 5.
- **Stock and place:** `get_tea` shows the ledger; repeat back T code, total and
  where it is kept for any number he gives.

## 4. Ask only what cannot be looked up

At most three plain questions at a time, the way a person would ask, no option
lists (memory `short-asks`). Typical ones: what it cost, how much he has and where,
which of two teas he meant, a word in the transcript you could not make out. Never
ask what a record already answers.

## 5. A photo he sends

A photo sent in the project lands in `/mnt/project-files/uploads/hearth/<id>`.
1. Look at it. Say in one line what it shows (dry leaf, liquor, wrapper, a sitting).
2. Make a jpeg no wider than 2400 px (`python3 -I` with Pillow, or `sips`/`magick`
   if present). HEIC must be converted; the shop takes jpeg, png or webp.
3. Commit it on this thread's own working branch under `tmp/tea-story-photos/` and
   push, then use the raw link at that commit:
   `https://raw.githubusercontent.com/storyoftheleaf/teajia/<commit sha>/tmp/tea-story-photos/<file>.jpg`.
   Drop the file in a later commit before the PR opens; the copy on the shop stays.
4. `set_tea_image` (main photo, only if the tea has none or he says it replaces it)
   or `add_tea_images`, with `copy_to_shop: true`. The shop fetches the photo, scales
   it to fit 1600 px and keeps it on media.teajia.co; the site shows no other host.

## 6. Show the whole listing, then publish on his word

Before writing, show one short summary: his chosen note as it will read, then one
line per field that changes (old to new), the photo, the price per gram, and
whether it goes public. On his yes (publish, ship, yes, go), run each write as
preview then confirm in this order: `update_tea_catalog`, `update_tea_pricing`,
`set_tasting`, `set_curator_notes`, photos, `set_tea_visibility` (`shown_in_shop`
and `is_public` true). Check the live page (`https://www.teajia.com/shop/product/<id>`) opens with his note at the top, then send him the link.

A `wisdom_entry: missing` answer means the `/tea-wisdom` chain runs next for that
tea; say so in one line.

## 7. Keep his choice

When he picks a version (or edits one), record it in [house-style.md](house-style.md):
the shape he chose, any change he made, and his final text as an example, newest
first, keeping only the last five examples. Commit it with the thread's work so the
next story starts from his shape. If he says a rule ("never start with the place"),
add it to the rules list there in his words.
