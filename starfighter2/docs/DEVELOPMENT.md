# Star Fighter 2 开发参考

[启动、验证与发布](../README.md) · 以下命令均在 starfighter2/ 下执行。

## Mac 与 PC 操作

主炮自动开火。用 **WASD 或方向键** 移动，按住 **Shift** 半速微调。瞄准炮台或供能器，看到“可击毁”或“可拆核清弹”后按一次 **空格** 齐射。提前发射也有效，但可能只打掉部分装甲。按住空格不会连发。

鼠标可按住左键拖动，松开齐射。如果在这次拖动中已用空格打出齐射，松开左键不再补发。**P / Esc** 暂停或继续，**R** 重开。

## 调试参数

| 参数 | 用途 |
| --- | --- |
| `?lang=zh`、`?lang=en` | 分别指定中文或英文。未指定有效值时，先读本机保存的选择（`sf2.lang`），再按浏览器语言选择（中文用中文，其余用英文）。只在机库显示切换按钮，手动切换会保存选择，并同步更新网址中已有的 `lang` 参数 |
| `?prefetch=0` | 关闭结算页下一关资源预取，便于同机对照 |
| `?perf=1&baseline=1` | 机库资源就绪后停绘约 2.3 秒，测空场帧率。手动开局可跳过 |
| `?perf=1&shadows=0` | 仅在性能诊断时关闭实时阴影。导出 `diagnostics.shadows` 和 `contextLosses` |
| `?perf=1` | 暂停和结算显示性能，下载的回放额外包含诊断设备构建标识、换档与暂停记录、炮舰击毁后 30 tick 和第 80、120 秒附近的逐帧记录 |
| `?replay=pressure&at=41` | 从 41 秒开始看压力回放。可换成 i1、i2、locker |
| `?level=ice`、`?level=corona` | 主入口直接选择第二、三关。机库可随时改选，选关本身不会起飞 |
| `?level=m1b`、`?level=m1`、`?level=m0` | 默认 B（八血旗舰）、A（四血旗舰）和 60 秒「断环突袭」。复测旧版首玩用 `?level=m0&guide=0&perf=1` |
| `?level=gunship-01` | 24.5 秒首舰演练。另有 stub-gunship-01 演示 |
| `?units=legacy` | 对照 M0 的五类程序化模型。默认使用 Blender 版本 |
| `?quality=low` | 固定低档。可选 medium、high，省略时自动调节 |
| `?depth=0`、`?vfx=off` | 分别观察弱纵深和关闭装饰特效的基线 |
| `?music=0`、`?music=1` | 本次加载关闭或开启音乐，便于对照手机外放 |
| `?audio=2`、`?audio=1`、`?air=0` | 依次为上一版分层音效、初版音效、关闭三关环境声。前两项不切换配乐 |
| `?debug` | 显示判定圈等调试信息 |

## 专项验证

```sh
npm run sim:replay -- public/replays/pressure.json --analyze
npm run sim:read -- tests/fixtures/replays/sf2-m0-3600-11.json --detail
npx tsx tools/sim/fourlock.ts tests/fixtures/replays/sf2-m0-3600*.json
npm run sim:bot -- --level m1b --bot all --analyze
npm run sim:bot -- --level m1b --reach
```

开发者如需解析结果，使用 `npm run --silent sim:replay -- <文件> --json`。手机原始回放按版本保存在本地 [回放目录](replay/README.md)，Git 只跟踪去除 UA 和录制时间的固定测试副本。仅 `public/replays/` 下的四个示例随网页构建。

浏览器自动检查需要已安装的 Google Chrome。生产流程测试另需 Playwright WebKit，首次可用 `npx playwright-core install webkit` 安装，或用 `WEBKIT_PATH` 指向可用的 Playwright WebKit 启动器。

```sh
npm run build
npm run test:browser
npm run art:flight -- --vfx
npm run art:ships
npm run art:check -- --units
npm run art:check -- --vfx --full
ART_WIDTH=360 ART_HEIGHT=800 ART_DPR=2 npm run art:check -- --vfx
ART_WIDTH=393 ART_HEIGHT=844 ART_DPR=2 npm run art:check -- --vfx
ART_WIDTH=402 ART_HEIGHT=714 ART_DPR=3 npm run art:check -- --vfx --low
```

生产构建仅使用 `dist/`。网站发布与 Git 推送分开，`./deploy.sh` 默认远端预演，只有显式设置 `DRY_RUN=0` 才会更新网站。

## 美术检查缓存

`art:check`、`art:flight`、`art:ships`、`art:clip` 在仓库外为每次运行建独立目录，终端打印完整路径。Mac 默认在 `~/Library/Caches/GameAI/starfighter2/art-v1/`，其他平台使用系统缓存目录。可通过 `SF2_ARTIFACT_DIR` 指定缓存父目录，检查和清理都在它的 `art-v1/` 子目录生效。更换位置后，旧缓存需要用原来的配置清理。

| 命令 | 用途 |
| --- | --- |
| `npm run art:check -- --vfx --full` | 全量检测，默认只保存关键帧和告警帧。每次最多 64 张或 64 MiB，所有帧的检测数据仍进 `report.json` |
| `npm run art:check -- --vfx --capture=none` | 只保存报告。飞行检查也支持此参数，保留 `metrics.json` |
| `npm run art:check -- --vfx --capture=all` | 显式保存本次检测的全部主画面。可叠加 `--full` 扩展检查范围。单次 PNG 上限 2944 MiB，超限继续检测，提示缺图并以非零状态退出 |
| `npm run art:clip -- breakup` | 直接把渲染帧送入 FFmpeg，输出无声 `preview.mp4` 和 `clip.json`。另有 `charge`、`sound` 两组，后者是混音用画面。需要带 libx264 的 FFmpeg |
| `npm run checks:usage` | 查看各次运行的状态、受管文件大小和可释放量 |
| `npm run checks:clean -- --dry-run` | 预览自动清理计划。只运行 `npm run checks:clean` 也只预览 |
| `npm run checks:clean -- --expired` | 立即执行同一套过期和容量规则 |
| `npm run checks:clean -- --all-generated --dry-run` | 预览清空所有已结束任务的受管文件，去掉 `--dry-run` 才执行 |

每次美术检查开始和结束时自动清理，不安装后台任务。按启动时间保留最近 10 次任务的报告，失败截图最多 3 组，全量截图只留最近 1 组，满 48 小时后在下次清理时移除。普通缓存预算 1 GiB，含全量截图的总预算 3 GiB。按文件长度计算，优先移除旧图，必要时淘汰旧报告。运行中的任务不清理，执行期间可能暂时超过预算。进程意外退出后，下次清理会回收已登记的中间产物。

清理只处理独立目录里 `manifest.jsonl` 登记且文件身份、大小、修改时间仍匹配的普通文件。跳过符号链接、手工添加或替换的文件、无法解析的清单。旧 `.checks/`、历史本机脚本、原始录屏和 `sim:bot --out` 手动输出都不纳入清理。历史脚本里写死的旧截图路径需要手工改为新运行目录。新脚本请复用 [缓存工具](../tools/art/artifacts.ts)，需要长期保存的验收证据请另存到 `docs/tech/`，不要把唯一副本留在缓存。

## 工程与文档

| 目录 | 说明 |
| --- | --- |
| [src/contract](../src/contract) · [src/sim](../src/sim) | [接口 0.6.0](CONTRACTS.md)、60 Hz 确定性模拟（M0 0.2.0，A 0.4.1，B 0.5.0）、[M0 波次和计分](design/m0.md) |
| [src/engine](../src/engine) · [src/input](../src/input) · [src/ui](../src/ui) | 固定步长、输入、回放会话、性能记录和机库 |
| [src/render](../src/render) · [src/audio](../src/audio) | Three.js 世界层、Canvas 判定层、Web Audio。见[第九轮音画实现](tech/ROUND_09.md) |
| [art/blender](../art/blender) · [tools/art](../tools/art) | Blender 源文件、导出脚本和回归工具。详见[雨燕](tech/SWIFT_V2.md)、[炮舰](tech/GUNSHIP_V2.md)、[解体碎片](tech/GUNSHIP_DEBRIS.md)和[敌方单位及环境](M0_5.md) |
| [tools/music](../tools/music) | [原创配乐和音效处理](tech/AUDIO_V3.md) · [练习关公版曲源与电子配器](tech/BGM.md) |
| [tools/sim](../tools/sim) · [tests](../tests) | 回放校验、可读性分析、机器人与自动测试 |
| [docs](../docs) | [联合设计](DESIGN_JOINT.md)、[历次工程基线](M0.md)、[Claude 模型评审](design/review-m0-5.md)、[M1 草案](design/m1-gameplay-proposal.md)。历史方案中的旧参数仅用于追溯 |
