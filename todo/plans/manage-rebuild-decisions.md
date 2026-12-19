# Manage rebuild decisions

> Dated owner decisions about Manage and the sourcing workflow. The [current delivery plan](../../docs/CONSOLIDATED_DIRECTION.md) determines which work proceeds.

Adrian approved these 17 decisions on 2026-11-16. The question IDs refer to `https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/tasting-tighten.md` and `todo/plans/manage-rebuild.md` at Git revision `164df368e`. The standing instructions in the rebuild plan still govern the work, including before-and-after screenshots for Adrian’s approval of visible changes.

## Tasting

| ID | Decision |
| --- | --- |
| T1 | Keep Hui Gan, Tang Gan, Qi, Yun, “Opens up,” and “Chest reach” out of the selectable Texture and finish options. Adrian withdrew the proposal after seeing the phone preview because the terms are hard for people to understand. Preserve previously recorded observations. |
| T2 | Keep both the header **Save** and **Save notes** in Your impression. |
| T3 | Keep earlier notes read-only inside the current tasting. To edit an earlier note, reopen that tasting from the journal. |
| T4 | Change the group tasting banner to “This tasting will be saved separately for this session.” |
| T5 | Reserve gold borders for focus, hover, and active states. Use the regular border at rest. |
| T6 | Keep admin edits to a tea’s tasting profile out of the personal journal. The journal records personal tastings. |
| T7 | Leave tea-type flavour suggestions out of the tasting wheel. |
| T8 | Keep one history entry per separate tasting opened and saved. Repeated saves in the same opening update that entry. Separate tastings on the same day each keep their own entry. |

## Manage

| ID | Decision |
| --- | --- |
| M5 | Give each Manage record a direct link that opens it, subject to the usual access permissions. |
| M6 | Use **Supplier** throughout. Use **Request** until it becomes an **Order**, and **Sent** once the order goes to the supplier. Call Curate’s buying tab **Orders**. Keep **Considering** alongside **Chosen** and **Rejected**. Use **Private**, **Ready**, **In the shop**, **Held**, and **Sold out** for shop states. |
| M7 | Put **Drafts** inside **Stock**, with **Ready** and **To review** views. |
| M8 | In Stock, show Adrian’s name for the tea first, with the supplier’s name for the tea underneath. Use the supplier’s name for the tea as the main name until Adrian gives it one. |
| M9 | Require a name, type, selling price, and counted stock before a tea can first go into the shop. Show which requirements are missing. |
| M10 | When stock reaches zero, keep the product page reachable with a **Sold out** label and buying disabled. Exclude it from the default shop browse view. |
| M11 | Attach group tastings to their session. Let the host opt into per-tea ratings and live results for structured tastings. For ordinary sessions, guests can add notes afterward. Update `docs/PILLAR.md` to spell out the distinction when implementing this decision. |
| M12 | When a supplier order is placed, create or link a private Stock draft for each tea and record the ordered quantity. Add to available stock only after the received quantity is confirmed. |
| M13 | The agent may file a freight bill and propose a change to the shop-wide **85 yuan/kg** rate. Before applying it, show Adrian the old rate, the proposed rate, and how many prices would change, then get his approval. |
