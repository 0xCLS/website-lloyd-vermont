#!/bin/sh
# Prepares one service's release candidate in the working tree: a flag-only change on top of the integrated code.
# Usage: sh scripts/prepare-release-candidate.sh contact|newsletter|analytics
# Refuses unless the release invariants hold both before and after. It changes files only; commit, push and merge need authorization.
set -eu
cd "$(dirname "$0")/.."
svc="${1:-}"
case "$svc" in contact|newsletter|analytics) ;; *) echo "usage: $0 contact|newsletter|analytics" >&2; exit 2 ;; esac
sh scripts/check-release.sh 2>/dev/null || { echo "Refusing: release invariants fail before the change." >&2; sh scripts/check-release.sh; exit 1; }
grep -q -E "$svc:[[:space:]]*false" release-config.js || { echo "$svc is not currently off" >&2; exit 1; }
sed -i.bak -E "s/$svc:[[:space:]]*false/$svc: true/" release-config.js && rm -f release-config.js.bak
[ "$svc" != contact ] || rm -f _redirects
sh scripts/check-release.sh || { echo "Refusing: invariants fail after the change." >&2; exit 1; }
echo "Candidate prepared: $svc is on. Review git diff, then commit on a release-candidate branch."
