#!/bin/sh
# Release gate: fails while the privacy notice is still a draft. Run before enabling public collection.
set -eu
cd "$(dirname "$0")/.."
status=0
if grep -q 'draft-banner' privacy.html; then echo "privacy.html still carries the draft banner" >&2; status=1; fi
if grep -q 'class="tbc"' privacy.html; then echo "privacy.html still has unresolved [To confirm] items: $(grep -o "data-item=\"D[0-9]*\"" privacy.html | wc -l)" >&2; status=1; fi
if grep -q 'noindex' privacy.html; then echo "privacy.html is still marked noindex" >&2; status=1; fi
exit $status
