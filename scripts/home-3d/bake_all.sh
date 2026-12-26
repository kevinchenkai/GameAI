#!/bin/bash
# Bake every diorama. usage: bake_all.sh OUT [size] [spp] [worlds...]   Needs Blender 4.5.
set -euo pipefail
cd "$(dirname "$0")"
BLENDER="${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}"
OUT="${1:?output directory}"; SIZE="${2:-2048}"; SPP="${3:-256}"; shift $(( $# < 3 ? $# : 3 ))
[ $# -gt 0 ] || set -- core star soul tavern journey garden stack
mkdir -p "$OUT"
for w in "$@"; do
  "$BLENDER" -b --factory-startup --python-exit-code 1 -P build.py -- "$w" --bake "$SIZE" --spp "$SPP" --out "$OUT" > "$OUT/$w.log" 2>&1 || { tail -20 "$OUT/$w.log"; exit 1; }
  grep -E "visible|static|bake cov|done" "$OUT/$w.log"
done
