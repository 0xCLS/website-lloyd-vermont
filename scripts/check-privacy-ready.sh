#!/bin/sh
# Fails if the privacy notice is still a draft: draft banner, noindex, or unresolved [To confirm] markers.
# Usage: sh scripts/check-privacy-ready.sh [file]   (default: privacy.html)
set -eu
cd "$(dirname "$0")/.."
f="${1:-privacy.html}"
status=0
grep -q 'draft-banner' "$f" && { echo "$f still carries the draft banner" >&2; status=1; }
grep -q 'class="tbc"' "$f" && { echo "$f still has unresolved [To confirm] items" >&2; status=1; }
grep -q 'noindex' "$f" && { echo "$f is still marked noindex" >&2; status=1; }
exit $status
