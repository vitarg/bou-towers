#!/bin/sh
set -eu
cd "$(dirname "$0")"
output="${1:-../dist/godot}"
mkdir -p "$output"
output=$(cd "$output" && pwd)
godot --headless --import
godot --headless --export-release Web "$output/index.html"
for ext in html wasm pck js; do test -s "$output/index.$ext"; done
