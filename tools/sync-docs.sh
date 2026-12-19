#!/bin/sh
# Writes content/docs/ from the OS handbook in dkbuild (docs/os/*.md), which is the only place to edit it.
#   tools/sync-docs.sh [DKBUILD_DIR]      default: ../dkbuild
# A page's "# " heading becomes its title; links between the pages become site links.
set -eu
cd "$(dirname "$0")/.."
src=${1:-../dkbuild}/docs/os
[ -f "$src/README.md" ] || { write_layout > layouts/docs.shtml
echo "sync-docs: no $src/README.md" >&2; exit 1; }
# The side panel: "Section|page page ..."; a page's label is the part after ":" (underscores are spaces).
# A page that is not listed here is added under "More".
sections='Start|index:Overview documentation:Reading_the_manuals
Installing|installing:Installing dual-boot:Dual_boot manual-install:Manual_install filesystems:File_systems boot-loader:Boot_loaders repository-iso:Repository_ISO wsl2:WSL2
Using_the_system|shells:Shells updating:Software milestones:Milestones flatpak:Flatpak containers:Containers console:Consoles kernels:Kernels tools:System_tools alternatives:Alternatives reporting:Reporting_a_problem
Servers|mox:Mail_server_(mox) prosody:Chat_server_(Prosody) vaultwarden:Password_vault_(Vaultwarden) ai-management:AI_management
Repair_and_internals|recovery:Recovery initramfs:Initramfs selinux:SELinux hardening:Security dkbuild:How_it_is_built'

# shellcheck disable=SC2016 # $page is for zine, not the shell
link() { # page label
    url=/docs/$1/
    [ "$1" != index ] || url=/docs/
    q="'" # zine's expression quotes its strings with single quotes
    printf '      <a href="%s" aria-current="$page.link().eql(%s).then(%s, %s)">%s</a>\n' \
        "$url" "$q$url$q" "${q}page$q" "${q}false$q" "$2"
}

write_layout() {
    cat <<'HTML'
<!-- Written by tools/sync-docs.sh: change the side panel there. -->
<extend template="base.shtml">
  <title id="title" :text="$page.title"></title>
  <!-- zine keeps base.shtml's <main>, not this one's attributes: the grid is the div -->
  <main id="content">
  <div class="docs">
    <aside aria-label="Documentation pages">
HTML
    listed=' '
    while IFS='|' read -r heading pages; do
        printf '      <h4>%s</h4>\n' "$(printf '%s' "$heading" | tr _ ' ')"
        for p in $pages; do
            link "${p%%:*}" "$(printf '%s' "${p#*:}" | tr _ ' ')"
            listed="$listed${p%%:*} "
        done
    done <<LIST
$sections
LIST
    more=
    for f in content/docs/*.smd; do
        name=$(basename "$f" .smd)
        case $listed in *" $name "*) continue ;; esac
        [ -n "$more" ] || printf '      <h4>More</h4>\n'
        more=1
        link "$name" "$name"
    done
    cat <<'HTML'
    </aside>
    <article><h1 :text="$page.title"></h1><div :html="$page.content()"></div></article>
  </div>
  </main>
HTML
}

rm -rf content/docs
mkdir -p content/docs
for f in "$src"/*.md; do
    name=$(basename "$f" .md)
    title=$(sed -n '1s/^# *//p' "$f" | sed 's/\\/\\\\/g; s/"/\\"/g')
    [ -n "$title" ] || { write_layout > layouts/docs.shtml
echo "sync-docs: $f does not start with a '# ' title" >&2; exit 1; }
    out=content/docs/$name.smd
    [ "$name" != README ] || out=content/docs/index.smd
    {
        printf -- '---\n.title = "%s",\n.date = .date("2026-12-10T00:00:00"),\n.layout = "docs.shtml",\n---\n' "$title"
        # zine wants a body to start at "#" (zine.ziggy renders it as <h2>): headings outside code blocks go up one level
        awk 'NR == 1 { next } /^```/ { code = !code } !code && /^##/ { sub(/^#/, "") } { print }' "$f" |
            sed 's|](\([a-z0-9-]*\)\.md)|](/docs/\1/)|g'
    } > "$out"
done
write_layout > layouts/docs.shtml
echo "sync-docs: $(find content/docs -name '*.smd' | wc -l) pages in content/docs"
