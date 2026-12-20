# Star Fighter 2 · 断环突袭

60 秒竖屏太空射击 Demo。拖动战机，主炮自动攻击飞行层敌机。用机头前方的准星扫过下层目标，移开后仍能保锁，抬指齐射。锁住炮舰供能器可以同时清掉它的弹幕。空心弹在上浮，转为实心后才会造成伤害。

**M0 工程版**面向 iPhone Safari 和 Android Chrome，也支持桌面鼠标、方向键或 WASD 移动，空格齐射，P 暂停，R 重开。真机性能、外放和五人首玩单独验收。详见 [M0 收尾记录](docs/M0.md) 与 [试玩记录表](docs/design/m0-playtest.md)。

## 本地启动

从仓库根目录进入本项目。建议使用 Node.js 22.12+ 或 24 LTS。

```sh
cd starfighter2
npm ci
npm run dev
```

默认开发地址为 [localhost:5174](http://localhost:5174/)。浏览器需支持 WebGL 2。音效在点按启动后启用，可点扬声器图标静音。运行游戏不需要 Blender、模型服务或 API 密钥。

| 参数 | 用途 |
| --- | --- |
| `?perf=1` | 暂停和结算显示性能，下载的回放包含本机性能摘要 |
| `?guide=0&perf=1` | 首玩两局均关闭额外的保锁教学 |
| `?replay=pressure&at=41` | 从 41 秒开始看压力回放。可换成 i1、i2、locker |
| `?level=gunship-01` | 24.5 秒首舰演练。另有 stub-gunship-01 演示 |
| `?quality=low` | 固定低档。可选 medium、high，省略时自动调节 |
| `?depth=0`、`?vfx=off` | 分别观察弱纵深和关闭装饰特效的基线 |
| `?audio=1`、`?air=0` | 分别对照旧版音效和关闭气流声 |
| `?debug` | 显示判定圈等调试信息 |

## 验证

```sh
CHECK_ONLY=1 ./deploy.sh
npm run sim:replay -- public/replays/pressure.json --analyze
npm run sim:read -- tests/fixtures/replays/sf2-m0-3600-8.json --detail
npm run sim:bot -- --reach --out .checks/bots
```

第一条只在本地运行 lint、单测、类型检查、构建和发布清单检查。开发者如需解析结果，使用 `npm run --silent sim:replay -- <文件> --json`。手机原始回放保存在本地 `docs/replay/`，Git 只跟踪去除 UA 和录制时间的固定测试副本。仅 `public/replays/` 下的四个示例随网页构建。

浏览器自动检查需要已安装的 Google Chrome。生产流程测试另需 Playwright WebKit，首次可用 `npx playwright-core install webkit` 安装，或用 `WEBKIT_PATH` 指向可用的 Playwright WebKit 启动器。

```sh
npm run build
npm run test:browser
npm run art:flight -- --vfx
npm run art:check -- --vfx --full
ART_WIDTH=360 ART_HEIGHT=800 ART_DPR=2 npm run art:check -- --vfx
ART_WIDTH=393 ART_HEIGHT=844 ART_DPR=2 npm run art:check -- --vfx
```

截图与临时报告放在 `.checks/`。生产构建仅使用 `dist/`。网站发布与 Git 推送分开，`./deploy.sh` 默认远端预演，只有显式设置 `DRY_RUN=0` 才会更新网站。

## 工程与文档

| 目录 | 说明 |
| --- | --- |
| [src/contract](src/contract) · [src/sim](src/sim) | [接口 0.3.0](docs/CONTRACTS.md)、60 Hz 确定性模拟 0.2.0、[M0 波次和计分](docs/design/m0.md) |
| [src/engine](src/engine) · [src/input](src/input) · [src/ui](src/ui) | 固定步长、输入、回放会话、性能记录和机库 |
| [src/render](src/render) · [src/audio](src/audio) | Three.js 世界层、Canvas 判定层、Web Audio。见[第九轮音画实现](docs/tech/ROUND_09.md) |
| [art/blender](art/blender) · [tools/art](tools/art) | Blender 源文件、导出脚本和回归工具。详见[雨燕](docs/tech/SWIFT_V2.md)、[炮舰](docs/tech/GUNSHIP_V2.md)、[解体碎片](docs/tech/GUNSHIP_DEBRIS.md) |
| [tools/sim](tools/sim) · [tests](tests) | 回放校验、可读性分析、机器人与自动测试 |
| [docs](docs) | [联合设计](docs/DESIGN_JOINT.md)、[第八轮复盘](docs/replay/ROUND_08.md)、[Claude 评审](docs/design/review-round-08.md)、[M1 草案](docs/design/m1-gameplay-proposal.md)。历史方案中的旧参数仅用于追溯 |
