#!/usr/bin/env bash
# One small, human-approved continuation of S1. Original adapter is immutable.
set -euo pipefail
P="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../../.." && pwd)"
cd "$P"
STATE=$P/logs/context_C2.status
trap 'rc=$?; if [ "$rc" -ne 0 ]; then echo "failed:$rc" > "$STATE"; fi' EXIT
LOCAL_OUT=/tmp/ck-eve-context-20261114/C2
SHARED_OUT=$P/saves/context_20261114/C2
BASE=$P/data/iteration_20261114_context_c2
test ! -e "$LOCAL_OUT"
test ! -e "$SHARED_OUT"
/nfs/envs/vllm-0.30/bin/python - <<'PY'
import json,hashlib
from pathlib import Path
r=Path.cwd();d=r/'data/sft/eve_v7_context_reviewed';m=json.loads((d/'manifest.json').read_text());a=json.loads((r/'data/iteration_20261114_context_c2/training_isolation.json').read_text());assert not a['hits'];t=json.loads((r/'data/iteration_20261114_context_c2/supervision_audit.json').read_text());assert t['C2']['reviewed_supervision_share']<t['C1']['reviewed_supervision_share']
for f,h in m['files_sha256'].items():assert hashlib.sha256((d/f).read_bytes()).hexdigest()==h,f
for f,h in m['source_adapter_files_sha256'].items():assert hashlib.sha256((r/'saves/natural_20261113/S1'/f).read_bytes()).hexdigest()==h,f
PY
echo training > "$STATE"
export TRITON_CACHE_DIR=/tmp/ck-eve-context-C2-triton TORCH_EXTENSIONS_DIR=/tmp/ck-eve-context-C2-extensions
CONFIG=$P/configs/runs/20261114_context/C2.yaml GPUS=6 /nfs/envs/train-lf.sh > "$P/logs/context_C2.log" 2>&1
echo copying > "$STATE"
mkdir -p "$SHARED_OUT"
rsync -a "$LOCAL_OUT/" "$SHARED_OUT/"
/nfs/envs/lf-qwen3-family/bin/python - <<'PY'
import json,hashlib,yaml
from pathlib import Path
from safetensors import safe_open
r=Path.cwd();src=Path('/tmp/ck-eve-context-20261114/C2');dst=r/'saves/context_20261114/C2';state=json.loads((dst/'trainer_state.json').read_text());assert state['epoch']>=.99
files=list(src.rglob('*.safetensors'));assert files
for f in files:
 t=dst/f.relative_to(src);assert hashlib.sha256(f.read_bytes()).digest()==hashlib.sha256(t.read_bytes()).digest()
 with safe_open(str(t),framework='pt',device='cpu')as s:assert list(s.keys())
m=json.loads((r/'data/sft/eve_v7_context_reviewed/manifest.json').read_text())
for f,h in m['source_adapter_files_sha256'].items():assert hashlib.sha256((r/'saves/natural_20261113/S1'/f).read_bytes()).hexdigest()==h
(dst/'copy_verification.json').write_text(json.dumps({'epoch':state['epoch'],'global_step':state['global_step'],'sha256_matched':True,'source_S1_unchanged':True,'weight_files':len(files)},indent=2))
cfg={'model_name_or_path':'/home/share/game/seasun/models/Qwen3.5-4B','adapter_name_or_path':str(dst),'template':'qwen3_5_nothink','finetuning_type':'lora','trust_remote_code':True,'export_dir':str(r/'models/eve_context_C2'),'export_size':5,'export_device':'cpu','export_legacy_format':False};(r/'data/iteration_20261114_context_c2/export_C2.yaml').write_text(yaml.safe_dump(cfg,sort_keys=False))
PY
echo exporting > "$STATE"
GPUS=6 /nfs/envs/train-lf.sh export "$BASE/export_C2.yaml" > "$BASE/export_C2.log" 2>&1
/nfs/envs/vllm-0.30/bin/python "$P/scripts/verify_persistent_model.py" "$P/models/eve_context_C2" > "$BASE/model_verification.log" 2>&1
echo complete > "$STATE"
