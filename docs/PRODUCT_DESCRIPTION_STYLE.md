# Teajia Product Description Style Guide

> The permanent, always-referenced standard for writing product descriptions on
> teajia.com. Every intake AND every rewrite follows this. It is customer-facing
> copy — the voice of the shop — so it reads like a knowledgeable tea friend,
> not like a database or an internal note.

## Purpose of a description

The storefront "About This Tea" section is the **only** product copy a customer
reads before deciding. It must make them feel the tea: where it comes from,
what kind of leaf it is, how it drinks. It answers:
- **Where** is it from (origin / terroir — real place, real elevations only).
- **What** it is (processing/craft — ripe vs raw, whole-leaf vs loose, cake vs brick).
- **How** it drinks (character — body, sweetness, texture, finish).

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

## Structure

Write 2–4 short paragraphs. If the repo file uses `## Terroir / Processing /
Mood / Experience`, the **customer-facing description is a tight synthesis** of
these — not the raw sections and not the internal notes.

1. **Open with the place or the tea.** One line naming the origin/village and
   what the tea is. (e.g. "Mahei (麻黑) is the ancient-tree village at the heart
   of the Yiwu region." / "Wuliang Mountain, in Jingdong County, Pu'er City…")
2. **One line on the leaf/process** — ancient-tree, large-leaf, wo dui fermented,
   compressed into a cake, etc.
3. **One line on how it sits** — body, weight, general nature (a full-bodied red,
   a quiet settled shou). Use honest, specific sensory terms sparingly.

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
- Anything that belongs in the admin stock/quantity fields as **data**.

## Rewriting rule

If a description contains ANY of the above or reads like hype, rewrite it in
this style. When rewriting, a strong prose model is preferred for the writing
itself. Keep tasting terms from the taxonomy (somatic, specific) — never invent
origins, elevations, or lore that the library doesn't support.
