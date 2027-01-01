#!/usr/bin/env bash
# Checks a built site, _site/ unless another directory is given, before it is published.
set -euo pipefail
cd "$(dirname "$0")/.."

out=${1:-_site}
pdf=Luiz-Gustavo-Figueiredo-CV.pdf
fail() { echo "FAIL: $1" >&2; exit 1; }

expected=(index.html site.css "$pdf")
resume=$out/index.html
if [[ -f $out/client.js ]]; then
    expected+=(client.js resume/index.html)
    resume=$out/resume/index.html
fi
[[ $out == _sample ]] && expected+=(sample.json)

for f in "${expected[@]}"; do
    [[ -s $out/$f ]] || fail "$out/$f is missing or empty"
done
extra=$(comm -13 <(printf '%s\n' "${expected[@]}" | sort) <(cd "$out" && find . -type f | sed 's|^\./||' | sort))
[[ -z $extra ]] || fail "unexpected files would be published: $extra"

missing=$(comm -23 \
    <(pandoc README.md -t plain --wrap=none | sed 's/^ *//' | sort -u) \
    <(pandoc "$resume" -t plain --wrap=none | sed 's/^ *//' | sort -u))
[[ -z $missing ]] || fail "README text missing from the resume page: $missing"
grep -qE "href=\"(\.\./)?$pdf\"" "$resume" || fail "the resume page does not link to the PDF"

while IFS= read -r page; do
    grep -qE "href=\"(\.\./)?site\.css\?v=$(sha256sum "$out/site.css" | cut -c1-12)\"" "$page" ||
        fail "$page does not name the current version of the styles"
    # Only our own client may run, and only from a file.
    if grep -vE '^<script type="module" src="(\.\./)?client\.js\?v=[0-9a-f]{12}"></script>$' "$page" | grep -qi '<script'; then
        fail "$page has a script that is not the client"
    fi
    if grep -qiE '(href|src)="/' "$page"; then
        fail "$page has a path that breaks under /gugapro/"
    fi
    if [[ -f $out/client.js ]] && ! grep -q 'Content-Security-Policy' "$page"; then
        fail "$page has no content security policy"
    fi
    if [[ $out != _sample ]] && grep -q 'data-sample' "$page"; then
        fail "$page shows sample posts"
    fi
    weeks=$(grep -c '<i class="l[0-4]"[^>]*data-name="Week of' "$page" || true)
    ((weeks >= 52 && weeks <= 54)) || fail "the Git activity on $page has $weeks weeks, expected a year"
done < <(find "$out" -name '*.html')

if [[ -f $out/client.js ]]; then
    grep -q 'href="resume/"' "$out/index.html" || fail "the landing page does not link to the resume"
    text=$(tr '\n' ' ' <"$out/index.html" | sed 's/<[^>]*>//g')
    while IFS= read -r heading; do
        [[ $text == *"$heading"* ]] || fail "missing from the preview: $heading"
    done < <(grep -oP '^### \K(Senior )?Software[^-]*(?= -)|^### \[\K[^]]+' README.md)
fi

pages=$(pdfinfo "$out/$pdf" | awk '/^Pages:/ {print $2}')
[[ $pages == 2 ]] || fail "the PDF has $pages pages, expected 2"

echo "OK: $out is complete, PDF has 2 pages"
