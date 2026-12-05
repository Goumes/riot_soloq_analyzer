#!/usr/bin/env bash
set -euo pipefail

experiment="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
repo="$(git -C "$experiment" rev-parse --show-toplevel)"
commit="$(git -C "$repo" rev-parse --verify --end-of-options "${1:-HEAD}^{commit}")"
python_bin="${SOLOQ_DESKTOP_WEB_PYTHON:-python3.12}"
if [ ! -d "$repo/web/node_modules" ]; then
  printf 'Instala las dependencias con npm --prefix web ci.\n' >&2
  exit 1
fi

snapshot="$(mktemp -d)"
bridge_pid=""
worker_pid=""
cleanup() {
  local result=$?
  if [ -n "$worker_pid" ]; then kill "$worker_pid" 2>/dev/null || true; fi
  if [ -n "$bridge_pid" ]; then kill "$bridge_pid" 2>/dev/null || true; fi
  if [ -n "$worker_pid" ]; then wait "$worker_pid" 2>/dev/null || true; fi
  if [ -n "$bridge_pid" ]; then wait "$bridge_pid" 2>/dev/null || true; fi
  if [ "$result" -ne 0 ]; then
    for log in build.log migration.log worker.log bridge.log; do
      if [ -s "$snapshot/$log" ]; then tail -30 "$snapshot/$log" >&2; fi
    done
  fi
  rm -rf -- "$snapshot"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
git -C "$repo" archive "$commit" | tar -x -C "$snapshot"
ln -s -- "$repo/web/node_modules" "$snapshot/web/node_modules"
cp -- "$experiment/verify.mjs" "$snapshot/web/verify-desktop-web.mjs"
mkdir -p -- "$snapshot/registry"

export SOLOQ_DESKTOP_WEB_COMMIT="$commit"
export SOLOQ_DESKTOP_WEB_PYTHON_VERSION="$("$python_bin" --version)"
export SOLOQ_COACH_BRIDGE_TOKEN="synthetic-local-$(node -p 'require("node:crypto").randomUUID()')"
export PYTHONDONTWRITEBYTECODE=1
export CLOUDFLARE_CF_FETCH_ENABLED=false
export WRANGLER_SEND_METRICS=false
export WRANGLER_WRITE_LOGS=false
export WRANGLER_REGISTRY_PATH="$snapshot/registry"
export MINIFLARE_REGISTRY_PATH="$snapshot/registry"
cd -- "$snapshot"
npm run build > build.log 2>&1
node web/scripts/migrate.mjs --persist-to "$snapshot/state" > migration.log 2>&1
(
  umask 077
  printf 'SOLOQ_LOCAL_DEV="1"\nRIOT_API_KEY=""\nSOLOQ_COACH_BRIDGE_TOKEN="%s"\nSOLOQ_COACH_BRIDGE_URL="http://127.0.0.1:8876"\nSOLOQ_COACH_APP_URL="http://127.0.0.1:5186"\n' "$SOLOQ_COACH_BRIDGE_TOKEN" > bindings.env
)

PYTHONPATH="$snapshot:$snapshot/tests" "$python_bin" "$experiment/fake-provider.py" > bridge.log 2>&1 &
bridge_pid=$!
(
  cd web
  exec node node_modules/wrangler/bin/wrangler.js dev --local --config dist/server/wrangler.json \
    --persist-to "$snapshot/state" --env-file "$snapshot/bindings.env" \
    --ip 127.0.0.1 --port 5186 --inspector-port 0
) > worker.log 2>&1 &
worker_pid=$!

# Require this launch to bind successfully before performing any request.
ready=false
for ((attempt = 0; attempt < 120; attempt++)); do
  kill -0 "$worker_pid" "$bridge_pid" 2>/dev/null || exit 1
  if grep -Fq 'Ready on http://127.0.0.1:5186' worker.log; then
    ready=true
    break
  fi
  sleep 0.5
done
if [ "$ready" != true ]; then
  printf 'El Worker local no arrancó a tiempo.\n' >&2
  exit 1
fi
node --experimental-transform-types web/verify-desktop-web.mjs
