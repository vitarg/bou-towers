#!/bin/sh
set -eu
cd "$(dirname "$0")"
output="${1:-../dist/desktop}"
mkdir -p "$output"
output=$(cd "$output" && pwd)
./check.sh

stage=$(mktemp -d "$output/.macos.XXXXXXXX")
trap 'rm -rf "$stage"' EXIT
name=Bou-Towers-macOS-Universal
folder="$stage/$name"
mkdir "$folder"
app="$folder/Bou Towers.app"
godot --headless --export-release "macOS Universal" "$app"
# Keep the license notices outside the signed application bundle.
godot --headless -s tools/notices.gd -- "$folder/NOTICES.txt"

test -x "$app/Contents/MacOS/Bou Towers"
for file in Info.plist Resources/icon.icns 'Resources/Bou Towers.pck' _CodeSignature/CodeResources; do
  test -s "$app/Contents/$file"
done
test -s "$folder/NOTICES.txt"
cd "$stage"
zip -qr "$name.zip" "$name"
mv "$name.zip" "$output/"
printf '%s\n' "$output/$name.zip"
