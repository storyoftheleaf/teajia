---
name: keep
description: Keep what Adrian shares (stories, tea descriptions, decisions about how things should feel, photos, films) for AR Create with keep_this, in any Teajia thread. Use whenever he shares something worth keeping, and before writing anything in his name.
---

# Keep what he shares

Adrian (2026-12-16): Teajia should be "the content creation machine and
preservation of what it is I'm sharing ... visually depicting the cloud chats
automatically", and AR Create is where it is kept and shaped ("AR Create's role
is to do this and to be interconnected"). A cloud thread cannot reach AR Create on
his Mac, so it leaves what he shares in his private kept inbox on the Teajia
connector with `keep_this`; AR Create collects it. The contract is
`docs/agents/AR-CREATE-CONTENT-MACHINE.md`.

## When to keep

Keep, without asking him, whenever he:

- tells a story or a memory (a tea, a trip, a person, a space, a sit);
- describes a tea, its taste, where it came from, why he chose it;
- says how the site, a page or a word should feel (a decision in his words);
- shares a photograph, a film or a page.

Never keep: operational asks ("fix the bar", "ship it"), prices and costs, anything
about a tea's source or supplier (locked to the curator), other people's private
details.

## How

- `kind: "words"`: his exact words, never a summary, never your rewording. Fix only
  obvious transcription slips.
- `kind: "chat"`: a passage of the talk when your question is needed to make sense
  of his answer, one line per turn starting with `Adrian:` or `Claude:`.
- `kind: "photo" | "film" | "link"`: the https link in `media_url`, his words about
  it in `words`.
- `about`: `[{ type, name, id? }]`, type one of tea (T code or product id in `id`),
  person, space, sit, place, teaware, idea. One entry may be about several things.
- `said_where`: the thread's title, or "voice note", or the app it came from.
- `said_at`: when he said it, if not now.

One thing said is one entry. A long talk with several subjects is several entries.
