# Star Fighter 2 H2.3 独立复核报告（Neon）

- **复核范围**：按 [h2-3-review.md](h2-3-review.md) Neon 委托执行 H5 读屏、第二批 Blender 模型（`ice-v2.glb`、`corona-v1.glb`）、回放时间轴与启动计时复核。
- **被测环境**：本地复用 `http://localhost:5174/h2.html`（页面标题 `Star Fighter 2 · H2.3`，横幅 `H2.3 / FLIGHT LAB`）；未触碰线上 H2.2 或 `dist/`。
- **资产与版本**：
  - `src/assets/swift-v2.glb`（516,156 B）
  - `src/assets/ice-v2.glb`（212,204 B；`Skim/Crook/Shutter/Mooring/Guard/Breaker/SocketBody`）
  - `src/assets/corona-v1.glb`（158,212 B；`Glider/Scribe/Chord/Relay/Seal/Petal/Eclipse/WingL/WingR/PowerL/PowerR/SocketBody`）
  - 新开局回放：`sim: "h2.3"`、`contract: "0.8.0-h2"`、模拟与契约指纹 `29f6bb6560f9`（二轮见 [h2-3.md](h2-3.md)）；导入的[第二轮回放](../replay/h2.2/round-01/README.md)原件（仅本地保存的 `sf2-corona-10800.json`） 保持 `sim: "h2.2"`。
- **结论摘要**：**无阻塞项**。首轮通过第二批模型轮廓、炮口/核心对齐、双箭头与收起时机、回放时间轴修复、模型缺失回退与快速切关竞态。**二轮增量复核全部通过**：Worker 预合成、启动计时字段统一、`AudioContext` 创建/解锁分离、首帧防多拍补算、禁用 Worker 双场景后备、双关冷/热切换与合弦闭甲挡弹（`390` & `320`）均实测通过；首轮建议 #2、#4 已闭环，#1 已消除合成耗时但桌面 Chrome 冷启 `new AudioContext()` 仍约 `127–302 ms`（已被防补算屏蔽为 `t0`），转真机验证。

---

## 1. 复现步骤与工具

```bash
# 夹具校验与就绪探测（复用 localhost:5174）
npm run typecheck && npx eslint tools/art/h23-neon.ts
npx tsx tools/art/h23-neon.ts --check

# 全量多视口 / 同拍对照 / 回放时间轴 / 503 回退 / 延迟切关采集（输出至仓库外临时目录）
H23_OUT="/Users/kk/.gemini/antigravity/brain/751b963b-bfd3-40d5-8f6c-3d4466bacf5b/scratch/h2-3-review" \
  npx tsx tools/art/h23-neon.ts
```

实跑结果：`shotCount: 37`，`errors: 0`（Chrome）；GLB 回退与 450 ms 延迟快速切关均为 `pageErrors: []`。额外用临时 `tsx` 内联脚本补采了 `replay.startup` 字段、`probe-crook150-arrows.png`（自机上移至 `y≈160`）与 `probe-corona-seal-395/405.png`（闭甲挡弹）。

---

## 2. 分项核验（区分 实拍 / 代码推断 / 待手机验证）

### 2.1 冰彗裂谷：高位折刃、双箭头与破冰犁

| 检查项 | 分类 | 证据与结论 |
| --- | --- | --- |
| 标题与模型状态 | 实拍 | `h2.html` 标题为 `Star Fighter 2 · H2.3`；冰关 `#space[data-ice="ready" data-corona="off" data-model="swift"]`，加载 `swift-v2.glb` + `ice-v2.glb`。 |
| 两种高位折刃（`y=150` / `y=166`） | 实拍 | `?level=ice&sample=1&at=3760`（320/390/1280 + `legacy`）与 `at=5620`（390 + `legacy`）：水平虚线横贯整行，边缘 `>` / `<` 角标与双折线 `>>` / `<<` 清晰。`390×844` 下 `t3760`/`t5620` 机身主体尚未进入 `[0,480]` 视口，仅在含水平 bleed 的 `320×568` 和 `1280×720` 可见翼尖探入。 |
| 实体不向内移 | 代码推断 + 实拍 | `src/sim/h1.ts` 中高位折刃出生点按 `origin - dir * 37` 外置（左 `-1`、右 `481`），留足 54 tick 预警后以 `3.5 px/tick` 横切；`t3760`（`390` 无 bleed）及 `probe-crook150-after.png`（`t3798` 刚入左缘）与该公式一致，未向内挤压活动区。 |
| 双向下箭头与收起时机 | 实拍 + 代码推断 | `probe-crook150-arrows.png`（`t3767`，接管拖至 `y≈160`）：机尾下方出现两枚高亮淡紫向下双箭头 `vv`，位于尾焰下方不遮挡白点核心；`probe-crook150-after.png`（`t3798`，玩家仍靠边但已下移低于 `e.y+24`）箭头已彻底收起。代码 `src/h1/signals.ts` 阈值为 `e.y <= 166 && s.player.y < e.y + 24`（即 `y=150` 时 `<174`、`y=166` 时 `<190`），箭头绘制在 `e.y+29 / e.y+38`，不会诱导玩家过度下移至 `y=210+`。 |
| 破冰犁外炮口 `±192` 与中央炮口/核心留空 | 实拍 + 代码推断 | `t9288`（预告）、`t9312`（发射瞬拍，对比 `&units=legacy` + 灰度）、`t9420`（核心开窗 + 灰度）：外侧两排弹道正对 `ice-v2.glb` 桁架最外炮口；中央三发自内凹弹舱发出，明确位于龙骨核心菱形上方。按 `tools/art/stage-fleets.py`：`Bore` 在 `(±168/±84/0 + ±24, -30)` 即最外 `±192`、发射线 `y=180`；`KeelSocket` 在 `(0, -52)` 即 `y=202`（留空 `22 px`），视觉偏差满足 ≤4 逻辑像素目标（建模与模拟坐标 `0 px` 偏移）。 |
| 灰度轮廓与危险色 | 实拍 | `ice-breaker-9312-390-gray.png` 与 `9420-gray.png`：敌弹橙底白心与冰犁斜切面、核心菱形亮度层次分明；紫/淡紫仅用于预告与敌方能量纹，未污染橙红危险色。 |
| 轻度遮挡观察 | 实拍 | `ice-breaker-9420-390.png` 中自机锁环、核心血条与内侧弹匣三连发在舰肩附近轻微叠压，但弹芯与核心仍可一眼区分，不构成阻塞。 |

### 2.2 日冕回声：五类单位、闭甲挡弹、拆桩残弹与双核断电

| 检查项 | 分类 | 证据与结论 |
| --- | --- | --- |
| 五类单位轮廓与灰度 | 实拍 | `corona-410/455/2228/7683/9412`（390 + `legacy` + 灰度 + `320 EN` + `1280`）及 [lineup.png](../tech/h2-3/lineup.png) / [gray.png](../tech/h2-3/gray.png)：镜鳐（翻面菱形）、录针（音叉针尖）、合弦（双臂竖管 `±36`）、回声桩（三角三瓣）、冕蚀（黑盘双翼分侧供电）在彩色与灰度下均明显优于简模。 |
| 闭甲挡弹、开甲、录点与补弹（静音） | 实拍 + 代码推断 | `probe-corona-seal-395.png`、`405.png`（实拍）：录针双侧 `Seal` 装甲闭合受击时可见冷蓝折返火花（`#a6c4f8` + `#c9cafa`），静音下也可直觉读懂“当前打不动”。`corona-410-390.png` 展示闭甲+玩家外圈角标录点；`corona-455-390-idle.png` 展示装甲张开与补弹发射。合弦闭甲火花因样例 `t2210` 主炮偏右未击中，未实拍到火花帧，但 `signals.ts` L108 与录针/闸翼共用同一绘制分支（代码推断一致）。 |
| 合弦双炮对齐 | 实拍 | `corona-2228-390.png`（对比 `legacy`）：双管炮口与两条汇聚虚线精准对齐，比简模更易读出“双炮射向同一旧点”。 |
| 拆桩后空心弹持续可见与层级 | 实拍 | 导入 `h2.2/round-01/sf2-corona-10800.json` 跳转 `t7666 → 7667 → 7702 → 7717 → 7718`：`t7666` 右侧回声桩锁框内可见空心橙环；`t7667` 双桩刚毁瞬间空心橙环仍清晰浮在爆点上方未消失；`t7702` 在 `(264,270)` 实化并出现白虚环提示；`t7717` 实弹压在自机白芯前层（图层未反转），底部录点菱形与虚线清晰分开；`t7718` 命中红边与扩散环正常。 |
| 冕蚀双核单侧断电 | 实拍 | `corona-9412-390.png`（及 `320-en`、`1280`、`gray`）：左侧停火后 `WingL` 明显压暗（`.23`）且 `PowerL` 光轨熄灭，弹出 `左炮停火 +200` / `L-GUN OFF +200`；右侧 `WingR` 与 `PowerR` 维持高亮并连向活跃核心。灰度下左右明暗反差同样一眼可辨。 |
| 模型缺失回退（503） | 实拍 | 干净上下文拦截二进制 `.glb`（跳过 Vite `?url` 脚本）返回 503：`fallback-ice-9312.png`（`ice: "fallback", model: "fallback"`）、`fallback-corona-9412.png`（`corona: "fallback", model: "fallback"`），均正常回退简模且 `pageErrors: []`。 |
| 快速切关与资源释放 | 实拍 + 代码推断 | 干净上下文对 `.glb` 注入 450 ms 延迟，连续点击 `ice → corona → ice → corona → ice` 后终态稳定为 `ice: "ready", corona: "off"`，再切回日冕终态稳定为 `ice: "off", corona: "ready"`，`pageErrors: []`（实拍）。`stageAssets` 在切换时执行 `flight?.abort()`、`active?.dispose()`，且 `glb.traverse` 释放原始 geometry/material（代码推断，真机长时间切换内存占用待测）。 |
| `320×568` 大厅双语静音 | 实拍 | `lobby-320-zh-muted.png`、`lobby-320-en-muted.png`：均 `fit=true` 无滚动溢出，静音按钮与语言切换正常，文案显示 `H2.3 / FLIGHT LAB`。 |

### 2.3 回放时间轴与启动计时

| 检查项 | 分类 | 证据与结论 |
| --- | --- | --- |
| 10,800 tick 原件导入与立刻暂停 | 实拍 | `sf2-corona-10800.json`（`sourceSim: "h2.2"`, `sourceTicks: 10800`）导入后立刻暂停：`immediateSeekMax: 10800`（H2.2 被覆盖为 6 的问题**已修复**）、`immediateSeekVal: 7`、`immediateTick: "回放 · t7"`、`immediateResult: "暂停 · t7"`。 |
| 跳转、续播、接管再导出 | 实拍 | 依次跳转 `6040, 7666, 7667, 7702, 7717, 7718, 9500` 全部成功；在 `t9500` 点“从此接管”推进至 `t9524` 后导出，经 `runReplay()` 校验 `ok: true`、`sim: "h2.2"`、`contract: "0.8.0-h2"`、`ticks: 9524`、`meta.note: "H2 takeover at 9500"`（正确保留原件版本）。 |
| 启动计时（`LaunchTrace`） | 实拍 | `performance.getEntriesByType('mark'/'measure')` 为空，但导出回放内含完整 `replay.startup`（`audioRequest/audioReturned/audioReadyObserved/models/columns/samples`）。实测：冰关冷启 `audioRequest: 0.8 ms → audioReturned: 194.6 ms → audioReadyObserved: 195.4 ms`，`firstSample: [0, 195.4, 0.1, 0.4, 1.3]`（与 `trialFrames` tick 0 单帧 `maxMs: 150 ms`、`firstTickMs: 246 ms` 吻合）；同标签页复用已预热 AudioContext 的日冕关 `audioReturned: 22.1 ms`、`fps: 60`、`maxMs: 16.8 ms`。两关 `swift` 与 `fleet` 均为负偏移（`-149 ~ -74 ms`），证明点击 Launch 前已预加载完成。 |

---

## 3. 阻塞项、建议与待手机验证项

- **阻塞项**：无。
- **建议（非阻塞，低风险）**：
  1. **首次 `Launch` 音频冷启动卡顿（`~195 ms`）**：桌面 Chrome 首次点击 `Launch` 时 `sound.unlock('launch')` 触发约 150–195 ms 同步耗时（`trialFrames` 记录 tick 0 掉帧）；建议在桌面/真机首轮实测若体感明显，可评估延迟至首帧渲染后异步唤醒或在加载/点击反馈中给出明确过渡。
  2. **统一 `replay.startup.models` 字段命名**：当前 `swift` 输出 `playerRequestMs / playerBytesMs / playerParsedMs / ready`，而 `fleet` 输出 `requested / downloaded / parsed / ready`，建议后续统一键名便于自动统计脚本解析（`world.ts` 在 `07:43` 已修复传入 `swift` 对象的问题）。
  3. **高位折刃 `t3760`/`t5620` 视口提示说明**：`390×844` 下仅见边缘角标与 `>>` 而无实体机身属于外置 37 px 留足反应时间的预期结果；可考虑在 `t3760` 附近补充一帧更靠近的预览，方便美术评审区分“外置等待期”与“入屏横切”。
  4. **补采合弦闭甲受击火花帧**：本轮样例 `t2210` 未击中合弦；建议在自动化测试用例里加一段短按键/瞄准脚本实拍合弦受击火花。
- **待手机真机验证（WebKit / Android WebView / 触摸与音频）**：
  1. 竖屏单手拖动在高位折刃出现时（`t3680/5540/7360/8610`）是否会因双向下箭头 `vv` 反应过猛拉过头，及真实手指遮挡下箭头可见性。
  2. 首次点击 `Launch` 在真机上的 `replay.startup.audioReturned` 耗时与是否产生爆音/首帧卡顿。
  3. 真机长时间反复切换冰关/日冕关（`ice-v2.glb` + `corona-v1.glb` 交替释放）的内存与 WebGL 上下文稳定性。
  4. 静音与开启音效两种模式下，闭甲挡弹冷蓝火花与 `左炮停火` 提示的瞬时理解度。
  5. 真机 Safari / Chrome 下载并重新导入 10,800 tick 回放、立即暂停并拖动进度条到后段的流畅度。

---

## 4. 最少必要截图证据（仓库外临时目录）

路径前缀：`/Users/kk/.gemini/antigravity/brain/751b963b-bfd3-40d5-8f6c-3d4466bacf5b/scratch/h2-3-review/`

- `lobby-320-zh-muted.png`、`lobby-320-en-muted.png`（`320×568` 双语静音无溢出）
- `ice-crook150-320.png`、`ice-crook150-390.png`、`ice-crook166-390.png`（两档高位折刃跨视口对比）
- `probe-crook150-arrows.png`、`probe-crook150-after.png`（双向下箭头出现与下移后收起）
- `ice-breaker-9288-390.png`、`ice-breaker-9312-390.png`、`ice-breaker-9312-390-legacy.png`、`ice-breaker-9312-390-gray.png`、`ice-breaker-9420-390.png`（外炮口 `±192`、核心留空、简模对照与灰度）
- `probe-corona-seal-395.png`（闭甲挡弹冷蓝火花）
- `corona-455-390-idle.png`、`corona-2228-390.png`、`corona-9412-390.png`、`corona-9412-390-gray.png`、`corona-9412-320-en.png`（开甲发射、合弦双炮、冕蚀单侧断电与灰度/窄屏英文）
- `replay-corona-7666.png`、`replay-corona-7667.png`、`replay-corona-7702.png`、`replay-corona-7717.png`（拆桩残弹持续可见与实弹前层）
- `fallback-ice-9312.png`、`fallback-corona-9412.png`（GLB 503 安全回退简模）

---

## 5. 二轮增量复核（音频 Worker、防补拍与合弦挡弹）

- **复核基准**：对应 [h2-3.md](h2-3.md)（指纹 `29f6bb6560f9`），复用本地 `http://localhost:5174/h2.html`（独立 Chrome 实测）并单独运行生产包测试 `npx tsx tools/art/h2-browser.ts`（Chrome + WebKit，内置 `mkdtemp` 不覆盖 `dist/`）。
- **结论**：**无阻塞项**，五项增量改动均验证生效。

### 5.1 实测数据汇总

| 场景 | 分类 | `unlock / context ms` | `launchClipCached` | `swift`/`fleet` 键名一致 | `first frames`（`tick, sinceLaunchMs, ..., rafAgeMs`） | `trialFrames` / 结果 |
| --- | --- | --- | --- | --- | --- | --- |
| 生产包 Chrome 冷启（`h2-browser.ts`） | 实拍 | `284.1 / 283` | `true` | — | `[0, 286.8, ..., 272.3]`、`[0, 310.6, ..., 12.8]`、`[0, 315, ..., 0.5]` | 通过，无 `pageerror` |
| 生产包 WebKit 冷启（`h2-browser.ts`） | 实拍 | `5 / 3` | `true` | — | `[0, 12, ..., 0]`、`[0, 101, ..., 0]`、`[5, 112, ..., 0]` | 通过，无 `pageerror` |
| 开发服 Chrome 冷启冰关（`390×844`） | 实拍 | `302.6 / 302.0` | `0.8 ms` | `true`（`requested/downloaded/parsed/ready`） | `[0, 304.5, ..., 294.4]`、`[0, 318.2, ..., 8.1]`、`[0, 340.1, ..., 13.4]` | `40` 帧 / `60.9 fps` / `maxMs: 16.8` / `over25: 0` |
| 开发服同页热切日冕（`back → corona → launch`） | 实拍 | `0.1 / null`（复用上下文） | `0.6 ms` | `true`（`swift` `-1980..-1889`，`fleet` `-98..-58`） | `[0, 15.5, ..., 1.3]`、`[0, 32.1, ..., 1.3]`、`[0, 48.7, ..., 1.2]` | `35` 帧 / `60 fps` / `maxMs: 16.8` / `over25: 0` |
| 禁用 Worker：`Worker = undefined`（冰关） | 实拍 | `5.8 / 2.4` | `null` | `true` | `[0, 15.6, ..., 1.2]`、`[0, 32.2, ..., 1.1]`、`[1, 48.9, ..., 1.1]` | `37` 帧 / `60 fps` / `over25: 0`，无 `pageerror` |
| 禁用 Worker：`Worker` 构造抛 `SecurityError`（冰关） | 实拍 | `6.7 / 3.1` | `null` | `true` | `[0, 16.4, ..., 3]`、`[0, 31.9, ..., 1.9]`、`[0, 48.3, ..., 1.6]` | `38` 帧 / `60 fps` / `over25: 0`，无 `pageerror` |

> 注：两次禁用 Worker 用例在同一浏览器进程中晚于首个冷启上下文运行，Chrome 音频服务已唤醒，因此 `contextMs` 仅为 `2.4–3.1 ms`（`unlockMs - contextMs ≈ 3.4–3.6 ms` 反映按需合成开销）；`h2-browser.ts` 独立验证了生产包内 `Worker = undefined` 后备与 `launchClipCached === undefined`。

### 5.2 分项核验（区分 实拍 / 代码推断 / 待手机验证）

| 检查项 | 分类 | 证据与结论 |
| --- | --- | --- |
| Worker 机库预合成八种音效 | 实拍 + 代码推断 | `src/h1/warm.worker.ts` 预合成 `launch/cannon/impact/kill/volley/cancel/coreBreak/shipBurst`（44,100 Hz，transferable `Float32Array`）；冷启冰关实测 `launchClipCached: 0.8 ms`、`unlockMs - contextMs = 0.6 ms`，证明 Worker 已将音效合成移出点击手势（实拍）。硬件采样率为 48 kHz 时浏览器对 `AudioBuffer` 自动重采样（代码推断）。 |
| 启动计时字段统一与 AudioContext 拆分 | 实拍 | `replay.startup.models.swift` 与 `fleet` 键名完全一致，均为 `requested / downloaded / parsed / ready`（负偏移，点击 `Launch` 前已完成）；`audioRequest / contextRequest / contextCreated / audioReturned / audioReadyObserved` 与 `launchClipCached` 均正确落盘；热切复用上下文时 `contextRequest / contextCreated` 为空，未误报新建。 |
| 音频阻塞后防开局多拍补算 | 实拍 + 代码推断 | 冷启 Chrome 在 `contextCreated: 302.9 ms`、`rafAgeMs: 294.4 ms` 下，前三帧起始拍均保持 `t0`（`maxTickExcess = -2`），`trialFrames` `over25: 0`（首轮为 `tick 0` 单帧 `150 ms`）；`main.ts` 用 `stamp = Math.max(activeSince, now)` 推进时钟并保留原始 `rafAgeMs` 供观测（代码一致）。 |
| 禁用 Worker 双场景后备 | 实拍 | `Worker = undefined` 与 `Worker` 构造抛出 `SecurityError` 两种受限环境均无 `pageerror`，`launchClipCached: null`，正常创建 `AudioContext`、推进至 `37` 拍、保持 `60 fps` 与零超帧。 |
| 双关切换与延迟竞态 | 实拍 | 热切 `ice → corona` 后 `#space` 立即互斥为 `ice: "off", corona: "ready"`；干净上下文注入 450 ms `.glb` 延迟（跳过 `?url` 脚本），连点 `ice → corona → ice → corona` 终态稳定 `corona: "ready", ice: "off"`，再切回冰关稳定 `ice: "ready", corona: "off"`，均 `pageErrors: []`。 |
| 合弦闭甲挡弹（静音 / 双视口） | 实拍 | 核验 [chord2228.png](../tech/h2-3/chord2228.png) 与独立实拍 `r2-chord-spark-390-0.png`（`t2232`）、`r2-chord-spark-320-0.png`（`t2232`）：`390×844` 与 `320×568` 下合弦双侧闭甲受击冷蓝折返火花（`#a6c4f8` + `#c9cafa`）均清晰锐利，未被自机青色弹流、锁环或双炮汇聚虚线遮挡；随后 `t2240` 虚线按预期收短且火花仍可辨识。 |
| `320×568` 窄屏破冰犁预告 | 实拍 | `r2-ice-9300-320.png`：破冰犁全翼展（含外侧 `±192` 炮口）、三齿下箭头、连接桁架与角标完整落入 `320×568` 画面，核心菱形留空清楚，顶部 HUD 与底部折叠条无遮挡。 |

### 5.3 首轮建议闭环状态与待手机验证项

- **首轮建议闭环**：
  - #1 冷启音频卡顿：**部分闭环**（合成耗时已由 Worker 消除，首帧多拍补算已修复；桌面 Chrome 首次冷启 `new AudioContext()` 本身仍耗时 `~127–302 ms`，后续仅需真机评估体感）。
  - #2 统一 `swift` 与 `fleet` 启动计时字段：**已闭环**。
  - #4 补采合弦闭甲挡弹实拍：**已闭环**（双视口 + `docs/tech/h2-3/chord2228.png` 交叉确认）。
  - #3 高位折刃 `t3760`/`t5620` 视口提示说明：仍作低优先文档提示保留。
- **待手机真机验证（iPhone / 小米）**：
  1. 真机冷启 `new AudioContext()` 耗时（`contextCreated - contextRequest`）与首次点击 `Launch` 体感延迟、是否有爆音。
  2. 真机 WebKit / Android WebView 下 Worker 预合成是否正常触发（观察 `launchClipCached` 是否存在及受限环境后备表现）。
  3. 44,100 Hz 预合成音频在 48 kHz 硬件采样率真机上的音色与爆音表现。
  4. 同页双关切换、长时往返切换内存稳定性、顶角单手拖动响应与静音挡弹理解度。

### 5.4 二轮新增截图证据（仓库外临时目录）

路径前缀：`/Users/kk/.gemini/antigravity/brain/751b963b-bfd3-40d5-8f6c-3d4466bacf5b/scratch/h2-3-review/`

- `r2-chord-spark-390-0.png`（`390×844` 合弦 `t2232` 闭甲挡弹冷蓝火花）
- `r2-chord-spark-320-0.png`（`320×568` 合弦 `t2232` 闭甲挡弹冷蓝火花）
- `r2-ice-9300-320.png`（`320×568` 破冰犁 `t9300` 窄屏预告与 `±192` 炮口）
