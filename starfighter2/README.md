# Star Fighter 2 · 断环突袭

60 秒竖屏太空射击 Demo。拖动战机，主炮自动攻击飞行层敌机。用机头前方的准星扫过下层目标，移开后仍能保锁，抬指齐射。锁住炮舰供能器可以同时清掉它的弹幕。空心弹在上浮，转为实心后才会造成伤害。

**M0.6 稳定性与体验优化**。面向 iPhone Safari、Android Chrome，支持 Mac 和 PC 键鼠操作。当前构建包含 M0.5 模型与环境、战斗音乐、成绩面板和手机性能诊断。m0 保留模拟 0.2.0、接口 0.3.0。真机性能和五人首玩单独验收。

- [M0.6 改动、同帧对照与阴影性能测试](docs/M0_6.md) · [联合复核分工](docs/M0_GEMINI_FOLLOWUP.md)
- [收尾说明、真机复测和验证记录](docs/M0_FINAL.md) · [第十一轮复盘](docs/replay/ROUND_11.md) · [首玩记录表](docs/design/m0-playtest.md)
- [结算界面](docs/tech/m0-result.png) · [五类模型](docs/tech/units-v1/lineup.png) · [环境对照](docs/tech/orbit/compare.png) · [解体对照](docs/tech/orbit/breakup.png)
- [实战混音](docs/tech/audio/SF2-BWV847.mp4) · [60 秒音乐](src/assets/bwv847.mp3) · [公版乐谱与制作方法](docs/tech/BGM.md)

## Mac 与 PC 操作

主炮自动开火。用 **WASD 或方向键** 移动，按住 **Shift** 半速微调。瞄准炮台或供能器，看到“可击毁”或“可拆核清弹”后按一次 **空格** 齐射。提前发射也有效，但可能只打掉部分装甲。按住空格不会连发。

鼠标可按住左键拖动，松开齐射。如果在这次拖动中已用空格打出齐射，松开左键不再补发。**P / Esc** 暂停或继续，**R** 重开。

## 本地启动

从仓库根目录进入本项目。建议使用 Node.js 22.12+ 或 24 LTS。

```sh
cd starfighter2
npm ci
npm run dev
```

默认开发地址为 [localhost:5174](http://localhost:5174/)。浏览器需支持 WebGL 2。点按开始后默认开启音效和音乐。音符按钮单独切换音乐，扬声器控制总静音。运行游戏不需要 Blender、模型服务或 API 密钥。

| 参数 | 用途 |
| --- | --- |
| `?perf=1&baseline=1` | 机库资源就绪后停绘约 2.3 秒，测空场帧率。手动开局可跳过 |
| `?perf=1&shadows=0` | 仅在性能诊断时关闭实时阴影。导出 `diagnostics.shadows` 和 `contextLosses` |
| `?perf=1` | 暂停和结算显示性能，下载的回放包含本机性能摘要与关键帧窗口 |
| `?guide=0&perf=1` | 首玩两局均关闭额外的保锁教学 |
| `?replay=pressure&at=41` | 从 41 秒开始看压力回放。可换成 i1、i2、locker |
| `?level=gunship-01` | 24.5 秒首舰演练。另有 stub-gunship-01 演示 |
| `?units=legacy` | 对照 M0 的五类程序化模型。默认使用 Blender 版本 |
| `?quality=low` | 固定低档。可选 medium、high，省略时自动调节 |
| `?depth=0`、`?vfx=off` | 分别观察弱纵深和关闭装饰特效的基线 |
| `?music=0`、`?music=1` | 本次加载关闭或开启音乐，便于对照手机外放 |
| `?audio=1`、`?air=0` | 分别对照旧版音效和关闭气流声 |
| `?debug` | 显示判定圈等调试信息 |

## 验证

```sh
CHECK_ONLY=1 ./deploy.sh
npm run sim:replay -- public/replays/pressure.json --analyze
npm run sim:read -- tests/fixtures/replays/sf2-m0-3600-11.json --detail
npx tsx tools/sim/fourlock.ts tests/fixtures/replays/sf2-m0-3600*.json
npm run sim:bot -- --reach --out .checks/bots
```

第一条只在本地运行 lint、单测、类型检查、构建和发布清单检查。开发者如需解析结果，使用 `npm run --silent sim:replay -- <文件> --json`。手机原始回放保存在本地 `docs/replay/`，Git 只跟踪去除 UA 和录制时间的固定测试副本。仅 `public/replays/` 下的四个示例随网页构建。

浏览器自动检查需要已安装的 Google Chrome。生产流程测试另需 Playwright WebKit，首次可用 `npx playwright-core install webkit` 安装，或用 `WEBKIT_PATH` 指向可用的 Playwright WebKit 启动器。

```sh
npm run build
npm run test:browser
npm run art:flight -- --vfx
npm run art:check -- --units
npm run art:check -- --vfx --full
ART_WIDTH=360 ART_HEIGHT=800 ART_DPR=2 npm run art:check -- --vfx
ART_WIDTH=393 ART_HEIGHT=844 ART_DPR=2 npm run art:check -- --vfx
ART_WIDTH=402 ART_HEIGHT=714 ART_DPR=3 npm run art:check -- --vfx --low
```

截图与临时报告放在 `.checks/`。生产构建仅使用 `dist/`。网站发布与 Git 推送分开，`./deploy.sh` 默认远端预演，只有显式设置 `DRY_RUN=0` 才会更新网站。

## 工程与文档

| 目录 | 说明 |
| --- | --- |
| [src/contract](src/contract) · [src/sim](src/sim) | [接口 0.3.0](docs/CONTRACTS.md)、60 Hz 确定性模拟 0.2.0、[M0 波次和计分](docs/design/m0.md) |
| [src/engine](src/engine) · [src/input](src/input) · [src/ui](src/ui) | 固定步长、输入、回放会话、性能记录和机库 |
| [src/render](src/render) · [src/audio](src/audio) | Three.js 世界层、Canvas 判定层、Web Audio。见[第九轮音画实现](docs/tech/ROUND_09.md) |
| [art/blender](art/blender) · [tools/art](tools/art) | Blender 源文件、导出脚本和回归工具。详见[雨燕](docs/tech/SWIFT_V2.md)、[炮舰](docs/tech/GUNSHIP_V2.md)、[解体碎片](docs/tech/GUNSHIP_DEBRIS.md)和[敌方单位及环境](docs/M0_5.md) |
| [tools/music](tools/music) | [公版曲源与电子配器](docs/tech/BGM.md)，MP3 可由本地 MIDI 重建 |
| [tools/sim](tools/sim) · [tests](tests) | 回放校验、可读性分析、机器人与自动测试 |
| [docs](docs) | [联合设计](docs/DESIGN_JOINT.md)、[历次工程基线](docs/M0.md)、[Claude 模型评审](docs/design/review-m0-5.md)、[M1 草案](docs/design/m1-gameplay-proposal.md)。历史方案中的旧参数仅用于追溯 |
