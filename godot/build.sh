#!/bin/sh
set -eu
cd "$(dirname "$0")"
output="${1:-../dist/godot}"
mkdir -p "$output"
output=$(cd "$output" && pwd)
./check.sh
godot --headless --export-release Web "$output/index.html"
godot --headless -s tools/notices.gd -- "$output/NOTICES.txt"
test -s "$output/NOTICES.txt"
for ext in html wasm pck js; do test -s "$output/index.$ext"; done
