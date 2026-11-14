#!/usr/bin/env bash
# New persistent C1 service, separate from all historical trial endpoints.
set -eo pipefail
P=/home/share/user/chenkai/projects/eve
MODEL_DIR=$P/models/eve_context_C1
test -f "$MODEL_DIR/deployment_manifest.json"
export GPUS=5 PORT=8006 MODEL=$MODEL_DIR NAME=eve-context-c1 MAXLEN=16384 GMU=0.45
export LIMIT_MM='{"image":0,"video":0}'
export LOG=$P/logs/context_C1_service.log CACHE_ROOT=/tmp/ck-eve-context-C1-service
exec /nfs/envs/serve-vllm-0.30.sh --host 127.0.0.1 --enforce-eager
