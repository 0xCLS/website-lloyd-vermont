#!/bin/sh
# Builds the public Pages output (dist/) so Worker source, tests and tooling are never served as static assets.
# Cloudflare Pages settings: build command "sh scripts/build-public.sh", output directory "dist".
#
# CONTACT_RELEASE=removed builds the emergency "Contact removed" output. Use it instead of reverting to a commit that lacks
# contact.html: Cloudflare keeps serving paths that a later deployment deletes (observed for hours on a custom hostname;
# zone-cached .js for up to 7 days), whereas changed paths and _redirects rules converge immediately. This output
#   - omits contact.html and redirects /contact and /contact.html to the home page (a temporary redirect),
#   - keeps release-config.js (a changed path, so it converges) with contact turned off.
set -eu
cd "$(dirname "$0")/.."
rm -rf dist
mkdir dist
for entry in *; do
  case "$entry" in
    dist|workers|tests|scripts|node_modules|package.json|package-lock.json) ;;
    *) cp -R "$entry" dist/ ;;
  esac
done
case "${CONTACT_RELEASE:-}" in
  '') ;;
  removed)
    rm -f dist/contact.html
    sed -i.bak -E 's/contact:[[:space:]]*true/contact: false/' dist/release-config.js && rm -f dist/release-config.js.bak
    grep -q -E 'contact:[[:space:]]*false' dist/release-config.js
    if [ -e dist/_redirects ]; then printf '\n' >> dist/_redirects; fi
    printf '/contact / 302\n/contact.html / 302\n' >> dist/_redirects
    ;;
  *) echo "Unknown CONTACT_RELEASE value: ${CONTACT_RELEASE}" >&2; exit 2 ;;
esac
