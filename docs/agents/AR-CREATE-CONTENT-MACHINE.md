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

## The seam Teajia will build next (its side only)

So AR Create has somewhere to hand pieces, Teajia will add:

1. **One "offer a piece" tool** on the connector: a tea note, a photo or film for a tea, a story, a Tea Table piece, with the AR source id and hash it came from. It lands live in Adrian's own view on its page and nowhere else.
2. **A place in Your Table** (working name "Pieces") where he bumps each piece up to everyone or takes it back off. Nothing rises by itself.
3. **Film** on a tea page and a Tea Table piece, and photos and film in article drafts.

The exact tool shape will be written into this file when it ships, so AR Create can call it.

## Rules that travel with his material

- His own words and quiet tone; never sales copy, never added descriptors. No em dashes.
- Tea photos stay in true colour as shot.
- A tea's source or supplier is never shown to anyone but the curator.
- Nothing nudges, ranks or notifies; nothing asks during a tea session.
- Show him results as pictures or a live link, never long documents.
