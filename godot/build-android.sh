#!/bin/sh
# Offline playtest only. Godot uses its local Android debug keystore.
set -eu
cd "$(dirname "$0")"
output="${1:-../dist/android}"
mkdir -p "$output"
output=$(cd "$output" && pwd)
./check.sh

stage=$(mktemp -d "$output/.android.XXXXXXXX")
trap 'rm -rf "$stage"' EXIT
apk="$stage/Bou-Towers-arm64-debug.apk"
godot --headless --export-debug "Android Playtest" "$apk"
godot --headless -s tools/notices.gd -- "$stage/NOTICES.txt"
test -s "$apk"
test -s "$stage/NOTICES.txt"
if command -v apksigner >/dev/null 2>&1; then apksigner verify "$apk"; fi
mv "$apk" "$stage/NOTICES.txt" "$output/"
printf '%s\n' "$output/Bou-Towers-arm64-debug.apk"
