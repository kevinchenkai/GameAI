#!/usr/bin/env bash
set -eo pipefail
export VQ_ENV=vllm-0.30
source /nfs/envs/activate.sh
ENV=/nfs/envs/vllm-0.30
SP=$ENV/lib/python3.12/site-packages/nvidia
export LD_LIBRARY_PATH=$ENV/lib:${LD_LIBRARY_PATH:-}
export CPATH=$SP/cuda_runtime/include:$SP/cuda_nvcc/include:$SP/cuda_cccl/include:$SP/cublas/include:$SP/cuda_nvrtc/include:${CPATH:-}
export LIBRARY_PATH=$SP/cuda_runtime/lib:${LIBRARY_PATH:-}
export PYTHONNOUSERSITE=1 CUDA_VISIBLE_DEVICES=5 VLLM_WORKER_MULTIPROC_METHOD=spawn
export XDG_CACHE_HOME=/tmp/ck-eve-natural-infer-cache VLLM_CACHE_ROOT=/tmp/ck-eve-natural-infer-cache/vllm
exec flock /tmp/ck-eve-natural-infer-gpu5.lock python /home/share/user/chenkai/projects/eve/scripts/evaluate_natural_iteration.py "$@"
