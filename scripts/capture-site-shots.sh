#!/usr/bin/env bash
# Re-captures the phone screenshots used by the marketing site (docs/src/assets/shots/<name>-<light|dark>.webp, 390 wide).
# Uses the offline UI preview harness (scripts/ui-preview, needs puppeteer-core + Chrome, see its README) and cwebp.
# Run after the app UI changes, then: node scripts/build-site.mjs && node scripts/check-site.mjs
# Names map to screens used in docs/src/index.html: home, course, code, review, inbox, community.
set -euo pipefail
cd "$(dirname "$0")/.."
TMP="${TMPDIR:-/tmp}/turnin-site-shots"; OUT=docs/src/assets/shots; Q="${WEBP_Q:-58}"
C1=00000002-0000-4000-8000-000000000001   # course CS201
A1=00000003-0000-4000-8000-000000000001   # code assignment (draft)
rm -rf "$TMP"; mkdir -p "$TMP" "$OUT"; rm -f "$OUT"/*.webp
node scripts/ui-preview/run.mjs --role student --widths 390 --out "$TMP/s" \
  --routes "/student/home,/course/$C1,/assignment/$A1,/notifications,/student/community"
node scripts/ui-preview/run.mjs --role prof --widths 390 --out "$TMP/p" --routes /prof/reviews
conv() { # src name theme  (crops very tall pages to 1500px)
  local h; h=$(sips -g pixelHeight "$1" | awk '/pixelHeight/{print $2}'); [ "$h" -gt 1500 ] && h=1500
  cwebp -quiet -q "$Q" -m 6 -crop 0 0 390 "$h" "$1" -o "$OUT/$2-$3.webp"
}
for t in light dark; do
  conv "$TMP/s/student_home__390__$t.png" home $t
  conv "$TMP/s/course_c1__390__$t.png" course $t
  conv "$TMP/s/assignment_a1__390__$t.png" code $t
  conv "$TMP/s/notifications__390__$t.png" inbox $t
  conv "$TMP/s/student_community__390__$t.png" community $t
  conv "$TMP/p/prof_reviews__390__$t.png" review $t
done
du -ch "$OUT"/*.webp | tail -1
