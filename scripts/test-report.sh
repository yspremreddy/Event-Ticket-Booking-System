#!/usr/bin/env bash
# Regenerates docs/test-report/ from the backend (pytest) and frontend (Vitest) suites.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/docs/test-report"
mkdir -p "$OUT"

echo "▶ backend"
(cd "$ROOT/backend" && uv run pytest -p no:cacheprovider -q \
  --html="$OUT/backend-tests.html" --self-contained-html \
  --junitxml="$OUT/backend-junit.xml" \
  --cov-report=term-missing:skip-covered | tee "$OUT/backend-coverage.txt")

echo "▶ frontend"
(cd "$ROOT/frontend" && npx vitest run --coverage \
  --reporter=default --reporter=junit --outputFile.junit="$OUT/frontend-junit.xml" \
  --coverage.reporter=text | tee "$OUT/frontend-coverage.txt")

# Strip ANSI colour codes and absolute paths so the saved reports are portable.
for f in "$OUT"/*.txt "$OUT"/*.xml "$OUT"/*.html; do
  sed -i.bak -e $'s/\x1b\\[[0-9;]*m//g' -e "s|$ROOT/||g" -e 's/hostname="[^"]*"/hostname="localhost"/g' "$f" && rm -f "$f.bak"
done
echo "✔ reports written to docs/test-report/"
