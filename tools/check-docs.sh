#!/bin/sh
# Checks that content/docs/ and layouts/docs.shtml are what tools/sync-docs.sh makes from the handbook in dkbuild
# (docs/os/*.md), so the site never goes out with pages older than the handbook. Changes nothing in this tree: the
# sync runs on a copy. Exit 0 when they match, 1 (with the differences) when the pages need a sync and a commit.
#   tools/check-docs.sh [DKBUILD_DIR]      default: ../dkbuild
set -eu
cd "$(dirname "$0")/.."
here=$(pwd)
dk=$(cd "${1:-../dkbuild}" && pwd) || { echo "check-docs: no dkbuild tree at ${1:-../dkbuild}" >&2; exit 2; }
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/web/layouts"
cp -R tools content "$tmp/web/"
sh "$tmp/web/tools/sync-docs.sh" "$dk" > /dev/null
ok=0
diff -r "$here/content/docs" "$tmp/web/content/docs" || ok=1
diff "$here/layouts/docs.shtml" "$tmp/web/layouts/docs.shtml" || ok=1
if [ "$ok" -eq 0 ]; then
    echo "check-docs: content/docs matches $dk/docs/os"
else
    echo "check-docs: content/docs is out of date: run tools/sync-docs.sh and commit the result" >&2
fi
exit "$ok"
