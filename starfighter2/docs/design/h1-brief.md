# H1 · 五段 H5 试玩与独立复核

KK 已确认 [D1–D4 全 A](stages-02-03-decisions.md)。执行 [v0.2](stages-02-03-v02.md) 的 H1。Codex 负责所有运行代码和 H1 自测。Opus 与 Neon 独立复核，直接在主干协作。[Opus](review-h1-opus.md) 与 [Neon](review-h1-neon.md) 已完成首轮独立评审。以下为本地第二版，等待真机试玩。

入口为 Vite 开发服务的 `/h1.html`，只面向片段试玩。查询参数 `clip` 为下表 ID，回放用局部 tick，原关卡时刻 = 局部 tick + 偏移。独立用例从完整机体重新开局，首段和末段不继承前波伤害或锁。A 是主方案。

| 场景 | A 的 levelId | B 的 levelId | 偏移 |
| --- | --- | --- | ---: |
| 两排换线 | h1-gates | — | 1079 |
| 双锚取舍 | h1-anchors | h1-score | 2159 |
| 破冰犁含护卫 | h1-breaker | — | 8999 |
| 录点与回扫 | h1-echo | — | 0 |
| 冕蚀含护卫 | h1-eclipse | h1-sealed | 8999 |

## KK 试飞与定位

运行 `npm run dev` 后打开 [试飞页](http://localhost:5174/h1.html?lang=zh)。局内拖动、抬指齐射，键盘可用方向键或 WASD 加空格，P 或 Esc 暂停。暂停和结算可导出、载入后回看、拖动时间轴、接管或切到另一版本跑同一段输入。接管后重新录制后续输入。对照至原输入耗尽或另一组先损毁即结束。没有输入的后半段不能据此推算。

建议先盲玩，再用下表复查。链接中的 `at` 按**原关卡 tick** 计，和正式版回放链接的秒数不同。单用 `at` 是从片段起点静止推进，若中途损毁则停在损毁处。加 `sample=1` 使用同一组普通键盘输入，可以拖动整段。暂停面板收起时点右下角「展开」。

| 看什么 | 直达复核画面 |
| --- | --- |
| 第一排预告与第二排错位 | [t1185](http://localhost:5174/h1.html?clip=h1-gates&at=1185) |
| 同波双锚，比较第一排和补射 | [联动 t2912](http://localhost:5174/h1.html?clip=h1-anchors&sample=1&at=2912) · [纯得分 t2912](http://localhost:5174/h1.html?clip=h1-score&sample=1&at=2912) |
| 护卫撤场后的首次三齿、第二排露核 | [t9288](http://localhost:5174/h1.html?clip=h1-breaker&sample=1&at=9288) · [t9420](http://localhost:5174/h1.html?clip=h1-breaker&sample=1&at=9420) |
| 已经横移，第二发仍瞄准旧位置 | [t462](http://localhost:5174/h1.html?clip=h1-echo&sample=1&at=462) |
| 同一时刻看右核能否继续锁定 | [连续 t9428](http://localhost:5174/h1.html?clip=h1-eclipse&sample=1&at=9428) · [闭甲 t9428](http://localhost:5174/h1.html?clip=h1-sealed&sample=1&at=9428) |

## h1.2 评审修订

本节更新 v0.2 的 H1 试飞参数。原报告保留为修改前的证据。首轮默认仍用联动锚与连续拆核，B 仅供对照。

| 问题 | 本轮改动 | 复查依据 |
| --- | --- | --- |
| 贴近炮口能让敌人停火 | 闸翼和破冰犁只要玩家在炮口下方就发直弹。录针和冕蚀按原录点是否在炮口下方判定，两发之间不再看玩家当前位置 | t9230 起飞至 (240,240) 停住，破冰犁命中 2 次，冕蚀命中 3 次。教学闸翼在 y=240 的共同安全站位由 437 降至 182，和 y=300、600 一致 |
| 镜鳐引诱与旧弹错位 | 镜鳐入场时复制录针保存的旧位置，根据弹程算翻面时机，之后不追踪。先击毁录针则走普通弧线。取样时短暂连线，用小横点表示待发或还未飞过旧点的弹 | [t560](http://localhost:5174/h1.html?lang=zh&clip=h1-echo&sample=1&at=560) 可见两发和旧点。原地取样 x=240，四个测试高度的射击与危险站位交集均为 x=231…249。y=600 在 T+150…198 回中追击会挨一发，等到 T+203 回中则避开 |
| 闸翼预告和冰锚遮挡 | 移除入场括弧与配对暗码。得锁时短暂连线 12 tick，对应闸翼和机前弹出现亮紫标记。优先画先射组的长箭，稍后组先亮短炮槽。数字靠外显示，靠近战机、准星和实弹时让位 | [t2835](http://localhost:5174/h1.html?lang=zh&clip=h1-anchors&sample=1&at=2835) 前方 9 发。[t2912](http://localhost:5174/h1.html?lang=zh&clip=h1-anchors&sample=1&at=2912) 各 6 发。机前统计截至机心后 16 px，实际清弹和碎晶计分仍覆盖全组在途弹 |
| 拆核加分飘到另一侧 | 停火与 +200 合在对应侧舰体上方，预留 54 tick。闭甲对照在存活侧外置剩余秒数、进度条和开甲提示 | [左炮停火 t9402](http://localhost:5174/h1.html?lang=zh&clip=h1-eclipse&sample=1&at=9402) · [右核闭甲 t9428](http://localhost:5174/h1.html?lang=zh&clip=h1-sealed&sample=1&at=9428) · [重新开放 t9558](http://localhost:5174/h1.html?lang=zh&clip=h1-sealed&sample=1&at=9558) |
| 破冰犁尾声多亮一排、折刃贴壁难认 | 挡住撤离后才会开火的第 13 次预告。中间三齿指示让开核心。压暗冰壁，提亮折刃内沿 | 漏杀保留 12 排，末排 t10500，t10554…10559 不再空亮。[折刃 t2260](http://localhost:5174/h1.html?lang=zh&clip=h1-anchors&sample=1&at=2260) |

**两处分歧的处理。** 先不挪 t2856 / 2868 两排。Opus 的延迟代理在原节拍下，早拆 A 相比同输入得分锚平均少受击 0.8 次。拉远时只剩约 0.1 次。本轮先验证视觉分层。B 的闭甲仍按被拆侧空过一轮计时，保留原始对照。暂不采用封顶 120 或延长极短闭甲的两种相反建议。

**下一轮。** 请 KK 静音盲玩双锚、录点与双核，记录能否预判哪排弹会被清除、能否判断补弹何时通过、能否说出哪侧停火。H2 排波时按固定时刻填补破冰犁早杀后约 13.7 秒的空场，复算 x=252 的 7 px 站位，制作模型时再拉开破冰犁炮槽与核的纵距。当前不追加击杀触发波。

## 已验证和待验

- 片段用独立的契约 `0.7.0-h1`、新模拟版本 `h1.2`。首轮 `h1.1` 回放按旧规则重放、跳转和接管。输入走原有模拟、录制和逐秒校验。正式入口不载入 H1，试飞页也不写正式最高分。H1 使用原撞击分类和独立的 `EntityView.h1.role`，按组号或炮组 ID 归属弹幕。回放首帧为局部 tick 0，首个入场事件不漏拍。非零起点的片段包括开头、结束两次边界处理，录制长度比整秒差多一个 tick。
- H1 使用 Three.js 几何简模、雨燕和已有音效，武器从 I、II、IV、I、IV 起步，击毁从零起算。不可从这些起点推断完整两关的升级时刻。正式三关抽屉、180 秒完整波次、Blender 资产和音乐调度留待后续。未上线，未打包 APK。
- 68 项 H1 测试（含 Opus 的 28 项复核和 4 项读屏测试），含无敌或改伤害的机制夹具和独立的普通模式键盘路线。后者七种配置均三格机体结束。联动与得分锚同输入分别 2420 / 2300 分，差 12 发碎晶。冕蚀同输入 t9396 先拆左，A 于 t9475、B 于 t9642 拆右。差 167 tick 是这条路线的差值，不能当成固定闭甲时长。样例并未证明哪一组更适合新手。
- 桌面 Chrome / WebKit 跑过 H1 的选择、暂停、导出、载入、接管和对照。旧版 61 份文件共 5064 个逐秒哈希、六条机器人基准一致。浏览器尺寸验证只覆盖布局和程序路径，不代表已通过真机读屏、发热、手抖、难度或首玩验证。
- 首轮四个预期失败用例已改为正常断言。七种配置各 12 组随机输入，经重放、5 处跳转及克隆分支全部一致。7 份改动前的 H1 键盘样例也按旧版哈希复现。

```sh
# 在 starfighter2/ 下执行。浏览器工具使用系统临时目录，结束后自动清理。
npx vitest run tests/sim/h1.test.ts tests/sim/stages-review.test.ts tests/engine/h1-feedback.test.ts
npx tsx tools/sim/stages-review.ts echo    # 可换 gates、anchors、breaker、eclipse、replay
npx tsx tools/art/h1-browser.ts
npx tsx tools/sim/m1-final-review.ts compat
# 可选，生成一份普通键盘样例供逐拍核对
npx tsx tools/sim/h1-samples.ts h1-eclipse > /tmp/sf2-h1-eclipse.json
npm run sim:replay -- /tmp/sf2-h1-eclipse.json
```

## 首轮分工存档 · Claude Opus

KK 已选 D1–D4 全 A，启动 H1。请阅读 starfighter2/docs/design/h1-brief.md 和 stages-02-03-v02.md。你负责五段 H5 简模的独立模拟复核。先按表写期望，用现有 createSim / createRecorder / jumpTo / runReplay 接入，对照 src/sim/data/h1.ts 和 src/sim/h1.ts 独立实跑。区分本地 tick 与原关时刻。请只新增 tools/sim/stages-review.ts、tests/sim/stages-review.test.ts、docs/design/review-h1-opus.md。不要修改运行代码或契约。

复算 y=300/600 的站位扫描与 15/24 tick 延迟、手抖换线、早拆与双拆、补射前后清弹归属、破冰犁首两排、录点与第二发、左右先拆、同拍双拆、撤离、闭甲跳转及旧回放。请单列从开局累计击毁与 H1 独立开局的升级差异。A/B 用同输入与自适应路线分开。报告先区分理论、代理、真人，列出阻塞、最小反例 tick、修正与验收。不把 H1 当完整两关。本轮不做 APK，H5 冻结后再由你接手。

## 首轮分工存档 · Gemini Neon

KK 已选 D1–D4 全 A，启动 H1。请阅读 starfighter2/docs/design/h1-brief.md、stages-02-03-v02.md。你负责手机读屏与体验独立验收。先据 v0.2 设计观察表，在本机开发服务 /h1.html 实测。只新增 docs/design/review-h1-neon.md，截图只留关键帧与失败帧，不改代码与资产。

静音、无额外讲解下看 320×568、375×817、390×844、402×714 和桌面。重点审三齿换线、折刃转向、锚与弹排的关联、录点误读、双核左右独立停火、闭甲是否像操作失效。对比 A/B 并给出关键 tick、遮挡和最小修正。区分真实浏览器画面、设计推测和仍需真机的结论。不要求 H1 简模达到 Blender 定稿质量，不做 APK。
