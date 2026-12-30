---
title: "How a Wisdom page is written"
kg:
  id: teajia:wisdom-style
  type: document
  status: active
  audience: public
  relations:
    depends_on: ["teajia:tea-ladders"]
---

# How a Wisdom page is written

The one written place for how Wisdom pages read: style kits, place pages, grades, producers, named teas. Every agent that writes or rewrites a page reads this first ([the briefs, step 2](agents/TEA-WISDOM-AGENTS.md#step-2-research-and-draft-each-missing-page-sonnet-one-agent-per-page)). The house voice underneath it is [PRODUCT_DESCRIPTION_STYLE.md](PRODUCT_DESCRIPTION_STYLE.md); where the two differ, this file wins for pages.

**Depths.** Every section a tea page can draw on is written at three depths, a line, a paragraph and a why, keyed `{#key-line}`, `{#key}` and `{#key-why}`: how each reads is [TEA_LADDERS.md section 5](TEA_LADDERS.md#5-writing-styles).

**How this file grows.** When Adrian sends back a section on the review page and ticks "Make this a rule for every page", his note becomes a rule here, in his words where possible and dated. Every page written after that follows it, and pages already written are reworked when they next come up for review. One rule, one place: never keep a page rule in a prompt, a brief or a memory instead.

## The rules

### 1. Say why people care, not only what happened (Adrian, 2026-11-27)

A page answers the question a tea buyer actually has: why does this place, style or grade matter, and what is it about it that people value? For a place that means its nature and ecosystem (the forest, the climate, the old trees, the soil) as much as its history. History belongs on the page, but as the reason the place is known, not as a timeline.

*Adrian's note, on Menghai County:* it should talk a little about the history, but why do people like Menghai? Is it the ecosystem, the nature, or just the history?

### 2. Numbers that tell the story stay; numbers that are only data go (Adrian, 2026-11-27)

Too many numbers are not relatable, but the right number is part of the story. Keep a number the trade talks about or that carries meaning for the reader: a recipe like 7572 and what it stands for, or the decade ripe pu'er began. Leave out numbers that are only data piled up: altitude ranges, counts, exact founding years one after another. Never strip a section of numbers just to have fewer.

*Adrian's notes:* "Too many numbers is not relatable." Then: "7572 is nice in there, so don't take out all the numbers necessarily."

### 3. Clear, never dumbed down (Adrian, 2026-11-27)

Write it the way a knowledgeable tea person talks to someone who cares about tea: clear sentences, one idea at a time, and the full substance kept. Making a page easier to understand never means making it thinner. Keep the real names, the trade terms, the distinctions and the reasons; cut only clutter (number lists, hedging, repetition). Explain a term only where a keen buyer would not know it, and never explain what any tea drinker knows.

*Adrian's notes:* "This is a simple." Then: "Just because you're making it easier to understand, you don't have to dumb it down."

Say a name as it is, too (Adrian, 2026-12-29). 鸭屎香 is duck shit aroma, the name tea people use, never "duck dung". A blunt or rude name is translated bluntly, and nothing about a tea is toned down.

*Adrian's note:* "It's called duck shit, not duck dung. Anyone would know that, please make sure you're not toning things down. We need the normal information."

### 4. Brewing is gongfu, and it is good advice (Adrian, 2026-11-29)

A style's brewing section teaches a small gaiwan or clay pot and many short infusions, and nothing else: no larger pot, mug, Western, cold-brew or simmering method. It gives what a person needs for a good session: leaf per 100 ml, water temperature, the rinse, the first steep and how it lengthens, about how many infusions, one fix when a cup goes wrong, and, where the style ages, how aged leaf is brewed differently and why. Every number is one at least three independent sources agree on, read in full; the sources for the current sections are listed in the project's `gongfu-brewing/research/_sources-read.md`.

*Adrian's note:* "Larger pot brewing advice is not welcome... If you're going to give advice, make sure you give good advice."

### 5. Every tea sits where the research puts it, never where its shelf does (Adrian, 2026-11-30)

The hierarchy is family (white, red, pu’er…), then type or style within it (Yunnan white, Sheng), then the tea itself (Ya Bao, Gong Ting, Y562). A tea takes a family's words, its story, what people notice in it, only when it truly belongs to that family. The record's type is a shop shelf someone chose, and a place never names a style. So every page for a word in a tea's name (a grade, a picking word, a named tea) says in its front matter where a tea it names sits, from the research: `class: <family or type id>` when it belongs there, `class: any` for a word used across types (Gushu, Pre-Qingming), `class: own` for a tea of its own under no family (Ya Bao). The build refuses such a page without it. A tea of its own gets its own "What people often notice" section, researched like any other, and no family's. When the name puts a tea in one family and the record in another, nothing is written until the research says which is right. The code is `src/wisdom/reference/teaPlacement.ts`.

*Adrian's note:* "Yabao is not silver needle... That is absolutely not a white tea, in fact, sometimes it may not even be caffeinated or from camellia sinensis. So every tea you have to understand and study and research before we write this."

### 6. Tell the story behind the name, not the label (Adrian, 2026-12-29)

When a tea or its plant is named for someone or something, the story is who or what that is, told in full. "Named for the old immortal, for the great age of the tree" is a label. The story is who the old immortal is, what he looks like, what he once did for a boy who was going to die at nineteen. Every plant gets this, not only the ones named for a person:

- **A person, a god, a legend or an event:** tell their story. What happened, to whom, and how it ended.
- **A flower, a scent, a leaf or a thing:** find what people in China have told, done or believed about it. A gardenia, an orchid, a saw and a toad each have a story older than the tea.
- **A place, or a tree found by chance:** tell what happened there and who was in it.

Four things keep it honest. A legend is told as a legend. When nobody recorded which immortal, flower or event the growers had in mind, one sentence says so. A story that belongs to the name is never told as if it happened to the tree. And the tea comes back in at the end, in a sentence, so the story is about something in the cup. If nothing interesting is found, the entry stays short; it is never padded.

*Adrian's notes, on Lao Xian Weng:* "What's interesting is who this old immortal is. The interesting thing is not the tree, but the story behind it." Then: "all of the trees should focus on what is actually interesting around it", and to keep it for the other varietals as we go through them.

## Before and after

The rules above, applied to Menghai County's "Where ripe pu'er began" section.

**Before:** Menghai Tea Factory was among the Yunnan state factories that brought wet piling into production in 1973. Its 7572 ripe cake, usually dated from 1975, became a reference recipe for the style. The number reads as a recipe: 75 for 1975, 7 for the main leaf grade in the blend, 2 for Menghai.

**After:** Ripe pu'er was born in the early 1970s, when Yunnan's state factories learned to speed up ageing by wet piling the leaf, and Menghai Tea Factory was one of the first to master it. Its 7572 cake became the benchmark ripe recipe, the cup other ripe teas are still judged against. The number reads as the recipe itself: 75 for the year it was first made, 7 for the main leaf grade in the blend, 2 for Menghai.

(The rewrite opens with why it matters and keeps 7572 and its meaning, which are part of the story. What it drops is the run of exact years.)
