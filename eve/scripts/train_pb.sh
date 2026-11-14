#!/usr/bin/env bash
set -euo pipefail
P=/home/share/user/chenkai/projects/eve
STATE=$P/logs/pb_P2.status
trap 'rc=$?; if [ "$rc" -ne 0 ]; then echo "failed:$rc" > "$STATE"; fi' EXIT
test ! -e /tmp/ck-eve-pb-20261113/P2
echo training > "$STATE"
export TRITON_CACHE_DIR=/tmp/ck-eve-pb-triton TORCH_EXTENSIONS_DIR=/tmp/ck-eve-pb-extensions
CONFIG=$P/configs/runs/20261113_pb/P2.yaml GPUS=6 /nfs/envs/train-lf.sh > "$P/logs/pb_P2.log" 2>&1
echo copying > "$STATE"
mkdir -p "$P/saves/pb_20261113/P2"
rsync -a /tmp/ck-eve-pb-20261113/P2/ "$P/saves/pb_20261113/P2/"
/nfs/envs/lf-qwen3-family/bin/python - <<'PY'
import json,hashlib
from pathlib import Path
src=Path('/tmp/ck-eve-pb-20261113/P2');dst=Path('/home/share/user/chenkai/projects/eve/saves/pb_20261113/P2');s=json.loads((dst/'trainer_state.json').read_text());assert s['epoch']>=1.99
files=list(src.rglob('*.safetensors'));assert files
for p in files:assert hashlib.sha256(p.read_bytes()).digest()==hashlib.sha256((dst/p.relative_to(src)).read_bytes()).digest()
(dst/'copy_verification.json').write_text(json.dumps({'epoch':s['epoch'],'step':s['global_step'],'sha256_matched':True},indent=2))
PY
echo complete > "$STATE"
