# Eve GPU 释放状态与恢复清单

> 2026-11-16 验收补记：Eve 仍只占 GPU0（B0 / 8000）和 GPU2（S1 / 8004），进程自 11-15 14:22 UTC 起未变。GPU1 / GPU3 自 11-16 16:44 UTC 起被同机其他项目的 ComfyUI 占用（非 Eve），GPU4–7 空闲。详见 docs/acceptance_20261116.md。

> 最新恢复状态（2026-11-15 06:26，洛杉矶）：B0 在 GPU0 / 8000、原 S1 在 GPU2 / 8004 已就绪，8188 公网健康检查通过；其他六张 H100 空闲。已落实所列恢复保护，104 项单元与 20 次临时库 HTTP 验证通过，未开训、未换人设或权重、未发布新盲测。完整记录见 docs/inference_restore_20261115.md。以下释放 / 重新分配快照作为时间线保留。

> 重新分配时快照（恢复前，2026-11-15）：用户已重新提供全部 8 张 H100，本轮核验同一主机 GPU 0–7 均 0 MiB、无计算进程。资源已可用，但尚未启动推理或训练。以下释放时间与清单保留为历史；当前下一步依技术方案 V1.1 先做 E1 归因与校准，生产恢复前修复危机路由、fallback 及模型身份校验，详见 docs/opus_progress_review_response_20261115.md。不再以“等待重新分配”为当前阻塞。

核验时间：2026-11-15 12:46:02 UTC（洛杉矶 04:46:02）。按用户要求，项目暂不占用 GPU，后续继续项目时再重新分配资源。

## GPU 状态

主机：120.92.122.178，SSH 别名 ksp-h100-3；hostname：kaic-cb28eeed-f1a3-4277-86e8-8407aa51cf81-0。8 × NVIDIA H100 80GB HBM3。

| GPU | 释放前服务 | 端口 | 释放后显存 | 状态 |
|---|---|---|---|---|
| 0 | B0，qwen35-4b 主聊天 | 8000 | 0 MiB | 已暂停 |
| 1 | P2，eve-pb-candidate 旧实验 | 8005 | 0 MiB | 已暂停 |
| 2 | S1，eve-natural-lora；现有 SG1.3 对比共用权重 | 8004 | 0 MiB | 已暂停 |
| 3 | L1，eve-candidate-1 旧实验 | 8002 | 0 MiB | 已暂停 |
| 4 | F2，eve-candidate-2 旧实验 | 8003 | 0 MiB | 已暂停 |
| 5 | 本次检查时已空闲 | — | 0 MiB | 空闲 |
| 6 | 本次检查时已空闲 | — | 0 MiB | 空闲 |
| 7 | 本次检查时已空闲 | — | 0 MiB | 空闲 |

全部 GPU 利用率 0%，nvidia-smi 无计算进程。停服务前核对了 /proc 中的模型命令、CUDA_VISIBLE_DEVICES 与 vLLM 队列，确认无正在处理或等待的请求；通过对应 tmux 会话 Ctrl-C 优雅停止，没有终止训练，没有删除工件。

这是 GPU 进程与显存释放验收，不是云平台租约退订凭据；未执行关机、删除实例或归还平台配额的控制台操作。当前 GPU 已可供归还。后续不自动恢复 GPU 服务。

## 项目进展与保留内容

C2 已完成 35 步小步训练、独立评测与隔离 HTTP 验证，结果为 validated_not_released。新旧多轮、人设与边界仍有未达标项，未发布新盲测，未替换原 S1。技术调研 V1 已完成，下一步是 R0 错误分类 / 评审校准与 R1 能力 / 精简上下文对照，重新获得 GPU 后再执行模型实验。

持久化项目目录：/home/share/user/chenkai/projects/eve/，位于 /home/share 共享存储。保留：

- models/：S1、C2 及历史导出模型、deployment_manifest。
- saves/：原 S1、C1 / C2 及其他检查点、复制校验。
- data/sft/、data/review_rounds/：版本化训练 / 验证集、32 段抽查及人工保留 / 丢弃结论。
- data/iteration_*/：首次回复、评审原票、准入与失败记录。
- data/eve.sqlite、data/blind_compare.sqlite：真实聊天、固定会话映射与投票，未外发、未删除。
- persona/、configs/、scripts/、web/、docs/：冻结配置、训练 / 推理入口、工程与方案。

停止前后，当前 blind_models.json、第二批 human_review.json、C2 run_state.json 的 SHA256 均一致。核心模型、检查点、数据集与聊天库路径存在已核验；本次未重新遍历大权重内容，完整权重校验沿用各模型的 deployment_manifest 和历史复制验收，恢复时需再次核验。

ck-eve-web / 8188 是 CPU Web 进程，暂保留，页面 HTTP 200；主聊天和所有模型对比的生成请求暂不可用。健康检查报告推理依赖不可用是暂停的预期状态。若云端实例整体回收，网页与 SSH 也将随实例停止；共享存储与实际挂载权限需在新实例重新核验。

## 后续恢复

1. 用户重新分配 GPU 后，确认 SSH 地址、hostname、GPU 型号 / 编号、/home/share 与 /nfs 挂载、环境和模型路径。若实例或卡号变化，先校正现有启动脚本的路径与绑定；不默认旧地址和编号永远有效。
2. 核对模型 deployment_manifest、权重 / 索引完整性及数据哈希。保留原 S1、人工投票和 trial_id=s1-sg13-20261113 的会话映射，不能借恢复操作生成新 trial 或切换 C2。
3. 最小恢复只需要 B0 主聊天与 S1 当前对照，旧拓扑分别 GPU0 / GPU2；旧 P2 / L1 / F2 只在确实要查看对应历史会话时再恢复。
4. 原主聊天入口为 scripts/start_all.sh；S1 入口为 scripts/serve_natural_candidate.sh models/eve_natural_S1，应在 ck-eve-natural-trial tmux 中运行。Web 独立入口为 scripts/start_web.sh。各脚本使用服务器上的绝对项目路径，先核验，不在资源未重新分配时执行。
5. 检查 8000 / 8004 的 /v1/models 与 8188 的 /healthz、/api/status；用隔离数据库做必要 HTTP QA，不向生产聊天或投票写测试内容。确认实际模型、策略、来源、GPU 绑定后，才恢复用户使用。
6. 新实验继续遵守：新训练样本先让用户抽查，机器验证达标后再邀请下一轮匿名盲测。C2 的未达标结论不因恢复而改变。

操作证据在服务器 data/ops/gpu_release_20261115/：before.json、stop_completed.json、release_all_before.json、all_gpus_released.json。记录仅含进程、模型元数据与哈希，不含真实聊天正文。技术方案云端：[Eve AI数字女友方案](https://365.kdocs.cn/l/cqXvckHd5gN4)。
