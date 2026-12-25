---
name: space-proposal
description: Turn a talk with someone who wants a tea space (a transcript, voice note, or notes) into a private proposal page for them. Use when Adrian pastes or describes a client talk, says "make a proposal", asks to change or share one, or says /space-proposal.
---

# A client talk made into a proposal

Adrian meets people where they are. There is no package, tier or price list: the
proposal is what came out of one conversation. Everything goes through the
Teajia connector (preview, then confirm), never a browser.

A talk is private. Never put a client's name, words or place in the repo, a
commit, a pull request or project memory. The connector checks the quotes against
the talk and does not keep it.

## 1. Read the talk

Read all of it before writing. Who is who matters: only the client's words are
quotes. If the transcript does not say who is speaking, ask.

| Part | What goes in | Where it comes from |
|---|---|---|
| `heard` | Two or three things they said that hold what they want | Word for word. Never tidied, never joined from two places |
| `purpose` | What the space is for, in a sentence or two | What they said it is for |
| `kept` | What they have already and keep | Things they or Adrian named |
| `brings` | What it needs to reach its goal: the look, the teaware, a tea menu, training the team | Only what the talk reached |
| `steps` | How it unfolds, with a time only if one was said | We meet, find its purpose, look at what you have, bring what it needs, stay |
| `after` | Support, reordering, deepening the knowledge, growing the practice | What they talked about wanting |
| `price` | The price, its currency and what it covers | Adrian only |
| `like_space_id` | A space Teajia set up, to show beside it | `list_my_tea_spaces`; only one that is shown |

A part the talk did not reach stays empty. It comes back in `still_open`.

## 2. Write it

- It speaks as Teajia, to the client: "you" and "we". Never Adrian by name.
- Plain and warm, few words. People glance before they read.
- Say "what it needs to reach its goal", never "only what it needs". No "work with
  us", no package names, no promises about results, no em dashes.
- Never name where a piece or a tea comes from beyond "among the antiques of Asia".
- Teajia's part in Intaaya is the tea: setting up the space for serving, choosing
  the tea and teaware, training the staff, hosting. The building is Pablo Luna
  Studio's.

## 3. Ask what is missing

Ask Adrian at most three short questions, the price first if he has not said it.
He may want to send it without a price; then leave it out. Never suggest a number.

## 4. Save, show, share

1. `write_space_proposal` with everything and the `talk`. Show him the preview.
   Confirm on his yes.
2. To change it, call it again with `proposal_id` and only the changed parts. If
   the client already has the link, tell him they will see the change at once.
3. When he says it is ready, `share_space_proposal`, confirm, open the link
   yourself to check it, and give it to him. He sends it.
4. `share_space_proposal` with `close: true` ends the link.
