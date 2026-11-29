#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")/.."

: "${TEAJIA_PREVIEW_HOST:?Set TEAJIA_PREVIEW_HOST to your Mac Tailscale DNS name}"
if [[ ! "$TEAJIA_PREVIEW_HOST" =~ ^[a-z0-9-]+\.[a-z0-9-]+\.ts\.net$ ]]; then
  echo "Use a Tailscale DNS name without a scheme, port or trailing dot." >&2
  exit 2
fi

export TEAJIA_PREVIEW_SITE_PORT="${TEAJIA_PREVIEW_SITE_PORT:-7835}"
export TEAJIA_OFFLINE_FIXTURES_PORT="${TEAJIA_OFFLINE_FIXTURES_PORT:-8809}"
export SANDBOX_INSPECTOR_PORT="${SANDBOX_INSPECTOR_PORT:-9235}"
for port in "$TEAJIA_PREVIEW_SITE_PORT" "$TEAJIA_OFFLINE_FIXTURES_PORT" "$SANDBOX_INSPECTOR_PORT"; do
  if [[ ! "$port" =~ ^[0-9]{4,5}$ ]] || (( 10#$port < 1024 || 10#$port > 65535 )); then
    echo "Preview ports must be between 1024 and 65535." >&2
    exit 2
  fi
done

export TEAJIA_OFFLINE_FIXTURES_STATE=".wrangler/iphone-preview"
export TEAJIA_API_PROXY="http://127.0.0.1:$TEAJIA_OFFLINE_FIXTURES_PORT"
export VITE_API_URL=""
export TEAJIA_PREVIEW_HOST

# An occupied sandbox port must never silently connect us to another database.
node --input-type=module - "$TEAJIA_PREVIEW_SITE_PORT" "$TEAJIA_OFFLINE_FIXTURES_PORT" "$SANDBOX_INSPECTOR_PORT" <<'JS'
import { createServer } from 'node:net';

const ports = process.argv.slice(2).map(Number);
if (new Set(ports).size !== ports.length) throw new Error('Preview ports must be distinct.');
for (const port of ports) {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  await new Promise(resolve => server.close(resolve));
}
JS

exec ./node_modules/.bin/concurrently --kill-others --success all -n api,site \
  'npm --prefix worker run sandbox:offline:fixtures' \
  './node_modules/.bin/vite --host 127.0.0.1 --port "$TEAJIA_PREVIEW_SITE_PORT" --strictPort'
