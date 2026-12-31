# Running the tests on the owner's own PC

GitHub runs the tests free only while the code is public. A private repository
on GitHub Pro gets about 3,000 minutes a month; on 2026-12-30 the tests alone
billed about 2,600 in one day. So once the code is private, the tests run on
the owner's Windows PC, in Docker. The jobs that hold a shop secret (deploys,
the nightly database copy, the hourly checks) stay on GitHub, as does the
deploy's few-second look for an earlier test pass.

## The switch

The repository variable `TESTS_ON_PC`. `yes` sends the test jobs to the PC;
anything else, or no variable, sends them to GitHub. A job goes to the PC only
when the repository is private as well, whatever the variable says.

**The PC is off or broken:** jobs wait, then fail after a day. Set `TESTS_ON_PC`
to `no` and push again: they run on GitHub and use the monthly minutes, so set
it back once the PC is up.

## Never while the repository is public

A stranger's pull request can rewrite a workflow to name any machine that has
joined, so no machine may join a public repository. `join.sh` refuses unless
GitHub answers 404 to a stranger. Before making the repository public again,
remove the machines first (Settings, Actions, Runners) and
`docker compose down -v`.

## What runs where

| Label | Machines | Jobs |
|---|---|---|
| `teajia-pc` | 2, about 2.5 cores and 4 GB each | builds, unit tests, browser tests |
| `teajia-pc-small` | 2, half a core each | gates, joins, the wait for the live site |

No job that reads `secrets.` may name either label
(`scripts/platform-hardening.test.mjs`). The machines get no Docker, no folder
of the PC and no shop secret.

## Setting it up

The files are in `ops/test-machine/`. On the PC, inside Ubuntu (WSL2):

1. Copy the folder over and run `docker compose build` in it. This much is safe
   at any time.
2. Once the repository is private, make a token (it lasts an hour) and join,
   without showing it:
   `gh api -X POST repos/storyoftheleaf/teajia/actions/runners/registration-token --jq .token | ./join.sh`
3. Set the variable `TESTS_ON_PC` to `yes` and watch one pull request go green.

The runner program updates itself. When Playwright moves to a new version,
change it in the `Dockerfile` too (the hardening test says so), copy the folder
over again and run `docker compose build --pull && docker compose up -d`.

GitHub forgets a machine that has been off for 14 days. To join again:
`docker compose down -v`, then step 2.

`docker compose logs -f long-1` shows what a machine is doing.
