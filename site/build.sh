#!/usr/bin/env bash
# Builds _site/. With an identity in site/nostr.json the landing page is the Nostr client
# and the resume moves to resume/. Without one, the resume is the landing page.
# --sample builds _sample/ instead, with made-up posts. It is never published.
set -euo pipefail
cd "$(dirname "$0")/.."

pdf=Luiz-Gustavo-Figueiredo-CV.pdf
out=_site
[[ ${1:-} == --sample ]] && out=_sample

rm -rf "$out"
mkdir "$out"
cp site/site.css "$pdf" "$out/"

# In the address of the styles and the client, so that a browser never pairs a new page with
# an old copy: GitHub Pages lets it keep files for ten minutes.
version() { sha256sum "$1" | cut -c1-12; }

args=(
    --variable css-version="$(version site/site.css)"
    -f markdown+autolink_bare_uris --section-divs --lua-filter=site/headings.lua
    --metadata pagetitle="Luiz Gustavo Borges de Figueiredo, Senior Software Engineer"
    --metadata description="Senior software engineer in Copenhagen, working with Go, distributed systems and agentic engineering."
    --variable pdf="$pdf" --variable initials=GF
)

# The board stays out of the published files: it becomes part of the pages.
BOARD=$(mktemp)
export BOARD
trap 'rm -f "$BOARD"' EXIT
if [[ $out == _sample ]]; then
    node site/board.js --sample >"$BOARD"
else
    GITHUB_TOKEN=${GITHUB_TOKEN:-$(gh auth token)} node site/board.js >"$BOARD"
fi

identity=
if [[ $out == _sample ]]; then
    identity=$(node site/sample.js "$out/sample.json")
    args+=(--variable sample=sample.json)
elif [[ -f site/nostr.json ]]; then
    identity=$(node site/config.js site/nostr.json)
fi

if [[ -z $identity ]]; then
    pandoc README.md -o "$out/index.html" --template=site/template.html "${args[@]}" --lua-filter=site/board.lua
else
    { read -r pubkey; read -r npub; read -r relays || true; } <<<"$identity"
    args+=(--variable pubkey="$pubkey" --variable npub="$npub" --variable relays="$relays")
    site/node_modules/.bin/esbuild site/client/main.js --bundle --minify --format=esm \
        --target=es2022 --log-level=warning --outfile="$out/client.js"
    args+=(--variable js-version="$(version "$out/client.js")")
    mkdir "$out/resume"
    pandoc README.md -o "$out/resume/index.html" --template=site/template.html "${args[@]}" --lua-filter=site/board.lua --variable root=../
    pandoc README.md -o "$out/index.html" --template=site/landing.html "${args[@]}" --lua-filter=site/preview.lua \
        --variable board="$(<"$BOARD")"
fi

site/check.sh "$out"
