#!/usr/bin/env bash
# register: join the repository once, reading a one-hour token from stdin, so
# the token is never written to a file, a command line or the container's record.
# anything else: wait for work.
set -euo pipefail
cd /home/runner

if [ "${1:-}" = register ]; then
  if [ -f .runner ]; then echo "$RUNNER_NAME already joined"; exit 0; fi
  read -r token
  ./config.sh --unattended --replace --url "$REPO_URL" --token "$token" \
    --name "$RUNNER_NAME" --labels "$RUNNER_LABEL" --no-default-labels --work _work
  exit 0
fi

if [ ! -f .runner ]; then
  echo "$RUNNER_NAME has not joined the repository yet; see docs/claude/test-machine.md"
  sleep 300
  exit 1
fi
exec ./run.sh
