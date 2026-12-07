# Teajia’s sections

The phone bar, desktop rail and Home use the same four section names, in this order. The shared navigation module owns their spelling, order, active state and fallback routes. [Navigation definitions](../src/components/navSections.ts)

| Section | Entry | What belongs there |
|---|---|---|
| Read | `/read` | Stories, Lessons and Wisdom. Lessons is at `/read/lessons`. The reference lives under `/wisdom`: Plants, Types (tea families and types, `/wisdom/types`), Regions, Producers, Marks, Styles, Named teas and the Glossary, with Read's shelf row on every Wisdom page. Legacy Craft and Learn addresses take the reader to the relevant destination. |
| Tea table | `/tea-table` | Tastings and recaps people deliberately shared after a sit. Sessions, People and Host a table (`/account/host`) also belong to this section and sit in its row of tabs. A private invitation and the guest’s private record retain their own access rules. |
| Tea spaces | `/tea-houses` | Places to sit, visit or build, and ways to work with Adrian. A tea house can contain several spaces. A person can have a tea space of their own. The front page is a walk through the shown spaces, each opening its own page at `/tea-houses/space/:id` (its look, what it is for and its area and whose it is, never the address), then lists every page of the section in three rows: Visit (`/tea-houses/visit`, `/spaces`, `/find-a-table`), Make your own (`/tea-houses/ideas`) and Work with Teajia (`/advise`, `/for-your-space`, `/store-launch-playbook`, any space Teajia set up at a house of its own, such as Intaaya's Tea Temple, which closes on Work with Teajia instead of a seat, and Build and Work once a house is shown). Start here's "Your tea space" way holds the same four pages: Open a tea space (`/advise`: five steps, spaces made, the other ways), Tea for your business (`/for-your-space`: menu, training, sessions at your place, ask for a tasting), Open a tea shop (`/store-launch-playbook`: what a shop gets, six steps, the setup form at `?v=steps`) and Visit a tea space (`/tea-houses/visit`: spaces, ways to sit, take a seat). |
| Shop | `/shop` | The shop’s teas, teaware and offers. Related pages reuse the same tea and preserve the buyer’s route back to their collection, invoice or sit. |

Every page sits on its section's front page; the phone menu, rail foot and footer only repeat these words.

Your Table at `/account` holds the signed-in member’s private records. Manage at `/admin` opens the rooms granted to the active account and role. These have their own entries. [Manage rooms](../src/components/manageNav.ts)

The Pillar explains what people can do together and what remains private. Direction holds the current delivery order. The earlier overhaul records the alternatives and the rollout switches in use when the decisions were made. [Pillar](PILLAR.md) · [Direction](CONSOLIDATED_DIRECTION.md) · [Original section overhaul](https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/docs/SECTIONS.md)
