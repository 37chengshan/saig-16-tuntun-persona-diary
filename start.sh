#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"
PORT="${PORT:-4180}"
[ -d node_modules ] || npm install --prefer-offline --no-audit --no-fund
[ -d dist ] || npm run build
echo "Target URL: http://127.0.0.1:${PORT}/studio?agent=11&order=16"
exec env PORT="$PORT" HUB_TOOLS="${HUB_TOOLS:-0}" node server/main.mjs
