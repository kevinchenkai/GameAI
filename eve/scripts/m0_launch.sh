#!/usr/bin/env bash
# M0 冒烟：三个 tmux 会话（ck- 前缀）。在服务器上执行。
set -u
P=/home/share/user/chenkai/projects/eve
M=/home/share/game/seasun/models
mkdir -p $P/logs
# 1) 原版 4B（B0 基线），GPU0，只监听本机 8000
tmux new-session -d -s ck-eve-vllm "MODEL=$M/Qwen3.5-4B NAME=qwen35-4b GPUS=0 PORT=8000 MAXLEN=16384 GMU=0.45 LOG=$P/logs/vllm-4b.log CACHE_ROOT=/tmp/ck-eve-cache-4b /nfs/envs/serve-vllm-0.30.sh --host 127.0.0.1; sleep 600"
# 2) 老师模型 122B-A10B-FP8，GPU4-7 TP4，只监听本机 8001
tmux new-session -d -s ck-eve-teacher "MODEL=$M/Qwen3.5-122B-A10B-FP8 NAME=teacher GPUS=4,5,6,7 TP=4 PORT=8001 MAXLEN=32768 GMU=0.90 LOG=$P/logs/vllm-teacher.log CACHE_ROOT=/tmp/ck-eve-cache-teacher /nfs/envs/serve-vllm-0.30.sh --host 127.0.0.1; sleep 600"
# 3) 训练冒烟，GPU1，真跑 5 步
tmux new-session -d -s ck-eve-train "cd $P && CONFIG=$P/configs/smoke_lora.yaml GPUS=1 /nfs/envs/train-lf.sh 2>&1 | tee $P/logs/train-smoke.log; sleep 600"
tmux ls
