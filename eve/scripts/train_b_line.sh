#!/usr/bin/env bash
# B 线单组训练；本机盘保存后复制到共享盘，日志与退出状态持久化。
set -euo pipefail
P=/home/share/user/chenkai/projects/eve
GROUP=${1:?L1, L2 or F1}
case "$GROUP" in
  L1) GPUS=1 ;;
  L2) GPUS=2 ;;
  F1|F2) GPUS=4,5,6,7 ;;
  *) exit 2 ;;
esac
CONFIG=$P/configs/runs/20261113/$GROUP.yaml
LOCAL_OUT=/tmp/ck-eve-bline-20261113/$GROUP
SHARED_OUT=$P/saves/bline_20261113/$GROUP
LOG=$P/logs/bline_20261113_$GROUP.log
STATUS=$P/logs/bline_20261113_$GROUP.status
mkdir -p "$(dirname "$SHARED_OUT")"
test ! -e "$LOCAL_OUT"
test ! -e "$SHARED_OUT"
echo "training" > "$STATUS"
trap 'rc=$?; if [ "$rc" -ne 0 ]; then echo "failed:$rc" > "$STATUS"; fi' EXIT
export GPUS CONFIG
export TRITON_CACHE_DIR=/tmp/ck-eve-bline-triton-$GROUP
export TORCH_EXTENSIONS_DIR=/tmp/ck-eve-bline-extensions-$GROUP
/nfs/envs/train-lf.sh > "$LOG" 2>&1
echo "copying" > "$STATUS"
mkdir -p "$SHARED_OUT"
rsync -a "$LOCAL_OUT/" "$SHARED_OUT/"
/nfs/envs/lf-qwen3-family/bin/python - "$LOCAL_OUT" "$SHARED_OUT" <<'PY'
import json, sys
from pathlib import Path
from safetensors import safe_open
src, dst = map(Path, sys.argv[1:])
files = list(src.rglob("*.safetensors"))
assert files, "No saved weights"
for f in files:
    d = dst / f.relative_to(src)
    assert f.stat().st_size == d.stat().st_size, str(d)
    with safe_open(str(d), framework="pt", device="cpu") as w:
        assert list(w.keys())
state = json.loads((dst / "trainer_state.json").read_text())
assert state["epoch"] >= 2.99, state["epoch"]
(dst / "copy_verification.json").write_text(json.dumps({"epoch":state["epoch"], "global_step":state["global_step"], "weight_files":len(files), "copied_bytes":sum(f.stat().st_size for f in files)}, indent=2))
PY
echo "complete" > "$STATUS"
