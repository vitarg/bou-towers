#!/bin/sh
set -eu
cd "$(dirname "$0")"
output="${1:-../dist/desktop}"
mkdir -p "$output"
output=$(cd "$output" && pwd)
./check.sh

# Keep temporary exports outside the final archives, even on repeated builds.
stage=$(mktemp -d "$output/.desktop.XXXXXXXX")
trap 'rm -rf "$stage"' EXIT
linux=Bou-Towers-Linux-x86_64
windows=Bou-Towers-Windows-x86_64
mkdir "$stage/$linux" "$stage/$windows"

godot --headless --export-release "Linux x86_64" "$stage/$linux/Bou Towers.x86_64"
godot --headless --export-release "Windows x86_64" "$stage/$windows/Bou Towers.exe"
godot --headless -s tools/notices.gd -- "$stage/$linux/NOTICES.txt"
cp "$stage/$linux/NOTICES.txt" "$stage/$windows/NOTICES.txt"

cd "$stage"
test -x "$linux/Bou Towers.x86_64"
for file in "$linux/Bou Towers.pck" "$linux/NOTICES.txt" "$windows/Bou Towers.exe" \
  "$windows/Bou Towers.pck"; do
  test -s "$file" || { echo "Missing desktop export file: $file" >&2; exit 1; }
done
tar -czf "$linux.tar.gz" "$linux"
zip -qr "$windows.zip" "$windows"
mv "$linux.tar.gz" "$windows.zip" "$output/"
printf '%s\n' "$output/$linux.tar.gz" "$output/$windows.zip"
