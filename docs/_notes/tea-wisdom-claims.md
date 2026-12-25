# Tea Wisdom claims — the contract the pilot builds against

Status: pilot contract v2, 2026-11-23 (after Fable review). Plan: [todo/plans/tea-wisdom-pilot-action-plan.md](https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/tea-wisdom-pilot-action-plan.md). Types: [src/wisdom/reference/claims.ts](../../src/wisdom/reference/claims.ts).

**Draft means off the site, not secret.** This repo is public. Draft pages, the claim ledger, withdrawn revision text and `data/tea-reference/private/` can all be read on GitHub. The ledger never holds source excerpts. Excerpts stay short (single table rows) in `translations.json`.

## One section is one claim

Each `## Heading {#key}` section in `data/tea-reference/pages/*.md` is one claim. Its ID is `pageId:key` (for example `gong-ting:definition`), the identity the catalogue already uses (`catalogue.ts:422`).

- **Markdown** is the editing surface: the label, the citations and the proposed text.
- **The claim ledger** `data/tea-reference/claims.json` is the approval record. It holds all claim metadata (axis, applies_when, listing_eligible, terms, attribution, status) and every revision. Metadata is authored only in the ledger; section headings carry no extra markers.
- Labels and citations come from Markdown and are not versioned.
- Public builds take claim text from the ledger, never from Markdown.

### Pending detection

The builder compares the section's cleaned text with the text of `current_rev` only. Cleaned text is the output of `cleanSectionText`: citations stripped, whitespace collapsed, paragraphs joined by `\n\n`. Any difference means pending, including text that equals an older revision.

| State | Ledger | Public build | Preview build |
|---|---|---|---|
| draft | `status: draft`, `current_rev: null` | omitted | Markdown text, labelled "Draft" |
| approved, settled | `status: approved`, Markdown equals current_rev | current_rev text | current_rev text |
| approved, pending edit | `status: approved`, Markdown differs | current_rev text (unchanged) | current_rev text, with the pending text beside it as "Pending rev N+1" |
| withdrawn | `status: withdrawn` | omitted | omitted, listed in the review panel |

Build failures:
- a ledger entry whose section no longer exists in Markdown, unless it is withdrawn;
- a section with no ledger entry.

A page with no approved claims is omitted from the public registry. A public page's `sourceIds` are the union of its approved claims' citations.

### Commands

- `npm run tea-reference:claims:impact -- <claimId>` lists the approved composed tea entries that cite the claim and the revision each uses. Atelier traces existing Teajia identifiers locally. Run this before approving or withdrawing a claim. The command does not edit the ledger. Approval and withdrawal also print this list before writing. The generated Wisdom Review page shows the same dependencies before the approval controls for any claim in the review.

Commit ledger changes and regenerated files together for review.

- `npm run tea-reference:claims:approve -- <claimId> --reason "<why>"` appends the cleaned Markdown text as a new revision with `origin: "approved"` and makes it current. If `axis`, `applies_when`, `listing_eligible` or `scope` changed, the same command records the change: a metadata change always requires a new revision.
- `npm run tea-reference:claims:withdraw -- <claimId> --reason "<why>"` sets `status: withdrawn` and records `withdrawn`.
- `npm run tea-reference:claims:import-legacy -- <claimId> --from marks:gong-ting` adds a revision with `origin: "legacy_import"` and `evidence_ids: []`. This is allowed only for a claim on a draft page. It is how rev 1 of the Gong Ting definition enters from `src/wisdom/generated/marks.ts`.

### Backfill (the builder thread's first commit)

Every section of every existing `visibility: public` page gets a ledger entry with:
- rev 1, `origin: "approved"`, reason "Backfilled from pages";
- `listing_eligible: false` and `applies_when: {}`;
- axis set by hand per section.

`npm run tea-reference:pages:check` must show `generatedPages.ts` byte-identical afterwards.

## Page visibility and generated modules

`visibility: draft` is allowed on every page kind. The new kind `leaf_grade` must have a `tea_type` parent (Gong Ting → `shou`).

A draft page may cite a source whose evidence capture is still pending. The builder records these citations as `unresolvedSourceIds` on the draft claim, and the preview shows them as "Evidence pending". A public page never may. Approving a revision still requires real `evidence_ids`.

| Module | Exports | Contents | Loaded |
|---|---|---|---|
| `src/wisdom/reference/generatedPages.ts` | `GENERATED_TEA_REFERENCE_REGISTRY` (unchanged shape) | public pages, approved text | always |
| `src/wisdom/reference/generatedClaims.ts` | `GENERATED_CLAIMS: readonly PublicClaim[]` | approved claims only (`reviewState: 'approved'`) | always |
| `src/wisdom/reference/generatedDraftClaims.ts` (joins the parts in `generatedDraft/`, each kept under 1,000 lines so no file crosses the 1,500-line ceiling) | `GENERATED_DRAFT_CLAIMS: readonly PublicClaim[]`, `GENERATED_DRAFT_PAGES` | every claim in every state, with `previousRevisions` and `pendingText` | only through a mode-guarded dynamic `import()`, when `MODE === 'tea-reference-preview'` or on dev-only `/preview/wisdom-pilot/*` |

A test builds production and greps `dist/` for a sentence from a draft page; the sentence must not be found.

### Correction demo panel

The demo panel on `/preview/wisdom-pilot` is an in-memory preview override, not an approval. Over `GENERATED_DRAFT_CLAIMS` it lets the viewer pick, per claim, which revision counts as current: rev 1, rev 2 or withdrawn. Every projection on the preview page (listing passages, the grade page, the article "needs review" flag) is computed client-side from the overridden set with the same functions production uses. The real approval stays the `claims:approve` commit.

## Claim ledger entry

```jsonc
{
  "claim_id": "gong-ting:definition",
  "axis": "grade",            // named_tea_history | grade | place | type | process | plant | maker_history | sensory_observation | terminology
  "listing_eligible": true,
  "applies_when": { "grade": "gong-ting" },
  "attribution": null,        // required for sensory_observation
  "terms": [{ "original": "宫廷", "pinyin": "gōngtíng", "gloss": "palace; used here as a grade name" }],
  "status": "approved",       // draft | approved | withdrawn
  "current_rev": 2,           // null while draft
  "revisions": [
    { "rev": 1, "origin": "legacy_import", "legacy_ref": "marks:gong-ting",
      "scope": "General grade designation (shou pu'er and aged Taiwanese oolong)",
      "text": "…", "approved_at": "2026-11-24", "reason": "Imported from the legacy marks corpus", "evidence_ids": [] },
    { "rev": 2, "origin": "approved",
      "scope": "Loose ripe pu'er, Menghai Tea Alliance standard T/MHC 003–2020",
      "text": "…", "approved_at": "2026-11-25", "reason": "Scoped to the loose-tea table", "evidence_ids": ["EVIDENCE-…"] }
  ],
  "withdrawn": null           // { "at": "…", "reason": "…" }
}
```

Rules the builder enforces:
- **Evidence:** each `evidence_ids` entry exists in `translations.json`, and that evidence's `uses` includes this claim (`{page_id, section_key}`). On a `sourced` claim, empty `evidence_ids` is allowed only for `origin: legacy_import` and for an earlier revision than `current_rev` (that wording may date from before the statement had a source). The render thread must tolerate empty `sourceIds`.
- **Text:** English prose rules, with no Han script. Chinese goes only in `terms[].original` (which must contain Han or kana) and in a page's `native_name`.
- **Sensory observations:** `axis: sensory_observation` requires `listing_eligible: false`. `attribution` is optional; when present, its `source_id` must exist in sources.
- **Basis:** `basis: "trade_knowledge"` claims need no evidence or citation. `basis: "sourced"` claims (the default) do.
- **Never listing-eligible:** `axis: maker_history`, `axis: terminology` and `axis: plant`.
- **Scope:** belongs to the revision and is shown with the passage wherever it is projected.

## Adrian's decisions, 2026-11-23 (these override anything below)

1. **Common trade knowledge needs no citation.** Wet piling, what Gong Ting, special grade and seventh grade mean, Naka sitting in Mengsong: we write these in our own words, informed by sources but never copied. A claim takes `basis: "trade_knowledge"` (default `"sourced"`). A trade_knowledge revision has no `evidence_ids`, and its Markdown section needs no `[cite:]` marker. Sources we read stay in private research notes, not on the page.
2. **Taste is described as what people commonly notice in the style, with no credit.** Several accounts are folded into one sentence in our own words ("People often notice dried fruit and a creamy sweetness…"). This replaces separate attributed observations. It is still shown last under its own label ("What people often notice"), it describes the style or grade, and it is never presented as the taste of the lot on screen. Adrian's or a guest's exact-lot tasting is the only taste text about the lot itself.
3. **The research list shrinks.** Yang et al. and the MDPI study are dropped. Seller pages are read for background only.

The rules below are updated to match: `attribution` is optional on `sensory_observation`, and `listing_eligible` stays false for every sensory claim (they appear only as the style block, never as a passage).

## Sensory observations

Each account is its own claim: one seller batch, one study sample group or one taster. Differing accounts are never merged.

```jsonc
"attribution": { "source_id": "yunnan-sourcing-jingmai-gong-ting", "source_role": "seller_own_batch",
                 "sample": "Jingmai Mountain Gong Ting loose ripe, Yunnan Sourcing listing" }
```

On a listing they appear only in the last block, labelled "Style reference", with the attribution sentence. They never describe the lot on screen.

## What a listing may match on

`ListingFacts` is built only from recorded product fields:

| Fact | Value | From | Never from |
|---|---|---|---|
| `namedTeaId` | Stable Wisdom entry ID, e.g. `y562` | Confirmed Stock lot identity in `namedTeaLots.ts` | Product name or alias match |
| `type` | `normalizeTeaType(product.type)`, e.g. `'Shou'` | type field | name |
| `grade` | a `leaf_grade` page id, e.g. `'gong-ting'` | explicit grade field (fixtures only today) | name, description |
| `cultivar` | a plant record id, e.g. `'fo-shou'` | the plant matched in the tea's names (`matchCultivar`), set by the composer only | a listing |
| `originParts` | `originRegion` split on `,`, each part and its short form (`placeAliases`: "Qimen County" also gives `qimen`) run through `normalizedWords` (`catalogue.ts`), repeats dropped: Naka is `['mengsong', 'menghai', 'yunnan']` | origin field | name |
| `nameTokens` | `normalizedWords(name).split(' ')`, e.g. `['naka', 'gushu']` | name | used only to corroborate a place |
| `form` | `normalizeTeaForm(product.form)` | form field | name |

`applies_when` matching:
- Keys are ANDed. An empty `applies_when` never matches.
- `type`, `grade`, `cultivar` and `form` use exact equality. `cultivar` belongs to the `plant` axis, on `cultivar` pages only, and is never listing eligible.
- `origin_includes` uses whole-part equality: every listed value must equal one `originParts` entry.
- `name_includes` means every value is in `nameTokens`. It is valid only together with `origin_includes`.
- `name_any` means at least one value is in `nameTokens`, for a tea sold under two names (Lapsang Souchong, Zhengshan Xiaozhong). It is also valid only together with `origin_includes`.
- `process_in_name` means at least one value is in `nameTokens`, for a way of making the tea that sellers put in its name (GABA). It names a process, never a place, so it needs `type` and is never combined with `origin_includes`. Added with Adrian's go-ahead, 2026-11-25.

**A tea takes a family's words only when its name agrees (Adrian, 2026-11-30).** The record's type is a shop shelf; a word in the name can say more. Every `leaf_grade` and `named_tea` page states in its front matter where a tea it names sits (`class: <family or type id>`, `any` or `own`), from the research, and the build refuses a page without it. `teaPlacement()` in `src/wisdom/reference/teaPlacement.ts`, read by `listingFacts`, turns that into the facts every matcher uses: a tea of its own (Ya Bao, Suan Gan Cha) has no type for matching, so no family or type claim applies and its own page supplies "What people often notice"; a tea whose name puts it under another family than its record has no type either, and its entry is held until the research says which is right. Guard: `src/wisdom/reference/teaPlacement.test.ts` fails if any approved entry uses a family's claims for a tea that is not in it.

**A place never names a style (Adrian, 2026-11-29).** A region makes more than one kind of tea, so a style page (Dian Hong, Tieguanyin, rock tea, Lapsang, Dancong, Liu Bao, Liu An) never applies from type and place alone: its `applies_when` also needs a `name_any` word the tea is actually sold under. Without one, the tea gets its type page (Red, Oolong, Dark) and its place pages, which describe what is known. Adrian: "The trap is you assume that certain areas only produce one type of tea." Only a category whose name is its place by definition (Anhua dark, Sichuan dark, Taiwan oolong, Fujian white, Yunnan white) may match on type and place, and it is listed in `PLACE_NAMED_STYLES` in `src/wisdom/reference/listingPassages.test.ts`, which fails on any other.

The three pilot cases:

| Case | Claim | applies_when |
|---|---|---|
| Naka | `menghai-county:mengsong-naka` (place) | `{ origin_includes: ['mengsong'], name_includes: ['naka'] }` |
| Jingmai fixture | `gong-ting:definition` (grade) | `{ grade: 'gong-ting' }` |
| Type-only fixture | `shou:wet-piling` (process) or `shou:definition` (type) | `{ type: 'Shou' }` |

Ranking:
A confirmed `named_tea` match carries all approved, sourced `named_tea_history` passages from that entry in Markdown section order. Its stock identity and public Wisdom state determine eligibility. These passages lead and carry their own headings.

General background follows these rules.

1. Axis order is grade > place > type > process.
2. Within an axis, the claim with more `applies_when` conditions wins. A remaining tie goes to the lower `claim_id` by code point.
3. At most two passages, and the second must have a different axis from the first.
4. Sensory claims that apply are returned separately as `styleReferences`.

## Article claim uses

```sql
CREATE TABLE article_wisdom_claim_uses (   -- practice DB only during the pilot
  id INTEGER PRIMARY KEY,
  account_id TEXT NOT NULL,
  article_id TEXT NOT NULL,
  block_index INTEGER NOT NULL,
  claim_id TEXT NOT NULL,
  rev_used INTEGER NOT NULL,
  use_kind TEXT NOT NULL CHECK (use_kind IN ('prose', 'live_block')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (article_id, block_index, claim_id)
);
```

The "needs review" flag is computed client-side with `articleUseNeedsReview` against the claims module in use: `GENERATED_CLAIMS`, or the overridden draft set on the demo panel. The worker stores the article’s dependency on a specific revision. Its authenticated article read includes the cited wording from the retained approved history of public pages. Public reads include only published articles and claim IDs in the generated public index. A `live_block` shows the current approved text and is never flagged. Exact-lot tastings (`product_impressions`) are keyed to author and product, and no claim change touches them.

### A kit section says why, not only what (Adrian, 2026-11-23)

Every kit section explains the reason behind what it describes: why the pile exists, why it is turned and kept below 65°C, why the rinse and boiling water, why pile taste fades, why storage matters. A process is told with its history where the trade knows it (the piling eras before 1949, Hong Kong and Guangdong in the 1950s, Yunnan in 1973 to 1975, floor and off-floor piles today). The composer is told to carry the why into the story when a claim gives one.
