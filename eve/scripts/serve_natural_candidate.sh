#!/usr/bin/env bash
set -eo pipefail
P=/home/share/user/chenkai/projects/eve
MODEL_DIR=${1:?verified persistent merged model path}
test -f "$MODEL_DIR/deployment_manifest.json"
/nfs/envs/vllm-0.30/bin/python "$P/scripts/verify_serving_identity.py" "$MODEL_DIR"
export GPUS=2 PORT=8004 MODEL=$MODEL_DIR NAME=eve-natural-lora MAXLEN=16384 GMU=0.45
export LIMIT_MM='{"image":0,"video":0}'
export LOG=$P/logs/natural_candidate.log CACHE_ROOT=/tmp/ck-eve-natural-candidate
exec /nfs/envs/serve-vllm-0.30.sh --host 127.0.0.1 --enforce-eager
