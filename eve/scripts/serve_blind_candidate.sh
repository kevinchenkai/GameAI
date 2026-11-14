#!/usr/bin/env bash
set -eo pipefail
P=/home/share/user/chenkai/projects/eve
case "${1:?1 or 2}" in
  1) export GPUS=3 PORT=8002 MODEL=$P/models/eve_v1_lora_r32_e2 ;;
  2) export GPUS=4 PORT=8003 MODEL=$P/models/eve_v1_full_lr5e-6_e2 ;;
  *) exit 2 ;;
esac
export NAME=eve-candidate-$1 MAXLEN=16384 GMU=0.45
export LIMIT_MM='{"image":0,"video":0}'
export LOG=$P/logs/blind_candidate_$1.log CACHE_ROOT=/tmp/ck-eve-blind-candidate-$1
exec /nfs/envs/serve-vllm-0.30.sh --host 127.0.0.1 --enforce-eager
