#!/usr/bin/env bash
set -euo pipefail

classification=${1:-}
if [[ "$classification" != success ]]; then
  echo "::error::La clasificación terminó con $classification."
  exit 1
fi
shift

if (( $# == 0 || $# % 3 != 0 )); then
  echo "::error::Se requieren ternas de superficie, obligación y resultado."
  exit 1
fi

while (( $# )); do
  surface=$1 required=$2 result=$3
  case "$required:$result" in
    true:success|false:success|false:skipped)
      printf '%s: %s (requerido: %s)\n' "$surface" "$result" "$required"
      ;;
    *)
      echo "::error::$surface: ${result:-resultado ausente} (requerido: $required)."
      exit 1
      ;;
  esac
  shift 3
done
