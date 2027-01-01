#!/usr/bin/env bash
# Checks the built site in _site/ before it is published.
set -euo pipefail
cd "$(dirname "$0")/.."

pdf=Luiz-Gustavo-Figueiredo-CV.pdf
fail() { echo "FAIL: $1" >&2; exit 1; }

for f in index.html site.css "$pdf"; do
    [[ -s _site/$f ]] || fail "_site/$f is missing or empty"
done

extra=$(find _site -type f ! -name index.html ! -name site.css ! -name "$pdf")
[[ -z $extra ]] || fail "unexpected files would be published: $extra"

missing=$(comm -23 \
    <(pandoc README.md -t plain --wrap=none | sed 's/^ *//' | sort -u) \
    <(pandoc _site/index.html -t plain --wrap=none | sed 's/^ *//' | sort -u))
[[ -z $missing ]] || fail "README text missing from the page: $missing"

grep -q "href=\"$pdf\"" _site/index.html || fail "the page does not link to the PDF"
if grep -qiE '<script|(href|src)="/' _site/index.html; then
    fail "the page has a script, or a path that breaks under /gugapro/"
fi

pages=$(pdfinfo "_site/$pdf" | awk '/^Pages:/ {print $2}')
[[ $pages == 2 ]] || fail "the PDF has $pages pages, expected 2"

echo "OK: page complete, PDF has 2 pages"
