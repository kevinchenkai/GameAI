#!/usr/bin/env bash
# New persistent C2 service, separate from all historical trial endpoints.
set -eo pipefail
P="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../../.." && pwd)"
MODEL_DIR=$P/models/eve_context_C2
test -f "$MODEL_DIR/deployment_manifest.json"
export GPUS=5 PORT=8006 MODEL=$MODEL_DIR NAME=eve-context-c2 MAXLEN=16384 GMU=0.45
export LIMIT_MM='{"image":0,"video":0}'
export LOG=$P/logs/context_C2_service.log CACHE_ROOT=/tmp/ck-eve-context-C2-service
exec /nfs/envs/serve-vllm-0.30.sh --host 127.0.0.1 --enforce-eager
