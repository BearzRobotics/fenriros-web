#!/bin/sh
# Writes content/docs/ from the OS handbook in dkbuild (docs/os/*.md), which is the only place to edit it.
#   tools/sync-docs.sh [DKBUILD_DIR]      default: ../dkbuild
# A page's "# " heading becomes its title; links between the pages become site links.
set -eu
cd "$(dirname "$0")/.."
src=${1:-../dkbuild}/docs/os
[ -f "$src/README.md" ] || { echo "sync-docs: no $src/README.md" >&2; exit 1; }
rm -rf content/docs
mkdir -p content/docs
for f in "$src"/*.md; do
    name=$(basename "$f" .md)
    title=$(sed -n '1s/^# *//p' "$f" | sed 's/\\/\\\\/g; s/"/\\"/g')
    [ -n "$title" ] || { echo "sync-docs: $f does not start with a '# ' title" >&2; exit 1; }
    out=content/docs/$name.smd
    [ "$name" != README ] || out=content/docs/index.smd
    {
        printf -- '---\n.title = "%s",\n.date = .date("2026-12-10T00:00:00"),\n.layout = "page.shtml",\n---\n' "$title"
        # zine wants a body to start at "#" (zine.ziggy renders it as <h2>): headings outside code blocks go up one level
        awk 'NR == 1 { next } /^```/ { code = !code } !code && /^##/ { sub(/^#/, "") } { print }' "$f" |
            sed 's|](\([a-z0-9-]*\)\.md)|](/docs/\1/)|g'
    } > "$out"
done
echo "sync-docs: $(find content/docs -name '*.smd' | wc -l) pages in content/docs"
