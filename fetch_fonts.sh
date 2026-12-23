#!/usr/bin/env bash
# Downloads the 604 page fonts from a pinned commit and verifies every file.
set -euo pipefail
cd "$(dirname "$0")/.."
COMMIT=d826d1b6640483ae02707a050774e6b0665ffce2
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git init -q "$tmp"
git -C "$tmp" remote add origin https://github.com/zonetecde/mushaf-layout.git
git -C "$tmp" sparse-checkout set fonts/QPC2
git -C "$tmp" fetch -q --depth 1 --filter=blob:none origin "$COMMIT"
git -C "$tmp" checkout -q FETCH_HEAD
mkdir -p www/fonts/qcf
cp "$tmp"/fonts/QPC2/* www/fonts/qcf/
sha256sum --quiet -c tools/fonts.sha256
echo "fonts OK: $(ls www/fonts/qcf | wc -l) files"
