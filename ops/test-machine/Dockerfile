# The machine Teajia's tests run on when they run on the owner's own PC.
# GitHub's own runner image, plus what the test jobs expect to find.
# docs/claude/test-machine.md is the guide.
FROM node:22-bookworm-slim AS node

FROM ghcr.io/actions/actions-runner:latest
USER root
RUN apt-get update && apt-get install -y --no-install-recommends \
      build-essential curl gh git jq lsof python3 sqlite3 unzip xz-utils zip \
  && rm -rf /var/lib/apt/lists/*
# Node only to ask Playwright which packages Chromium needs; each job still
# brings its own Node through actions/setup-node.
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
  && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx
# The version package-lock.json holds (scripts/platform-hardening.test.mjs).
RUN npx -y playwright@1.61.1 install-deps chromium \
  && rm -rf /var/lib/apt/lists/* /root/.npm
COPY --chmod=755 start.sh /usr/local/bin/start-runner
USER runner
WORKDIR /home/runner
ENTRYPOINT ["/usr/local/bin/start-runner"]
