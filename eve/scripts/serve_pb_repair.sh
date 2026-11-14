#!/usr/bin/env bash
set -eo pipefail
P=/home/share/user/chenkai/projects/eve
test -f "$P/models/eve_pb_P3/deployment_manifest.json"
export GPUS=7 PORT=8006 MODEL=$P/models/eve_pb_P3 NAME=eve-pb-repaired MAXLEN=16384 GMU=0.45
export LIMIT_MM='{"image":0,"video":0}' LOG=$P/logs/pb_repaired_candidate.log CACHE_ROOT=/tmp/ck-eve-pb-repaired-candidate
exec /nfs/envs/serve-vllm-0.30.sh --host 127.0.0.1 --enforce-eager
