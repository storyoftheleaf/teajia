---
name: ux-upgrade-teajia
description: Find three better ways to do one Teajia area's main jobs, tested by Teajia's real people with the looks turned off, built into a live phone preview with a Now / 1 / 2 / 3 switch for Adrian to try and pick. Use for "UX upgrade", "make this easier to use", "better ways to do X on the site", or /ux-upgrade-teajia <area>.
metadata:
  adapted-from: "ux-upgrade 2.0 by Jad (AI Tooltip), MIT"
---

# UX upgrade, the Teajia way

Every screen on Teajia was built around one imagined way of using it. Using
it for real shows others: a faster way to the main job, a choice the site
could make itself, a move that should be there and isn't. This skill finds
those ways for one area of the site and comes back with **three upgrades
Adrian can try on his phone** before anything changes.

Adrian does two things in the whole run: tries the preview, and picks.

| Reads | Writes | Touches the live shop? |
|---|---|---|
| the area's code, `docs/PILLAR.md`, `docs/COMPONENTS.md`, `docs/agents/TEA-SYSTEM-MAP.md`, the connector tools in `worker/src/mcpTools/` | a preview branch with the three upgrades on fake data, and `todo/ux-upgrade/<area>.md` | Never. The picked upgrades ship through a normal PR. |

## Order of work

1. **UX first, with Fable reading along:** this skill picks the flow, building on what is there.
2. **Then the look:** Fable designs the look of the picked upgrade only
   (Agent tool, model `fable`), on the real tokens in `src/styles/tokens.css`.
3. **Then build:** a normal PR per the project's ship-fast rules.

Never design the look of an upgrade that has not been picked.

## One area at a time

Areas, in Adrian's order (2026-11-29): **Curate and Stock**, **invoices and
Sent**, **home page and the four doors**. Areas can run in parallel, each on
its own preview route. Before any area, the **whole-site pass** (below) maps
how people cross between areas. An area another thread is already designing
is coordinated with that thread, not duplicated.

## Keep it easy

- Short messages in plain words, full sentences, no em dashes, no jargon
  ("the screen where you count tea", not "the stock-count flow").
- Don't ask what the code, the Pillar or project memory already answers.
- Say what is happening and roughly how long it takes.
- Save progress in `todo/ux-upgrade/<area>.md` so a later thread can pick up.

## Teajia's rules every upgrade keeps

- **Two tap rule** (Adrian, 2026-11-26): anything a person comes to do is at
  most two taps away, and a form asks only what the site cannot work out.
  Three or four taps is a finding, especially when entering things.
- **Back and forward work everywhere:** every tab, screen, open record or
  panel is a history step (`useStepParam` or a route), refinements replace
  (`docs/claude/layout.md#back-and-forward`).
- **Reuse before building:** each upgrade is made from the parts in
  `docs/COMPONENTS.md` (the shop's own tea page via `LinkTeaPage`, the photo
  editor, `ListControls`, the shared buttons), extended if needed, never
  copied.
- **Names are Adrian's:** any new label or section name is a placeholder,
  written in the upgrade's notes as "placeholder", and asked of him plainly
  with options after the pick.
- **Fake data only, nothing sent:** no real customers, invoices, stock or
  accounts; no WhatsApp, email or payment leaves the preview.
- **What the site is not:** nothing here may add streaks, counts, nudges,
  notifications or anything that asks during a tea session (CLAUDE.md "DO
  NOT build").
- **Phone first:** Adrian mostly works on his phone; test and build at 390
  px wide first, then check 1280.

## Step 1: Work out the area

From the code, the Pillar and the tea system map, write in about five lines:

- **What the area is for,** in one sentence.
- **Who uses it, and where** (Adrian on his phone mid-count, a buyer in
  WhatsApp, a guest on the way to a table, a seller at a desk).
- **The main jobs:** the 3 to 5 things people come to do, most frequent first.
- **The moments that matter:** the 2 or 3 that must feel right.
- **How each job works today:** where it starts, the steps, the choices.

Only ask Adrian if something can't be worked out; otherwise go.

**Keep what is there** (Adrian, 2026-11-29: "Everything in my tasting and
samples I put in there for a purpose and a reason"). Before testing, write an
inventory of every part of the area's screens and why it exists, from the
docs, commit messages and project memory, with Fable (Agent tool, model
`fable`) as a second reader. Every upgrade in step 3 is an addition on top of
a screen he already uses, naming the screen it attaches to and what stays
untouched. An upgrade that replaces or flattens one of his parts is dropped.

## Step 2: Test it with Teajia's real people

Start **four tester agents in parallel** (Agent tool, background), each one
of Teajia's real people. Use the ones that touch the area; every area gets at
least three.

1. **Adrian, the owner, on his phone mid-count:** one hand, a tea tin in
   the other, between other jobs. Knows the shop by heart and expects the
   site to keep up.
2. **A buyer opening an invoice link from WhatsApp:** never seen the site,
   on a phone, wants to see the teas, pay, and later buy again.
3. **A guest coming to a table:** got a link from a host, wants to know
   when, where and what to bring, and to come back after.
4. **Another seller on their own account:** sells their own teas through
   Teajia, at a desk or on a phone, needs invoices, stock and sends to work
   for them exactly as they do for Adrian.

Give each tester: the summary from step 1, its person, the main jobs as plain
tasks ("count three teas you just weighed, one of them in two places"), and
these rules:

- **Turn the looks off.** Write each task as the plain list of steps it takes
  today: every tap, screen, field and choice. A good look can hide a slow
  flow; the plain list can't.
- Use the running site if it opens: `npm run sandbox:offline:fixtures` (fake
  shop, sign in `sandbox`/`sandbox`) at 390 px, or the live public pages for
  buyer and guest views without signing in or sending anything. Otherwise
  walk it in the code. Never `npm run dev` (it edits the real shop).
- Per task, report: the steps, the taps and choices, where it broke the two
  tap rule, where back or forward would strand them, what this person would
  have tried first that the site doesn't support, and what the site asked
  that it could have worked out.
- Also report **ways nobody planned for:** another way into the job (from
  anywhere, before deciding, in one move), a choice the site could make with
  an easy override, a step in a different order, a habit the site doesn't
  expect.
- **The agent path:** for each job, can an agent do it through the Teajia
  connector in one sentence, the way `make_invoice` turns "Max took 50 g of
  the red at the usual price" into a priced invoice and pay link? Name the
  tool that exists, or the one that's missing.
- A short list. No UI ideas yet.

## Step 3: Pick the three upgrades

From the reports choose **three different upgrades**, most valuable first
(how often the moment happens times how much it saves). For each:

- **The need,** as what the person can do, not a UI part. Good: "Count a tea
  in one move from the list, without opening it." Not: "Add a stepper."
- **The interaction,** chosen from the familiar way, a simpler way (fewer
  steps, or the site decides with an easy override) and a bold way.
- **The agent sentence:** the one sentence an agent could say to do the same
  job, and which connector tool does it (or "needs a new tool: ...").
- **Make them different:** at least one quick win and one bold upgrade.
  Every one needs fewer taps or choices than today, keeps back and forward,
  and is built from shared parts. A bold one is learnable in a second and has
  a plain tap alternative.

## Step 4: Build them into a live preview

The preview is a real page Adrian opens on his phone from a link, not a local
address.

- **Branch:** the thread's own branch, kept apart from shipping work. Open it
  as a draft PR titled `UX preview: <area> (do not merge)`. Cloudflare Pages
  builds every PR branch and posts the **Branch Preview URL**
  (`https://<branch-with-dashes>.teajiafinal.pages.dev`); that is the link.
  The preview PR is never merged and is closed after the pick.
- **Route:** `/ux-preview/<area>`, mounted in `src/App.tsx` on the preview
  branch only. It renders the area's real screens and shared parts in the
  real look, wrapped in a small switch `Now | 1 | 2 | 3` kept in the address
  (`?v=1`, a step), so back and forward move between versions.
- **Fake data, no live calls:** preview builds point at the live API, so the
  route installs a fetch stub first (the pattern in
  `src/pages/preview/wisdomPilot/stubApi.ts`): every `/api/` request is
  answered from fixtures in the preview folder, writes are kept in memory, and
  anything not stubbed is refused, never passed on. A signed-in owner is
  faked in client state for admin screens. No message, payment or upload
  leaves the page.
- Each version works with touch and keyboard, including empty, loading and
  failing states for what changed.
- Before sending the link, open it at 390 px and 1280 px and check each
  version works (Playwright against the preview URL), and that the network
  shows no request to the live API.

Then tell Adrian, per upgrade, three lines: **what you can now do**, **how
it works**, **why** (the tester moment: "mid-count, you took 5 taps to set
one tea's weight"), plus its agent sentence. End with: "Open the preview on
your phone and try each one. Which do you want?" Post the pick as a decision
card where one is available.

## Step 5: After the pick

1. Record the pick in `todo/ux-upgrade/<area>.md`.
2. Fable designs the look of the picked upgrades on the real tokens; show
   Adrian one picture per upgrade only if the look changes something he sees.
3. Build it into the real screens through the shared parts, without the
   switch, one PR per upgrade, under the ship-fast rules (preflight,
   draft, `review-pr`, auto-merge). Missing connector tools from the agent
   sentence ship in the same PR or a linked one.
4. Ask Adrian for any placeholder names, with options, after it is live.
5. Close the preview PR. Update the tea system map row and any doc the
   change touches in the same PR.

If he wants changes first ("1 but without the long press"), change the
preview and send the same link again.

## The whole-site pass

Before the first area, one quick pass that **maps the journeys that cross
areas** and **lists where the handoff breaks**. No redesign.

- Journeys to walk, at least: invoice link from WhatsApp, to saving it, to
  signing up, to paying, to reordering; collection link to first order;
  a guest's table link to coming, to the recap, to the shop; Curate to Stock
  to the shop page to an invoice; another seller from sign up to their
  first sent invoice.
- For each: the areas it crosses, the steps at each crossing, and where it
  breaks: a dead end, a lost place on back, a sign-in that forgets where you
  were, a choice asked twice, a link that opens the wrong thing, a crossing
  no agent tool covers.
- Write it to `todo/ux-upgrade/journeys.md`, and give each broken handoff to
  the area run that owns it (or to `TODO.md` if no area covers it).

## todo/ux-upgrade/<area>.md

Short and plain: **Where we are** (next step) at the top, then **The area**
(step 1), **What the testers found** (one short list per person, with the
agent path), **The three upgrades** (need, interaction, agent sentence, why,
Adrian's pick), and **The preview** (the link and its PR).
