#!/bin/sh
# Turns a site directory into the "Contact removed" state: no contact.html, /contact and /contact.html redirect home,
# and release-config.js has contact turned off. Usage: sh scripts/remove-contact.sh [directory]   (default: repository root)
# On a Git-connected Pages project run it on the repository root and commit the result; build-public.sh uses it for dist/.
# Why not simply revert to a commit without contact.html: Cloudflare keeps serving paths that a later deployment deletes
# (observed for hours on a custom hostname; zone-cached .js for up to 7 days), while changed paths and _redirects rules converge.
set -eu
dir="${1:-$(dirname "$0")/..}"
cd "$dir"
rm -f contact.html
sed -i.bak -E 's/contact:[[:space:]]*true/contact: false/' release-config.js && rm -f release-config.js.bak
grep -q -E 'contact:[[:space:]]*false' release-config.js
if [ -e _redirects ] && [ -n "$(tail -c1 _redirects)" ]; then printf '\n' >> _redirects; fi
grep -q '^/contact / 302$' _redirects 2>/dev/null || printf '/contact / 302\n' >> _redirects
grep -q '^/contact.html / 302$' _redirects 2>/dev/null || printf '/contact.html / 302\n' >> _redirects
