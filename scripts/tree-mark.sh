#!/usr/bin/env bash
# Did .github/workflows/playwright.yml, in this repository, leave the mark
# <name>-<tree>? Prints that run's id and exits 0; exits 1 when it did not or
# the lookup failed. Read by playwright.yml's gate and deploy-worker.yml.
#   scripts/tree-mark.sh <name> <tree>
set -uo pipefail
for id in $(gh api "repos/$GITHUB_REPOSITORY/actions/artifacts?name=$1-$2&per_page=20" \
  --jq '.artifacts[] | select(.expired == false) | .workflow_run.id'); do
  case "$id" in ''|*[!0-9]*) continue;; esac
  path="$(gh api "repos/$GITHUB_REPOSITORY/actions/runs/$id" --jq '.path + " " + .repository.full_name' || true)"
  if [ "$path" = ".github/workflows/playwright.yml $GITHUB_REPOSITORY" ]; then
    echo "$id"
    exit 0
  fi
done
exit 1
