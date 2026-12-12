#!/bin/sh
set -eu
cd "$(dirname "$0")"
log=$(mktemp)
trap 'rm -f "$log"' EXIT
run_check() {
  result=0
  godot --headless "$@" >"$log" 2>&1 || result=$?
  cat "$log"
  if [ "$result" -ne 0 ] || grep -Eq 'ERROR:|SCRIPT ERROR:' "$log"; then
    exit 1
  fi
}
run_check --import
for suite in tests/*_test.gd; do
  run_check -s "$suite"
done
