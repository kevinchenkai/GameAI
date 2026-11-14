# Eve 测试与运行环境

完整测试在 ksp-h100-3 的现有 vLLM 环境运行，不使用系统 Python，不向共享环境安装依赖：

```bash
ssh ksp-h100-3 'cd /home/share/user/chenkai/projects/eve && /nfs/envs/vllm-0.30/bin/python -m unittest discover -s tests -v'
```

2026-11-14 实测 94 个测试通过，包含 `test_review_rounds.py` 与 `test_service_routing.py`。环境可导入 fastapi 0.136.3、httpx 0.28.1；没有因 review 提到缺依赖而改装共享环境。单元测试使用临时数据库或显式替换数据目录，模型请求使用 MockTransport。

真实 HTTP 检查（使用服务器现有 S1 推理，临时 Web 端口 8191、临时主聊天与盲测数据库）：

```bash
ssh ksp-h100-3 'cd /home/share/user/chenkai/projects/eve && /nfs/envs/vllm-0.30/bin/python scripts/qa_code_review_http.py'
```

本次检查 7 条回复：两组主聊天 / 盲测危机响应一致，三条虚构 / 普通切菜 / 风险解除走模型。检查不会向生产聊天、投票或训练抽查写数据；进程退出时关闭临时 Web。`http_qa.json` 在 `data/ops/code_review_20261114/`。

数据过滤影响审计（只读冻结 v1，通过源 ID 关联记忆元数据，不改写训练文件）：

```bash
ssh ksp-h100-3 'cd /home/share/user/chenkai/projects/eve && /nfs/envs/vllm-0.30/bin/python scripts/audit_memory_filter_review.py'
```

部署回读：`scripts/verify_review_deployment.py` 核对服务健康、口令保持关闭、旧标签 / trial 配置和队列 SHA、主聊天迁移前后条数，以及新增 rule_id 列；不读取 HTTP 聊天响应正文，不向生产创建测试会话。备份只留在服务器 `data/ops/code_review_20261114/`，不进 Git。

历史评测依赖当时的源代码、人设、配置、权重和采样，不能只凭旧 policy 数字复现旧分数。修复前源码回退点为 `5dd60fe`；今后的完整服务评测应使用 `reply_runtime.generate_reply()`，原始权重评测仍单独记录。
