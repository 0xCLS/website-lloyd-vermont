#!/bin/sh
# Release invariants. Each service (contact, newsletter, analytics) is independent; this checks only the requirements
# that apply to whichever flags are on, plus the safe default for those that are off.
# Usage: sh scripts/check-release.sh [directory]   (default: repository root). Exit 1 on a violated requirement.
set -eu
cd "${1:-$(dirname "$0")/..}"
fail=0; err() { echo "FAIL: $*" >&2; fail=1; }; warn() { echo "WARN: $*" >&2; }
on() { grep -q -E "$1:[[:space:]]*true" release-config.js; }
[ -f privacy.html ] || err "privacy.html is missing"
sh "$(dirname "$0")/check-privacy-ready.sh" privacy.html || err "privacy notice is still a draft"
grep -q '/privacy</loc>' sitemap.xml || err "sitemap.xml does not list /privacy"
if on contact; then
  [ -f contact.html ] || err "contact is on but contact.html is missing"
  if [ -f _redirects ] && grep -q '^/contact' _redirects; then err "contact is on but _redirects still hides /contact"; fi
else
  grep -q '^/contact / 302$' _redirects 2>/dev/null && grep -q '^/contact.html / 302$' _redirects 2>/dev/null || err "contact is off but its paths are not redirected home (a disabled public Contact page)"
fi
if on newsletter; then [ -f newsletter-confirmed.html ] || err "newsletter is on but newsletter-confirmed.html is missing"; fi
if on analytics; then [ -f analytics-consent.js ] || err "analytics is on but analytics-consent.js is missing"; fi
if { on newsletter || on analytics; } && ! on contact; then warn "the notice sends privacy requests to the Contact page, which is not live in this release"; fi
exit $fail
