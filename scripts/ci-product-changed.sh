#!/usr/bin/env bash
set -euo pipefail

product=false
coach=false
browser=false
budgets=false
worker=false
windows=false
installer=false

emit_plan() {
  printf 'product=%s\ncoach=%s\nbrowser=%s\nbudgets=%s\nworker=%s\nwindows=%s\ninstaller=%s\n' \
    "$product" "$coach" "$browser" "$budgets" "$worker" "$windows" "$installer"
}

use_full_plan() {
  product=true
  coach=true
  browser=true
  budgets=true
  worker=true
}

base=${1:-}
candidate=${2:-HEAD}
local_tree=false
if [[ $candidate == worktree ]]; then
  local_tree=true
  candidate=HEAD
fi
if [[ ! "$base" =~ ^[[:xdigit:]]{40}$ ]] ||
   [[ $candidate != HEAD && ! $candidate =~ ^[[:xdigit:]]{40}$ ]] ||
   ! git merge-base --is-ancestor "$base" "$candidate" 2>/dev/null; then
  use_full_plan
  windows=true
  installer=true
  emit_plan
  exit 0
fi

paths=$(mktemp)
trap 'rm -f -- "$paths"' EXIT

# Use NUL delimiters and treat both sides of a rename as separate paths.
if ! git diff --name-only --no-renames -z "$base" "$candidate" > "$paths"; then
  use_full_plan
  windows=true
  installer=true
  emit_plan
  exit 0
fi

if $local_tree; then
  git diff --cached --name-only --no-renames -z HEAD >> "$paths"
  git diff --name-only --no-renames -z >> "$paths"
  git ls-files --others --exclude-standard -z >> "$paths"
fi

valid_metadata() {
  node -e '
    const data=require("fs").readFileSync(0,"utf8");
    const result=data.match(/^schema: spec-driven\r?\ncreated: (\d{4}-\d{2}-\d{2})(?:\r?\nskip_specs: (?:true|false))?\s*$/);
    if(!result || new Date(result[1]).toISOString().slice(0,10)!==result[1])process.exit(1);
  '
}

while IFS= read -r -d '' path; do
  case "$path" in
    openspec/changes/*/.openspec.yaml)
      if [[ ! $path =~ ^openspec/changes/(archive/)?[a-z0-9-]+/\.openspec\.yaml$ ]]; then
        use_full_plan
      elif $local_tree; then
        if [[ -L $path ]] ||
           { [[ -f $path ]] && ! valid_metadata < "$path"; } ||
           { [[ ! -f $path ]] && ! git show "$base:$path" | valid_metadata; } ||
           { git cat-file -e ":$path" 2>/dev/null && ! git show ":$path" | valid_metadata; }; then use_full_plan; fi
      elif ! git show "$candidate:$path" | valid_metadata; then
        # A deletion may move the plan to the archive.
        if git cat-file -e "$candidate:$path" 2>/dev/null || ! git show "$base:$path" | valid_metadata; then use_full_plan; fi
      fi
      ;;
    docs/*.md|openspec/*.md|README.md|AGENTS.md) ;;
    desktop/run.mjs|desktop/worker.mjs|desktop/server.mjs|desktop/test-windows.ps1)
      use_full_plan
      windows=true
      ;;
    desktop/*.mjs|desktop/src/*|desktop/build.rs|desktop/Cargo.toml|desktop/Cargo.lock|desktop/rust-toolchain.toml|desktop/package-windows.ps1|desktop/test-installer.ps1|desktop/riot-key.ps1|desktop/tauri.conf.json|desktop-preview/icons/icon.ico|.github/workflows/windows-installer.yml|.github/workflows/web.yml|scripts/processes.mjs|scripts/node-runtime.mjs|scripts/ci-product-changed.sh|scripts/ci-check-results.sh|scripts/verify-desktop-installer.mjs|package.json|package-lock.json)
      use_full_plan
      windows=true
      installer=true
      ;;
    desktop/*|.github/workflows/windows-desktop.yml|experiments/desktop-riot/*|experiments/desktop-replay/*|experiments/desktop-coach/*|experiments/desktop-security/*|experiments/desktop-dashboard/test-webview2.ps1)
      use_full_plan
      windows=true
      ;;
    coach_bridge/protocol.py|coach_bridge/__main__.py|pyproject.toml)
      coach=true
      windows=true
      installer=true
      ;;
    coach_bridge/*|tests/*)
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
