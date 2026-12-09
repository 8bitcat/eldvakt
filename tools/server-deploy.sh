#!/usr/bin/env bash
# Driftsätter vänservern (server/) på Cloudflare: Worker + Durable Object + egen domän lastfire.8bitcat.io.
#   bash tools/server-deploy.sh            # ny kod
#   bash tools/server-deploy.sh --secrets  # första gången: APNS_KEY från Apples .p8 (teamnyckeln)
# Se D:\GamesProjects\SERVER-OCH-NOTISER.md. Nycklarna läses bara här och skrivs aldrig ut.
set -euo pipefail
cd "$(dirname "$0")/../server"
export CLOUDFLARE_API_TOKEN="$(tr -d '\r\n ' < /c/Users/palss/.secrets/cloudflare-workers.txt)"
[ -d node_modules ] || npm install --no-audit --no-fund > /dev/null 2>&1
export CLOUDFLARE_ACCOUNT_ID="$(npx wrangler whoami 2>/dev/null | grep -oE '[0-9a-f]{32}' | head -1)"
npx wrangler deploy 2>&1 | grep -vE "^\s*$" | tail -5
if [ "${1:-}" = "--secrets" ]; then
  tr -d '\r' < /c/Users/palss/Downloads/AuthKey_LSUKCX663J.p8 | npx wrangler secret put APNS_KEY > /dev/null && echo "APNS_KEY satt"
fi
echo "---"; curl -s https://lastfire.8bitcat.io/ || true; echo
