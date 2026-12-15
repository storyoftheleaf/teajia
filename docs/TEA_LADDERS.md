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
| **Plant** | the bush (mother bush, single old bush) › line or aroma type (Jilong Kan, Zhi Lan Xiang) › cultivar (Rou Gui, Tieguanyin) › kind of tree (old tree, gushu) | variety sections on type pages (`dancong.md#mi-lan-xiang`), cultivar records and stories, grade pages with `class: any` (gushu, wild) | `cultivar`, name words |
| **Place** | garden or village › mountain › area › region | `tea_area` and `major_region` pages, origin records | `origin_region`, `origin_country`, name words |
| **Picking and making** | a named recipe or process (7572, GABA, charcoal roast, Pre-Qingming, tender bud, Palace) › how the kind is made › how the family is made | `leaf_grade` pages, process sections, `TEA_PROCESSES`, marks | name words, `processing_notes` |
| **Time** | this lot's years and keeping › the kind's age band (`age-young`, `age-aged`) › how the family ages | age-band and `notice-aged` sections on type pages | `year`, the lot's keeping |
| **Flavor** | a named note (sticky rice, ginseng, betel nut, orchid) › its family of notes › what people notice in the kind | `notice-*` sections; flavor pages (to build, section 5) | name words, Adrian's own tasting |
| **Story** | a named tea or a maker's lot (San He, Amitabha) › its maker or factory | `named_tea` pages, producer pages, `lotNames.ts` | name words, record |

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
| **Why** | 80 to 160 words, sourced | The evidence behind it: the compound, the climate, the step, the history | `{#<key>-why}` |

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

About this tea runs 120 to 220 words, in this order:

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

> Zhi Lan Xiang is the orchid-scented family of Dancong, one of the traditional ten
> aroma types.

### Paragraph

What it is, then why people care, in that order. One idea per sentence. Keep the
number that tells the story and drop the numbers that are only data
([WISDOM_PAGE_STYLE.md rule 2](WISDOM_PAGE_STYLE.md#2-numbers-that-tell-the-story-stay-numbers-that-are-only-data-go-adrian-2026-11-27)).

### Why

The point of interest: how the thing comes to be. A compound and where it forms, a
climate and what it does to the leaf, a step and what it changes, a history and
why it stuck. Every why cites its sources (three that agree for any number), and
says what is known and what is only told. It is always about the kind, never a
promise about this lot.

> A ripe pu'er can smell of cooked sticky rice with nothing added to it. The scent
> comes mostly from one compound, 2-acetyl-1-pyrroline, and a 2025 study of a wet
> pile found it building up in the later stages. So the rice smell can come from
> the pile itself.

### Each ladder

- **Plant.** Name the plant and what kind of plant it is (a line, an aroma type, a
  cultivar). A bush's age only as the seller or a source gives it, and say whose
  word it is. Mother bush means the plant a line was grown from; say so plainly.
- **Place.** Why people value the place: the forest, the weather, the soil, the old
  trees, more than coordinates. Altitude only when it tells the story.
- **Picking and making.** What the word or step means for the leaf, and why it
  matters. Never what it will taste like in this cup.
- **Time.** Years in words ("nineteen years"). How the kind changes with years, from
  its age band. The lot's keeping only when the record says it.
- **Flavor.** Name the note and where it comes from (a compound, a step, age, the
  plant), with sources. Always "in teas like this"; this lot's taste is Adrian's
  alone, in his note and tasting.
- **Story.** Real and sourced; a legend is told as a legend. A maker's name only
  when it is on the tea itself, never the trail to the seller.

## 6. Three teas, three shapes

These show the shape each tea's page takes. The words come from approved sections
when they are written.

| Tea | What we know | Lead | The rest, one line each | Notice |
|---|---|---|---|---|
| A Mi Lan Xiang Dancong, no year | aroma type | Plant: Mi Lan Xiang paragraph and why | Phoenix Mountain | Mi Lan Xiang |
| Wuliangshan Sticky Rice Shou | place, flavor in the name, type | Flavor: sticky rice paragraph and why (the pile compound) | Wuliang Mountain; ripe pu'er's making | ripe pu'er |
| Jilong Kan Mother Tree Dancong, 2006 | bush, line, aroma type, mountain, year | Plant: the mother bush and Jilong Kan | Zhi Lan Xiang; Phoenix Mountain; nineteen years kept | Zhi Lan Xiang |

## 7. Where each part lives

| Part | File | State |
|---|---|---|
| The ladders, their rungs and which page kinds and record fields feed each | `src/wisdom/reference/ladders.ts` | to build |
| The three depths | `{#key-line}` and `{#key-why}` sections in `data/tea-reference/pages/`, approved in `claims.json` | to build; paragraphs exist |
| Flavor pages | `data/tea-reference/pages/<note>.md`, a new `flavor_note` kind with `class:` | to build: sticky rice (from `shou#rice-scent`), ginseng, betel nut, camphor, orchid |
| Choosing leads and depths | `leadLadders()` in `src/wisdom/compose/composeInputs.ts`, read by `scripts/tea-wisdom-compose/compose.mjs` | to build; today's layer order is the fallback |
| What is missing, ranked by how many teas need it | `scripts/tea-wisdom-compose/needs.mjs`, one row per rung and depth | to extend |
| The facts a tea holds | Edit > Tea details (`ProductDetailsEditor`), one field per ladder | strain and "+" facts live (PR 946); bush, season and keeping to add |

## 8. Build order

1. `ladders.ts` and the coverage report, so we can see every shop tea's rungs and
   what is missing.
2. Line and why sections for the rungs the most shop teas stand on.
3. Flavor pages, starting with the notes already in tea names.
4. Leads and depths in the composer.
5. Recompose the shop's teas, Adrian approving each as today.
