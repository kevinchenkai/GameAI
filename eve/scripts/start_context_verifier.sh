#!/usr/bin/env bash
# Optional, local-only context verifier. Existing Eve generators stay unchanged.
set -euo pipefail
P=/home/share/user/chenkai/projects/eve
if tmux has-session -t ck-eve-context-verifier 2>/dev/null; then
  echo 'context verifier session already exists'; exit 0
fi
if ss -ltn | awk '{print $4}' | grep -q ':8006$'; then
  echo 'port 8006 is occupied; not starting'; exit 1
fi
mkdir -p "$P/logs"
tmux new-session -d -s ck-eve-context-verifier "MODEL=/home/share/game/seasun/models/Qwen3.8-27B NAME=eve-context-verifier GPUS=5 TP=1 PORT=8006 MAXLEN=4096 GMU=0.8 LOG=$P/logs/context_verifier.log CACHE_ROOT=/tmp/ck-eve-context-verifier /nfs/envs/serve-vllm-0.30.sh --host 127.0.0.1 --max-num-seqs 4 --enforce-eager"
echo 'context verifier starting on GPU5, localhost:8006'
