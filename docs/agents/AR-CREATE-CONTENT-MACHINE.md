---
title: "What AR Create keeps and Teajia shows"
kg:
  id: teajia:ar-create-handoff
  type: document
  status: active
  audience: private
  relations:
    depends_on: ["teajia:ar-create-connection", "teajia:ar-create-link"]
---

# Handoff to AR Create: keep and shape what Adrian shares, Teajia shows it

For the AR Create builder. Written 2026-12-16 by the Teajia thread "Make Teajia a joyful content machine".

## What Adrian asked

Adrian, 2026-12-16: "We're still a bit far away from where we're going. Of having this be the content creation machine and preservation of what it is I'm sharing, organization, visually depicting the cloud chats automatically, then working with the photos, the images, the videos. How do we bring all this together in such a beautiful way?"

Then, when the Teajia thread began building its own notebook: "This actually needs to connect to AR Create. AR Create's role is to do this and to be interconnected, so don't build it all here."

## His answers (2026-12-16, in his words where quoted)

1. **"Cloud chats" are his talks with Claude.** What comes from them may appear on teajia.com as pieces in his name.
2. **Things go live on their own, but only in the sharer's own view.** "A photo added to the tea that's already in the shop would not go live for everyone's view, but just for that person's view. Myself as the main shot manager should have a place where I could decide what to bump up and how to bump it off."
3. **Instagram: "hand me the post."** Later, "if I start to trust it more", it may post for him.
4. He liked the idea of one notebook where everything he shares lands whole. That notebook belongs in AR Create, not Teajia.

## Who does what

| | AR Create | Teajia |
|---|---|---|
| Keep | Every share, whole: his words from Claude threads and voice, photos, films, links, tagged with what they are about (a tea, person, space, sit, place). Originals stay authoritative. | Nothing of its own. No second store of his material. |
| Shape | Pieces from his own words: a tea note, a story, a Tea Table piece, a carousel or post, a listing draft. His words lead; three versions where the shape is a choice (as Teajia's tea-story skill does). | Nothing. |
| Show | Hands a finished piece to Teajia, and the ready Instagram post to Adrian. | Receives the piece, shows it at once in Adrian's own view on the page it belongs to, and gives him one place to bump it up to everyone or take it back off. |

## What AR Create needs that it does not have yet (as far as Teajia can see)

Read from AR Create's docs on Adrian's Mac (`docs/PRODUCT.md`, `docs/sections/01-material.md`, `docs/superpowers/specs/2026-10-18-connected-library-ideas-tea-design.md`). Check against your own Delivery checklist; this is not a claim about what is built.

1. **A keep door any Claude thread can use.** Adrian talks in many Claude threads (Teajia's project, AR Create's, others). Each thread should be able to keep his exact words, a passage of the talk, or a photo/film link into AR Create's Material, with what it is about, without him repeating anything. AR Create's PRODUCT.md already asks that "agent work performed outside the interface must appear as readable research, decisions, words and media" and that the AI interface and the workspace are "equal entrances". The gap is the door itself, reachable from a cloud thread (AR Create runs on 127.0.0.1:8841; the VPS feeder may be the reachable side).
2. **Teajia as a destination for finished pieces**, beside the Magazine and listing destinations (S10, S12).
3. **The ready Instagram post** from the approved portrait templates, handed to him (not posted).

## Reference: the notebook Teajia built and held back

Branch `claude/notebook-reference` in `storyoftheleaf/teajia` (not merged, not live): https://github.com/storyoftheleaf/teajia/tree/claude/notebook-reference

- `worker/src/notebook.ts`: the entry shape (kind words, chat, photo, film, link; exact words; https media link; about tags of tea, person, space, sit, place, teaware, idea; where it was said; when; what it became).
- `worker/src/mcpTools/notebook.ts`: `keep_this` and `list_kept` as agent tools, one step, private to the caller.
- `.claude/skills/keep/SKILL.md`: when a thread should keep (stories, tea descriptions, decisions about how things should feel, photos) and what never to keep (prices, costs, a tea's source or supplier, other people's private details). Reuse the rules; the store should be AR Create's.

## What Teajia already offers AR Create

- **The Teajia connector** (`https://api.teajia.com/mcp`, tools listed at teajia.com/mcp). Every write previews, then confirms. Relevant now: `set_curator_notes` (his note on a tea), `add_tea_images` / `set_tea_image` with `copy_to_shop: true` (a photo by https link), `create_article_draft` (text only today), `search_tea`, `get_tea`, `tea_path`, `search_wisdom`.
- **The AR bridge** already links AR Create talks to a tea record: `docs/AR_CREATE_TEA_CONNECTION.md`, `docs/AR_CREATE_TEA_LINK_CONTRACT.md`, `worker/src/curateArBridge.ts`.
- **The shared word library** (`shared/words.snapshot.json`), already shared one way from AR Create.

## The seam Teajia has built (its side)

All on the connector (`https://api.teajia.com/mcp`), signed-in scope, with the key AR Create keeps as `TEAJIA_MCP_TOKEN`.

- **`keep_this`** (one step, private to the caller): any Claude chat keeps what Adrian said for AR Create. Args: `kind` (`words` | `chat` | `photo` | `film` | `link`), `words`, `media_url` (https), `about` (list of `{type, name, id?}`, type one of tea, person, space, sit, place, teaware, idea), `said_where`, `said_at`. Lands in a transit inbox (`kept_inbox`), never on a page.
- **`list_kept`** (read only): `{waiting: true (default), limit ≤ 200}`. Waiting items come oldest first, so AR Create pulls in order.
- **`mark_kept_taken`** (preview, then confirm): `{kept_id, ar_source_id, ar_source_hash}`. Teajia drops its copy of the words and link and keeps only the trace. Pull, never push: AR Create runs `teajia check`, takes, marks.
- **`offer_photograph`** (preview, then confirm): `{product_id, image_url | image_base64, mime_type, share: offered (default) | private, ar_source_id, ar_source_hash}`. The photo goes to the shop's offered pile in its true colour (full and small sizes made by Teajia), shows on the tea page to the person who offered it, and Adrian places or passes it from the offered photographs place he already has (`set_photograph_use`). That place is his "bump up and off".
- **`offer_tea_note`** (preview, then confirm): `{product_id, words, ar_source_id, ar_source_hash}`. His own words on a tea, kept as a new sitting in his own tasting journal for it, seen by him alone. He bumps it up by sharing the tasting; the shop stars it onto the tea page (`list_tasting_excerpts`, `approve_tasting_excerpt`). Use this, not `set_curator_notes`, which is public at once.
- **`create_article_draft`** gains optional `ar_source_id` and `ar_source_hash`.
- Every piece AR Create hands over with an AR source is recorded in `ar_handoffs` (`teajia_kind`, `teajia_id`, `ar_source_id`, `ar_source_hash`), so either side can trace a piece back.

Films on a tea page and a Tea Table piece (2026-12-16): `offer_photograph` takes `film_url`, a YouTube link (YouTube's own picture becomes the still) or an https mp4, mov or webm up to 25 MB with `image_url` as its still. The film rides on the photograph (`member_photographs.film_youtube_id` / `film_key`), so it shows to its author first and the shop bumps it up or off in the offered photographs like any photograph; its thumbnail carries a play mark and opening it plays the film.

Still to come on Teajia's side: photos and film in article drafts, and adding a film from the phone.

## Rules that travel with his material

- His own words and quiet tone; never sales copy, never added descriptors. No em dashes.
- Tea photos stay in true colour as shot.
- A tea's source or supplier is never shown to anyone but the curator.
- Nothing nudges, ranks or notifies; nothing asks during a tea session.
- Show him results as pictures or a live link, never long documents.
