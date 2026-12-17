#!/bin/sh
# Post-deployment check of what visitors actually receive. Usage: sh scripts/verify-live.sh [base-url] (default production).
# Fails if any page references an un-hashed stylesheet or script, if a referenced asset is missing or its name's content hash
# does not match its bytes, if versioned assets are not long-cached, or if the release flag file is cacheable.
set -u
base="${1:-https://buildingyourownwealth.com}"
fail=0; err() { echo "FAIL: $*" >&2; fail=1; }
hash10() { if command -v sha256sum >/dev/null 2>&1; then sha256sum; else shasum -a 256; fi | cut -c1-10; }
for page in / /about /book /contact /privacy; do
  html=$(curl -s -m 20 "$base$page"); code=$(curl -s -m 20 -o /dev/null -w '%{http_code}' "$base$page")
  [ "$code" = 200 ] || { err "$page returned $code"; continue; }
  echo "$html" | grep -q -E '"(/|)(styles\.css|script\.js|analytics-consent\.js)"' && err "$page references an un-hashed asset"
  assets=$(echo "$html" | grep -o '/_a/[A-Za-z0-9._-]*')
  [ -n "$assets" ] || err "$page references no versioned assets"
  for a in $assets; do
    body=$(mktemp); hdr=$(curl -s -m 20 -D- -o "$body" "$base$a" | tr -d '\r')
    echo "$hdr" | head -1 | grep -q ' 200' || err "$page: $a is not 200"
    want=$(echo "$a" | sed -E 's#.*\.([0-9a-f]{10})\.(css|js)$#\1#'); got=$(hash10 < "$body")
    [ "$want" = "$got" ] || err "$a: name hash $want does not match content $got"
    echo "$hdr" | grep -i '^cache-control' | grep -q 'immutable' || err "$a is not served immutable"
    rm -f "$body"
  done
done
curl -s -m 20 -D- -o /dev/null "$base/release-config.js" | grep -i '^cache-control' | grep -q 'no-store' || err "release-config.js is cacheable"
[ "$fail" = 0 ] && echo "verify-live: OK ($base)"
exit $fail
