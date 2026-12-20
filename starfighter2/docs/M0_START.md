# Star Fighter 2｜M0 开工说明

> 本文记录开工时的约定。工程交付与当前待测项见 [M0 收尾](M0.md)。

KK 已确认第二轮调整，启动 M0a。直接在现有 `main` 和同一工作区协作，不新建分支或 worktree。旧稿中 B4 的分支准备要求取消。两边只改各自文件，保留现有未提交改动，避免全仓格式化、暂存、清理或切换版本。

## 首个联调目标 I1

在 iPhone Safari、Android Chrome 上单手拖动雨燕，锁定并摧毁 `gunship-01` 的供能器。只清掉这艘炮舰发射的普通弹，碎晶立即计分。浏览器导出的回放能在 Node 复现，每 60 tick 的哈希和最终结算一致。桌面 Chrome、Safari 验证基本操作。I1 后再补齐 60 秒波次，下潜留到内测通过后的 M0b 备选。

## 并行交付

| 负责人 | 当前负责的文件 | 先交付什么 |
| --- | --- | --- |
| Claude | `src/contract/`、`docs/CONTRACTS.md` 初稿，`src/sim/`、`tools/sim/`、`tests/sim/`、`docs/design/` | 先给出 v0.1 类型、入口和示例，随后用相同接口跑通第一艘炮舰的场景桩、真实模拟、回放和规则测试 |
| Codex | npm、TS、Vite、ESLint 配置，`index.html`、`src/main.ts`、`src/style.css`、`src/engine/`、`src/input/`、`src/render/`、`src/ui/`、`src/audio/` 及对应测试 | 工程、固定步长、设备输入、三层投影试飞场。拿到接口后接入快照、事件、HUD 与浏览器回放 |

共享接口由 Claude 先写，Codex 只读复核，再由双方确认 v0.1。统一从 `src/contract/index.ts` 导出类型，从 `src/sim/index.ts` 导出 `createSim`。接口有改动先说明字段和影响，避免两边同时编辑。试飞场的静态目标和指示光束仅验证投影，不作为战斗模拟。

## 实现依据

结合 [联合稿](./DESIGN_JOINT.md)、[Claude 评审第 3–7 节](./REVIEW_CLAUDE_V02.md) 与 [Codex 回复](./REVIEW_CODEX_V02.md)。冲突处按以下约定执行。

- 逻辑战场 480 × 720，60 Hz。渲染按相机射线落到各层。拖动输入单位为 1/16 逻辑像素，模拟端乘 1.25。抬指、松鼠标、空格分别传入 `lift`、`mouse`、`key`，无操作为 `null`。取消、失焦、隐藏不发射。
- 四锁上限，供能器三锁。满锁 48 tick 或持锁期间 150 tick 无新增自动发射。手动优先，其次满锁，再次超时，同帧只发一次。模拟记录实际发射来源。
- 同帧拆核优先于主炮击杀及敌弹判伤。拆核奖励 200 分，清除的普通弹每颗 10 分，两者均不乘倍率。结束清场不加分。受击保留已有锁。
- 首舰参数按 Claude §3.4。第二艘舰体 x=150，弱点先放 x=70。记录准星与弱点移动轨迹，单独统计发射来源，结合试玩复述判断主动性。
- 浏览器与 Node 共用模拟端回放编解码。明确事件有效期、`Tuning`、`RunStats` 和回放版本。调试跳转从种子和输入重放，不能只改时钟。

## 本地运行

在 `starfighter2/` 执行。新环境先运行 `npm ci`，共享工作区已安装依赖，无需重复安装。

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | Vite 本地开发，默认端口 5174 |
| `npm test`、`npm run lint`、`npm run build` | Vitest、ESLint、严格类型检查与构建 |
| `npm run sim:replay -- <回放路径>` | 回放校验与主动拆核统计 |
| `npm run sim:bot` | 机器人回放与可达性验证 |

交接时列出改动文件、可运行命令、测试结果和待联调事项。首版类型就绪即可通知另一方，不必等整关完成。
