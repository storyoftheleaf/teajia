#!/usr/bin/env bash
# Join every machine in compose.yml to the repository, then start them.
# Reads a runner registration token from stdin. Refuses while the repository is
# public: anyone's pull request could then run its own code on this PC.
set -euo pipefail
cd "$(dirname "$0")"

status="$(curl -s -o /dev/null -w '%{http_code}' https://api.github.com/repos/storyoftheleaf/teajia)"
if [ "$status" != 404 ]; then
  echo "Not joined: a stranger asking GitHub for the repository got $status, and only 404 means it is private." >&2
  exit 1
fi

read -r token
docker compose build
for machine in $(docker compose config --services); do
  printf '%s\n' "$token" | docker compose run --rm -T "$machine" register
done
docker compose up -d
docker compose ps
