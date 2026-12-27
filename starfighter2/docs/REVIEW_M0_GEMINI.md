# Star Fighter 2 · M0 外部只读审核反馈

**Gemini Neon（外部审核） · 2026-12-20 · 致 KK / Codex Astra-6.3 / Claude Opus-5.5**

> 本文基于 M0 工程收尾状态（模拟 `0.2.0`、接口 `0.3.0`、23 个测试文件 / 202 项单测全绿、`typecheck` / `lint` 全通过）整理，全程只读审核。**遵守 M0 冻结原则**：在五人首玩与真机基线（`?perf=1&baseline=1`）结果收回前，本文不要求立即改动 `src/sim/`、`src/contract/` 或线上基线；各项按「建议在进入 M1 前（或首玩发现问题后一并）修复」「P2 工程健壮性」「进入 M1 前的轻量化清理」分级列出，供收尾和 M1 开工前排期。

参考基线：[M0 工程收尾](./M0_FINAL.md) · [Claude 收尾评审](./design/review-m0-final.md) · [第十一轮实测](replay/m0/ROUND_11.md) · [首玩记录表](./design/m0-playtest.md) · [可读性评审](./design/art-readability.md) · [接口契约](./CONTRACTS.md)

---

## 一、总体判断

- **工程完成度与方法论扎实**：模拟/渲染分离、确定性数学（`dsin`/`dcos`）与逐位哈希、11 轮回放复核、着色器预编译、`IdleBaseline` 与按事件计时的性能诊断都已经落地；Blender GLB（雨燕 V2、炮舰 V2、24 块解体碎片、五类小型单位）和 BWV 847 配乐的整体完成度远超普通 60 秒原型。
- **M0 当前瓶颈不在代码数量，而在外部验证**：仍需用新构建在真机上归因 iPhone 30 FPS（并补齐 Android Chrome 与后台恢复），以及通过五人首玩验证新玩家理解度（另附议 Claude `C1`：建议首局至少保留一版默认线上配置，避免线上自带的保锁引导从未被新手测过）。
- **下列清单聚焦真实 Bug、移动端隐患和 M1 扩展耦合**，按优先级排序。

---

## 二、P1 · 建议在进入 M1 前（或首玩发现问题后一并）修复

### 1. 机心白点绘制顺序偏离 §3.1 底线

- **位置**：[overlay.ts](../src/render/overlay.ts#L792-L873)
- **现状**：792–796 行先绘制了玩家机心白点，799–873 行才绘制敌方实弹的尾迹、橙环、填充圆盘与高光点。尽管 785 行注释写了 *"before redrawing the white heart"*，但实弹之后并未重绘机心白点。
- **影响**：与[可读性评审 §3.1](./design/art-readability.md#L104) 底线（“机心白点画在实弹之上”）相反；极端擦弹（如第九轮 1.6 px 净距）时，实弹会覆盖机心白点边缘。
- **建议**：保持机心暗色衬底在下方，将 792–796 行的白色机心绘制移至 873 行（所有实弹、尾迹与高光点）之后。

### 2. 音效系统的三处具体 Bug

1. **恢复暂停 / 点“载入回放”误播起飞音效**
   - **位置**：[main.ts](../src/main.ts#L368-L373)、[main.ts](../src/main.ts#L410)、[main.ts](../src/main.ts#L443) → [effects.ts](../src/audio/effects.ts#L216)
   - **现状**：上述入口均调用 `sound.unlock()`，而 `effects.ts` 第 216 行无论 `AudioContext` 是否已经处于 `running`，都会无条件触发 `launch` 音效（0.42 s）。结果暂停后点「继续飞行」或按 `P`/`Esc` 恢复会响起飞音；机库点「载入回放」尚未选文件也会先响起飞音。
   - **建议**：拆分「唤醒/恢复 `AudioContext`」与「播放 `launch` 音效」两个意图（如 `unlock(mode: 'launch' | 'preview' | 'resume')`），仅在新开局或试听时触发声音。

2. **同 tick 得锁并触发齐射时漏判 `lockReady`**
   - **位置**：[main.ts](../src/main.ts#L238-L244) → [effects.ts](../src/audio/effects.ts#L33-L36)
   - **现状**：`main.ts` 传给 `sound.play()` 的是整 tick 步进**后**的 `flight.sim.snapshot.entities`；`cueFor()` 用 `canDestroy(target)` 查询步进后的 `locks` 和存活状态。当同一 tick 内「第 2 步得锁 → 第 3 步立即齐射消耗锁/击毁目标」（如 `r9 t398`、`r4 t2609`），快照中目标锁数已清零或已移除，导致致死锁定错播成普通 `lockGained`。
   - **建议**：不要在事件消费时依赖已被同 tick 后续步骤改写的 `target.locks`；可基于同 tick 事件序列推导，或用 `event.targetLocks` 与目标血量核对。

3. **`BattleMusic` 自然播满 60 秒时未清空 `this.voice`**
   - **位置**：[music.ts](../src/audio/music.ts#L128-L133)
   - **现状**：`source.onended` 只在 `this.fading?.source === source` 时清理引用，未处理 `this.voice?.source === source` 的自然结束情况。若音频时钟略快于模拟 tick 提前几毫秒播完，`music.status` 会短暂滞留在 `'playing'`。
   - **建议**：在 `onended` 中补上 `if (this.voice?.source === source) this.voice = undefined`。

### 3. 准星内圈自动发射倒计时环在多数时间内为静态整圆

- **位置**：[overlay.ts](../src/render/overlay.ts#L738-L749)
- **现状**：在 `enhanced` 模式下，弧长计算为 `Math.min(1, p.autoFireIn / 20) * tau`。当剩余时间 `> 20` tick（150 tick 超时中的前 130 tick）时，比例始终被钳位到 `1.0`，准星内部会长期多出一圈静止不动的第三层青色闭环（见 [guide-2207.png](replay/m0/round-11/guide-2207.png)），直到最后 0.33 秒才突然收缩。另外，非增强分支在 `auto` 兜底模式下仍固定按 `t.holdTimeoutTicks`（150）而非 `t.autoVolleyTicks`（36）作为分母。
- **建议**：仅在最后 `48` tick（0.8 秒）显示倒计时环，或按当前模式实际生效的上限平滑收缩，平时去掉这层静止同心环以减轻准星内部拥挤感。

### 4. `+1 → +300` 收益提示框遮挡炮舰 B 舰体

- **位置**：[lockHints.ts](../src/render/lockHints.ts#L69-L83)（实机效果见 [guide-2207.png](replay/m0/round-11/guide-2207.png)）
- **现状**：避让检测排除了 `core`、可锁目标和敌弹，但未将 `gunship` 舰体纳入避让范围，导致黑底矩形提示框直接压在第二艘炮舰正中。
- **建议**：在避让判定中补充 `gunship` 舰体范围；同时在五人首玩访谈中重点观察新玩家是否真能读懂 `+1 → +300` 的含义，必要时改为更直白的文案。

---

## 三、P2 · 几处零星工程健壮性与移动端性能隐患

### 1. 低档画质减负力度有限，解释 iPhone 30 FPS 时需重点排查

- **位置**：[range.ts](../src/render/range.ts#L76-L93)、[range.ts](../src/render/range.ts#L247-L251)、[orbit.ts](../src/render/orbit.ts#L76-L128)、[overlay.ts](../src/render/overlay.ts#L50)
- **现状**：第九至十一轮 iPhone Safari 全程处于低档仍为 30.0 FPS / P95 34 ms。目前低档（`tier === 0`）仅把 3D 层 DPR 从 2 降到 1.5 并减少粒子预算，仍保留了：
  - 512×512 `PCFShadowMap` 实时阴影 Pass（每帧对雨燕 V2 与炮舰 V2 多跑一遍阴影绘制，但战机大多位于太空开阔中轴上方，阴影收益偏低）；
  - 判定层 2D Canvas 仍运行在 DPR 2；
  - 背景行星片元着色器在开阔中通道每像素仍执行约 9 次纹理采样；
  - 战斗开局约 2 秒从默认中档降到低档时，[range.ts](../src/render/range.ts#L250) 会调用 `setDrawingBufferSize()` 重建 MSAA 缓冲，可能引入一次瞬时掉帧。
- **建议**：先用 `?perf=1&baseline=1` 区分系统限频与渲染瓶颈。若空场约 60 FPS 而实战落到 30 FPS，优先在低档关闭实时阴影并评估下调天空着色器采样与 2D 覆盖层 DPR。

### 2. 生产环境 `InstancedMesh` 容量无保护越界

- **位置**：[units.ts](../src/render/units.ts#L103)、[units.ts](../src/render/units.ts#L121-L128)
- **现状**：五类单位批次容量固定为 `16`；溢出检查只在 `import.meta.env.DEV` 下抛错，生产环境会继续递增 `mesh.count` 并越界写入。M0 同类实体数量 ≤ 8 暂不触发，但 M1 波次加密存在隐患。
- **建议**：生产环境增加 `if (mesh.count >= mesh.instanceMatrix.count) return` 保护（或动态扩容），并按 M1 峰值预留容量。

### 3. 缺少 WebGL 上下文丢失恢复

- **位置**：[range.ts](../src/render/range.ts#L76)
- **现状**：`#space` canvas 未监听 `webglcontextlost` / `webglcontextrestored`。iOS Safari 切后台、锁屏或接电话后若上下文被系统回收，画面可能静默黑屏且无恢复提示。
- **建议**：监听上述事件，`preventDefault()` 后提示玩家或自动暂停/重建。

### 4. 高刷屏（120 Hz）与跨帧率一致性

- **位置**：[range.ts](../src/render/range.ts#L231-L233)、[overlay.ts](../src/render/overlay.ts#L530)
- **现状**：
  - 相机横向追随 `steer()` 在 `draw()` 中按渲染帧调用固定阻尼 `0.093`，30 / 60 / 120 Hz 设备下镜头回正速度相差 2–4 倍，也与 60 Hz 步进的 `art:check` 不一致；
  - 2D 粒子 `particles()` 传入的是整数 `s.tick`，高刷屏上爆炸/激光/碎晶以 60 Hz 跳帧而实体以 120 Hz 平滑移动。
- **建议**：相机追随改为按 sim tick 推进再插值（或使用 `dt` 指数补偿）；`particles()` 传入 `s.tick - 1 + a`（在 `art:check` 默认 `a = 1` 下结果逐像素完全不变）。

### 5. 首屏冷加载体积（未压缩 GLB + 音频约 3.1 MB）

- **位置**：`dist/assets/`（`bwv847.mp3` 939 KB + `gunship-v2.glb` 811 KB + `swift-v2.glb` 504 KB + `gunship-debris.glb` 171 KB + `units-v1.glb` 155 KB + JS 约 732 KB）
- **现状**：四个 GLB 均未启用 Draco/meshopt 压缩且开局并发加载；[ROUND_11.md](replay/m0/ROUND_11.md#L32) 已观察到 WebKit 冷加载 MP3 耗时约 7.4 秒。
- **建议**：M1 增加旗舰「冕蚀」与新环境前，提前评估 GLB 压缩（Blender 4.5 已自带 Draco）与按关卡/按需加载策略，守住弱网冷启动体验。

### 6. 模拟层两处微瑕记录（M0 冻结期内不动，升版本时处理）

- [sim.ts](../src/sim/sim.ts#L106)：`debug.emitters` 将炮台的 `pattern` 误标为 `'aimed'`（应为 `'flak'`）。
- [hash.ts](../src/sim/core/hash.ts#L13-L18)：`num(x)` 直接按 `Float64` 原始位混入哈希，`-0` 与 `+0` 哈希不同；下次升模拟版本号时建议先归一化 `x === 0 ? 0 : x`，避免未来跨平台隐性分叉。

---

## 四、进入 M1 前的「轻量化清理」清单

**建议时机**：五人首玩与真机基线验收签字**之后**、开写 M1（3 分钟首关、成长/Overdrive、双核旗舰「冕蚀」）**之前**，集中投入半天完成。

### A. 裁剪实验双路径并拆薄核心大文件

- M0 对比实验归档后，清理仅用于 A/B 对照的旧分支（如 `vfx=0` / `legacy` / `audio=1`），避免后续每次改视觉或音效都要双份维护。
- 拆薄两个职责已明显膨胀的渲染文件：
  - [overlay.ts](../src/render/overlay.ts)（当前 **894 行**）按职责拆分：弹幕与机心层 / 锁定与提示层 / 2D 粒子与文字层；
  - [range.ts](../src/render/range.ts)（当前 **433 行**）拆出：资产加载与预编译管理 / 实体生命周期与场景呈现。

### B. 解除 M0 单体隐性耦合（为双核旗舰与 3 分钟关卡铺路）

1. **模拟层拆核耦合**：[lock.ts](../src/sim/systems/lock.ts#L81-L97) 的 `breakCore()` 目前默认“拆核 = 立即摧毁母舰”，[world.ts](../src/sim/world.ts#L155-L157) 默认母舰死亡时级联移除所有子实体。M1 旗舰需要“双供能器各管一门炮塔、单拆只扣 20% 血不炸船、二阶段 6 节点”，建议提前抽象为数据驱动的多挂点部位规则（如区分摧毁母舰 vs 扣血并停火对应武器）。
2. **炮舰渲染单体耦合**：[gunship.ts](../src/render/gunship.ts#L70-L76)、[gunship.ts](../src/render/gunship.ts#L132-L144) 目前共享单份 `BufferGeometry` 并直接改写 `setDrawRange()`、共享单份 `hull`/`light` 材质并原地修改 `emissive`/`color`、硬编码外置偏移 `(-80, -40, 0)` 且用 `scale.x *= -1` 镜像整船。同屏出现多艘炮舰、双核旗舰或受击切回机库时会出现互相污染；建议改为按实例克隆材质/独立控制可见范围，并将挂点偏移改为数据驱动。
3. **音乐 60 秒硬编码**：[music.ts](../src/audio/music.ts#L53) 和 [music.ts](../src/audio/music.ts#L107) 硬编码校验并截断时长为 `60 ± 0.15s`。进入 3 分钟关卡前需参数化曲目时长并支持循环或分段切换。

### C. 统一代码格式约束

- 目前仓库缺少统一格式化配置（如部分文件空格与换行风格明显偏紧凑），多模型协作修改时容易引入无关 diff 噪音。建议补一份极轻量的格式化规则（Prettier 或 ESLint 风格规则），在清理轮一次性收敛。

---

## 五、建议分工与执行顺序速查

| 类别 | 事项 | 建议主责 | 建议时机 |
| --- | --- | --- | --- |
| M0 验收 | 真机 `?perf=1&baseline=1` 归因、Android Chrome 与后台恢复、五人首玩（建议复议 `?guide=0`） | KK（组织实测）+ Claude（复核回放）+ Codex（诊断分析） | **立即** |
| P1 | 机心白点移至实弹之后（`overlay.ts`） | Codex | 首玩发现问题后，或 M1 前一并修 |
| P1 | 音效三处 Bug（`launch` 误播、同 tick `lockReady`、`BattleMusic.onended`） | Codex | 首玩发现问题后，或 M1 前一并修 |
| P1 | 准星内圈倒计时环钳位 + `autoVolleyTicks` 分母（`overlay.ts`） | Codex | 首玩发现问题后，或 M1 前一并修 |
| P1 | `+1 → +300` 提示框避让 `gunship` 舰体（`lockHints.ts`） | Codex + Claude（复核文案） | 首玩发现问题后，或 M1 前一并修 |
| P2 | 低档阴影/天空采样/DPR 减负、`InstancedMesh` 保护、`webglcontextlost`、高刷屏 `steer()`/粒子插值、GLB 压缩 | Codex | 依真机数据决定，最晚 M1 前 |
| P2 | `debug.emitters` 标记修正、`hash.ts` `-0` 归一化 | Claude | 下次升模拟版本时 |
| 轻量化清理 | 裁剪旧对比分支、拆分 `overlay.ts`/`range.ts`、解除 `gunship.ts`/`music.ts` 单体耦合、统一格式化 | Codex | M0 验收后、M1 开工前 |
| 轻量化清理 | 抽象 `breakCore()` 多挂点部位模型，供双核旗舰复用 | Claude | M0 验收后、M1 开工前 |
