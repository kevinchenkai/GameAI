# 给 Claude Opus 5.5 的开工提示词

```text
Claude 你好，KK 已确认启动 Star Fighter 2 的 M0.5 美术打磨。请现在开始独立评审和模拟侧验证，五类模型首版已在共享目录，可直接检查。

工作目录 GameAI 仓库下的 starfighter2 目录。先读 docs/M0_5.md、docs/M0.md、docs/design/review-round-08.md 的 D 节和 src/sim/data/catalog.ts。基线是 GameAI main 的 5e4e9210。Codex 负责 Blender 建模、GLB、Three.js 接入、机库和截图回归。

你的第一项交付是可复跑的检查。请用现有八轮脱敏样本、pressure、hold8 和机器人，统计 drone、dart、turret、mine、core 每类峰值、同屏组合和最拥挤的 tick。区分快照在场和屏幕可见。核对无人机先开火后移动、炮台中心发射、两舰供能器位置和遮挡窗口。M0 快机目前只造成接触伤害。不要把 50–55 秒累计刷出的六架快机当作六架必定同屏。

第二项交付是 docs/design/review-m0-5.md。复核五类资产的三角面、同屏批次、枪口偏差、灰度识别、危险色、独立受击和 GLB 失败回退。请打开 docs/tech/units-v1/lineup.png 和 compare.png，并在默认版对比 ?units=legacy。重点复核快机缩小后能否看清、浮雷在舰体前后的轮廓，以及炮台转实。新增峰值帧后，新资产含支座的峰值为 6412 面、最多 4 批。计入首舰实绘 21394 面，请区分炮舰估算上界和实绘值。重点看第八轮 2858–2872、3350–3363、hold8 2218–2330、pressure 2932–2935 和 50–58 秒。尚无截图或设备证据的项目标明待测，不推断通过。

可以新建 tools/sim 和 tests/sim 下的独立检查文件。请只改这些文件及自己的评审文档。保持 m0、模拟 0.2.0、接口 0.3.0、计分、输入和回放不变。在当前 main 协作，不开 worktree，不改 Codex 的文件，不提交、不推送、不部署。

完成后请回传文件路径、复现命令、实测数据、阻塞项、建议项和待真机项。每个阻塞项都附回放名、tick、预期与实际结果。
```


## 第一批修订后的复核提示词

```text
Claude 你好，第一轮反馈已处理。请先读 docs/M0_5.md 的评审修订部分和 docs/tech/units-v1 下的 mine-review.png、hits.png、vision.png。请复核 B1、E1–E3、S1、S2、S5、S6，在 docs/design/review-m0-5.md 追加结论。

用 npm run art:check -- --units 核对同组 395 个时刻、两种纵深的程序化对照。默认纵深浮雷 P10 4.25，低于 3 的样本由 45/148 降至 2/148。请特别看 r1 170、hold7 2343 与第四锁窗口。

pressure 294 实绘 6412 面。i1 600 实绘 5090 + 首舰 16304 = 21394 面。你工具里的 21502 是按第二舰 16412 面取的保守上界，请保留上界含义并标明舰型。炮台本体 652，含支座 780。

请按阻塞、建议、待真机回复，暂缓炮舰 LOD 和环境扩展。继续 main 协作，保持模拟、接口、玩法与回放不变，不提交、不部署。
```
