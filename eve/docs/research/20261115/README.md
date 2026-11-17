# Eve 技术方案调研 V1.2

完成日期：2026-11-15；2026-11-16 完成整体验收，结论为有条件通过，见 [acceptance_20261116.md](../../acceptance_20261116.md)。此次交付是技术调研、目标架构与实验计划，没有启动新训练或新盲测。

主文云端原链接：[Eve AI数字女友方案](https://365.kdocs.cn/l/cqXvckHd5gN4)。保存路径：01.个人项目文档 / 02.游戏AI与H3 / Eve AI数字女友方案.otl。

历史全文：[Eve AI数字女友方案—研发实证与工程档案](https://365.kdocs.cn/l/ce6jXqWk0V1o)（内容截至 2026-11-15），位于同一云端目录。通过官方同盘复制保留 528 个正文块、83 张原生表格、10 张图片；正文规范化结构完全相同，图片像素逐张一致。主文原文件 ID、链接和原生标题保留。

本次主文整理为 7 个一级目录、39 个章节标题、2 张图片；最深三级，标题无重复。调研初版 20 张表格，GPU 归还更新为 21 张，Opus 复核修订后为 23 张。21 个不同的外部 / 文档链接已核对原生属性，两张图在云端与本地像素一致。表格和目录通过原生块回读验收，不能仅凭 Markdown 导出判断图片是否存在。

文件：

- [technical_proposal.md](technical_proposal.md)：完整可维护研究稿，含引用与配图。
- [assets/architecture-proposed.png](assets/architecture-proposed.png)：拟议目标架构；虚线能力待验证。
- [assets/human-evaluation-pipeline.png](assets/human-evaluation-pipeline.png)：训练前人工样本抽查、机器达标后人工盲测。
- [image_prompts.json](image_prompts.json)：最终两张图的完整提示词、生成来源；使用内置 image_gen，没有 CLI / API 回退。横版流程图初稿未选用，最终选用箭头更清晰的竖版。

最新顺序：E1 / R0 先去重归因、实际 system 事实覆盖、身份 / 温情边界与评审校准；E2 用已有 B0 / S1 做独立理解探针与自然生成的多 seed 对照；E3 按归因决定事实 / 人工状态上界。较大基座仅作失败子集可选组，自动状态、训练和长期记忆后置。S1 仍为自然接话基准；C2 未发布，原 trial 映射不变。

资源时间线：2026-11-15 先释放、再重新提供 8 卡；随后按要求恢复 B0（GPU0）与原 S1（GPU2），公网健康检查通过。2026-11-16 验收时 GPU1 / GPU3 被同机其他项目占用，GPU4–7 空闲。所列风险路由、失败 / 历史隔离和 S1 身份保护已经部署，104 项单元与 20 次隔离 HTTP 验证通过；没有训练或新盲测。详见 [GPU 状态](../../gpu_status_20261115.md)及[恢复记录](../../inference_restore_20261115.md)。

Opus 复核原文为 [审核结果](../../opus_progress_review_result_20261115.md)，本次逐项核对为 [审核回应](../../opus_progress_review_response_20261115.md)。[audit_opus_feedback.py](audit_opus_feedback.py) 是可复核的只读 CPU 审计脚本，读取合成实验工件和两个 adapter，不调用推理或评审、不读取真实聊天库。496 个 LoRA 张量都有变化，不能以 loss 接近宣称没有更新；当前仅未证明稳定收益。精确交往日期缺实际 system 的归因已纠正。C2 首次报告附加更正，原票与分数不改。

维护时同步更新研究稿与 WPS 现状，不覆盖历史首次分数。完整 native 快照、预检、写入与回读结果保存在被 Git 忽略的 docs/wps/research_20261115/。WPS 在创建时会将代码块 NBSP 规范为空格，并按比例精算图片展示高度；仅对这两种已核对显示差异做归一化，其余原生结构逐项匹配。

2026-11-16 整体验收：对照实际代码与线上状态修正了 GPU 占用、runtime 改动、仅 Mac 路径、档案名称与入库状态。恢复修复已部署但尚未提交 Git；危机路由对改写说法仍有漏检，建议并入 E1。WPS 预检与回读保存在 docs/wps/acceptance_20261116/。
