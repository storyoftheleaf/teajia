# Gatherings with several hosts: the pour invite and Your place

Adrian, 12 and 13 December 2026, in the project thread "Design tea events with several hosts". Design doc: https://claude.ai/artifact/7h3qGpQjMmW6RhzHnmfd8M. Looks: round 4, look A "card stack" (Adrian picked it 2026-12-13), https://claude.ai/artifact/7KcKtSipUkvT6FUZ7iG5mf, files in the project's `share-tea-invite/round4/` (system.md is the whole model).

## Decided by Adrian

- A gathering can have several hosts. Every host can invite and say yes to guests. Seats belong to the gathering; nobody picks a table and nobody is placed.
- Every guest sees every tea served at the gathering afterwards.
- A sale always stays with the tea's owner. Guests pay a pourer directly for the pourer's own teas. When someone pours another person's tea, the sale stays with the owner and the pourer gets credit in tea. Both see it in Your Table, through the invoice system, so invoices and payments must work for any person's own account.
- Onboarding happens through doing: pouring at a gathering, taking a seat, buying tea. The door only confirms; the account is set up afterwards in a separate place ("Your place" on Your Table), one useful row at a time, small type, never a form, nothing counted.
- A gathering says how it runs: free flow (a window) or a timetable, plus an optional "pourers arrive by". A pourer always locks in a time window ("sometime from 3 to 6"), never only "when I'm free". Typeface for these screens: Lora with Plus Jakarta Sans for times and labels, lining figures.

## Slices

1. Timing on a gathering (built): `worker/src/gatheringTiming.ts`, migration 0177, the card's "How does it run?" line (`GatheringTiming.tsx`), the guest page's timing block.
2. The pour invite (built): `worker/src/gatheringPourers.ts`, migration 0178, `/pour/:token` (`PourInvitePage`), the host's "Who pours with you" (`PourInvites`), a yes joins the guest page's "Pouring:" line. Still to prove in real use: one real pourer answering from WhatsApp. As first asked: a host makes a pour link for a gathering; the invitee sees the card stack (theme, timing, pourers arrive by, guests can buy your teas), chooses their window, says yes with an email and code, or "Not this time". The yes names them as pouring on the gathering and links their page when they have one.
3. Your place (built): `YourPlace` at the top of the Ledger's own column lists the gatherings they pour at and the next step (a tea, then name and a line); under each gathering `PouringTeas` names the teas they bring (`gathering_pourer_teas`, migration 0179), matched to their Tea Chest when the name is there, and each shows on the after-sit page as "Brought by" them. Still to build: the photo, words and grams steps for a brought tea.
4. Selling, only for those who want it (built; Adrian, 2026-12-15: "Yes let's build this"): on a brought tea the door "Would you like guests to be able to buy this?" alone asks a price, grams and WhatsApp. The offer reaches that gathering's guests only, on its after-sit page, as the price and "Ask {name}" to the pourer's WhatsApp; they pay the pourer directly and Teajia takes no part in it. Wider selling (the shop, shelves) stays Adrian's personal-seller yes by hand. Still to prove in real use: one guest asking a pourer for a tea.
5. The owner's invoice names who poured; the pourer's tea credit is recorded with host credit.
