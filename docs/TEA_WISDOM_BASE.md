---
title: "The one home for tea knowledge"
kg:
  id: teajia:wisdom-base
  type: document
  status: active
  audience: public
  relations:
    depends_on: ["teajia:tea-ladders"]
---

# Tea Wisdom Base

> One answer to "what is this tea", held once, read by every surface.

## Why it exists

Teajia had three different things called "a tea" and only two of them were real data:

1. **The tea as a concept.** Liu Bao is a dark tea from Guangxi, basket-fermented, ages well. True for everyone, forever. **This had no home.**
2. **The tea as a record.** A capture entry or a stock item. Real table, per account.
3. **The tea as quantity.** 500g at this cost. Real table, per account.

Because layer 1 had no home, every screen that needed it invented a local copy. The audit found **fifteen tea-type lists in four incompatible dialects** (Red vs Black vs Puerh vs Aged/Hei/Yancha), **four separate keyword engines** each independently knowing that 饼 means cake, and encyclopedic content hardcoded inside page layouts where nothing could read it.

The wisdom base is layer 1 given a home.

## The rule

**Nothing here is account-scoped.** A cultivar is true regardless of who holds it. What a shop stocks, priced, and tasted stays in the shop's own records and never moves here.

The inverse rule matters as much: **no surface keeps its own copy.** The moment a screen caches a tea-type list, the fifteen-lists problem starts again.

## One Wisdom Base, two layers (read this before adding anything)

There is one Wisdom Base, at teajia.com/wisdom. It is built from two layers that share ids. Never start a third store, a second library or a parallel set of pages for "tea knowledge" (Adrian, 2026-11-27).

1. **Records (the index).** `data/tea-wisdom-source/*.csv`, built into `src/wisdom/generated/` by `scripts/build-wisdom.mjs`. One row per region, producer, mark, style, named tea and cultivar: its id, names, aliases and short facts (altitude, province). Thin on purpose. The family tree of the tea plants (`/wisdom/cultivars?view=family`) is drawn from `plant-families.json` beside them: each plant's home (by its country or the place in its record, or named outright) and each tie to a parent with how it is known (`cross`, with `role` mother and father where the page says which, `seedling`, `picked` from an old population, `cutting`, `dna`, `said`). A tie is written only where a record or a written page says it: the plant's own, or its parent's (every Dancong bush rests on the Phoenix Shui Xian page).
2. **Pages (the written knowledge).** `data/tea-reference/pages/<id>.md`, one `## Heading {#key}` per claim, each claim approved in `data/tea-reference/claims.json` (`scripts/tea-reference-markdown/claims-cli.mjs`). Built by `npm run tea-reference:pages`. Kinds: `tea_family`, `tea_type`, `tea_area`, `major_region`, `named_tea`, `leaf_grade`, `cultivar` (a tea plant, on the record of the same id), `reference_topic`. Every sourced statement on a page links to the study, magazine or archive it rests on; a shop is linked only from a sale listing. A place, family, type or plant page reads in full, and is listed, whether or not the shop has a tea from it. The machine-drafted plant records are corrected in `data/tea-wisdom-source/cultivar-corrections.json`, one block per plant with why: a value there wins, null blanks a field nobody could prove.

**How they join:** a page with the same id as a record is that record's write-up. `region/:id` shows the page in place of the thin record; `named/:id` shows both. So a page about Banzhang is `pages/banzhang.md` with `id: banzhang`, matching the region row `banzhang`.

**The web (one checked graph).** `scripts/wisdom-graph/build.mjs` (run by `npm run tea-reference:pages`) hands every page, claim and approved tea entry to MNSTRY Atelier (`@mnstry/atelier`, the shared helper `scripts/wisdom-graph/lib/atelier-graph.mjs`, also used by claim impact) as one graph: a page belongs to the page above it, a top place page to its country (from `origins.csv`; a country with its own page, such as Japan or Taiwan, is that page), a claim to its page, a tea to the claims its entry uses. The build refuses a tie to a missing record, a public record that leans on a private one (a public page under a draft parent), and a place that does not end in a country. It checks the chain, not the depth: a tea that only knows Yiwu is never refused for lacking a narrower place (Adrian, 2026-12-23). It writes `src/wisdom/generated/wisdomGraph.json` (public records only, tea ids and no names), which the Wisdom map reads; `src/wisdom/wisdomGraph.test.ts` keeps it current. Each tie has a name (Adrian, 2026-12-23): a page *sits in* the one above it, a grade or named tea whose `class:` names a family or type *is a kind of* it, and a word open to any tea (`class: any` or `own`) is *found on* the types of the teas that carry it, worked out from the entries, so Ginseng aroma ties to Sheng and Shou without anyone writing it. A type or named tea whose own words name its home says so in front matter (`made_in:` a list of place page ids, Tieguanyin in Anxi), and the web draws it as *made in*; a growing place may carry one of Adrian's own trip photos (`photo: /photos/wisdom/<page id>.webp`, the file in `public/photos/wisdom/`, true colour as shot, people and location data left out), which heads its page and its disc in the web; a shop tea also ties to the place pages its origin names. A tea plant says its home (`grows_in:` one place page id) and the plants it was bred from (`bred_from:` a list of plant page ids), so it sits under its place, and ties to the shop teas made from it. A page with no photo of its own names its tea type (`leaf:` green, white, yellow, oolong, red, dark, sheng or shou, or the look of that type where it has several: `oolong-rolled`, `oolong-dark`, `oolong-twisted`, `oolong-tippy`, `red-dark`, `green-needle`), and that type's dry leaf from `public/photos/pour-leaves/` shows faded behind the name until a real photo exists; one picture per type or look, never one per tea, and never a look the tea does not have (Adrian, 2026-12-24). The map at `/wisdom/map` and the corner on every tea and Wisdom page read these; what stops short shows only in Manage's Integrity review as gaps to research.

**Old Yixing teapots.** `/wisdom/yixing-pots` (one story at `/wisdom/yixing-pots/:id`) reads `data/tea-wisdom-source/yixing-pot-stories.json`: seventeen stories, each with what to look for on a pot first, then the story, how it is known and its sources (Adrian, 2026-12-29). A story that rests on one person's account says so. A story may carry one `photo`, only a picture Adrian took himself or one free to publish.

**The Yixing clays.** `/wisdom/yixing-clay` (`?clay=duan-ni` opens one clay), reads `src/wisdom/yixingClays.ts` (names, short facts, the wheel's order) and `src/wisdom/yixingClayWords.ts` (the longer words and their sources). A teapot's shop page reads the same two facts and links here, and the page lists the shop's teapots whose own record names the clay. The stories, measured facts, "how to know it" and their sources are in `data/tea-wisdom-source/yixing-clay-stories.json`. `src/wisdom/yixingClayGuide.ts` holds what helps a person look at a pot: "What could my pot be?" (`?color=red&feel=smooth`), the five clays to learn first, the pairs people mix up (`?compare=zhu-ni~hong-ni`) and which of Adrian's museum photographs (`public/photos/wisdom/yixing-clays/museum/`) belong to which clay. In those pictures the clay is cut out of the photograph untouched and laid on the museum's own tray cloth, 3 wide to 2 high; never let a picture tool redraw the clay, because it changes the grain. A new cut raises `MUSEUM_CUT` there. The finder never names a teapot's clay in the shop. More on a clay goes in these files, never on the teapot. A pairing with a tea says whether it was tested or is tradition.

**Merging a thin record into a page:** keep every fact the record holds (altitude, Chinese name, aliases, parent region) by carrying it into the page; do not delete the CSV row, it stays the index entry.

**Per-tea entries** (`data/tea-reference/entries/<productId>.json`, composed by `scripts/tea-wisdom-compose/compose.mjs`, approved with `entries-cli.mjs`) are built only from approved page claims plus the tea's own record. They never hold knowledge of their own: if an entry needs a fact, the fact goes in a page first. The tea's own facts come from its record, and its shop description is part of that record: it holds only what is true of this lot (altitude, roast, years kept, Adrian's words), never what the type is, which the entry draws from Wisdom (Adrian, 2026-12-03). Every entry ends with what people often notice in its type, headed on the tea page as "<type> in general" (Adrian, 2026-12-07; `src/wisdom/reference/noticeHeading.ts`).

**How an entry is built.** Which ladders a tea's entry leads on and at what depth is [TEA_LADDERS.md](TEA_LADDERS.md); the layer order below is the composer's fallback until the leads are built. The composer stacks layers, most specific first, and uses only the ones the tea's record holds: Adrian's word on the lot, maker or recipe, grade, place, age, then type and process, closing with brewing and what people often notice (style only, always last). It writes two to four paragraphs, skips a layer the tea lacks and never guesses one from the name. Links are placed by the system, only where the Wisdom target offers more than the sentence. A thin tea (name, year and type) can go up only when its type has a kit: definition, process, three age bands, brewing and what people notice. Adrian approves each entry once, one by one, until ten pass without edits (2026-11-23). A corrected claim does not yet flag and recompose the entries that used it, and the grade field is not yet set at intake.

### When a new tea is posted: what the Wisdom Base needs

Check each of these against the tea's record before composing its entry. Anything missing is written as a page (draft), shown to Adrian, approved, and only then used. The check is `wisdomNeeds()`, run on the Mac as `node scripts/tea-wisdom-compose/needs.mjs`, and the whole chain, from this check to the entry on the shop, with each agent's model, rules and where each page goes, is [docs/agents/TEA-WISDOM-AGENTS.md](agents/TEA-WISDOM-AGENTS.md), run by `/tea-wisdom`. New type and style kits come only through that chain.

| From the tea record | Needs | Lives in | Checked as |
|---|---|---|---|
| Type (Sheng Puer, Oolong, Red...) | a style kit with making, ageing, brewing, notice | `tea_type` / `tea_family` page | `style` |
| Origin, each comma part (Banzhang, Yunnan) | a place page for the most specific part | region row + `tea_area` / `major_region` page | `place` |
| Grade, mark or picking words in the name (Gong Ting / Palace Grade, Golden Bull, Jia Ji, Pre-Qingming, Tender bud) | a grade or mark page that says, from the research, where a tea it names sits (`class:` a family or type id, `any`, or `own` for a tea of its own such as Ya Bao) | mark row + `leaf_grade` page (no parent for a word used across types); the small word printed over it is "Mark" unless `src/wisdom/reference/nameWordKind.ts` lists it as a leaf grade or a kind of tea | `grade` |
| The plant its name carries (Fo Shou, Mi Lan Xiang) | a plant page | `cultivar` record + `cultivar` page | not checked: a plant with no page keeps its record |
| Process words in the name or notes (GABA, tea heads, wet piling, bamboo tube) | a process section in the style kit, or its own page | `tea_type` page or `reference_topic` | `process` |
| Factory or brand (Xinghai, Hengfengyuan, Menghai) | a producer write-up | producer row + page | `producer` |
| A known named tea (Y562, San He) | its history | named-tea row + `named_tea` page | `named` |
| Any other word in the English name that sets the tea apart (Gushu, Sticky Rice, Guogai) | research what it means, then a row and page of the right kind above | decided by what the research finds | `name` |

A tea with an empty record can still get an entry once its type, place and grade pages exist: the entry then says only what those pages and the record's name, year and place support.

**Running the check.** One function answers the table for a tea: `wisdomNeeds(product, sources)` in `src/wisdom/reference/wisdomNeeds.ts`. Each need says its kind (style, place, grade, process, producer, named, name), its label, whether a published page covers it, and its state: written, drafted (a page waiting for approval), record (a thin index row only) or missing. It uses the composer's own matching (`src/wisdom/reference/teaMatching.ts`: the kit pages, a grade word in the name, the process words), so what it calls covered is what composing will find.

- On the Mac, before composing: `node scripts/tea-wisdom-compose/needs.mjs --products <public-products.json> [--ids a,b] [--type Shou]` prints each tea's covered and missing needs, drafts included, then the most-needed missing pages across all of them. Read-only.
- In Curate: the open tea's "Wisdom Base" fold (under More story) shows the same list against published pages only.

Where the words live: grade and mark words are the mark rows (`name`, `chineseName`, `altNames`, so "Palace Grade" is Gong Ting) and the `leaf_grade` pages; process words are `TEA_PROCESSES` in `src/wisdom/vocabulary.ts`, the one list, and every claim that matches on `process_in_name` must point at a page listed there (a test holds this). Every grade or picking word in the name that has a grade page fills the composer's grade layer (Adrian, 2026-11-29: every word that sets a tea apart is explained); the shop listing still never reads a grade from a name. A word in the name that none of these explain (`unexplainedNameWords` in `src/wisdom/reference/nameWords.ts`) is reported as a `name` need, so it is researched rather than skipped. A name the maker gave one lot (Amitabha, Lotus) has no page: it goes in `src/wisdom/reference/lotNames.ts` with what it means in Adrian's words, which the check counts as explained and the composer reads as part of that tea's record.

## Shape

```
src/wisdom/
  vocabulary.ts          the controlled words + dialect normalizer
  regions.ts             researched origins merged with the working list
  cultivars.ts           104 plants, matching, lineage walking, story loading
  types.ts               the record shapes
  index.ts               resolveTea() — the one call every surface makes
  generated/             built by scripts/build-wisdom.mjs, never hand-edited
  stories/cultivars.json 128 KB of prose, loaded on demand

data/tea-wisdom-source/  the raw research CSVs, kept so the build is repeatable
scripts/build-wisdom.mjs source CSVs -> generated files
```

### Weight split

The lean index (names, region, lineage, parentage) is safe to import anywhere. The prose is held apart and fetched only when a reader asks, so a screen that needs a name never drags 128 KB of research along.

### The dialect bridge

`normalizeTeaType` accepts any spelling ever written into a record and returns the one canonical word. This is what makes retiring the other fourteen lists safe: old records keep working, new writes converge. Bare "puerh" is deliberately unresolvable, because it cannot be split into Sheng or Shou without a human.

Canonical words:

| Axis | Values |
|---|---|
| Type | Green, White, Yellow, Oolong, Red, Dark, Sheng, Shou, Herbal |
| Form | Loose, Cake, Brick, Tuo, Ball, Bag |
| Season | Spring, Summer, Fall, Winter |
| Storage | Dry, Wet/Traditional, HK, Malaysian, Natural |

### The one call

```ts
resolveTea({ names: [english, original, chinese], known: { type, form, region, country, year } })
```

Returns the type, form, variety, cultivar, region, country and year it can establish, plus `derived` naming which fields it answered rather than the record. **Values the record already carries always win.** Callers fill only what is blank, so the wisdom base can never overwrite a vendor's own words or an operator's correction.

## What is in it today

| Holding | Count | Source |
|---|---|---|
| Tea varieties | 316 | Hand-built, powers capture autocomplete |
| Cultivars | 110 | Research corpus, all with description, 44 with breeding lineage. Phoenix Dancong also holds every name its bushes go by, sorted by scent, in `data/tea-wisdom-source/dancong-names.json`, and the common and rarer bushes with the story of each name in `dancong-stories.json` beside it (a short telling of what the plant page says: correct one, correct the other) (`StrainNames` on its type page). Wuyi rock tea, Fujian and Yunnan white, Tieguanyin and Taiwan oolong have the same kind of list, leaf then story, in `yancha-stories.json`, `baicha-stories.json`, `minnan-stories.json` and `taiwan-stories.json`; where a bush has its own page, correct both. Each entry has a `teaser`, and the same file holds the `threads` that tie bushes whose stories touch; Dancong keeps its own in `dancong-threads.json` |
| Growing regions | 98 researched + working list, 182 merged | Research corpus, grown from Adrian's own write-ups |
| Producers | 10 | Factories, houses and brands read out of Adrian's write-ups |
| Marks | 15 | Recipe numbers, seals and labels; 8 linked to a producer we hold |
| Styles | 10 | Ways of making or pressing that are neither plant nor form |
| Named teas | 17 | Arrived already named, composition undisclosed |
| Glossary terms | 47 | Existing, not yet joined in |
| Sensory terms | 136 | Existing, already single-sourced |

### Recognition is reported in tiers

One number would lie. Every tea resolves to something, but "it comes from Yunnan" is true of nearly everything, so counting that as recognition is arithmetic dressed as knowledge. `node scripts/audit-wisdom-coverage.mjs` reports, strongest first:

- **Identified**, the base knows the tea itself: a variety, a cultivar, or a named tea.
- **Attributed**, it knows the maker: a producer, a style or a mark, but not the plant.
- **Placed**, it knows only where it grew.

### On teas that arrive already named

A collector in mainland China stores a sheng for years and names it Courage. The mountain is never recorded, the vintage often is not either, and the tea moves on carrying only that word. This is not a gap in the record; it is the nature of the record.

The base holds these, states the province when the province is stated, and says plainly that the mountain and vintage are unrecorded. Refusing to hold them and calling that rigour would be the actual failure. They match on the whole name only, never on containment, because these are ordinary words and a tea described as taking courage to drink is not this tea.

Distinguish this from the shop's own poetic overlay on an already-identified tea, which lives in a record's `givenName` and is account-scoped. That never enters the base.

Coverage against Adrian's own 303 write-ups, measured by `node scripts/audit-wisdom-coverage.mjs`: every origin he has written resolves (34 of 34), and 91 of 185 teas are identified outright, 34 more attributed to a maker, style or line. Full findings in [_notes/wisdom-gap-report.md](_notes/wisdom-gap-report.md).

Deliberately discarded from the research corpus: a 7,161-row cultivar-by-type matrix that was 91% empty with the rest a default rating and paired Da Hong Pao with Matcha, and a tea-types export belonging to a different product.

## The four touch points

**1. Import (built).** A pasted vendor record resolves against the wisdom base before any AI is asked. Type, form, year, region, country, Chinese name and cultivar fill themselves when the tea is recognised. A `cultivar` field now carries end to end: the analysis prompt asks for it, it survives normalization and review, and it lands on both the capture entry and the stock item. Under the field, a quiet line shows what the wisdom base knows about the named plant, so lineage is visible rather than taken on trust.

**2. Wisdom admin (next).** Cultivars, regions and varieties become editable the same way stock items are. This is where AI drafts wait to be read and promoted, and how the base grows without touching code.

**3. The tea being sold (next).** A stock item points at a cultivar. The shop page shows the shared background beneath the operator's own words, marked as reference rather than voice. Written once, improved everywhere.

**4. The public reference (next).** A page per cultivar with its lineage tree, where it grows, what it tastes like, and the teas in the shop made from it. Then the reverse link back.

Touch points 3 and 4 are the same records wearing different clothes. That is why this is one project.

## Authorship

Most prose here was AI-drafted from research. That must be visible, never hidden and never apologised for. Three rungs per entry:

- **Drafted** — published, sourced, not yet read by a human
- **Reviewed** — read and corrected, with a date
- **Authored** — written in Adrian's own words, marked as such

Adrian's own tea write-ups sit permanently on the top rung and should look different, because they are why the rest is trusted.

## Governance

Not a wiki. One editor, with an inbox. Corrections arrive through a single plain address and Adrian applies them, crediting the sender in the entry's note. This is the only contribution model that survives being one person.

The standard is stated as a direction, not a claim:

> This is not everything. The goal is to be everything. If you know something that isn't here, send it.

## Rules for anyone extending this

1. **Never add a tea-type list.** Import from `src/wisdom`. If a value is missing, add it to the vocabulary.
2. **Never overwrite what a record carries.** Fill blanks only.
3. **Never guess.** A blank lineage beats a wrong one. `matchCultivar` returns null rather than approximating.
4. **Never hand-edit `generated/`.** Change the source CSVs and re-run the build.
5. **Keep prose out of the lean index.** New long-form content goes to `stories/`.
6. **Nothing account-scoped enters this folder.** Price, stock, and tasting belong to the shop.

## Migration path for the remaining dialects

Fourteen local tea-type lists still exist. Each retires the same way: import from `src/wisdom`, wrap any stored value in `normalizeTeaType`, delete the local array. Records already written in an old dialect keep resolving, so the retirement can happen one screen at a time rather than in one pass.

## Not an open dataset

Adrian, 2026-12-30: "I don't want this whole thing to be an open dataset, it's just inviting people to rip off everything I've done." Anyone may read Tea Wisdom on its pages. Nothing hands it over as data: no JSON or CSV downloads, no free-use license, and no public tool that returns a whole record.

Run `node scripts/export-wisdom-dataset.mjs` after any record changes. It writes two files:

- `public/wisdom/sitemap.xml`: the address of every page.
- `worker/src/wisdomRecords.json`: the records the signed-in connector reads (`search_wisdom`, `wisdom_records_for_tea`, and `get_wisdom_entry`, which gives a whole record to the platform owner alone). It ships inside the worker and is never served as a file. The public connector has `search_wisdom` only, which answers with names and page links.

Guard: `scripts/__tests__/export-wisdom-provenance.test.ts` fails if a data file returns to `public/wisdom/` or `llms.txt` offers one.

The growing regions' map keeps to this: `public/land/` holds only the height of the ground, which anyone can fetch from the open terrain tiles it was cut from (Terrain Tiles on AWS, by Mapzen, from SRTM, GMTED, ETOPO1 and national surveys). Where each tea place lies is `data/tea-wisdom-source/region-map.json`, built into the page and served as no file of its own. Places marked `approximate` there stand on their township, not their village.
