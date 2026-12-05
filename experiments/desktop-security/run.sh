#!/usr/bin/env bash
set -euo pipefail

experiment="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
repo="$(git -C "$experiment" rev-parse --show-toplevel)"
revision="$(git -C "$repo" rev-parse --verify --end-of-options "${1:-HEAD}^{commit}")"
if [ ! -d "$repo/web/node_modules" ]; then
  printf 'Instala las dependencias con npm --prefix web ci.\n' >&2
  exit 1
fi

snapshot="$(mktemp -d)"
trap 'rm -rf -- "$snapshot"' EXIT
git -C "$repo" archive "$revision" | tar -x -C "$snapshot"
ln -s -- "$repo/web/node_modules" "$snapshot/web/node_modules"

if ! (cd -- "$snapshot" && npm run build > build.log 2>&1); then
  tail -30 "$snapshot/build.log" >&2
  exit 1
fi

cd -- "$snapshot"
SOLOQ_SECURITY_REVISION="$revision" node --experimental-transform-types "$experiment/check.mjs" "$snapshot/web"
