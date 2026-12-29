# Star Fighter 2｜模拟与引擎接口契约

**v0.6.0 · M1.1 断环突围**（v0.2.0 已由 Codex 在 I2 中确认） · 起草：Claude Opus 5.5 · 2026-12-19

类型定义：[`src/contract/`](../src/contract/index.ts)（统一从 `src/contract/index.ts` 导出）。模拟入口：[`src/sim/index.ts`](../src/sim/index.ts)。
依据：[M0 开工说明](./M0_START.md)、[Claude 第二轮评审 §5–§6](./REVIEW_CLAUDE_V02.md)、[Codex 回复 §2](./REVIEW_CODEX_V02.md)。

改动规则：`src/contract/**` 与本文件由双方共同维护。字段语义变化须升 `CONTRACT_VERSION`，并在 §10 记录。

---

## 1. 最小接入示例

```ts
import { IDLE_INPUT, type SimEvent } from './contract'
import { createSim, createRecorder } from './sim'

const init = { seed: 1, levelId: 'm0' } as const   // 回归关卡 'gunship-01'，场景桩 'stub-gunship-01'
let sim = createSim(init)
let recorder = createRecorder(init, { device: navigator.platform, ua: navigator.userAgent })
const events: SimEvent[] = []

// 驱动循环每个 tick：
recorder.step(sim, controls.read())      // 代替 sim.step(input)，同时录制回放
sim.drainEvents(events)                  // 取走事件，交给特效、音效

// 渲染：读 sim.snapshot，位置插值 lerp(px, x, alpha)
// 结算：sim.snapshot.status !== 'playing' 后读 sim.snapshot.result
// 导出：JSON.stringify(recorder.finish(sim))
// 重开：重新 createSim(init) 与 createRecorder(init)
```

Codex 现有的 `Controls.read()` 返回结构已经和 `InputIntent` 一致，可以直接传入。

## 2. 坐标、单位与投影

1. 逻辑战场 `FIELD_W × FIELD_H` = 480 × 720，原点在左上，y 轴向下，单位逻辑像素。**所有层共用这套屏幕坐标。**
2. 渲染层摆放 `(x, y, band)` 时，从相机出发、穿过逻辑屏幕点作射线，取它和该层深度平面的交点（Codex 已实现 `FieldProjection.place`）。深度和相机参数都是渲染常量，模拟层不知道。
3. 跨层过渡：`transKind` 为 1 时是远层入场，深度从 far 插值到 `band`；为 2 时是浮升（P2），深度从 below 插值到 plane。插值系数是 `trans`（0–1）。屏幕 `(x, y)` 始终以模拟层给出的为准。
4. 视差由模拟层用卷轴表达：`snapshot.scroll.{far, plane, below}` 是各层累计下移量（逻辑像素）。下层环境装饰（船坞）必须按 `scroll.below` 移动，这样挂在上面的目标才不会和船坞"打滑"脱节。M0a 默认每 tick：far 0.4，plane 2，below 1.5。
5. 时间：模拟内部全部以 tick（1/60 s）计。`rot` 是弧度，0 表示朝屏幕下方，顺时针为正。子弹的朝向请用 `(x − px, y − py)` 推导。
6. 判定半径：实体的判定半径是 `EntityView.radius`，玩家机心半径是 `PlayerView.coreR`，准星是 `PlayerView.reticle`。调试圈直接按这几个值画。建议视觉尺寸见 `catalog.kinds[kind].visualSize`。

## 3. 生命周期与驱动

| API | 说明 |
|---|---|
| `createSim(init)` | 唯一构造入口。`init = { seed, levelId, mode?, tuning? }` |
| `sim.step(input)` | 推进 1 tick。`status` 不是 `playing` 时调用无效 |
| `sim.snapshot` | 只读，原地更新（见 §7） |
| `sim.drainEvents(out)` | 把事件追加到 `out` 并清空内部队列，返回追加条数 |
| `sim.hash()` | 32 位状态哈希 |
| `sim.catalog`、`sim.tuning`、`sim.init` | 静态数据 |
| `sim.debug` | 调度器进度和发射器倒计时，供调试面板使用 |

驱动约定（Codex 实现，已确认）：
- 固定 60 Hz，每次绘制前最多补 6 步；
- 暂停、隐藏、失焦时丢弃累积时间，并清除尚未消费的手势；
- 重开就是重新调用 `createSim`；
- 一帧补多个 tick 时，位移和 `fire` 只放进第一个 tick，持续按键和 `pointerDown` 每个 tick 都保持。

`levelId` 的取值：
- `'m1b'` 为浏览器默认关卡，`'m1'` 保留为 A 版对照。两者均为 10800 tick，见 [M1.1](design/m1-1.md)。机器人仍默认 m0，复核 B 加 `--level m1b`。
- `'m0'`（v0.2.0）：M0a 完整 60 秒。前 24.5 秒与 `gunship-01` 相同，之后依次是炮台和浮升弹、快机、第二艘炮舰（供能器在外侧 x=70），以及收尾混战。关卡说明见 [docs/design/m0.md](./design/m0.md)；
- `'gunship-01'`：回归关卡，即 I1 联调关卡，M0 的前 24.5 秒，包含第一艘炮舰遭遇；
- `'stub-gunship-01'`：场景桩，9 秒，锁定和发射是脚本写死的，机体不会受伤，适合做渲染、HUD、音效的固定用例。

`mode`：
- `{ volley: 'lift' }` 是默认，抬指发射，加满锁自动和超时自动；
- `{ volley: 'auto' }` 是兜底方案，首锁 36 tick 后自动发射；
- `invincible: true` 用于调试。

## 4. 逐帧顺序（判定的依据）

```
1 规范化输入 → 玩家移动、边界约束、保护时间倒计时、自动主炮
2 锁定获取：可锁目标在准星圈内连续 lockTicks（9）tick，加 1 锁
3 齐射：手动 > full > timeout > auto，同一 tick 只结算一次
     拆核 → 母舰立即死亡并停火 → 只清除该舰发出的普通弹 → 碎晶入账
4 关卡调度器刷出新实体
5 敌人：先开火、后运动；推进跨层过渡；挂载物（供能器）最后跟随母舰
6 主炮射弹 → 主平面敌人（第 3 步已摧毁的母舰不会再被命中或计分）
7 危险物 → 玩家机心（第 3 步被清掉的子弹已经移除，不会造成伤害；每 tick 最多受击一次）
8 教学提示
9 离屏清理；到达关卡时长则胜利（剩余敌弹以 levelEnd 移除，不计碎晶）；写快照
```

"同帧拆核、主炮致命命中、敌弹接触机心"由第 3、6、7 步的顺序保证：只计一次击毁，那颗被清掉的子弹也不会扣血。已有回归测试覆盖。

## 5. InputIntent

| 字段 | 说明 |
|---|---|
| `dragDx` / `dragDy` | 本 tick 的拖动位移，单位 1/16 逻辑像素，**整数**，没有乘灵敏度（模拟端乘 `tuning.dragSensitivity` = 1.25） |
| `axisX` / `axisY` | 键盘方向 −1、0、1，速度为 `tuning.keySpeed` = 5 px/tick |
| `pointerDown` | 主指针或鼠标左键是否按住；只用于统计和规则，不影响移动 |
| `fire` | 主动发射边沿：`'lift'`（触屏抬指）、`'mouse'`（松开左键）、`'key'`（按下空格），没有就是 `null`。**系统取消、失焦、页面隐藏一律不置位** |

模拟端用 `normalizeInput` 再规范化一次（取整、钳位、过滤非法值），回放编码也用同一个函数，保证录制值和实际生效值逐位一致。疑似换指的数据（手指速度、离屏幕边缘的距离）由输入层按帧号另外记录，不进入模拟，也不参与哈希。

## 6. 回放

浏览器使用 `?perf=1` 时，导出文件另带可选的顶层 `diagnostics`，不属于模拟契约，不进入哈希。普通回放和模拟器导出不带此字段。字段说明见 [M0 收尾](M0.md)。

```ts
interface Replay {
  format: 'sf2-replay'; version: 1; contract: string; sim: string
  init: SimInit; ticks: number
  inputs: string        // 'v1:' + 逗号分隔的游程 'count.dx.dy.flags'（base36）
  hashes: number[]      // 第 i 项对应 tick = (i+1)·60
  final: { tick; hash; status; stats: RunStats | null }
  meta: { device?, ua?, startedAt?, h5Version?, build?, note?, pilot? }
}
```

- `meta.h5Version` 与 `meta.build` 分别记录录制时的 H5 版本与主包文件名，均为可选字符串。导入后再导出保留原值，旧回放缺失时不补写。它们不参与模拟、兼容性判定或哈希。开启 `?perf=1` 时，`diagnostics.build` 仍指当前运行的主包。
- `flags = (axisX+1) | (axisY+1)<<2 | pointerDown<<4 | fire<<5`，其中 fire 取值：0 无，1 lift，2 mouse，3 key。
- **编码和解码只用 `src/sim/replay/` 的一份实现，浏览器和 Node 共用。**
- `createRecorder(init, meta)` 负责录制；`recorder.finish(sim)` 导出回放；`runReplay(replay, { untilTick?, onStep? })` 重放并比对哈希，返回 `{ ok, errors, mismatches, finalOk, warnings, sim, inputs }`。
- **结构校验**（v0.2.0）：`validateReplay(data)` 返回问题列表，不重放也不展开输入。检查项包括：
  - 格式和版本；
  - `ticks` 为 0–`MAX_REPLAY_TICKS`（36000）的整数；
  - 关卡已知；`mode` 和 `tuning` 合法（`lockCap` 为 1–64 的整数）；
  - 输入游程格式正确，展开长度等于 `ticks`；
  - 哈希为 32 位无符号整数，数量等于 `floor(ticks/60)`；
  - `final.tick` 等于 `ticks`；`final.status` 与 `final.stats` 一致。
- `runReplay` 和 `jumpTo` 会先做结构校验，不通过时抛出 `ReplayFormatError`，不会展开超长输入。完整重放后再比对结束 tick、最终哈希、状态和全部结算字段，不一致写入 `result.errors`，`ok` 为 false。
- `decodeInputs(text, maxTicks)` 和 `countInputTicks(text, maxTicks)` 都按 `maxTicks` 限长：先只计数，再展开。
- **版本兼容**。新录制使用接口 0.6.0，`m1b` 写入模拟 0.5.0，`m1` 写入模拟 0.4.1。M0、首舰和场景桩继续写入模拟 0.2.0，兼容旧模拟 0.1.0 和旧接口 0.1.0–0.5.0。M1 内测 0.3.0、0.4.0 部分波次与现版不同，重放可能校验失败，请保留原文件。版本判断按回放自身的关卡进行。哈希、输入与结算仍按原口径严格校验。
- 浏览器导入端现有的 `verifyReplay` 可以改为直接调用 `validateReplay` 和 `runReplay`（是否改由 Codex 决定）。
- **调试跳转**用 `jumpTo(replay, tick)`：从种子和输入重放到目标 tick，返回 `{ sim, recorder }`，可以接着玩、接着录。不能只改时钟。
- Node 端命令：`npm run sim:replay -- <file.json> [--until N] [--events]`，哈希不一致时以非零状态退出。
- 机器人：`npm run sim:bot -- [--bot idle|shooter|locker|locker-greedy|all] [--out <目录>] [--events]`，跑完一局并导出回放，可以当作浏览器回放加载的样例。
- 回放体积：24.5 秒一局约 1–4 KB。

## 7. SimSnapshot

**有效期**：快照和其中的 `EntityView`、`PlayerView` 对象由模拟原地更新，只在两次 `step()` 之间有效。请按 `id` 追踪实体；要留到后续帧绘制的数据请复制。

| 字段 | 说明 |
|---|---|
| `tick` | 已推进的 tick 数，初始为 0，结束后不再增加 |
| `status` | `playing` / `won` / `lost` |
| `levelLength` | 关卡总长（tick），可以用来画进度 |
| `scroll` | 各层累计卷轴位移，见 §2 |
| `entities` | 存活实体（不包括玩家），顺序稳定，但请按 `id` 追踪 |
| `player` | 位置与插值、机心半径、机体、保护时间、倾侧 `bank`、准星、`lockCap`、`lockTotal`、`autoFireIn`（距离自动发射的 tick 数，−1 表示当前不会自动发射，可用于准星倒计时环） |
| `score` / `shards` / `cancels` / `coresBroken` | HUD 用 |
| `prompt` | 教学提示编号（`'lift-to-fire'` / `'lock-core'` / `null`），文案见 `PROMPTS[id].touch` 或 `.desktop` |
| `result` | 结束后的结算数据，内容和 `end` 事件相同 |

`EntityView` 的要点：
- `harmful`：此刻能否伤人；
- `targetable`：此刻能否被锁定；
- `locks` / `lockHp`：准星标记和锁数刻度。`lockHp` 是满血时击毁所需的锁数（目录静态值）。单个目标能叠加的锁数上限是当前 `hp`。目标存活且 `locks >= hp` 时，本次齐射能击毁它。例如炮台被一锁齐射打伤后，`hp` 为 1，`lockHp` 仍是 2；
- `owner`：子弹的发射者；
- `parent`：供能器挂在哪艘炮舰上；
- `hitFlash`：剩余受击闪白 tick；
- `fireIn`（v0.3.0）：炮舰距下一次实际开火的 tick 数，见 §7.1。其他种类恒为 −1。

### 7.1 `fireIn`：炮舰开火预告（v0.3.0）

只供表现（蓄能、停火、截断蓄能），**不进入世界哈希**，模拟逻辑也不读取它。参与哈希的内部 `fireTimer` 行为不变。

**取值**（快照 tick 记为 T）：

| 值 | 含义 |
| --- | --- |
| `n ≥ 1` | 若炮舰存活，它在 tick T+n 的第 5 步开火，产生 `enemyFire`（`tick = T+n`）。逐 tick 递减到 1，开火那一 tick 跳到下一发 |
| `−1` | 没有下一次实际射击：入场过渡中（`trans < 1`）；已停火（最后一发之后，包括撤离之前的空档）；撤离中；非炮舰 |

- **快照里不会出现 0。** 开火那一 tick 的快照已经指向再下一发，或者 −1。开火本身以同一 tick 的 `enemyFire` 事件为准。
- **"实际"的含义：** 按日程，下一发若落在撤离时刻或之后（撤离判定先于开火），它不会发生，报 −1。例如 `pressure` 第二舰最后一发在 2807，按周期推算的 2951 不会发生，所以 2807–2939 都是 −1，2921 不会出现蓄能。
- **预告不包含被打断。** 拆核（第 3 步，先于第 5 步开火）或被击毁会让预告落空，这就是截断蓄能。
- **`−1` 不等于开始横移撤离。** 停火和撤离可能相隔很久（`pressure` 第二舰从 2807 停火到 2939 才平移）。横移用 `(x − px)` 判断，引擎尾焰可以直接按横向速度驱动。
- **数值实例**（`m0` 首舰）：659 tick 可伤害，快照 `fireIn = 90`；748 为 1；749 开火，快照为 144；之后依次在 893、1037、1181、1325 开火；1325 开火后为 −1；1379 开始横移。

**渲染端接入（建议）**

```ts
const CHARGE = 30                                   // 蓄能窗口，与动画长度一致
const prevFireIn = new Map<number, number>()        // id → 上一 tick 快照的 fireIn

function onTick(s: SimSnapshot, events: SimEvent[]) {
  // 1. 截断蓄能：本 tick 炮舰死亡、本 tick 它没有开火、上一 tick 处在蓄能窗口内
  for (const e of events) {
    const ship = e.t === 'coreBreak' ? e.ship : e.t === 'kill' && e.kind === 'gunship' ? e.id : 0
    if (!ship) continue
    const fired = events.some(f => f.t === 'enemyFire' && f.id === ship)
    const n = prevFireIn.get(ship) ?? -1
    if (!fired && n >= 1 && n <= CHARGE) playChargeCollapse(ship, n)   // n=1 表示本该在本 tick 开火
  }
  // 2. 蓄能与停火：只看当前快照
  prevFireIn.clear()
  for (const g of s.entities) {
    if (g.kind !== 'gunship') continue
    prevFireIn.set(g.id, g.fireIn)
    const charge = g.fireIn >= 1 && g.fireIn <= CHARGE ? 1 - (g.fireIn - 1) / CHARGE : 0   // 1/30 … 1
    const ceased = g.harmful && g.fireIn === -1                                           // 武器熄灭
    const sliding = g.x !== g.px && g.y === g.py                                           // 正在横移
    drawGunship(g, charge, ceased, sliding)
  }
}
```

- `sliding` 的判据适用于当前两艘炮舰：入场时不动，交战时一直在下压（`y ≠ py`），撤离时只做横移。以后加入新的炮舰移动方式时，需要复核这个判据。
- 主炮击毁发生在第 6 步。如果炮舰在同一 tick 的第 5 步已经开火，事件里会先有 `enemyFire`，上面的 `fired` 判断会排除这种情况。
- 跳转（`jumpTo`）后上一 tick 的值为空，第一帧不判截断，属于正常情况。
- 回归夹具：`tests/sim/firein.test.ts`。其中包括 `pressure` 的停火边界、第七轮实战（748 拆核，前一 tick `fireIn = 2`，截断），以及 `round-07/simulated-lift-749`（749 拆核与预定开火同 tick，前一 tick 为 1，拆核优先，截断）、`simulated-lift-750`（749 开火 4 发，750 拆核清 4 发，前一 tick 为 144，不截断）、`simulated-hold`（2344 四锁拆核，前一 tick 为 32，在窗口外）。

## 8. SimEvent

**有效期**：`drainEvents` 交出的事件对象，以及其中的数组，都归调用方所有，模拟不会再修改，可以长期保留。每个事件都带 `tick` 和发生位置 `x, y`，实体移除之后仍然可以播放反馈。同一 tick 内的事件按逐帧顺序排列。

| 事件 | 字段 | 建议表现 |
|---|---|---|
| `spawn` / `despawn` | `id, kind`，despawn 另有 `reason`：`offscreen` / `killed` / `hit` / `cancelled` / `levelEnd` | 入场、出场；`hit` 表示射弹或子弹命中后消失 |
| `enemyFire` | `id, pattern, count` | 炮口闪光、开火音 |
| `lockGained` | `target, targetLocks, total` | 锁定音阶第 `total` 个音，准星外圈 +1 段 |
| `lockLost` | `target, count` | 锁定标记熄灭（目标被主炮打死或离屏） |
| `volley` | `cause, locks, hits[{id, kind, locks, x, y}]` | 激光（只显示 0.3 s，向下扎入纵深）、"放出"音；`cause` 用于统计 |
| `damage` | `id, amount, by, hp` | 命中火花 |
| `kill` | `id, kind, by, score, mult` | 爆炸、飘分；同一次齐射里按 `hits` 顺序，每隔 40 ms 依次爆开，音高递增 |
| `coreBreak` | `core, ship, bonus` | 供能器碎裂 |
| `cancel` | `owner, points[], shards, score` | 每个 `point` 生成一颗碎晶飞回机身；**碎晶在这一刻已经入账**，飞行只是表现 |
| `playerHit` | `hull, by, ticksSinceRelease` | 红闪、受击音；`ticksSinceRelease` 用于统计"抬指后受击" |
| `prompt` | `id` | 显示或隐藏教学提示 |
| `end` | `result, stats` | 进入结算 |
| `flakSolid` | `id` | 浮升弹转实，此刻起 `harmful=true`，配一个短促的"咔"声 |

**浮升弹 `flak`**（v0.2.0）：
- 炮台发射时生成，`band='plane'`、`transKind=2`、`harmful=false`，在 0.6 s（36 tick）内 `trans` 从 0 到 1，屏幕位置随下层卷动；
- 转实那一刻发出 `flakSolid`，然后朝玩家当时的位置飞行，速度 160 px/s；
- 如果转实时离机心不到 48 px，就以 `despawn reason='fizzle'` 无害消散（表现建议用淡出）；
- 判伤提示以 `harmful` 为准；
- 拆掉炮台不会清除它发出的浮升弹。

**`despawn.reason` 新增 `'fizzle'`**（v0.2.0），渲染端遇到未知的 reason 时按普通消失处理即可。

## 9. 规则数值、目录与结算

- `Tuning`：所有手感和规则数值，扁平数字，默认值见 [`src/sim/data/tuning.ts`](../src/sim/data/tuning.ts)。`SimInit.tuning` 可以局部覆盖，覆盖项会写进回放。
- `Catalog`：`field` 尺寸，以及每种实体的 `band / radius / visualSize / hp / lockHp / score`。
- `RunStats`：`result, ticks, score, shards, cancels, coresBroken, kills, hullLeft, hitsTaken, volleys{lift, mouse, key, full, timeout, auto}`。

M0a 的计分规则：
- 击杀分 = 基础分 × 本次齐射的有效锁数，主炮击杀 ×1；
- 拆核奖励 200，不乘倍率；
- 每颗被清除的子弹 10 分，不乘倍率；
- 结束清场、离屏、重开都不给碎晶。

## 10. 联调复核与变更记录

### H5 v2.3 录制信息

新增可选 `ReplayMeta.h5Version` 和 `ReplayMeta.build`，见 §6。仅补充录制来源，已有字段语义、回放格式、关卡接口版本与模拟指纹不变。

### M1.1 旗舰 · 0.6.0

- `SimSnapshot.levelId` 对应 `init.levelId`，供显示和提示区分关卡。旧夹具可省略。
- A、B 仅旗舰供能器的 `EntityView.flagship` 为 true。由生成规格决定，查找舰体用 `parent`。非致死齐射更新 `coreHit = { tick, amount }`，保留最近一次供跳转恢复。以上显示字段均不进入模拟哈希。
- 旗舰 `lockHp` 初始值 A 为 4，B 为 8。每次齐射按命中锁数扣减当前 `hp`，命中后锁数清零。核心残血时仅发出伤害事件，舰体可在当 tick 正常开火。只有拆核才触发拆核奖励和清弹。主炮击毁与撤离沿用原逻辑。
- 原 A 回放按原关卡校验。比较 B 应解码输入、重新模拟和录制，同一输入的首个不同哈希位于 t9540。

### M1 新机型 · 0.5.0

- `EntityKind` 增加 `manta`、`pike`、`bastion`。与 `drone`、`dart` 组成 `FighterKind`，可用 `isFighter(kind)` 检查。远层过渡期间无害，进入主平面后能碰撞、能被主炮击毁，不能被锁定。枪骑从船坞上方入场，屏幕坐标和过渡进度仍以模拟为准。
- 枪骑抵达时生成 `EntityView.dash`，向量 `vx, vy` 固定，单位为像素/tick。`inTicks` 从 42 递减，值为 0 的当 tick 首次移动。不发射子弹。向量与剩余时间参与哈希。其他实体不提供该状态。
- 蝠翼的 `enemyFire.pattern` 为 `trident`，一次 3 发，事件坐标即开火前机体中心偏移 (0,12)。双砧为 `twin`，一次 2 发，事件为两炮口中点 (0,16)，炮口分别在事件横坐标 ±14。两机均在开火后移动，弹体出生 tick 当帧移动，取 `px/py` 可验证出生点。机炮与玩家纵距小于 96 时略过本轮。危险判读沿用普通 `bullet`，击毁射手不清弹。
- 旧版无人机的 `aimed` 仍以机体中心为事件坐标。炮舰 `fireIn`、开火事件与清弹归属不变。

### M1 试玩 · 0.4.0

`m1` 与 `m1b` 的 `snapshot.player` 包含 `weaponLevel`（1–4）、`defeated`（同结算 kills）与 `upgradedAt`（上次升级 tick，初始 0）。判伤之后检查升级，死亡时只同步击毁数。等级与升级时刻只在 M1 入哈希。击毁数沿用原 kills 的哈希。过关、重开和接管均由模拟决定，显示层不累计经验。

升级表 `UPGRADES` 由 `src/sim` 导出，时刻单位为秒。升级后下一 tick 发射，已有射弹保持原轨迹。单个 tick 可能有 2 或 4 个 `shot` 出生事件，音效只取一次。装甲护卫沿用 `drone`，以实例的 hpMax=7 判别。旗舰沿用 `gunship`，A 版供能器 lockHp=4，受伤后可继续拆核。计分、锁数上限和碰撞半径不变。原 `m0` 的时间线、主炮、哈希和成绩存储键保留。

### 历史联调记录

**Codex 已确认 I1 所需字段齐全，保留 v0.1.0。**

1. 船坞按逻辑像素累计位移定位。绘制时从 `scroll.below` 减去未插值的那一段位移，再对循环段取模并做射线投影。挂载目标与支座使用同一插值时刻。切换纵深只改变表现，不能改模拟速度。
2. `pointerDown` 与输入层一致，表示战场已接管且尚未结束的主触点或鼠标左键。界面按钮、第二指和右键不参与。正常松开时本次采样可同时出现 `pointerDown=false` 与 `fire='lift'/'mouse'`。系统取消、意外丢失捕获不发射。正常抬指后的自动释放捕获不撤销已记录的发射。
3. 子弹用 `(x-px, y-py)` 推导朝向，位移为零时用无方向标记，无需补充 `rot`。保留 `result`、`scroll`、`autoFireIn`、`transKind/trans`、`prompt`。P2 浮升弹以 `harmful` 为判伤提示依据。

**联调注意事项**　每步先清空调用方的事件数组，再调用 `drainEvents`。从 `jumpTo` 恢复后先排空历史事件，避免重复播放。固定演示使用空闲输入，防止人为操作影响脚本。

**Codex 已确认 I2 使用 v0.2.0，无新增必填字段。** 浏览器通过 `runReplay` 复用共享格式校验、长度限制、哈希和结算比对。导入端另拒绝空片段。正式关卡默认 `m0`，I1 仍使用 `gunship-01`。下层炮台与浮升弹沿用快照位置，`trans` 控制纵深，`harmful` 决定何时显示实心弹，`flakSolid` 触发短音效，`fizzle` 只淡出。外置支架由 `core.parent` 确定。

**给 Claude 的时间线备注**　实测 `m0` 从 20 秒开始叠加炮台，22 秒加入快机。第 2814 tick（46.9 秒）第二艘炮舰仍在 x=150，第 2939 tick（约 49 秒）才首次左移。建议把波次表中“同 gunship-01”限定为首舰波次，并分开描述密集弹幕和撤离。无需改变模拟时序。复现方法见 [I2 联调记录](tech/I2.md)。

**暂缓**：下潜（M0b）。`SimMode` 和 `InputIntent` 里暂时都没有下潜字段，到时作为可选字段加入并升小版本。

| 版本 | 日期 | 变更 |
|---|---|---|
| 0.6.0 | 2026-12-24 | 新增 m1b 与只读显示字段 levelId、flagship、coreHit。B 模拟 0.5.0。 |
| 0.5.0 | 2026-12-24 | M1 三种敌机、两种开火事件模式、冲刺预告与第 173 秒增援定版。M1 模拟 0.4.1。 |
| 0.4.0 | 2026-12-24 | 新增 m1 与三项玩家字段，按关卡区分模拟版本。 |
| 0.3.0 | 2026-12-19 | KK 批准。`EntityView` 新增只读字段 `fireIn`（§7.1）：炮舰距下一次实际开火的 tick 数，没有下一发时为 −1，其他种类恒为 −1。不进入世界哈希，`fireTimer`、AI、移动、开火节奏、碰撞、计分和关卡参数都不变；`SIM_VERSION` 保持 0.2.0。0.1.0 和 0.2.0 的回放逐位兼容、无版本警告。`lockCharge` 继续暂缓 |
| 0.2.0（注释） | 2026-12-19 | 只更正 `locks` 和 `lockHp` 的注释（Codex 在雨燕 V2 联调中指出）：`lockHp` 是满血时所需的锁数，叠加上限是当前 `hp`。类型、行为和版本号都不变 |
| 0.2.0 | 2026-12-19 | 向后兼容扩展：`LevelId` 增加 `'m0'`；`DespawnReason` 增加 `'fizzle'`；`ReplayCheck` 增加 `errors`；新增常量 `MAX_REPLAY_TICKS`；新增共享校验 `validateReplay`、`countInputTicks`、`ReplayFormatError`。浮升弹、快机、炮台开始出现。旧回放逐位兼容 |
| 0.1.0 | 2026-12-19 | 初稿。吸收 Codex 回复：`fire` 改为来源枚举；同帧拆核优先于主炮和判伤；跳转从输入重放；补全 `Tuning`、`RunStats`、事件有效期。新增 `snapshot.result`、`scroll`、`autoFireIn` |
