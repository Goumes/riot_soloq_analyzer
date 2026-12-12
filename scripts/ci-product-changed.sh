#!/usr/bin/env bash
set -euo pipefail

product=false
coach=false
browser=false
budgets=false
worker=false
windows=false

emit_plan() {
  printf 'product=%s\ncoach=%s\nbrowser=%s\nbudgets=%s\nworker=%s\nwindows=%s\n' \
    "$product" "$coach" "$browser" "$budgets" "$worker" "$windows"
}

use_full_plan() {
  product=true
  coach=true
  browser=true
  budgets=true
  worker=true
}

base=${1:-}
if [[ ! "$base" =~ ^[[:xdigit:]]{40}$ ]] ||
   ! git merge-base --is-ancestor "$base" HEAD 2>/dev/null; then
  use_full_plan
  windows=true
  emit_plan
  exit 0
fi

paths=$(mktemp)
trap 'rm -f -- "$paths"' EXIT

# Use NUL delimiters and treat both sides of a rename as separate paths.
if ! git diff --name-only --no-renames -z "$base" HEAD > "$paths"; then
  use_full_plan
  windows=true
  emit_plan
  exit 0
fi

while IFS= read -r -d '' path; do
  case "$path" in
    docs/*.md|openspec/*.md|README.md|AGENTS.md) ;;
    desktop/*|.github/workflows/windows-desktop.yml|.github/workflows/windows-installer.yml|scripts/processes.mjs|scripts/node-runtime.mjs|scripts/verify-desktop-installer.mjs)
      use_full_plan
      windows=true
      ;;
    coach_bridge/protocol.py)
      coach=true
      windows=true
      ;;
    coach_bridge/*|tests/*|pyproject.toml)
      coach=true
      ;;
    web/lib/domain/chat.ts|web/lib/domain/coach-*)
      use_full_plan
      ;;
    web/tests/*.test.ts)
      product=true
      ;;
    web/app/*.css|web/components/*|web/lib/client/*|web/public/*|web/e2e/*|web/playwright.config.ts)
      product=true
      browser=true
      ;;
    web/lib/domain/*|web/tests/fixtures/*|web/tests/helpers/*|web/scripts/benchmark-analytics.mjs)
      product=true
      browser=true
      budgets=true
      ;;
    *)
      # Service, migrations, shared contracts, build inputs, and unknown paths.
      use_full_plan
      ;;
  esac
done < "$paths"

emit_plan
