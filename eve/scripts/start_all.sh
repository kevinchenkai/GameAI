#!/usr/bin/env bash
# 容器重启后一键恢复：Eve 模型（GPU0，127.0.0.1:8000）+ eve-web（0.0.0.0:8188）。
# 用法：bash /home/share/user/chenkai/projects/eve/scripts/start_all.sh
# 模型路径 / 名字可用环境变量覆盖：EVE_MODEL_PATH、EVE_MODEL（默认原版 4B = B0 基线）
P=/home/share/user/chenkai/projects/eve
M=${EVE_MODEL_PATH:-/home/share/game/seasun/models/Qwen3.5-4B}
N=${EVE_MODEL:-qwen35-4b}
mkdir -p $P/logs
if ! tmux has-session -t ck-eve-vllm 2>/dev/null; then
  tmux new-session -d -s ck-eve-vllm "MODEL=$M NAME=$N GPUS=0 PORT=8000 MAXLEN=16384 GMU=0.45 LOG=$P/logs/vllm-eve.log CACHE_ROOT=/tmp/ck-eve-cache-4b /nfs/envs/serve-vllm-0.30.sh --host 127.0.0.1; sleep 600"
fi
echo "等模型就绪…"
for i in $(seq 1 90); do curl -s -m 2 127.0.0.1:8000/v1/models | grep -q "\"$N\"" && break; sleep 5; done
EVE_MODEL=$N bash $P/scripts/start_web.sh
sleep 4
curl -s 127.0.0.1:8188/healthz; echo
# 真发一条消息确认能回（不写入聊天记录）
curl -s -m 30 127.0.0.1:8000/v1/chat/completions -H 'Content-Type: application/json' \
  -d "{\"model\":\"$N\",\"messages\":[{\"role\":\"user\",\"content\":\"在吗\"}],\"max_tokens\":30,\"chat_template_kwargs\":{\"enable_thinking\":false}}" \
  | python3 -c 'import json,sys;print("reply:",json.load(sys.stdin)["choices"][0]["message"]["content"])'
