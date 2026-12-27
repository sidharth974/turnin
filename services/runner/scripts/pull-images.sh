#!/usr/bin/env bash
# Pre-pulls (and builds the custom) images used by languages.json so the first student run is fast and the
# runner never needs registry access at run time. Usage: scripts/pull-images.sh [lang ...]  (default: all)
set -euo pipefail
cd "$(dirname "$0")/.."

want=("$@")
wanted() { [ ${#want[@]} -eq 0 ] && return 0; for w in "${want[@]}"; do [ "$w" = "$1" ] && return 0; done; return 1; }

# id|image|build context (empty = pull)
mapfile -t rows < <(node -e '
  const l = require("./languages.json");
  for (const [id, s] of Object.entries(l)) console.log([id, s.image, s.image.startsWith("turnin-runner/") ? "images/" + s.image.split("/")[1].split(":")[0] : ""].join("|"));
')

declare -A done_images
for row in "${rows[@]}"; do
  IFS='|' read -r id image ctx <<<"$row"
  wanted "$id" || continue
  [ -n "${done_images[$image]:-}" ] && continue
  done_images[$image]=1
  if [ -n "$ctx" ]; then
    echo "==> building $image ($ctx)"
    docker build -t "$image" "$ctx"
  else
    echo "==> pulling $image"
    docker pull "$image"
  fi
done
echo "done"
