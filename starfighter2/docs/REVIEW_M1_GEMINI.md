# Star Fighter 2 · M1（含 M1.1 / M1.2）外部只读复核反馈

**Gemini Neon（外部审核） · 2026-12-24 · 致 KK / Codex Astra-6.3 / Claude Opus-5.6**

> 本文基于 M1 + M1.1 + M1.2 当前工作区状态（`m0` 模拟 `0.2.0`、`m1` 模拟 `0.4.1`、`m1b` 模拟 `0.5.0`、接口 `0.6.0`）整理，全程只读审核。已实跑 `npm run typecheck`、`npm run lint`、`npm test`，**32 个测试文件 / 348 项单测全部通过**。当前工作区所有 M1 改动仍处于未提交状态；本文遵守既有冻结边界，不改动任何源码、测试或契约。

参考基线：[M1 联合方案](./design/m1-180.md) · [M1.1 八血旗舰](./design/m1-1.md) · [M1.2 加载与性能优化](./design/m1-2.md) · [Opus M1 复核](./design/review-m1-180.md) · [Opus M1.1 复核](./design/review-m1-1.md) · [Opus M1.2 复核](./design/review-m1-2.md) · [M1 首轮](replay/m1/M1_01.md) · [第二轮](replay/m1/M1_02.md) · [第三轮](replay/m1/M1_03.md)

---

## 一、总体结论

- **无阻塞性缺陷，可进入 M1.2 真机验证并整理提交封板。** 三分钟关卡节奏、三类新敌机、四级火力成长、八血旗舰反馈、多版本回放兼容及双主程交叉复核的整体质量很高，没有发现模拟分叉、崩溃或契约破坏问题。
- **不建议跳过提交收敛与真机复测直接打终版 Tag。** 需先完成 [M1.2](./design/m1-2.md) 的 iPhone 冷启动/固定中档真机对照，把工作区全量未提交改动收口为干净提交。
- **进入 M2 前有两项必须兑现的前置门槛**：① 补齐 3–5 位零背景新玩家的外部首玩数据；② 强制完成上一轮遗留的「轻量化清理」与架构解耦，避免在已膨胀至 1,000+ 行的核心文件上继续堆叠多阶段旗舰内容。

---

## 二、M1 轮核心亮点与已验证闭环

1. **三类新敌机克制且高性价比**：蝠翼（三向弹隙）、枪骑（42 tick 固定向量突进预警）、双砧（双列直弹迫使外绕）职责清晰，[m1-wings.png](./tech/m1-wings.png) 与既有冷钢/紫信号视觉体系高度统一，三机合并 GLB（`src/assets/wings-v1.glb`）仅 **96 KB / 1,512 三角面**。
2. **真机 60 FPS 已获实锤**：小米浏览器（[M1_02.md](replay/m1/M1_02.md)：60.0 FPS / P95 16.7 ms）与 iPhone Safari（[M1_03.md](replay/m1/M1_03.md)：59.8 FPS / P95 17 ms）均跑通完整 180 秒关卡，排除了 M0 时期对 3D 算力瓶颈的担忧。
3. **M1.1 八血旗舰与版本隔离严密**：`m0`（`0.2.0`）、`m1`（`0.4.1`，`f226cf5d`）、`m1b`（`0.5.0`，`774acad3`）各自独立校验与保存最高分；八格常驻刻度、裂纹延续、17 KB 内嵌破甲音（`src/audio/crystal-fracture.wav`）和撤离提示兜底（[flagship.ts](../src/ui/flagship.ts)）打磨得很完整。
4. **M1.2 精准闭环第三轮 iPhone 暴露的三大问题**：
   - **雨燕冷启与挂载**：[swift.ts](../src/render/swift.ts) 与 [range.ts](../src/render/range.ts#L164-L260) 补齐了高优先级预取、`renderer.compileAsync`、安全窗口（零锁且 180 px 内无威胁）挂载与全链路启动时间戳（`startup` / `playerAdoptedAt`）。
   - **自动画质回升策略**：[vfx.ts](../src/engine/vfx.ts#L21-L62) 增加冷启动前 60 tick 豁免、低档升中档 `18.5 ms` 阈值及 `10 / 30 / 60s` 退避重试，解决了第三轮 98.46% 卡死低档的问题。
   - **近弹避险优先级**：[lockHints.ts](../src/render/lockHints.ts#L47-L116) 的 `incomingRound()` 在第三轮 `t6262–6274` 全部收起合击收益与补锁引导，保留锁数、实弹与可拆核时的清弹优先。

---

## 三、P1 · M1.2 封板前确认与真机验证重点

### 1. 工作区收敛与真机复测闭环

- **现状**：M1、M1.1、M1.2 的全部改动（40+ 已修改文件及 20+ 新增文件/资源）目前仍未提交。
- **建议**：按 [M1.2](./design/m1-2.md#下一轮手机复测) 完成两项真机复测后再统一提交封板：
  1. 同一台 iPhone 冷启动 `?perf=1` 并立即开局（再从机库重开），核对 `diagnostics.startup`、`playerAdoptedAt`、`unitsAdoptedAt`、`musicStartTick` 与 `qualityChanges`；
  2. 同设备 `?perf=1&quality=medium` 固定中档对照，确认 127–140 秒、169–175 秒及旗舰首轮开火是否稳定 60 FPS；
  3. 同步跑通 `npm run build && npm run test:browser` 与 `CHECK_ONLY=1 ./deploy.sh`。

### 2. 冷启动体积与模型加载一致性

- **位置**：`src/assets/`、[range.ts](../src/render/range.ts#L164-L227)
- **现状**：五个未压缩 GLB 合计约 **1.74 MB**（`gunship-v2` 811 KB + `swift-v2` 504 KB + `gunship-debris` 171 KB + `units-v1` 155 KB + `wings-v1` 96 KB），外加 `bwv847.mp3` **939 KB**；在蜂窝冷启下容易抢带宽。此外，仅雨燕改用了异步 `renderer.compileAsync()`，其余 `gunship-v2`、`debris`、`units` 仍使用同步 `renderer.compile()`；且 GLB 下载失败后重开不会重试（与音乐重试行为不一致，见 [review-m1-2.md](./design/review-m1-2.md) 建议 3）。
- **建议**：M1.2 封板无需大改，但最晚在 M2 引入 Draco/meshopt 压缩、统一异步预热与失败重试策略，并按关卡/出场时机错峰加载。

### 3. 升级门槛与 `soft` 结论确认

- **位置**：[upgrade.ts](../src/sim/systems/upgrade.ts#L4-L21)
- **复核结论**：认同 Claude 在 [review-m1-2.md](./design/review-m1-2.md#2-soft-与主炮重置固定输入推演) 的独立复算——现行 `12 / 28 / 55` 门槛虽然对熟练玩家几乎总卡整点（`30 / 75 / 120 s`），但 `soft` 方案会让新手推迟 5 秒，且第三局在 `soft` 下损毁的主因是该路径恰好擦着敌机导致的射击相位差异，而非提前升级本身。因此 **M1 维持现行升级表冻结合理**。
- **留待 M2**：若未来基于真实新手击毁分布重定升级表，建议同时改为保留原 `shotTimer` 倒计时（仅超出新间隔时夹紧），避免升级重置打乱主炮节拍。

### 4. 两处非阻塞细节记录

1. **近弹避险的 1-tick 与零锁边界**（[lockHints.ts](../src/render/lockHints.ts#L47-L78)）：
   - 零锁时 `advance()` 提前返回，`danger` 恒为 `false`（如 `review-m1-2.md` 建议 1，第三局放锁后 `t6275–6288` 仅闪 1 tick）；
   - 浮升弹转实第 0 tick 时，`e.x - e.px` 仍为下层卷轴位移而非实际飞向玩家的向量（1 tick 边界，优先级低）。
2. **当前旗舰定位对齐**：八血旗舰本质仍是复用炮舰 B 外形的单核目标（真人约 5 秒拆核，连续两轮四锁极限 2.2 秒）。它足以验证 M1 的 3 分钟节奏、合击与分次拆核，**不要在 M1.2 临时扩范围重做 Boss**；[DESIGN_JOINT.md](./DESIGN_JOINT.md#L121) 规划的双供能器 / 两阶段 / 六节点旗舰「冕蚀」留给 M2 独立实现。

---

## 四、P2 · 进入 M2 前强制「轻量化清理」与债务清账

上一轮建议的轻量化清理在 M1 轮被跳过，目前核心文件体量已进入警戒线：

| 文件 | 当前行数 | 主要问题 |
| --- | ---: | --- |
| [overlay.ts](../src/render/overlay.ts) | **1,028 行** | 弹幕/机心、锁定提示、枪骑箭头、八血裂纹、2D 粒子与旧版分支全部堆在一处 |
| [main.ts](../src/main.ts) | **664 行** | 入口生命周期、HUD 文本状态机、关卡切换、性能导出与调试钩子混杂 |
| [breakup.ts](../src/render/breakup.ts) | **523 行** | 解体碎片、炮火闪光与烟雾调度高度集中 |
| [range.ts](../src/render/range.ts) | **517 行** | 资产加载/预编译、机库预览、实体池管理与场景渲染耦合 |

**建议在 M1.2 提交打 Tag 后、开写任何 M2 新功能前，专门安排一轮纯重构清理：**

1. **裁剪历史实验分支并拆薄大文件**：M0/M1 对照归档后清理仅用于临时 A/B 的旧分支，把 `overlay.ts`（弹幕与机心 / 目标与提示 / 粒子文字）、`range.ts`（资产注册与预热 / 场景与实体呈现）和 `main.ts`（HUD 文案策略 / 启动与诊断）按职责拆开。
2. **解除 M0/M1 单体隐性耦合（真多阶段旗舰前置）**：
   - [lock.ts](../src/sim/systems/lock.ts#L81-L97) `breakCore()` 默认“拆核 = 立即炸毁母舰”、[world.ts](../src/sim/world.ts#L155-L157) 默认母舰死亡级联移除全部子实体 → 抽象为数据驱动的多挂点部位规则（支持“拆核扣血 + 停火对应炮塔”）。
   - [gunship.ts](../src/render/gunship.ts#L70-L76)、[gunship.ts](../src/render/gunship.ts#L132-L144) 共享单份几何体 `setDrawRange()`、原地改写共享材质与硬编码 `(-80, -40, 0)` → 改为实例隔离材质/可见范围与数据驱动挂点。
3. **清理零星技术债**：
   - [sim.ts](../src/sim/sim.ts#L106)：`debug.emitters` 将炮台的 `pattern` 仍误标为 `'aimed'`（应为 `'flak'`）。
   - [main.ts](../src/main.ts)：`setGraphicsLost()` 禁用按钮列表中补上 `home` 与 `mission`，避免上下文丢失暂停态误重置当前局。
   - [hash.ts](../src/sim/core/hash.ts#L13-L18)：下次升模拟版本时归一化 `x === 0 ? 0 : x`，消除 `-0` / `+0` 哈希差异。
   - [music.ts](../src/audio/music.ts#L109-L145)：180 秒关卡目前稳定循环 60 秒 BWV 847 三遍；M2 旗舰段建议增加变奏或分层音轨强化终局高潮。

---

## 五、产品侧头号提醒与分工速查

> **外部新手试玩已不能再延后。** 截至目前全部 16 局真机回放（M0 手机 11 局 + Mac 2 局 + M1 手机 3 局）均来自制作人本人。M1 屏幕信息密度已显著高于 M0（八血核心、合击框、枪骑预警箭头、双砧外绕、四级火力与来弹避险），若在未获取 3–5 位零背景新手数据前继续加内容，后续调参很容易继续贴合熟练玩家习惯。

| 阶段 | 事项 | 建议主责 | 时机 |
| --- | --- | --- | --- |
| M1.2 收口 | iPhone 冷启动 `?perf=1` 与固定中档对照、小米复测 | KK | **立即** |
| M1.2 收口 | 核对真机 `startup` / `playerAdoptedAt` / `qualityChanges`；跑 `test:browser` + `CHECK_ONLY=1 ./deploy.sh`；整理提交并打 M1 Tag | Codex + Claude（复核异常指标） | 真机数据回传后 |
| 外部验证 | 3–5 位零背景新玩家首玩（观察合击、枪骑箭头、双砧绕行、八血首次未拆核反馈） | KK（组织）+ Claude（回放复核） | **M2 开工前** |
| M2 前重构 | 拆分 `overlay.ts` / `range.ts` / `main.ts`、裁剪旧实验分支、解除 `breakCore()` / `gunship.ts` 单体耦合 | Codex + Claude | M1 封板后、M2 开工前 |
| M2 规划 | GLB Draco/meshopt 压缩、统一异步预热与失败重试、补禁 `home`/`mission`、`debug.emitters` / `hash.ts` 微瑕、真正多阶段旗舰「冕蚀」与音乐变奏 | Codex + Claude + KK | M2 阶段 |
