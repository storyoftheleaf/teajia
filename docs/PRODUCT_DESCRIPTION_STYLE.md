---
title: "How a tea listing is written"
kg:
  id: teajia:tea-writing-style
  type: document
  status: active
  audience: private
  relations:
    depends_on: ["teajia:tea-ladders", "teajia:wisdom-base"]
---

# Teajia Product Description Style Guide

> The permanent, always-referenced standard for writing product descriptions on
> teajia.com. Every intake AND every rewrite follows this. It is customer-facing
> copy — the voice of the shop — so it reads like a knowledgeable tea friend,
> not like a database or an internal note.

## The listing, part by part (the schema)

Adrian (2026-12-15): "I want it to feel very nice when you read about it.
Informative. Just enough to have people trust buying the tea and feeling educated
to the fullest extent of the information that I have." A tea page reads top to
bottom in five parts. Each part has one owner and one job, and a fact is told in
the one part it belongs to, never twice.

| # | Part | What it holds | Owner |
|---|---|---|---|
| 1 | The three names | Name, the name Adrian gives it, Chinese name, none above the others | [NEW-TEA.md](agents/NEW-TEA.md) step 1 |
| 2 | His note | Adrian's own words, first person, signed: how it drank, where, with whom | [tea-story skill](../.claude/skills/tea-story/SKILL.md) |
| 3 | The facts | Year, narrowest place, line or cultivar, aroma type, tree age, harvest, roast, how it was kept | the record (`update_tea_catalog`) |
| 4 | About this tea | The reading: the lot, its name, its place and kind, its years, what people notice | below |
| 5 | Wisdom | The pages behind every word, one tap away | [TEA_WISDOM_BASE.md](TEA_WISDOM_BASE.md) |

The box's second figure, beside the year, is what makes the tea special, taken
from the ladder in [TEA_LADDERS.md, "The second figure"](TEA_LADDERS.md#the-second-figure)
(Adrian, 2026-12-16): the ginseng aroma of an aged Gong Ting, never "Loose Leaf".
With no region to head the box, the tea's name read aloud sits above its Chinese
name, so the characters never stand alone.

The line in the facts box is written by the page from the records, never taken
from the description (Adrian, 2026-12-15). It opens on the most defining fact
and widens: the tree ("Picked from the Jilong Kan (chicken coop) mother tree
itself, about 300 years old"), then the kind and family ("Dancong, an oolong"),
the place inside its region ("from Phoenix Mountain in Chaozhou"; a word the
place already says is not repeated), and last the scent its aroma type names
("with a Zhi Lan Xiang (orchid fragrance) scent"). The aroma type is a
descriptor, never a rung or what the tea is: the scent comes from the strain,
the slope and the making. A name word with no Wisdom record is not
explained there and lands on the research list (`needs.mjs`); a name someone
made up stays the title only and is never told as a fact. The description's
first paragraph opens About this tea, so a lot claim (how it was stored) is said
once, in words that can be checked.

### Who we write for: someone who already drinks loose-leaf tea

Adrian (2026-12-15), on the first sample: "you're speaking only to experts". On the
second: "actually too newcomer ... Assume that they have some tea knowledge. This is
a tea site ... not extremely advanced. But if you're saying stuff like that, it's
going to turn away the more advanced people." The reader knows what oolong, pu'er
and gongfu are, and has bought tea before. They don't know this tea's strain,
place or story. That is what the page is for.

- **Never explain the basics of the family.** No "Dancong is an oolong", "made from
  one bush and never mixed", "nothing is added", "pu'er is a fermented tea". If a
  sentence is true of every tea of its family, it does not belong on this tea's page.
- **This strain, not its family.** Spend the words on the narrowest thing the tea
  is: the tree, the strain, village, year, and the scent its aroma type names. "Talk about this specific strain"
  (Adrian, 2026-12-15).
- **Write for someone who knows some tea, with a little backup (Adrian,
  2026-12-15).** Say the particular thing first, as to a reader who drinks tea;
  give an unfamiliar word one short clause of meaning in passing, never a lesson.
- **Plain words for what's particular.** A word only a specialist knows (mother
  tree, a line's name, a grade word) gets one plain sentence. "The original bush a
  line was grown from" fails; "the plant every Jilong Kan bush was grown from" passes.
- **Say what kind of thing a name is, the first time.** A Chinese name read bare
  could be a person, a place or a tea: "Zhi Lan Xiang, the orchid-scented Dancong",
  "Wudong, a peak of Phoenix Mountain".
- **The relevant things, not everything.** Keep what helps someone trust and
  choose this tea. Don't translate what the English title already says (Aged,
  Mother Tree).
- **No care advice.** How to keep or brew a kind of tea is general and often wrong
  for this lot (a fresh-roast resting tip on a 2006 tea). It is never on a tea's page.
- **Not the packaging and not the trail back to the seller.** No wrapping,
  brushwork, stamps, seals or seller details. A mark's meaning can be said in plain
  words ("put away as a treasured reserve").

The knowledge stays on the page where the reader is choosing: no "Read more in
Wisdom" under each part (Adrian, 2026-12-15), and the page reads in one order, the
tea's own text, then its strain and place, then what people notice.

### About this tea: the ladders

What About this tea talks about, how deep, and in which order is
[TEA_LADDERS.md](TEA_LADDERS.md): a short paragraph for each step the tea stands
on, labelled and in order (the tree, the strain, the place, the aroma (a flavour too), the making
and years), each saying only what the box didn't, then what people notice in the
narrowest kind last. The years sit just above the notice, so an aged tea's years
and "aged ... in general" read together (Adrian, 2026-12-15 14:40). No brewing, price, stock, freight or vendor names, and no
paragraph about the description itself.

**How long:** 300 to 450 words with nothing tapped, aiming near 330; never thin,
never bloated. Adrian's own note is added on top and never counts. Everything
deeper sits closed under its paragraph until tapped, in five kinds: + science
(the study named), Chinese medicine, history, mind (psychology) and
thought; each chip names its kind in a word, and one note place per paragraph,
a box under the row, holds the open note
([TEA_LADDERS.md, How long](TEA_LADDERS.md#how-long-adrian-2026-12-15)).

### What we take from other tea writers (2026-12-15)

Read against Global Tea Hut, Yunnan Sourcing, Essence of Tea, Tea Urchin, Seven
Cups and white2tea. The cloud session could not open their sites, so this is drawn
from search excerpts of their listings and their well-known practice; check a
claim against a live page before quoting it.

- **Global Tea Hut** tells one tea at length through the farmer, the place and
  the making, in a warm first person. Take: provenance as a relationship, told in
  his note. Leave: the length, the sermon and the brewing.
- **Yunnan Sourcing** gives the hard facts (village, altitude, tree age, harvest
  month, roast, "8 kilograms a season") in a few plain lines. Take: the facts part
  and true small numbers. Leave: the spec-sheet dryness and taste claimed for the lot.
- **Essence of Tea** and **Tea Urchin** write from having stood in the garden, and
  on aged tea say where and how it was stored. Take: the "Its years" paragraph.
- **Seven Cups** names the maker and the cultivar and teaches as it goes. Take:
  the name explained word by word. Leave: the brewing guide on the listing.
- **white2tea** sells on wit and withholds origin. Leave all of it: Teajia's
  trust comes from saying everything that is known, plainly.

## The voice (Adrian's house voice — this is the core rule)

- **Quietly sensory.** Sensation first, description second. Say what the tea is
  (sweet, thick, mineral, camphor) before why you should like it.
- **No superlatives** ("best", "world-class", "extraordinary", "amazing",
  "premium", "prized", "the most sought-after", "transcends"). State the
  character plainly; let the leaf speak.
- **No hype or marketing puffery.** No "drinkable gold", no exclamation marks.
- **Understated, precise, poetic only where earned.** A short evocative phrase
  is welcome ("velvet stillness") but never decorative filler.
- **Plain, confident prose.** Short sentences. No fluff, no hedging, no
  "perhaps you will find".
- **Conversational and direct, never an encyclopedia (Adrian, 2026-11-29).**
  "It feels very dry, like an encyclopedia. I'd rather it sound conversational,
  but direct." Write the way you'd explain the tea to a friend across the
  table: say "you" and "we" where it reads naturally, tell them what a word
  means and why they should care, and let one thought lead to the next. Every
  sentence is a whole sentence with a subject and a verb; no fragments, no
  clipped catalogue phrases ("Sorted out for its small leaf." / "Here it names
  where the leaf grew."). No trade jargon left unexplained ("a separate claim",
  "the picking ladder", "a market name") and no stacked definitions in a row.
  Facts stay exactly as sourced; only the telling changes.
- **No openers or announcements (Adrian, 2026-11-29).** Never start with a
  line about the description itself ("Every word in this tea's name tells you
  something about the leaf"). Start with the first real fact. Every sentence
  gives the reader information, and the breakdown of the name's words is the
  education: explain each one plainly, why it matters, and move on.

## The core rule — AI writes objective fact only; the subjective parts are human

- **An AI only writes the objective sections:** the intro (what the tea
  factually is), `## Terroir` (origin, place, elevation, craft of the land),
  and `## Processing` (leaf type, method, process). These are verifiable facts.
- **`## Mood` and `## Experience` are SUBJECTIVE and must be human-written.**
  An "experience" is something the actual drinker felt; an AI has no genuine
  subjective access to it, so an AI-authored Mood/Experience is fabrication.
- **Leave `## Mood` / `## Experience` EMPTY (or absent) until Adrian writes
  them.** Do not invent them, do not have a model guess them, no "to be
  written" boilerplate.
- The felt character of a cup belongs to the person who drank it.
- **The tea page does not show `## Mood` / `## Experience` (Adrian, 2026-12-07).**
  Every one on file came in with the first inventory sheet (before March 2026),
  written as catalogue copy, not Adrian's tasting, and it sat at the bottom of
  the page as if it were his. Adrian's own experience and notes go in his
  tasting (`tasting_source: owner`, the Edit tasting screen), which the page
  shows at the top of the facts box. The imported text was cleared from the
  12 public teas that carried it (migration 0176, Adrian, 2026-12-07).

## Lore / History — real only, never fabricated, and terse

- **Lore is acceptable ONLY when it is real and can be sourced** (village history,
  origin of a name, cultural/regional background that is documented). It is an
  educational tea card, not a book.
- **NEVER fabricate lore.** If the objective history for a tea is not known and
  cannot be researched from a real source, do NOT write it — leave the field
  empty. An invented story is worse than no story.
- **Keep it short**: 1–3 sentences, told plainly to a reader, not padded.
  Do not editorialize. Every fact must be verifiable.
- **This is different from the subjective sections (feelings, mood, character
  descriptions) which cannot be AI-authored.** Lore is objective background the
  AI CAN write IF sourced. Keep the two clearly separate.

## NON-NEGOTIABLE: no fabrication (false advertising) — apply to every tea (2026-08-29)

- **NEVER write a processing, pressing, cake-form, harvest-year, or production detail that is not verified.** A tea page is customer-facing: an invented "stone-pressed", "357g cake", or vintage is FALSE ADVERTISING. If a fact isn't confirmed, OMIT it entirely — never guess.
- **Never state what the record or a source does not give, and never put a tea in a type, style or family its record and its own Wisdom pages do not put it in** (Adrian, 2026-11-30: Ya Bao was written up as white tea and given Silver Needle's taste). A family's taste or brewing is never told of a tea that does not belong to it. See rule 5 in [WISDOM_PAGE_STYLE.md](WISDOM_PAGE_STYLE.md).
- Use ONLY the verified facts for that tea. When in doubt about processing/pressing, state only what is known (e.g. "wo dui fermented" if verified; do NOT add "stone-pressed").
- **NO em-dashes (—) anywhere, ever, on any writing.** Do not use them. Avoid hyphens where an alternative reads cleaner.
- **Minimize word repetition.** Repeating a place name (e.g. "Yiwu") 3+ times across sections is sloppy. Use it once per section, then "the area", "this micro-origin", "the region".
- **Plain, conversational tea card**, not a book and not an encyclopedia. Short, whole sentences. Flag unverified facts to Adrian rather than writing them.
- Writing quality is high-stakes (false-advertising risk). Use a strong model (Opus, headless) for the drafting, then verify every claim against the known facts.

## Tastes and flavors NEVER go in the description

- Taste/flavor notes (malt, honey, camphor, earthy, smooth, mineral, sweet,
  apricot, etc.) are **separate catalog data** — they belong in the product's
  tasting field (`tastingNotes` / the tasting app), NOT woven into the
  description prose.
- The description carries **place, craft, and character**. If a line reads like
  a tasting note, move it to the tasting field.

## NEVER put in a description (these are internal, not public)

- Receipt numbers, purchase dates, invoice references.
- Gram/quantity/cake counts ("7 cakes × 357g", "1kg from receipt").
- "Stock needs verification", "needs verification", any stock/status note.
- Vendor/supplier notes, shipping, or cost.
- How it was packed or marked (paper, brushwork, stamps, seals) or anything that
  traces it back to the seller (Adrian, 2026-12-15). Say what a mark means in plain
  words if it matters ("put away as a treasured reserve").
- The seller's bag in any form: "its handwritten label dates it to", "comes from a
  500 g pack", "brought back from Hong Kong" (Adrian, 2026-12-16: "I bag my own tea
  and I sell my own tea. These are just from the shop that I bought it from").
- What the photos show ("a deep red-brown cup", "long grey-brown leaves"): the
  photos say it themselves, and a colour is not a fact about the lot.
- Anything that belongs in the admin stock/quantity fields as **data**.

## Rewriting rule

If a description contains ANY of the above or reads like hype, rewrite it in
this style. When rewriting, a strong prose model is preferred for the writing
itself. Keep tasting terms from the taxonomy (somatic, specific) — never invent
origins, elevations, or lore that the library doesn't support.
