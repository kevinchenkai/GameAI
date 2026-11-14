#!/usr/bin/env bash
# eve-web：tmux ck-eve-web，0.0.0.0:8188。可选 $P/.env 里放 EVE_PASSCODE / EVE_MODEL 等。
P=/home/share/user/chenkai/projects/eve
mkdir -p $P/logs
tmux kill-session -t ck-eve-web 2>/dev/null
tmux new-session -d -s ck-eve-web "cd $P/web && set -a && { [ -f $P/.env ] && . $P/.env; true; } && set +a && \
  PYTHONNOUSERSITE=1 EVE_MODEL=${EVE_MODEL:-qwen35-4b} EVE_DB=$P/data/eve.sqlite \
  /nfs/envs/vllm-0.30/bin/python -m uvicorn app:app --host 0.0.0.0 --port 8188 --proxy-headers 2>&1 | tee -a $P/logs/web.log; sleep 600"
