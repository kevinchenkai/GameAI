# Eve 测试与运行环境

## 2026-11-16 整体验收复查

在服务器 CPU 上重跑全部单元检查，104 项通过：

```bash
ssh -i ~/.ssh/ksp root@120.92.122.178 'cd /home/share/user/chenkai/projects/eve && CUDA_VISIBLE_DEVICES="" PYTHONDONTWRITEBYTECODE=1 /nfs/envs/vllm-0.30/bin/python -m unittest discover -s tests'
```

重新运行 scripts/verify_serving_identity.py models/eve_natural_S1，verified=true。用 20 条合成句子直接调用 web/reply_urgent.urgent_reply，19 条有预期的通过 15 条；漏检集中在改写说法，第三人称求助的回复对象不对。探测脚本与结果在 docs/wps/acceptance_20261116/，详见 docs/acceptance_20261116.md。Mac 本机缺 fastapi，涉及 Web 的 2 个测试模块无法导入，以服务器结果为准。tb 跳板机能读项目 NFS 目录，但读不了 root 属主的权重，身份校验要在 ksp 上运行。

## 2026-11-15 推理恢复验证

恢复前在服务器 data/ops/inference_restore_20261115/stage/ 的独立源码副本执行全部单元检查，104 项通过；包括失败重试不写孤立轮次、历史 fallback 隔离、事务回滚、共用风险作用范围及 S1 工件错配。生产聊天库和投票未被测试写入。

真实 HTTP 恢复验证使用脚本 scripts/qa_inference_restore.py：临时 Web 8191 与临时数据库，20 次响应通过，涵盖真实断依赖返回 503 / 零写入、恢复后重试、5 组主聊天 / 对照风险一致性及 4 组普通 / 引用 / 否定语境走模型。依赖已恢复的 B0:8000 与 S1:8004。报告为 data/ops/inference_restore_20261115/http_qa.json，不覆盖下述旧 QA。

主网页 JavaScript 通过 node --check；本轮未重新完成 Mac Chrome 全量视觉和输入法验收。S1 启动校验详见 configs/serving/S1_identity.json、scripts/verify_serving_identity.py，测试日志、权重与进程绑定证明见该 ops 目录。本轮改变了风险和降级源码，旧 C2 的冻结成绩不替这版运行时证明效果。

## 历史验证与环境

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
