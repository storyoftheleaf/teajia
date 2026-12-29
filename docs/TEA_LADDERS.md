---
title: "The six ladders and three depths a tea is told in"
kg:
  id: teajia:tea-ladders
  type: document
  status: active
  audience: public
---

# How a tea is told: six ladders, three depths

The one structure behind every tea page's reading (About this tea). It decides
what a tea's page talks about, how deep, and in which words, whether we know one
thing about the tea or twenty. The voice underneath is
[PRODUCT_DESCRIPTION_STYLE.md](PRODUCT_DESCRIPTION_STYLE.md); how a Wisdom page is
researched and written is [WISDOM_PAGE_STYLE.md](WISDOM_PAGE_STYLE.md). This file
owns the ladders, the depths, how a tea's leads are chosen, and the writing style
of each depth and each ladder.

## Why (Adrian, 2026-12-15)

"For some of them, it may just be the flavor. Like ginseng flavor. Because that's
what we know about it, and that's what makes that specific tea special ... People
are not looking at the tea saying, oh, this feels incomplete. They're getting to
learn based on what it is that we actually have." And: "if I don't have the direct
mountain ... or the direct strain, there will be a bit more information on the
higher layers. If we get more into the depth, maybe there's less information on
the higher layers."

So a tea is not a form to fill. It is told from whatever makes it special, as deep
as we know, and a thin record reads as focused, never as unfinished.

## 1. The six ladders

Each ladder runs from the narrowest thing a tea can be to the broadest. A tea
stands on a rung of each ladder it has a fact for. The knowledge for every rung is
written once, in the Wisdom Base, and every tea on that rung uses it.

| Ladder | Rungs, narrow to broad | Where the rung's knowledge lives today | The tea's fact that puts it there |
|---|---|---|---|
| **Plant** | this tree and its age (the Jilong Kan mother tree, 300 years; old tree or gushu, big tree, plantation bush) › the strain or cultivar (Jilong Kan, Rou Gui, Tieguanyin) › the kind (Dancong) › the family (oolong). Each is its own rung, and a mother tree is the strain's own tree, said in one clause ("picked from the Jilong Kan mother tree itself"; Adrian, 2026-12-15). An aroma type is not a rung here: it is on the Flavor ladder | variety sections on type pages (`dancong.md#mi-lan-xiang`), cultivar records and stories, one grade page per plant kind, `class: any` (mother-tree, single-bush, gushu, wild, tai-di-cha; the map is `PLANT_KIND_PAGE` in `src/lib/plantFacts.ts`, and each page lists the shop's teas of that plant) | `cultivar`, name words |
| **Place** | garden or village › mountain › area › region | `tea_area` and `major_region` pages, origin records | `origin_region`, `origin_country`, name words |
| **Picking and making** | a named recipe or process (7572, GABA, charcoal roast, Pre-Qingming, tender bud, Palace) › how the kind is made › how the family is made | `leaf_grade` pages, process sections, `TEA_PROCESSES`, marks | name words, `processing_notes` |
| **Age** (Adrian, 2026-12-15: "It's age, not time") | this lot's years and keeping › the kind's age band (`age-young`, `age-aged`) › how the family ages | age-band and `notice-aged` sections on type pages | `year`, the lot's keeping |
| **Flavor** | a named note (sticky rice, ginseng, betel nut, orchid) › the aroma type the trade files that scent under (Zhi Lan Xiang, orchid fragrance) › its family of notes › what people notice in the kind. An aroma type describes a tea, it does not define it: the scent comes from the strain, the slope and the making (Adrian, 2026-12-15), so it is said after the plant and place, as the scent ("with a Zhi Lan Xiang scent"), never as what the tea is or how it is sold | `notice-*` sections; flavor pages (to build, section 8) | name words, Adrian's own tasting |
| **Story** | a named tea or a maker's lot (San He, Amitabha) › its maker or factory | `named_tea` pages, producer pages, `lotNames.ts` | name words, record |

**The tree's age always gets said (Adrian, 2026-12-15: "the type of tree, like how
old it is, makes a big difference").** Whenever the record, the name or the seller
gives it, the tree's age is at least a line, and its why (what old roots and slow
growth change in the leaf) is the first why the page opens on its own. It counts as
a Plant rung of its own, so a gushu tea with no strain leads from the tree.

**Valuable facts are never dropped (Adrian, 2026-12-15).** Mother tree, single old
bush, old tree or gushu, wild, a tree's age, and a named mountain or area are what
make a tea worth more, so whenever the seller, the label or the record gives one, it
is on the page, even when we cannot check it. Each lives in its own field on the tea
(plant kind, plant age, mountain, each with a source: seller or checked; built in the
Tea details sheet), never only in the name or the description. It is said plainly as
fact ("a mother tree about 300 years old"): we trust the grower, so the page never says
whose word it is ("grower's word", "the seller says", "we're told") and never hedges.
The source field is for us, not the page.

Two things sit outside the ladders and always come first: **this lot** (the
tea's own facts, its `description`) and **Adrian's note** (his words, at the top of
the page).

## 2. Three depths for every rung

Every section a tea can draw on is written at three depths, so the page can use as
much or as little of it as the tea needs.

| Depth | Length | What it does | Key in the page file |
|---|---|---|---|
| **Line** | one sentence, up to 25 words | Says what the rung is, so it can sit inside another paragraph | `{#<key>-line}` |
| **Paragraph** | 60 to 110 words | What it is and why people care | `{#<key>}` (the section as written today) |
| **Why** | 100 to 180 words, sourced | The geeky part: the compound by name, the reaction or the gene, the number from the study, what else smells of it | `{#<key>-why}` |

Each depth is its own section and its own approved claim, so Adrian can approve a
line without the why. A rung with only a paragraph still works: the line is then
its first sentence.

## 3. Choosing a tea's leads

1. Find the deepest rung the tea reaches on each ladder that has a written section.
   Depth counts from the broad end: Dancong is rung 1 of Plant, Zhi Lan Xiang rung 2,
   Jilong Kan rung 3, the mother bush rung 4.
2. **The lead** is the ladder where the tea stands deepest. On a tie, the order is
   Plant, Place, Picking and making, Story, Time, Flavor.
3. **A second lead** when a second ladder is as deep, or when Flavor has earned one.
4. **Flavor earns a lead** only when the note is in the tea's name or in Adrian's
   own tasting of it. Otherwise flavor appears only as what people notice, last.
5. **Thin teas lead from the top.** When the only rung known is the kind (Dancong),
   the kind is the lead and gets its paragraph and why: the single bush, the aroma
   types, the Song tea legend. The less we know below, the more the top says.

## 4. The page, in order

### How long (Adrian, 2026-12-15)

"It shouldn't feel thin, but it shouldn't feel bloated." About this tea reads in a
span, not an exact length: **300 to 450 words with nothing tapped, aiming near 330**,
a short paragraph for each step the tea stands on (Adrian, 2026-12-15: "not enough is
being written about it in the hierarchy"). Under 200 a page is not interesting to
read; past 450 a buyer is overwhelmed.

- Why this span: guidance across e-commerce writing puts a typical product at 150 to
  300 words and a product that needs explaining at 300 to 500 (Big Cartel, Shopify,
  eBay, summarised by [AirOps](https://airops.com/blog/how-long-should-a-product-description-be)).
  A tea with a place, a plant and a making to explain sits between the two. Baymard's
  testing found plain blocks read as "bland" and that text broken into highlights got
  read more deeply ([Baymard](https://baymard.com/research-articles/structure-descriptions-by-highlights)),
  which is why the page is short paragraphs, each about one thing.
- **Adrian's note never counts.** When he has talked about the tea, his note is
  added on top of the span, always, as a bonus the reader should be glad to find.
- **Nothing deeper opens by itself (Adrian, 2026-12-15: "we should not hit people
  with" it; it is for whoever wants to learn more as they read).** Under each
  paragraph sit closed chips, five kinds, each chip naming its kind in a word
  (Adrian, 14:27: "it could be psychology, it could be history... have it look
  different... search different ones of these out"):
  `+` science (`{#key-why}`, the study named: polyphenols, caffeine, what a process
  changes; also a section's full paragraph), `☯` Chinese medicine (`{#key-tcm}`:
  warming, cooling, clearing damp; a trial or classic text where one exists), `❦`
  history (`{#key-history}`: who made it, who drank it, when it changed), `◎` mind
  (`{#key-mind}`: psychology, what a taste, ritual or memory does to people) and
  `✦` thought (`{#key-thought}`: the meaning behind a fact, a line worth sharing).
  Every kind opens the same way, in one note place per paragraph, a box under
  the row headed by its kind and title (Adrian, 2026-12-16, look B in a box;
  no Copy to share); opening another chip swaps the note, and no chip moves. Every one is
  sourced. An entry paragraph names extra ones in `opens`. A Chinese medicine note
  or a thought is told as such, never as a finding. Kinds live in `CHIP_KINDS`
  (`src/wisdom/reference/depths.ts`).
- **A chip earns its place (Adrian, 2026-12-16: "If it's saying something, it
  should definitely say something... make sure it's adding value").** A chip stays
  only if all four hold: (1) it is about this tea, not the thing it is named after
  and not another tea (no ginseng-root medicine on a tea with a ginseng aroma; a
  ripe tea gets ripe evidence, or the note says it studied raw); (2) it says
  something its paragraph did not; (3) it changes what you taste or choose, or is a
  real story of this tea's own place, never trivia; (4) its label names what is
  inside in plain words ("What happens in the pile", not "Who lives in the pile").
  At most two under any paragraph. No compound names unless they are the point; a
  health tradition only when it is about the tea itself. A chip that fails on one
  tea but holds on another is unlinked from that tea's paragraph, not cut.
  The first audit (40 chips, 20 cut) is in
  `/mnt/project-files/tea-notes/chip-decisions.json`. Guard:
  `src/wisdom/reference/chipRule.test.ts`.
  Nothing on the page sends the reader away to learn about the tea.
- **A thin page is a research job.** A tea whose page stays under 200 words because
  its rungs have no why goes to the top of the research list, and those whys are
  researched deeper before anything else.

### The order

About this tea runs in this order:

1. **This lot.** One to three sentences: the tea's own facts, most specific first.
2. **The lead.** Its paragraph, then its why when it has one. A second lead gets its
   paragraph only.
3. **Every other ladder the tea stands on.** One line each, joined into one short
   paragraph, narrowest first. A rung broader than the lead on the same ladder is
   left out (Dancong when Zhi Lan Xiang leads).
4. **What people often notice in <the narrowest kind that has a notice>.** Always
   last, about the kind, never promised for this lot. Headed "<plain kind name> in
   general".

Nothing is added to fill space. When the words run out, broad rungs drop first.

### The second figure

The box on a tea's page sets two figures between hairlines: the year it was made,
and what makes this tea special (Adrian, 2026-12-16: "What's the second one? What
makes this special? Is there a taxonomy for the highest to the lowest of what's
important?"). The second is the highest rung the tea's records hold on this
ladder, rarest first. Nothing is read into a name or a region to fill it.

| Rung | What raises it | The figure |
|---|---|---|
| 1 One plant | `plant_kind` mother tree or single bush, with its age | 300 / year mother tree |
| 2 Old or wild trees | `plant_kind` old tree or wild, with its age | Wild / trees, 400 / year old trees |
| 3 Aroma | A scent word in the name with its own Wisdom page (蔘香, Ginseng aroma), else an aroma type on the cultivar line | Ginseng / aroma |
| 4 Strain | A line or cultivar Wisdom holds | Jilong Kan / line |
| 5 Grade | A grade or picking word in the name with its page | Gong Ting / grade |
| 6 Pressed piece | A cake, brick or tuo, with what one weighs | 357 g / cake |

Loose leaf is never a figure ("No one cares that it's loose leaf"). A tea with
none of these shows the year alone. The rung that wins also leads the reading:
the ginseng aroma of an aged Gong Ting is its first paragraph, as the mother tree
is a Dancong's. Code: `definingFigure()` in `src/components/shop/productDetailFields.tsx`
(`FIGURE_RUNGS`); a new rung goes in both places.

## 5. Writing styles

### For every depth

- The reader already drinks loose-leaf tea. Never explain a family's basics ("oolong
  is partly oxidised", "nothing is added"). Explain what is particular to this rung.
- Say what kind of thing a name is the first time: "Zhi Lan Xiang, the
  orchid-scented Dancong", "Wudong, a peak of Phoenix Mountain".
- Whole sentences, plain and direct, no em dashes, no superlatives, no sales.
- Never a fact the sources don't give; never a style read from a region.
- No care advice (how to keep or brew) on a tea's page.

### Line

One sentence that can be dropped into another paragraph without breaking it.
Name, kind of thing, the one fact that matters.

> Zhi Lan Xiang, orchid fragrance, is the aroma type a Dancong is filed under when
> its scent recalls orchid.

### Paragraph

What it is, then why people care, in that order. One idea per sentence. Keep the
number that tells the story and drop the numbers that are only data
([WISDOM_PAGE_STYLE.md rule 2](WISDOM_PAGE_STYLE.md#2-numbers-that-tell-the-story-stay-numbers-that-are-only-data-go-adrian-2026-11-27)).

### Why

The geeky part, and the part people remember (Adrian, 2026-12-15: "It would be cool
to get slightly more geeky with it"). How the thing comes to be, told the way a
curious friend who reads the studies would tell it: name the compound, the reaction,
the gene or the step; give the one number that makes it vivid; say what else in the
kitchen or the garden shares it. A compound and where it forms, a
climate and what it does to the leaf, a step and what it changes, a history and
why it stuck. Every why cites its sources (three that agree for any number), and
says what is known and what is only told. It is always about the kind, never a
promise about this lot.

> The smell of cooked sticky rice is mostly one molecule, 2-acetyl-1-pyrroline. It
> is what fragrant jasmine and basmati rice, pandan leaf and fresh bread crust share,
> and people can smell it at well under a part per billion, so a trace is enough. It
> forms when the amino acid proline breaks down and meets the sugars of a warm, damp
> mass: the same browning chemistry that colours a crust. A 2025 study that followed
> a ripe pu'er pile for 30 days found it building up in the later weeks, as the pile
> ran hot and its microbes broke the leaf down. So a ripe pu'er can carry the scent
> with nothing added, while some sticky rice pu'er gets it from a herb instead.

### Each ladder

- **Plant.** Name the plant and what kind of plant it is (a strain or cultivar, a
  mother tree, old trees). Its age as the record gives it, said plainly as fact. A
  mother tree is the plant every bush of its strain was grown from; say so once.
- **Place.** Why people value the place: the forest, the weather, the soil, the old
  trees, more than coordinates. Altitude only when it tells the story.
- **Picking and making.** What the word or step means for the leaf, and why it
  matters. Never what it will taste like in this cup.
- **Time.** Years in words ("nineteen years"), and this lot's own age never typed:
  the entry marks it `{age 2007} years` (`{Age 2007}` opening a sentence, `about
  {age 1990s} years` for a decade) and the page works it out each time
  (`shared/teaAge.ts`), so the sentence has to stay true as the tea grows older. How the kind changes with years, from
  its age band. The lot's keeping only when the record says it.
- **Flavor.** Name the note and where it comes from (a compound, a step, age, the
  plant), with sources. Always "in teas like this"; this lot's taste is Adrian's
  alone, in his note and tasting.
- **Story.** Real and sourced; a legend is told as a legend. A named plant or tea tells
  who or what it is named for, in full
  ([WISDOM_PAGE_STYLE.md rule 6](WISDOM_PAGE_STYLE.md#6-tell-the-story-behind-the-name-not-the-label-adrian-2026-12-29)). A maker's name only
  when it is on the tea itself, never the trail to the seller.

## 6. Flavor teaches tasting

The Flavor ladder is also the tasting sheet's vocabulary (Adrian, 2026-12-15: "people
should be learning how to become better at tasting and expression of the tastes based
on the strains"). Every "what people often notice" section names its notes with the
words of the taste wheel (`src/components/tasting/approvedWheel/`), narrowest kind
first. When someone tastes a tea, the wheel offers the notes people notice in that
tea's narrowest kind as gentle suggestions to look for, never ticked for them: Mi Lan
Xiang suggests honey and orchid, an aged ripe pu'er dates and wood. So the same
hierarchy that tells the tea also teaches the words to taste it with, and each tasting
someone writes adds to what people notice in that kind.

**The tasting place on the page** (Adrian, 2026-12-15). The tea's facts box closes with
"In the cup" (`TeaCup`): the shop's own tasting first, unsigned because it is the tea's
own, standing until it is changed; then the words other tasters keep finding that it does
not already hold, joining once two different people chose one (`worker/src/tastingFound.ts`,
`GET /api/products/:id/people-found`, no names, no counts); then "Add your tasting" for
anyone. Still to build: before anyone tastes, the kind's usual notes in that place; a note
most tasters do not find flagged back to Adrian; words found again and again across one
strain fed into that strain's "what people often notice".

## 7. Three teas, three shapes

These show the shape each tea's page takes. The words come from approved sections
when they are written.

| Tea | What we know | Lead | The rest, one line each | Notice |
|---|---|---|---|---|
| A Mi Lan Xiang Dancong, no year | aroma type | Flavor: the Mi Lan Xiang scent and where it comes from | Phoenix Mountain | Mi Lan Xiang |
| Wuliangshan Sticky Rice Shou | place, flavor in the name, type | Flavor: sticky rice paragraph and why (the pile compound) | Wuliang Mountain; ripe pu'er's making | ripe pu'er |
| Jilong Kan Mother Tree Dancong, 2006 | mother tree, strain, aroma type, mountain, year | Plant: the Jilong Kan mother tree | Phoenix Mountain; aged since 2006; the Zhi Lan Xiang scent | Zhi Lan Xiang |

## 8. Where each part lives

| Part | File | State |
|---|---|---|
| The ladders, their rungs and which page kinds and record fields feed each | `src/wisdom/reference/ladders.ts` (`teaLadders()`: a tea's Wisdom needs and its own plant, mountain and year on the six ladders), shown by `TeaLadders` on the Curate Tea details sheet | live for one tea; the coverage report across shop teas is `needs.mjs --ladders` |
| Opening depths in place, and the length span | `src/wisdom/reference/depths.ts`, `AlcoveComposedEntry` | live: terms open in place; whys open by themselves under 300 words |
| The three depths | `{#key-line}` and `{#key-why}` sections in `data/tea-reference/pages/`, approved in `claims.json` | to build; paragraphs exist |
| Flavor pages | `data/tea-reference/pages/<note>.md`, a new `flavor_note` kind with `class:` | to build: sticky rice (from `shou#rice-scent`), ginseng, betel nut, camphor, orchid |
| Choosing leads and depths | The composer and the judge read this file whole and lead with the deepest one or two ladders; a coded `leadLadders()` in `composeInputs.ts` | prompt live; the coded choice is still to build |
| What is missing, ranked by how many teas need it | `scripts/tea-wisdom-compose/needs.mjs` (`--ladders`: each tea on its ladders, rungs written per ladder, teas with no plant fact) | live at line depth; paragraph and why depths to add |
| The entry's checks | `entryProblems` in `composeInputs.ts`: every valuable fact told, never hedged ("grower's word"), no keeping tips, no more than 450 words | live |
| The page's first screen | Folio (2026-12-16): the plate holds the name, the name read aloud, the characters and one plain line (`TeaLine`), most defining fact first (the tree), then wider (kind, family, place); the `TeaFactsBox` row under the photos holds the region and the year beside the plant (`plantFigure()`) | live (PR 968), Folio pending |
| Notes per kind as taste wheel words, offered when tasting | `notice-*` claims carry wheel word ids; the tasting wheel reads them | to build |
| Plant kind, plant age and mountain, always said plainly as fact | `plant_kind`, `plant_age_years`, `place_mountain` and their `_source` on the Curate tea and the product (PRs 958, 960); `valuableFacts()` in `composeInputs.ts` hands them to the writer and `entryProblems` refuses an entry that leaves one out | live |
| The facts a tea holds | Edit > Tea details (`ProductDetailsEditor`), one field per ladder | strain and "+" facts live (PR 946); bush, season and keeping to add |

## 9. Build order

1. Plant facts on every shop tea: the report lists the teas with none; ask each
   seller (mother tree, wild, old trees, the tree's age).
2. Line and why sections for the rungs the most shop teas stand on, tree age and
   sticky rice first.
3. Flavor pages, starting with the notes already in tea names.
4. Leads and depths in the composer.
5. Taste wheel words on every notice section, offered as suggestions in tasting.
6. Recompose the shop's teas, Adrian approving each as today.
