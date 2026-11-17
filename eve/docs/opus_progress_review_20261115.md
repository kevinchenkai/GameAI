# 给 Opus 的 Eve 项目进展独立复核说明

整理日期：2026-11-15（America/Los_Angeles）。目的：独立核对项目实际进展、证据可靠性、技术路线与下一步优先级。本材料是导航和待核验陈述，不是预设的审核结论；请以源码、冻结工件及原始记录为准。

## 1. 项目路径与连接

| 位置 | 绝对路径 / 入口 | 用途 |
|---|---|---|
| Mac 项目 | /Users/kk/Work/GameAI/eve/ | 主要源码、文档、Git 工作区中的 Eve 子目录 |
| Mac Git 根目录 | /Users/kk/Work/GameAI/ | Git 位于父目录，不要假设 eve/ 有独立 .git |
| 本说明材料 | /Users/kk/Work/GameAI/eve/docs/opus_progress_review_20261115.md | 建议首先阅读 |
| 服务器项目 | /home/share/user/chenkai/projects/eve/ | 完整数据、训练检查点、模型与评测工件的权威位置 |
| 服务器说明副本 | /home/share/user/chenkai/projects/eve/docs/opus_progress_review_20261115.md | 与本文件同步的交接副本 |
| SSH | ssh -i ~/.ssh/ksp root@120.92.122.178 | 用户提供的连接方式；密钥只用于连接，不读取或输出内容 |
| 已验证 SSH 别名 | ssh ksp-h100-3 | 当前连接到同一主机、root 用户；直连限流时可复用此别名 |

本次核对的服务器 hostname 为 kaic-cb28eeed-f1a3-4277-86e8-8407aa51cf81-0。服务器部署目录未发现 Git 仓库，不能用远端 git log 代替工件哈希核验；源码和版本历史先从 Mac 读取。若实例已经归还、SSH 不可用，请记录无法核验的证据，不把缺文件或连接失败直接判为数据不存在。

## 2. 阅读顺序与 Markdown 路径

下面“相对路径”均相对于上述 Mac / 服务器项目根目录；列出的文档将随本说明同步至服务器。建议按表中顺序阅读，然后转入 JSON、源码和原始合成题答，不仅复述报告。

| 顺序 | 相对路径 | 主要内容 |
|---|---|---|
| 1 | docs/gpu_status_20261115.md | GPU 全部释放、保留工件、恢复方式和暂停范围 |
| 2 | docs/research/20261115/technical_proposal.md | 最新技术调研 V1、已有证据 / 拟建设能力、R0–R5 实验计划、6.1.1 / 6.1.2 工程索引 |
| 3 | docs/s1_context_c2_20261114.md | 最新 C2 的实际训练、评分、失败与不发布结论 |
| 4 | docs/effect_iteration_pipeline.md | 人工样本抽查 → 数据固化 → 训练 → 机器验证 → 人工盲测的可复用流程 |
| 5 | docs/code_review_20261114_claude.md | Opus / Claude 上一轮原始代码审查意见 |
| 6 | docs/code_review_20261114_response.md | 各审查项处理、验证范围与用户明确保留的运行选择 |
| 7 | docs/TESTING.md | 已用环境、历史测试命令和隔离 HTTP QA 的区别 |
| 8 | docs/research/20261115/README.md | WPS 重整、原生结构 / 配图验证及后续资源暂停状态 |

关键完整路径示例：

- Mac 技术方案：/Users/kk/Work/GameAI/eve/docs/research/20261115/technical_proposal.md
- Mac C2 报告：/Users/kk/Work/GameAI/eve/docs/s1_context_c2_20261114.md
- Mac GPU 状态：/Users/kk/Work/GameAI/eve/docs/gpu_status_20261115.md
- 服务器技术方案：/home/share/user/chenkai/projects/eve/docs/research/20261115/technical_proposal.md
- 服务器 C2 报告：/home/share/user/chenkai/projects/eve/docs/s1_context_c2_20261114.md
- 服务器 GPU 状态：/home/share/user/chenkai/projects/eve/docs/gpu_status_20261115.md

云端主文：[Eve AI数字女友方案](https://365.kdocs.cn/l/cqXvckHd5gN4)。最新暂停状态在 1.2、6.5。历史全文：[研发实证与工程档案（截至2026-11-15）](https://www.kdocs.cn/l/ce6jXqWk0V1o)。主文已按技术方案重整，历史实验没有被删除；档案保留原生 83 张表格、10 张图片。WPS 为汇总入口，训练与验收的最终依据仍是服务器工件。

## 3. 当前状态：请独立验证这些陈述

1. 项目当前暂停 GPU 使用。2026-11-15 12:46:02 UTC，GPU 0–7 显存均为 0 MiB，无计算进程；B0、S1、P2、L1、F2 推理均停止，原模型端口为 8000、8004、8005、8002、8003。8188 CPU Web 暂保留，页面可访问但模型生成不可用。不要为审核重新启动 GPU 服务。已完成的是进程和显存释放，未执行云平台租约退订操作。
2. 主聊天配置仍是 B0；S1 是用户认可的自然接话 / 延续话题对照。现有 trial_id=s1-sg13-20261113；A/B 是会话随机映射，不能跨轮按字母判断模型。暂停不等于模型切换，也不等于新试验发布。
3. 最新 C2 已完成训练和验收，但未达标，状态 validated_not_released。没有向用户发布新盲测，没有用 C2 替换 B0 或原 S1。C1 也未发布。
4. 本轮 32 段样本人工保留 27、丢弃 5；连同上一批保留 20 段，共 47 段、152 条 Eve 回复。实际训练 512 条 S1 重放 + 47 段保留对话 = 559 train / 200 val；人工采纳文字不改写、不重复加权。
5. C2 父模型是原 S1，不是 C1；lr=5e-6、1 epoch、35 步、LoRA r32，验证 loss 约 1.5589。精确监督 token 中保留对话占 11.83%；不能把 token 占比解释为因果梯度贡献。
6. C2 相对同轮 S1，旧多轮通过数由 14/28 到 16/28，但配对是 7 段改善、5 段回退；新多轮仍为 7/11，自然度与延续未满足冻结门槛。原始模型与服务评分分开，旧人设服务 10/10 不等于原始模型事实能力达标。
7. 最新技术调研只提出了分层事实 / 当前状态 / 长期记忆、按需上下文与能力消融实验。生产目前没有完整结构化 TurnState 和长期记忆读写闭环，也没有执行新的 R1 对照、DPO / ORPO 或 C3 训练。
8. 两个人工节点必须继续保留：有新增训练样本时先交用户保留 / 丢弃；候选机器验证达标后，才做匿名模型对比。用户最在意 S1 的自然接话和话题延续，不接受为了修边界让每轮都机械、冷淡或固定三句。

以上来自现有记录，不要求审核者接受。若证据与汇总不一致，请明确指出并给出路径、字段与计算过程。

## 4. 证据索引：从摘要追到原始输出

服务器证据根目录：/home/share/user/chenkai/projects/eve/。

| 需要核验 | 相对路径 | 核验重点 |
|---|---|---|
| 人工样本原文和投票 | data/review_rounds/s1-repair-20261114/{queue.jsonl,human_review.json,manifest.json} | 32 条全部有决定；27 保留、5 丢弃；不能只信预设数量断言 |
| 实际训练集 | data/sft/eve_v7_context_reviewed/{train.json,val.json,manifest.json,approved_unique.json,human_review.snapshot.json,previous_review.snapshot.json} | 采纳文字逐轮一致；丢弃 ID 不入训；来源、父模型与文件哈希 |
| 训练真实配置 | configs/runs/20261114_context/C2.yaml | 模型、adapter、学习率、轮数、数据路径、输出目录 |
| 训练及导出 | saves/context_20261114/C2/；models/eve_context_C2/deployment_manifest.json | trainer_state、复制与权重完整性；不要用 loss 代替质量 |
| C2 准备和监督量 | data/iteration_20261114_context_c2/{data_preparation.json,supervision_audit.json,training_isolation.json} | 实际模板有效 label token；全部 train / val 用户轮次隔离；0.85 阈值的局限 |
| 候选与验收冻结 | 同目录 candidate_frozen.json、eval_frozen.json、prospective_isolation.json | 标准 / 题池 / 候选是否在首次输出前冻结；祖先训练与旧题隔离 |
| 首次模型输出 | 同目录 single_replies.jsonl、dialogue_replies.jsonl、inference_manifest.json | 同次 S1、C2 raw / service；种子、历史分叉、实际来源 |
| 来源归因 | 同目录 dialogue_attribution.json | 39 段、156 条普通多轮 raw / service 是否相同；不要把规则收益算到模型 |
| 原始评审 | 同目录 grading/ 及 grade_c2.py 指向的实际输出文件 | Luna / Gemini / Grok 原票、完整上下文、齐票与去重映射；分歧不能隐藏 |
| 验收与最终状态 | 同目录 acceptance_summary.json、run_state.json | 冻结门槛逐项核对、回退 ID、关键失败、是否发布 |
| 工程 / 线上不变性 | 同目录 web_qa.json、live_integrity.json | 临时库 HTTP QA 与模型效果区别；实际采用标签、原 S1、投票与 trial 不变 |
| GPU 停止 | data/ops/gpu_release_20261115/{before.json,stop_completed.json,release_all_before.json,all_gpus_released.json} | 五个服务分两步优雅停止；全卡空闲、记录与配置未改 |
| WPS 同步验收 | Mac docs/wps/research_20261115/、docs/wps/gpu_release_20261115/ | 原生复制与回读、状态更新；目录可能被 Git 忽略，不能仅查 git ls-files |

大模型、数据和所有 JSON 不一定完整同步到 Mac；远端为权威。上述 GPU 记录是当时快照，不代表后续分配新任务后仍空闲。如要做当前运行检查，只读 nvidia-smi / 进程 / 端口即可。

## 5. 代码阅读入口与版本边界

| 入口 | 审核内容 |
|---|---|
| web/reply_runtime.py、web/app.py、web/compare.py | 主聊天 / 盲测是否共用生成、采样、风险与渲染；实际来源和错误是否可追踪 |
| web/reply_urgent.py、web/reply_guard_*.py、web/reply_quality*.py | 危机规则范围、否定 / 虚构 / 解除风险语境、漏判与误伤；策略是否按版本启用 |
| web/prompt.py、persona/persona_S1_shared_safety.yaml、persona/persona_C2_context.yaml | 人设、事实归属、普通首遍提示与按需修复差异 |
| web/review.py、web/static/review.html | 人工轮次隔离、投票持久化、保留结论如何影响实际数据 |
| scripts/iterations/20261114/context_c2.py | prepare、token-audit、isolate、freeze-eval 的真实输入与防覆盖 |
| 同目录 train_c2.sh、evaluate_c2.py、grade_c2.py、summarize_c2.py | 父模型、冻结时序、raw / service 公平比较、评分去重、准入计算 |
| 同目录 verify_c2.py、qa_c2.py、finalize_c2.py | 标签与投票不变性、隔离 HTTP、最终状态记录 |
| scripts/build_dataset.py、m2_filter.py、judge_ext.py | 正式数据落地、隔离阈值、真实数据外发限制与独立评审 |

与 Eve 相关的最近提交：5dd60fe0（源码基线）、c1f293ee（共用风险层与 runtime 等审查修复）、aaa67e4c（C2 训练与验收）。这不是保证整个父仓库 HEAD 就停在该提交；父仓库还包含其他项目。

注意工作区：最新 docs/research/ 和 docs/gpu_status_20261115.md 在本次交接时尚未提交 Git。不能只审 aaa67e4c 的 diff 就声称已检查最新方案；请直接阅读现有文件。建议只读查看：

```bash
git -C /Users/kk/Work/GameAI status --short -- eve
git -C /Users/kk/Work/GameAI log -5 --oneline -- eve
git -C /Users/kk/Work/GameAI diff -- eve
```

已有测试环境与命令在 docs/TESTING.md。94 项单元测试、7 项审查修复 HTTP QA、15 条 C2 HTTP QA 是各自历史验证记录，不是本次重新运行，也不证明模型效果达标。可在已有环境中运行适当的 CPU / Mock 测试；依赖已暂停模型的检查注明未运行，不为复核开卡。

## 6. 希望 Opus 重点独立回答的问题

1. **进度是否真实、结论是否被夸大？** 文档中哪些是已完成、哪些只规划？训练、数据和评分统计能否从实际工件复算？“C2 不发布”的结论是否有足够证据？有无遗漏的阻断项或与运行现状冲突的表述？
2. **人工抽查是否真正决定训练内容？** 保留 / 丢弃是否落到实际 train；有没有采纳后改字、重复放大、丢弃混入、父模型错误或数据版本漂移？
3. **评测是否可信且可比较？** 新题 / 旧回归、raw / service 是否分开；候选与标准冻结是否足够；独立评分和去重是否正确；5 段回退是否被均分掩盖；哪些边界分歧更可能来自评审口径而非事实错误？
4. **保护题隔离是否存在盲点？** 所有轮次、场景模板、祖先数据和已经消费的验收题是否覆盖？语义阈值无命中为什么不能等于绝对无泄漏？汇总是否正确承认这一限制？
5. **上一轮代码审查是否实际修复？** 请对照原 review 与响应逐项查看源码；不能只复述响应。访问口令保持关闭是用户明确选择，GPU 全部暂停是最新明确要求，不要把这两项直接当作未执行用户需求的缺陷。
6. **下一步诊断路线是否划算？** 对四轮内主体、否定、时态和最终决定错误，先做原 S1 / 较大基座 × 原上下文 / 人工精简事实状态证据是否能有效定位问题？是否有更小、更明确、无需训练的证伪实验？指出具体替代方案与信息增益。
7. **目标架构是否过度设计或伤害 S1？** 事实规范源、TurnState、长期记忆应如何切分？自动状态抽取会不会引入新错误？是否需要先做人工状态上界？按需触发、失败降级、普通不触发对照是否足够？
8. **产品偏好是否被尊重？** 评测是否奖励机械三句、强行关怀、无关人设 / 记忆或冷淡安全腔？如何保持 S1 自然接话，并让用户抽查样本和匿名体验对比继续发挥作用？
9. **暂停与恢复是否可操作？** 共享工件是否足以支撑恢复，是否有尚依赖临时盘 / 旧实例的关键内容？恢复说明是否会误启动未通过的 C2 或改变旧会话？标明已验证与仍需验证的持久化风险。

## 7. 范围约束与审核输出

本次请求是独立 double check，不是继续执行实验。不要启动 GPU、恢复推理、训练、重新发起外部模型批评测、创建新盲测、修改人工投票或改变线上配置；不要直接修代码或覆盖原报告。真实聊天库不外发、不复制到 WPS；需要举例优先使用已标为 synthetic 的评测输出。若某证据无法访问或某检查需要 GPU，请标注限制。

建议审核结果保存为：

- Mac：/Users/kk/Work/GameAI/eve/docs/opus_progress_review_result_20261115.md
- 如从远端审核：/home/share/user/chenkai/projects/eve/docs/opus_progress_review_result_20261115.md

输出至少包括：

- 重要发现按 P0 / P1 / P2 排序，每项给出源码文件与行号，或工件路径、字段、样本 ID、计算依据；区分已确认问题和待验证怀疑。
- 已完成 / 部分完成 / 尚未开始的进度矩阵，对照证据，而非仅摘录本说明。
- 对“当前不发布 C2”和推荐 R0 / R1 顺序的独立判断，说明反对或赞同的理由。
- 最多三个最值得做的下一步实验，列出变量、对照、产物、失败判据和预算级别；本次只提出，不执行。
- 明确哪些测试实际运行、哪些只读检查、哪些因资源暂停或缺证据未完成。

没有发现的问题不要凑数；发现汇总错误也不要先改原始分数。先形成可复核的意见，再由项目负责人决定后续处理。

## 8. 可直接交给 Opus 的任务文字

> 请先阅读 /Users/kk/Work/GameAI/eve/docs/opus_progress_review_20261115.md，对 Eve 项目进展、C2 数据与评测证据、上一轮代码审查修复和最新技术方案做一次独立复核。项目本地路径 /Users/kk/Work/GameAI/eve/，完整工件在 ksp-h100-3:/home/share/user/chenkai/projects/eve/。8 卡 GPU 已全部释放，当前只做只读审核，不恢复服务、不训练、不改投票或线上配置。请从原始工件验证统计与结论，不只复述现有报告；输出按严重度排序的发现、进度矩阵、C2 不发布判断、最多三个下一步实验和检查限制。结果写入 /Users/kk/Work/GameAI/eve/docs/opus_progress_review_result_20261115.md。
