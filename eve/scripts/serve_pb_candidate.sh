#!/usr/bin/env bash
set -eo pipefail
P=/home/share/user/chenkai/projects/eve
test -f "$P/models/eve_pb_P2/deployment_manifest.json"
export GPUS=1 PORT=8005 MODEL=$P/models/eve_pb_P2 NAME=eve-pb-candidate MAXLEN=16384 GMU=0.45
export LIMIT_MM='{"image":0,"video":0}' LOG=$P/logs/pb_candidate.log CACHE_ROOT=/tmp/ck-eve-pb-candidate
exec /nfs/envs/serve-vllm-0.30.sh --host 127.0.0.1 --enforce-eager
