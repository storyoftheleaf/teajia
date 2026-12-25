---
title: "Who may do what in an account"
kg:
  id: teajia:members-and-access
  type: document
  status: active
  audience: private
---

# Members and Access Guide

Members belong to one account. Australia members operate only inside Australia unless they are also invited to another account.

## Roles

### Owner

Owners have all capabilities on their account. Use this for the person legally or operationally responsible for the store.

### Staff

Staff receive capability bundles. Start narrow, then expand when needed.

### Viewer

Viewers have no operational bundles. Use this for observation, training, or temporary review.

## Presets

### Sales

For people handling customers and orders.

Bundles: Sell.

### Inventory

For people entering products, correcting stock, and receiving stock.

Bundles: Catalog, Stock.

### Events

For hosts and people managing gatherings.

Bundles: Gather.

### Content

For people curating collections or editorial publishing.

Bundles: Publish.

### Manager

For daily store operators who should not grant access.

Bundles: Catalog, Stock, Gather, Sell, Publish.

### Access manager

For someone trusted to run the account with the owner.

Bundles: Catalog, Stock, Gather, Sell, Publish, Members.

### Viewer

For observation and training.

Bundles: none.

## Access rules

- Do not grant Members unless the person should invite or remove people.
- Do not grant Stock unless the person is allowed to change physical inventory.
- Do not grant Sell unless the person can work with customers, pricing, or orders.
- Review access after launch and after any staff change.

## Invite flow

1. Add member email.
2. Choose a preset.
3. Send invite.
4. If email delivery is not configured, copy the invite link.
5. The member opens the link, sets a password, and signs in.
6. Pending status clears after they accept.

## What a person's page shows

- Anyone can make their own table. Adrian's approval is a second level on top, never the entry ticket, and no table carries a "curated" label (Adrian, 2026-11-26: "Let's do no label then."). Approval shows only as where a table can be found.
- Nobody is called a tea master. Everyone who opens a table is a host, and pages say "hosted by" and "pouring" (Adrian, 2026-11-26: "who am I to give someone the title of a tea master?"). The word on a page is granted only by Adrian's hand.
- A page shows a person's practice in three small optional things, each one tap or one line: "With tea since 2011" (a year, never a level), what draws them to tea in their own words, and what they do, tapped from a short list. "Studied with" is never shown: it feels like collecting lineage titles.
- Scores are personal and words are shared (Adrian, 2026-11-26: "We're not trying to be Amazon with how many stars was tea."). A score is shown only to the person who gave it, never as a public star, number or average on a tea. Chosen words may appear on a tea's page, by hand, with the writer's yes.
- Venue photographs may be shown for a tea house or a table, with the address hidden until the host's yes. The step-by-step way-in photographs stay with confirmed guests.

## Member pages and photographs

Anyone can join, taste a tea in the one tasting screen with voice notes and photographs, and share it to a page of their own, live without review (Adrian, 2026-11-19 to 21).

- The score never appears on a person's page or a tea page. Only Teajia shop teas can be tasted this way, and a sold-out tea stays on the person's page, marked gone, with one action: ask Teajia to find more.
- Photographs become part of the site, with one line at upload ("Photographs you add may be shown on Teajia, with your name.") and a link to "How we use photographs". A person can only "Remove from my page", never "Delete". The shop's public lead picture is the owner's choice, credited "Photograph by Name".
- The owner reads every note. A voice note keeps its words, not its audio: the audio file is deleted once the transcript is saved (Adrian, 2026-11-21).
- Family pages need a confirmed email, daily limits (six photographs per tea per person, voice notes up to two minutes, twenty a day) and a report line, and the owner can hide any photograph, tasting or page with one tap.
- The people list shows only people with a photograph and runs in three groups: This season, Founding members, The family. The family is ordered quietly, with no badge, number or "most active" wording, from the method in `worker/src/peopleList.ts` (Adrian, 2026-11-21: "It's called quiet gamification."). "Inquire only" shows on sold-out tea pages.

## Host credit

A host earns tea credit when a guest buys tea from Adrian through their table (Adrian, 2026-11-26: "Let's start with full tea credit. Later on we can work on a cash system."). The ledger is `worker/src/hostCreditLedger.ts`.

- A host earns 10 percent of an order, on all teas, when the order is Filled, and the credit is reversed if the order is voided.
- It is an ongoing bank with no 30-day window and no expiry, and no ceiling ("I can tell something's off").
- It is spent only on Adrian's tea, and every spend is approved by Adrian by hand.
- No credit is given for clicks, posts, invitations or sign-ups. A cash system is later work, and money never moves through Teajia (decided 2026-08-31).

## Relationship kinds

One person row can hold many relationships, and each has its own bundle and sensitivity: Buyer (`sell`), Vendor or Source (`catalog`), Event Guest (`gather`), Collection Recipient (`publish`), Contributor (`publish`) and Personal Connection (private to the person or account). Never harden all `/api/customers*` routes to one bundle; split access by the relationship context. The constant is `CONTACT_RELATIONSHIP_TAXONOMY` in `src/lib/contactTaxonomy.ts` and the table is `contact_relationships`. Teajia remembers people the way the tea practice knows them: a supplier, a guest, a buyer and a contributor can be one person with different relationships.
