# Private Magazine preview

Use a temporary directory outside the Teajia checkout for each edition. Keep the DEV at its AR Create relative path, `Workflow/3-Develop/DEV - ….md`. Put the draft's placed images in `photos/` if it uses photographs. Put the hand-written page facts in `frame.json`. The frame holds a two-string `title` array, a `dek` string, the `author` name, a `subject` with `name` and `role` (and optional `nameCn`), and a `credit` array of credit lines.

Supply the saved AR Create `magazine.send.approval` response for that same path and piece as `approval.json`. The sender checks the exact manuscript bytes and human approval before preparing the preview and again before replacing it. The response is an unsigned local handoff. Save a fresh response to carry a new consent decision into a running preview. AR Create's approval covers the manuscript. The frame and photo bytes are separate inputs.

With `edition` set to the directory and `draft` set to the DEV within it, run the commands below from Teajia.

```sh
node scripts/mag-send.mjs send "$draft" "$piece" --preview "$edition" --approval "$edition/approval.json" --check
node scripts/mag-send.mjs send "$draft" "$piece" --preview "$edition" --approval "$edition/approval.json"
node scripts/mag-preview.mjs "$edition"
```

Open the printed loopback address. The launcher uses the saved snapshot for that session and checks the local receipt before serving the edition or a photograph. A newer unapproved revision can coexist with the last approved preview while consent is clear. A held, unreadable, or missing receipt blocks new reads of the preview and leaves its files intact. Returning to the preview tab or refreshing it checks the current saved receipt before showing the edition again. Restart the launcher to open a newer snapshot. Stop it with Ctrl+C and remove the temporary edition when done.

The first command checks without writing. The second atomically replaces one private snapshot after all validation succeeds. If another sender is still writing, retry once it exits. A retry after an interruption clears that sender's abandoned working file. Repeating identical inputs leaves the snapshot in place. Both commands with `--preview` run offline and leave the site's story files and image folders alone. For a legacy check on an existing site piece, add `--check --offline` to skip the live edit lookup.

Run the synthetic regression with `node --test scripts/mag-private-preview.test.mjs scripts/mag-send.test.mjs`.
