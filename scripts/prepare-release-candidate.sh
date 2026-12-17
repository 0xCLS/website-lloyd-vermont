#!/bin/sh
# Prepares the Contact-plus-Privacy release candidate in the working tree. Refuses unless the approved privacy
# notice has passed the release gate. It changes files only; commit, push and merge need separate authorization.
set -eu
cd "$(dirname "$0")/.."
sh scripts/check-privacy-ready.sh || { echo "Refusing: the privacy notice is not approved (gate failed). Contact must not ship without it." >&2; exit 1; }
grep -q 'contact: false' release-config.js || { echo "release-config.js: contact flag is not false" >&2; exit 1; }
if ! grep -q '/privacy</loc>' sitemap.xml; then
  sed -i.bak 's#</urlset>#  <url><loc>https://buildingyourownwealth.com/privacy</loc></url>\n</urlset>#' sitemap.xml && rm -f sitemap.xml.bak
fi
sed -i.bak 's/contact: false/contact: true/' release-config.js && rm -f release-config.js.bak
echo "Candidate prepared: contact enabled, privacy page in sitemap. Review git diff, then commit on a release-candidate branch."
