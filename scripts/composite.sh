#!/usr/bin/env bash
# Stitch ARBOR_SELFTEST layer captures into full-window screenshots: scripts/composite.sh <dir>
set -euo pipefail
dir=$1
for j in "$dir"/*.json; do
  name=$(basename "$j" .json)
  python3 - "$j" "$dir" "$name" <<'PY'
import json, subprocess, sys
j, d, name = sys.argv[1:]
m = json.load(open(j)); s = m['scale']
cmd = ['magick', f"{d}/{m['layers'][0]['file']}"]
for l in m['layers'][1:]:
    r = l['rect']
    cmd += ['(', f"{d}/{l['file']}", '-resize', f"{round(r['width']*s)}x{round(r['height']*s)}!", ')',
            '-geometry', f"+{round(r['x']*s)}+{round(r['y']*s)}", '-composite']
subprocess.run(cmd + [f"{d}/{name}.png"], check=True)
PY
done
echo "composited $(ls "$dir"/*.json | wc -l) screenshots"
