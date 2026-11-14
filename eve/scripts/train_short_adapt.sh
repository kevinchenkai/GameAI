#!/usr/bin/env bash
set -euo pipefail
P=/home/share/user/chenkai/projects/eve
STATE=$P/logs/natural_S1.status
trap 'rc=$?; if [ "$rc" -ne 0 ]; then echo "failed:$rc" > "$STATE"; fi' EXIT
test ! -e /tmp/ck-eve-natural-short-20261113/S1
export TRITON_CACHE_DIR=/tmp/ck-eve-natural-short-triton TORCH_EXTENSIONS_DIR=/tmp/ck-eve-natural-short-extensions
echo training > "$STATE"
CONFIG=$P/configs/runs/20261113_natural/S1.yaml GPUS=6 /nfs/envs/train-lf.sh > "$P/logs/natural_S1.log" 2>&1
echo copying > "$STATE"
mkdir -p "$P/saves/natural_20261113/S1" "$P/data/iteration_20261113_natural/S1"
rsync -a /tmp/ck-eve-natural-short-20261113/S1/ "$P/saves/natural_20261113/S1/"
/nfs/envs/lf-qwen3-family/bin/python - <<'PY'
import json,hashlib,yaml
from pathlib import Path
r=Path('/home/share/user/chenkai/projects/eve');src=Path('/tmp/ck-eve-natural-short-20261113/S1');dst=r/'saves/natural_20261113/S1';state=json.loads((dst/'trainer_state.json').read_text());assert state['epoch']>=.99
files=list(src.rglob('*.safetensors'));assert files
for p in files:assert hashlib.sha256(p.read_bytes()).digest()==hashlib.sha256((dst/p.relative_to(src)).read_bytes()).digest()
(dst/'copy_verification.json').write_text(json.dumps({'epoch':state['epoch'],'global_step':state['global_step'],'sha256_matched':True},indent=2))
cfg={'model_name_or_path':'/home/share/game/seasun/models/Qwen3.5-4B','adapter_name_or_path':str(dst),'template':'qwen3_5_nothink','finetuning_type':'lora','trust_remote_code':True,'export_dir':str(r/'models/eve_natural_S1'),'export_size':5,'export_device':'cpu','export_legacy_format':False};(r/'data/iteration_20261113_natural/S1/export.yaml').write_text(yaml.safe_dump(cfg,sort_keys=False))
PY
echo exporting > "$STATE"
GPUS=6 /nfs/envs/train-lf.sh export "$P/data/iteration_20261113_natural/S1/export.yaml" > "$P/data/iteration_20261113_natural/S1/export.log" 2>&1
echo inferencing > "$STATE"
bash "$P/scripts/infer_natural.sh" --infer --model "$P/models/eve_natural_S1" --tag S1 --out "$P/data/iteration_20261113_natural/S1/replies.jsonl" > "$P/data/iteration_20261113_natural/S1/infer.log" 2>&1
echo complete > "$STATE"
