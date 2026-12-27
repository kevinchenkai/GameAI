# H2.1 · 冰彗裂谷与日冕回声整关试飞

KK 确认两关同时排波。接续 [联合策划 v0.2](stages-02-03-v02.md)、[D1–D4 全 A](stages-02-03-decisions.md)、[H1.2 第一轮真机复盘](../replay/h1.2/round-01/README.md)。本次把 H3 的整关排波提前，与 H2 冰关同批交付。精模、正式机库、成绩和发布仍分阶段做。

## 本地试玩与复核

在 starfighter2 目录用 `npm run dev` 启动。已有开发服务时直接打开下列链接。

| 关卡 | 手机实玩 | 无伤键盘输入回看，可拖动和接管 |
| --- | --- | --- |
| 02 冰彗裂谷 | [中文](http://localhost:5174/h2.html?level=ice&lang=zh) · [English](http://localhost:5174/h2.html?level=ice&lang=en) | [双锚 t2829](http://localhost:5174/h2.html?level=ice&lang=zh&sample=1&at=2829) · [偏移门 t6045](http://localhost:5174/h2.html?level=ice&lang=zh&sample=1&at=6045) · [早拆 t9480](http://localhost:5174/h2.html?level=ice&lang=zh&sample=1&at=9480) · [纯主炮 t10499](http://localhost:5174/h2.html?level=ice&lang=zh&sample=1&cannon=1&at=10499) |
| 03 日冕回声 | [中文](http://localhost:5174/h2.html?level=corona&lang=zh) · [English](http://localhost:5174/h2.html?level=corona&lang=en) | [合弦 t2255](http://localhost:5174/h2.html?level=corona&lang=zh&sample=1&at=2255) · [浮升 t2533](http://localhost:5174/h2.html?level=corona&lang=zh&sample=1&at=2533) · [双桩 t7683](http://localhost:5174/h2.html?level=corona&lang=zh&sample=1&at=7683) · [分侧停火 t9412](http://localhost:5174/h2.html?level=corona&lang=zh&sample=1&at=9412) |

- 关卡 ID 为 `ice`、`corona`，模拟 `h2.1`，回放契约 `0.8.0-h2`。各 10800 tick。沿用 H1 的 Three.js 简模和浮层管线。H1 短片、M0、M1 保持各自的入口和版本。试飞不写正式成绩。
- 每关从三格机体、一级武器开局。选关、暂停、重开、回放导出、导入、接管均在 H2 页完成。冰关实玩通关后可主动点下一关。请先导出再切关。回放观看结束不能推进。手机新录制导出含 `trialFrames`，记录活动期间 rAF 平均 FPS、P95、峰值及前 100 次 ≥25 ms 间隔，间隔对应起始 tick。回看、接管不冒充完整真机数据。文件放在 `docs/replay/h2.1/round-01/`，同名文件按 take 分开。
- 启动页和 HUD 为试飞专用。当前只有通用雨燕需要异步加载，敌机与景物由程序绘制。先实测读屏、节奏和早杀，后续再验收分关 GLB 的加载释放、全屏正式机库、旧成绩、混音和性能。

## 排波差异

[固定批次表](../../src/sim/data/stages.ts) 以原关卡 tick 排序，沿用 [H1 的换线和旗舰段](../../src/sim/data/h1.ts)。下表按入场统计飞行层，另计 14 个装置，不把舰核计为一架敌机。

| 关卡 | 0–60 s | 60–120 s | 120–180 s | 全关构成 |
| --- | ---: | ---: | ---: | --- |
| 冰彗裂谷 | 30 | 41 | 35 | 雪燕 54、闸翼 35、折刃 16、破冰犁 1 |
| 日冕回声 | 30 | 37 | 31 | 镜鳐 54、录针 30、合弦 13、冕蚀 1 |

**冰关。** t582 练习锚。t1080 教换线，t2600 首次双锚。之后五组双锚和一次单锚，每个联动组有唯一 ID。奇偶刻纹区分相邻闸翼组，拆锚只清本组直弹。t4800、4896 从外侧压边，t5780、6640 的两组 2＋2 门偏移到原静止通道。早期固定 x=110 可以整关无伤，已调整。破冰犁不加血、不变形。从 120–150 s 移一组雪燕到尾声，与原收尾组拆成 t9738、10080、10424 三对。漏杀与早拆都按相同时刻入场。

**日冕关。** 首两架录针改到 x=112、368，保留可抢杀。将 H1.2 原手机操作输入前 2160 tick，6 架中有开火的从 1 架变 2 架，均无伤。此为同输入推演。首两架合弦从中央主炮线移到 x=192、368，入场后 60 tick 取样，再过 60 tick 两炮从 x±36 同时射向旧点。首桩不射，其他桩入场后第 144 tick 预告，162 放弹，198 转实取样或消散。双桩相隔 54 tick，避免前弹尚未转实时第二座已经展开。冕蚀按侧熄灯并允许连拆。

**结束。** 旗舰 t10560 停火并撤离，已发弹仍危险。t10800 判伤后清场。无按击杀触发的额外敌人。升级按 9/23/50、7/23/48，最早 30/75/120 s，保底 45/90/135 s。

## Codex 回归基线

以下均为普通模式固定键盘输入，种子 1。纯主炮路线没有齐射。每条完整 180 个哈希。无目标指快照无可锁或可被主炮命中的实体，未过滤画面边缘和移动可达性。单列最远空档，不代表玩家全程无操作。

| 路线 | 得分 | 受击 | 升级 tick | 双目标四锁 | 拆核 tick | 最长无目标 |
| --- | ---: | ---: | --- | ---: | --- | ---: |
| 冰关扫锁 | 20350 | 0 | 1800 / 4500 / 7275 | 6 | 9480 | 294 tick |
| 冰关纯主炮 | 3200 | 0 | 2700 / 5400 / 8100 | 0 | 无 | 238 tick |
| 日冕扫锁 | 23490 | 0 | 1800 / 4500 / 7387 | 6 | 9396、9475 | 279 tick |
| 日冕纯主炮 | 6675 | 0 | 2505 / 5400 / 8100 | 0 | 无 | 150 tick |

冰关对 y≈300、600 各做 437 个起始横坐标的单次拖动后静止测试，无伤位置都为 0。仍有部分位置可带伤生还。日冕合弦在扫锁样例只 4/13 开火，需看真人是否留意两炮交点。以上数据只证明路线存在，未评定新手难度。

```bash
npx tsx tools/sim/h2-samples.ts --detail
npx tsx tools/sim/h2-samples.ts --waves
npx tsx tools/sim/h2-samples.ts --idle
npx vitest run tests/sim/h2.test.ts
npx tsx tools/art/h2-browser.ts
npx tsx tools/sim/m1-final-review.ts compat
```

`h2-samples.ts` 可直接接一个或多个本地 H2 JSON 路径。浏览器脚本在临时目录构建，退出清理。手工构建可用 `npx vite build --mode h2 --outDir dist-h2`，默认生产入口仍为第一关。

## 并行复核与美术节点

- **Opus** 独立复核正常可达性、纯主炮、站桩、手抖延迟、升级、空场、合弦、冰锚、旗舰归属和回放。只新增 `docs/design/review-h2-opus.md`、`tools/sim/h2-review.ts` 和独立测试。例外压力参数与真人分栏。
- **Neon** 仅写 `docs/design/review-h2-neon.md`。静音和灰度检查移动端中英界面、刻纹、合弦双炮、回头风险与分侧断电。记录实际视口和 tick，区分屏幕实测和推断，给 Blender 剪影与挂点清单。
- **Codex** 负责运行时、关卡、简模和回归。首轮两关手机复测后进入 H2 美术第一批，先做冰关三小机、冰锚和破冰犁，再做冰崖、洞内和彗尾材质灯光。H3 沿用已验证的波次，制作日冕机群、双核独立部件、日食与镜阵。模型不参与判定。预算与正式机库依 [v0.2 §5–7](stages-02-03-v02.md)。H4 冻结 H5 后，APK 由 Opus 单独接手。

复核期间主干并行，不互改文件，不提交、推送或部署。

## 可直接转发的指令

### Claude Opus 5.6

> KK 已启动两关 H2 整关复核。请先读 starfighter2/docs/design/h2-brief.md 和 docs/replay/h1.2/round-01/README.md，以最新工作区的 ice、corona 各 10800 tick 为准。请独立找普通无伤和纯主炮生还路线，复核双目标四锁、升级时刻、冰锚分组、合弦取样、双核分侧停火与终局跳转。重点量化早杀后的空场、固定站位和加入延迟手抖后的差异。请区分理论可打、屏幕内可打和实际可达。已有脚本沿用，不重复造工具。只写 docs/design/review-h2-opus.md、tools/sim/h2-review.ts 和对应独立测试。不要改运行代码、旧回放、Android 工程，不提交、推送或部署。请回传阻塞项、建议、关键 tick、命令和未测范围。

### Gemini Neon

> KK 已启动两关 H2 整关复核。请先读 starfighter2/docs/design/h2-brief.md，用其中本地 H5 链接实看两关，按 320×568 中英、390×844 静音和灰度检查。请重点看冰锚刻纹和对应弹排、侧缘门、破冰犁早拆、合弦双炮交点、回声桩转实、冕蚀分侧断电。检查前 30 秒与第 2、3 分钟是否有明显变化，给出 Blender 前必须定下的轮廓、挂点、遮挡和景深建议。只写 docs/design/review-h2-neon.md，给出视口、tick、阻塞项和未测项，区分实看、代码推断和待手机验证的结论。保留少量必要证据，不批量截图，不改代码、不提交、不部署。
