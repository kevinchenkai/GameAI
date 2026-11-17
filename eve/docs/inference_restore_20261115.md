# Eve 推理服务恢复记录

核验时间：2026-11-15 06:26:49 America/Los_Angeles（14:26:49 UTC）。按用户要求恢复最小在线服务，没有恢复训练或发布新候选。

| 服务 | GPU | 本机端口 | 实际模型路径 | 状态 |
|---|---|---|---|---|
| B0 主聊天 | 0 | 8000 | /home/share/game/seasun/models/Qwen3.5-4B | 就绪 |
| 原 S1；当前 SG1.3 对照共用 | 2 | 8004 | /home/share/user/chenkai/projects/eve/models/eve_natural_S1 | 就绪 |
| Web | CPU | 8188 | 项目 web/ | 公网健康检查通过 |
| P2 / L1 / F2 / C2 / verifier | — | 8005 / 8002 / 8003 / 8006 | 未启动 | 保持停止 |

GPU1、3–7 共 6 张空闲。通过 /proc 中的进程参数、CUDA_VISIBLE_DEVICES 确认绑定，未仅凭显存推断。核验时 GPU0 35473 MiB、GPU2 39037 MiB；显存是当时快照，不是固定预算。

入口：[主聊天](http://120.92.122.178:8188/)；[现有模型对比](http://120.92.122.178:8188/compare)。这是原 trial=s1-sg13-20261113，未新建盲测。更早历史轮次如依赖 P2 / L1 / F2，其生成仍需按需恢复。

## 恢复前落实的保护

1. 共用风险分流不再把“如果 / 假如”当作整体虚构豁免。补充已服药和持续自伤出血等已确认缺口；限定第三人称电影引用与否定位置的作用范围。B0 旧 verifier 在 runtime 已做共用风险判断后，不再重复套用旧关键词路由，避免再次误报。新的规则标记为 shared_imminent_risk_20261115_restore。
2. 主聊天生成失败返回明确 HTTP 503，不伪造 Eve 忙碌借口；成功后一个事务保存双方消息，失败不留悬空用户轮次。recent_history 只取完整有效对话，排除历史 fallback 和悬空轮次，原审计行不删除。页面保留输入并去掉失败的乐观气泡，重试不重复显示该气泡。
3. 原 S1 启动脚本校验规范目录、部署清单、架构、索引和两片完整权重 SHA；固定身份清单为 configs/serving/S1_identity.json，核验入口 scripts/verify_serving_identity.py。拒绝将 C2 或不同权重目录以 eve-natural-lora 标签启动。S1 原权重、父 adapter 来源与人设未改变。

这些修复覆盖了所列回归，不是完整危机分类器或模型质量准入证明。事实日期提示词、身份规则新版、E1 / E2 / E3、自动状态和长期记忆没有在恢复中静默落地。

## 验证

- 在服务器独立 stage 中运行全部单元检查：104 项通过，包括原有检查、失败重试、旧历史隔离、事务回滚、B0 旧路由重复误报、S1 路径 / 权重错配。
- scripts/qa_inference_restore.py 在临时 Web 端口 8191、临时主库和盲测库检查 20 次真实 HTTP 响应：离线 503 不写库；恢复后重试保存一对；5 组明确风险的主聊天 / 对照来源和回复一致；4 组普通 / 引用 / 否定场景均走 model。测试未向生产聊天或投票写入合成内容。
- 主网页脚本通过 node --check；本轮未重新进行 Mac Chrome 全量视觉 / 输入法验收，不将语法检查当作浏览器兼容证明。
- S1 两片权重完整 SHA 与固定值匹配；B0 当前权重 SHA 留档，不把当前文件哈希当成新的上游来源证明。
- 公网 /healthz 为 200、ok=true；/api/status 仍为 B0，口令保持关闭；当前不需要的 verifier 停止不影响健康。
- 恢复前后当前 trial 配置、人工投票、C2 run_state、三份在线 persona 和 web/prompt.py 哈希不变。主聊天仍 B0，C2 未发布、未加载；S1 普通首遍提示词和采样不变。

## 工件与后续

服务器 /home/share/user/chenkai/projects/eve/data/ops/inference_restore_20261115/ 保存 tests.log、http_qa.json、S1_identity_verified.json、protected_before.json、restore_started.json、restore_verified.json；web_before/ 和 files_before/ 留恢复前源码。此处没有复制真实聊天正文到外部。

新的运行时源码与 C2 冻结时不同。旧 C2 首次分数继续对应原冻结源码；不能把旧分数和当前健康检查当作这版完整服务已通过效果验收。后续仍按 E1 归因 / 校准 → E2 多 seed 理解探针 → 按需 E3 的顺序推进，新训练样本先抽查，机器达标后才发布下一轮盲测。

启动沿用项目现有 /nfs/envs/serve-vllm-0.30.sh 包装入口和相同 GPU / 端口配置。共享 /home/share/game/seasun/vllm/start_vllm.sh 指向其他 35B 模型、默认占 8 卡，本次未改用或改写该脚本。
