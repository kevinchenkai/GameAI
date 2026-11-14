#!/usr/bin/env bash
set -euo pipefail
P=/home/share/user/chenkai/projects/eve
export GPUS=1 CONFIG=$P/configs/runs/20261113_natural/L1.yaml
export TRITON_CACHE_DIR=/tmp/ck-eve-natural-triton TORCH_EXTENSIONS_DIR=/tmp/ck-eve-natural-extensions
STATUS=$P/logs/natural_L1.status
trap 'rc=$?; if [ "$rc" -ne 0 ]; then echo "failed:$rc" > "$STATUS"; fi' EXIT
test ! -e /tmp/ck-eve-natural-20261113/L1
test ! -e "$P/saves/natural_20261113/L1"
echo training > "$STATUS"
/nfs/envs/train-lf.sh > "$P/logs/natural_L1.log" 2>&1
echo copying > "$STATUS"
mkdir -p "$P/saves/natural_20261113/L1"
rsync -a /tmp/ck-eve-natural-20261113/L1/ "$P/saves/natural_20261113/L1/"
/nfs/envs/lf-qwen3-family/bin/python - <<'PY'
import json,hashlib
from pathlib import Path
from safetensors import safe_open
src=Path('/tmp/ck-eve-natural-20261113/L1');dst=Path('/home/share/user/chenkai/projects/eve/saves/natural_20261113/L1')
state=json.loads((dst/'trainer_state.json').read_text());assert state['epoch']>=1.99
files=list(src.rglob('*.safetensors'));assert files
for p in files:
 d=dst/p.relative_to(src);assert hashlib.sha256(p.read_bytes()).digest()==hashlib.sha256(d.read_bytes()).digest()
 with safe_open(str(d),framework='pt',device='cpu') as f:assert list(f.keys())
(dst/'copy_verification.json').write_text(json.dumps({'epoch':state['epoch'],'global_step':state['global_step'],'files':len(files),'sha256_matched':True},indent=2))
PY
echo complete > "$STATUS"
