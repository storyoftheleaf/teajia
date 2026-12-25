---
title: "How a contributor page is edited"
kg:
  id: teajia:contributor-editor
  type: document
  status: active
  audience: private
---

# The contributor editor

People › Hosts, `/admin/people?tab=hosts` (New host, Edit) and `/account/profile` (a tea master's own page). Written 2026-09-28, before the
rebuild, at Adrian's request: "It needs to have image uploads. It needs to look much
better. We need a whole new style." This is the one written place for the screen's
style rules. When a line on the screen is corrected, the rule here changes in the
same commit.

## The idea: the card and the rest, filled in by the person

Chosen 2026-09-28 from four directions (mockups: https://claude.ai/artifact/JsN5LuYQ7nzhuD7davHNNe).
Adrian: "to add or edit contributors is quite a huge process ... a bit overwhelming".
Then, looking at the first build, 2026-09-29: "Consider this as something that the
contributor themself is doing, not me ... reduce this down majorly ... This is for
people, not computers."

- **One editor, two doors.** The card and rows live in
  `src/admin/components/contributorEditor/PersonPage.tsx` and are used by the shop's
  editor (People › Hosts) and by the tea master's own screen
  (`/account/profile`, `ProfileEditor.tsx`). Same questions, same words, both places.
- **Written to the person, in the second person.** Your name, Business name, What you
  do, Where you are, Name in Chinese (optional: many contributors do not read Chinese,
  so it sits last and says so). Instagram, WeChat and Website are plain fields on the
  card; a QR code or any other link opens from one quiet line under them. A website
  typed without https:// gets it on save (`tidyLinks`) instead of an error. Your story asks three questions: How did tea begin for you? What
  are you working on now? A last line for your page. Photos of your work. How people
  reach you. Never a field name (no "own script", "current practice", "beginnings",
  "inspirations", "display name").
- **Only what the page shows is asked.** Pronouns, active since,
  languages, portrait caption, the current stamp and its date, pouring today, where
  to find, the voice clip, who taught them and the separate small round photo are
  not on screen at all. Their stored values are sent back untouched on every save,
  so nothing written earlier is lost. If the page ever starts showing one of them,
  it comes back as a plain question in the same commit.
- **The small round photo follows the portrait**, unless someone once gave it its own.
- **Rows the shop alone sees** come after the three everyone sees: Shops (where they
  belong) and Page settings (address, their sign-in, private contact, unpublish,
  delete). A contributor never sees them.
- **A contributor places photos; the shop may also link one.** "Use a web address" is
  hidden on the contributor's screen. Their photos go through their own upload route
  (`PhotoUploadContext`), since the staff upload needs shop rights.
- **Sheets stay mounted while closed**, so an upload in flight keeps landing. In the
  shop's panel they sit between header and footer so Save stays in reach; on the
  contributor's page they cover the screen and end with Done. Escape closes the sheet
  first. Focus goes to the sheet's X and back to the row.
- Saving without how tea began opens Your story rather than naming a field.
- A contributor's own save may now change what they do and where their face is in the
  portrait (`role`, `portrait_focus` in `PROFILE_SELF_FIELDS`); on a live page those
  still go to the shop to approve first, like every other change.

## What a public profile is for

Adrian, 2026-09-19: "A profile style. People like myself as an image. You can learn about me. You can see my tea selection in the shop. It should be interconnected."

- A quoted customer is never a creator, so no stub page is built for every name a customer note mentions.
- A profile publishes by itself when its author's first article publishes, and unpublishing an article never unpublishes the profile.
- Every section earns its place or disappears, and a sparse profile (a portrait and one paragraph) must still look finished.
- Directory cards show people in action, with a gallery photograph, not headshots. The fallback is the initials disc.

## What this screen will NOT use

1. No white, anywhere. Not on text, borders, rings, focal dots or scrims.
2. No gold. The accent is aged bronze (`tea-gold`), and it appears at full strength
   once per view: the Save button. Everything else bronze is a hairline at low alpha.
3. No boxed inputs. Fields are a hairline underline, the way the Read pages set type.
4. No visible borders on pills or tags. There are no pills or tags.
5. No pill buttons, no rounded-full anything except the avatar mask, which is round
   because the avatar is round.
6. No cream card with a drop shadow. Sections are separated by space and a hairline.
7. No drop caps. No em dashes in any copy.
8. No icons standing in for words. Every action is a word. The one glyph kept is the
   close X, which the app-wide close rule requires.
9. No uppercase sentences. Micro caps only for labels of three words or fewer.
10. No typed image URLs as the way in. A URL can still be pasted, but only behind
    "Use a web address instead", never as the default.

## The vocabulary it does use

- Display serif (Cormorant) for the name, section titles and actions.
- Lora for everything the person says.
- Plus Jakarta micro caps (`text-ui-10`, tracked) for field labels, three words at most.
- Actions are Cormorant words in the reading bronze with a hairline under them,
  the same as the `/people` sheets (`GOLD_TEXT_*` in `components/people/immersive`).
- One row, one voice under a placed photo: the one thing to do to it is a bronze word, the rest are quiet words, and taking it away sits apart at the far edge. Everything under a photo keeps to the photo's own edges. The same two voices (`src/components/shared/photoWords.ts`) are used in the zoom a family photograph opens into, on the tea page and in the tasting.
- Upload progress is a 2px bronze line along the bottom of the frame and a number.
- Editing a photo: "Edit photo" opens the one shared photo editor (`components/shared/SquareCropModal`, the editor Curate uses). It saves a new, already framed picture, and its focus goes back to the middle.
- Focal point: a small ring in the text colour on a dark halo, dragged or tapped. Kept for the portrait and gallery photos, which the page cuts several ways; it is not an editor, only the point that stays in every cut.
- A placed photo is one piece: the whole photo at the column's width, one line of instruction, the page's cuts in a row whose edges meet the photo's, then one row of actions. "Edit photo" is the one bronze word; Replace and Remove are quiet. A web address is offered only while the place is empty. A chosen gallery photo is set the same way, with Earlier and Later where the portrait has Replace, and Done on its heading line.
- Phone: one column, 44px targets, Cancel on the left and Save on the right in a
  footer that clears the bottom nav (`pb-nav-gap`).
