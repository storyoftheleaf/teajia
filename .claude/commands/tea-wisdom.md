---
description: Take new public teas to finished Tea Wisdom entries — check, research missing pages, Adrian's review page, compose, check, push on his word
argument-hint: "[notes, for the notes left on teas; list, for Stock's writing list; a tea name or product id; or empty for every public tea without an entry]"
---

Run the new-tea Tea Wisdom chain in this repo. The brief for every step, with its model, files to read and never-list, is `docs/agents/TEA-WISDOM-AGENTS.md`. Read it whole first and follow it exactly. This command only sequences it.

Teas: $ARGUMENTS (empty means every public tea with no approved entry in `data/tea-reference/entries/`).

`list` means every tea in `to_write` from the connector's `wisdom_entry_requests` (Write it now and Rewrite in Stock). Work on all of them together: one needs check for the whole list, the missing pages researched in parallel, then the entries composed in parallel. For these teas his tap is his "push". The public product list leaves out a tea that is not on the shop: add its record from `get_tea` to `products.json`, without the seller. Compose `rewrite: true` teas again even though they have an entry, and once the new entries are live call `finish_tea_rewrites` for them. Then put `ready_to_list` teas on the shop with `set_tea_visibility`.

Each `list` tea carries `his_notes`: what Adrian said about it that no writing has used yet. Pass them to the composer as facts of this lot (the record's `notes`), build on the `highlighted` parts first (he marks what is relevant on the Your words page), keep his own words where the entry quotes him, and leave out any supplier, cost or private detail. Once the new entry is live, call `mark_tea_notes_used` with exactly the note ids you used.

`notes` ("write up my notes") means every tea in the connector's `list_tea_notes`. A note alone is not his "push" (Adrian, 2026-12-22): for each tea write the new words, show him old beside new in one page, and wait for his yes before anything reaches the shop. A tea in Stock (`product_id`) goes through this chain; if a note is a story or his own view of the tea, use the tea-story skill's rules for his words. A sample (`product_id` null) gets its description in Curate with `curate_update_tea`. A note that is not about the writing (a price to check, a thing to do) is not written in: tell him what it says and leave it waiting. After his yes and once the words are saved, call `mark_tea_notes_used`.

1. Fetch the public product list once: `curl -s https://www.teajia.com/api/products/public > $TMPDIR/products.json`. Resolve the teas to product ids.
2. **Step 1:** run `scripts/tea-wisdom-compose/needs.mjs` for those ids. Show Adrian, in plain words, what each tea needs (one line per missing page) and how long the research will take (about 1 to 2 hours per page).
3. **Step 2:** a missing style kit ("No style kit for …") is a page like the rest: draft it from the kit template. For each missing page, dispatch one research agent with `model: "sonnet"`, all in one message so they run in parallel, each given only its page's row of the placement table and the step 2 brief. When they report, check that each page builds (`npm run tea-reference:pages`).
4. **Step 4 and 5, for teas whose pages are all covered already:** compose them now (`compose.mjs --ids …`, Opus, about 3 minutes a tea), then run the fix step for any flags with a `model: "sonnet"` agent.
5. **Steps 3 and 6 together:** run the Opus judge and apply what it approved. Compose any tea whose pages it just approved, and judge those entries too. Then publish the "Held for you" page (only if something is held) and the "What went up" page, and give Adrian both links. Do not wait for him to approve things the judge approved. When he sends anything back, apply it, write any ticked note into the page rules, and re-judge what the note touches.
6. **Step 7:** run the checks and commit. Push to `main` only when Adrian says "push".

At each stop, tell Adrian what is waiting for him and what happens after. Nothing in this chain writes to the live shop.
