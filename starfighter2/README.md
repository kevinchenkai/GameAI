# Star Fighter 2 · 断环突袭

项目包含三关，每关 180 秒。机库可直接选关，另有原版 60 秒练习。拖动战机，主炮自动攻击飞行层敌机。用机头前方的准星扫过下层目标，移开后仍能保锁，抬指齐射。击毁炮舰供能器时会清掉该舰的在途弹。空心弹在上浮，转为实心后才会造成伤害。

**Android v2.2 正式版**　[验收与重建](docs/V2.2_FINAL.md#android-正式归档) · [构建记录](docs/releases/Android-2.2-b1.txt) · `starfighter2-android-v2.2-b1`。KK 已验收，签名 APK 为 8.88 MB，较 v2.1 减少 18.9%。

**H5 v2.2 正式版 · [轻量化与 APK 交接](docs/V2.2_FINAL.md)**　[发布清单](docs/releases/V2.2.sha256) · `starfighter2-v2.2`　[断环突围](src/assets/sf2-ring.m4a) · [冰彗裂谷](src/assets/sf2-rift.m4a) · [日冕回声](src/assets/sf2-corona.m4a)。三关采用 AAC-LC 立体声配乐，每曲 180 秒。Web 传输的模型采用无损压缩。

**H5 v2.1 正式版 · [三关原创配乐与战斗音效](docs/tech/AUDIO_V3.md)**　[发布清单](docs/releases/V2.1.sha256) · `starfighter2-v2.1`。练习关保留原曲。

**H5 v2.0 正式版**　[冻结记录与 APK 交接](docs/V2_FINAL.md) · [发布清单](docs/releases/V2.0.sha256) · [Opus 工程验收](docs/design/acceptance-v2-rc1-opus.md) · [Neon 视觉验收](docs/design/acceptance-v2-rc1-neon.md) · `starfighter2-v2.0`

**H5 v2.0 RC1 验收归档**　[验收结果与 APK 交接](docs/V2_RC1.md) · [候选清单](docs/releases/rc/V2.0-rc1.sha256) · [Opus 与 Neon 并行复核](docs/design/v2-rc1-review.md)

**H2.6 第七轮线上修订版**　[三关联飞与预取实测](docs/replay/h2.6/round-02/README.md) · [线上中文](https://g.ismayday.mobi/starfighter2/?v=h26r7&perf=1&lang=zh) · [English](https://g.ismayday.mobi/starfighter2/?v=h26r7&perf=1&lang=en) · [联合复核处理、慢网回归与真机复测](docs/design/h2-6-round-07.md)

**H2.6 美术精修记录**　[第六轮三关复盘与本地修订](docs/replay/h2.6/round-01/README.md) ·　[三关画面、Blender 源文件与回归结果](docs/design/h2-6.md) · [Opus 与 Neon 审核分工](docs/design/h2-6-review.md)

**H2.5 三关整合记录**　 [第五轮三关复盘](docs/replay/h2.5/round-01/README.md)

**本地入口**　[断环突围](http://localhost:5174/) · [冰彗裂谷](http://localhost:5174/?level=ice) · [日冕回声](http://localhost:5174/?level=corona) · [画面对照和真机复测](docs/design/h2-6.md) · [Opus 与 Neon 复核](docs/design/h2-6-review.md)。主入口支持三关回放、中英文偏好和分关记录。运行 `npm run test:campaign` 可检查选关、跨关回放和连续通关。

**历史版本 · H5 v1.4 全屏双语版 · 断环突围**　[v1.4 发布清单](docs/releases/M1.4.sha256)

宽度不超过 600 CSS 像素的手机竖屏下，背景和触控区铺满视口，保留 480 × 720 逻辑战场。机库右上角可切换语言。v1.4 沿用 v1.3 的玩法、模型、音乐和回放格式。入口脚本或依赖下载失败时，页面会按当前语言提示重试，重新加载保留网址中的关卡和语言选择。

默认 B 版分三段连续飞行，每分钟分别有 25、43、49 架飞行层敌机（含炮舰）。击毁空中或地面目标可更早升级雨燕，依次获得速射、双管齐发和外扩翼炮。无需额外按键，受击不掉级，重开回到一级。最后一艘旗舰在第 159 秒出现，左舷核心有 8 格血。回扫核心可补锁，两轮四锁可拆核，也能分多次打掉。坚持到 180 秒即成功。A、B 和 M0 各自保存最高分。

第二分钟起加入 3 种新敌机。蝠翼从中央射出三向弹，枪骑按箭头所示方向直冲，双砧发射两列平行弹，优先向外侧绕开。在机库点击左右箭头可查看战机，拖动可旋转。

- [M1 正式版冻结记录与真机验收](docs/M1_FINAL.md) · [发布文件校验清单](docs/releases/M1.sha256) · [最终验收报告（通过）](docs/design/acceptance-m1.md)
- [v1.4 手机竖屏自适应全屏](docs/design/fullscreen.md) · [v1.3 双语版历史清单](docs/releases/M1.3.sha256)
- [Android 单机包：打包方法](android-app/README.md) · [封装方案](docs/design/android-apk.md) · [小米真机验收](docs/replay/m1/apk/APK_01.md)、[全屏复测](docs/replay/m1/apk/APK_02.md)
- [M1.2 加载、画质恢复与手机复测](docs/design/m1-2.md) · [Opus 并行复核任务](docs/design/m1-2-opus-brief.md)
- [炮舰拆核性能专项与真机对照](docs/design/gunship-perf.md) · [第六轮 Opus 复核任务](docs/design/m1-06-opus-brief.md)
- [M1 第一轮手机试玩](docs/replay/m1/M1_01.md) · [第二轮手机试玩与性能复核](docs/replay/m1/M1_02.md) · [第三轮 iPhone 试玩](docs/replay/m1/M1_03.md) · [第四轮小米自动画质](docs/replay/m1/M1_04.md) · [第五、六轮 iPhone 拆核对照](docs/replay/m1/M1_06.md) · [第七轮 iPhone 低电量模式](docs/replay/m1/M1_07.md) · [第八轮 iPhone 恢复 60 FPS](docs/replay/m1/M1_08.md) · [第九轮小米全歼](docs/replay/m1/M1_09.md) · [第十轮 iPhone 最终验收](docs/replay/m1/M1_10.md)
- [M1.1 旗舰与四锁收益](docs/design/m1-1.md) · [Opus 并行复核](docs/design/m1-1-opus-brief.md)
- [M1 敌机图鉴](docs/tech/m1-wings.png) · [Blender 源文件](art/blender/wings-v1.blend) · [重新导出](docs/design/m1-180.md#三种新敌机)
- [M1 关卡、升级和分工](docs/design/m1-180.md) · [独立复核说明](docs/design/m1-opus-brief.md)
- [M0.6 改动、同帧对照与阴影性能测试](docs/M0_6.md) · [联合复核分工](docs/M0_GEMINI_FOLLOWUP.md)
- [收尾说明、真机复测和验证记录](docs/M0_FINAL.md) · [第十一轮复盘](docs/replay/m0/ROUND_11.md) · [首玩记录表](docs/design/m0-playtest.md)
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

**H2 整关试飞**　[02 冰彗裂谷](http://localhost:5174/h2.html?level=ice&lang=zh) · [03 日冕回声](http://localhost:5174/h2.html?level=corona&lang=zh)。每关 180 秒。见 [H2.4 场景与新旧对照](docs/design/h2-4.md) · [并行复核](docs/design/h2-4-review.md) · [H2.3 排波与第二批 Blender 图鉴](docs/design/h2-3.md) · [H2.2 基线](docs/design/h2-2.md)。试飞成绩和正式机库分开。

**H1 试玩**　开发服务另有 [五个 H5 片段](http://localhost:5174/h1.html?lang=zh)，用于第二关、第三关的简模评审。参见 [试飞说明、A/B 链接与复核分工](docs/design/h1-brief.md)。默认生产构建不生成这个页面。

| 参数 | 用途 |
| --- | --- |
| `?lang=zh`、`?lang=en` | 分别指定中文或英文。未指定有效值时，先读本机保存的选择（`sf2.lang`），再按浏览器语言选择（中文用中文，其余用英文）。只在机库显示切换按钮，手动切换会保存选择，并同步更新网址中已有的 `lang` 参数 |
| `?prefetch=0` | 关闭结算页下一关资源预取，便于同机对照 |
| `?perf=1&baseline=1` | 机库资源就绪后停绘约 2.3 秒，测空场帧率。手动开局可跳过 |
| `?perf=1&shadows=0` | 仅在性能诊断时关闭实时阴影。导出 `diagnostics.shadows` 和 `contextLosses` |
| `?perf=1` | 暂停和结算显示性能，下载的回放包含构建标识、换档与暂停记录、炮舰击毁后 30 tick 和第 80、120 秒附近的逐帧记录 |
| `?replay=pressure&at=41` | 从 41 秒开始看压力回放。可换成 i1、i2、locker |
| `?level=ice`、`?level=corona` | H2.5 主入口直接选择第二、三关。机库可随时改选，选关本身不会起飞 |
| `?level=m1b`、`?level=m1`、`?level=m0` | 默认 B（八血旗舰）、A（四血旗舰）和 60 秒「断环突袭」。复测旧版首玩用 `?level=m0&guide=0&perf=1` |
| `?level=gunship-01` | 24.5 秒首舰演练。另有 stub-gunship-01 演示 |
| `?units=legacy` | 对照 M0 的五类程序化模型。默认使用 Blender 版本 |
| `?quality=low` | 固定低档。可选 medium、high，省略时自动调节 |
| `?depth=0`、`?vfx=off` | 分别观察弱纵深和关闭装饰特效的基线 |
| `?music=0`、`?music=1` | 本次加载关闭或开启音乐，便于对照手机外放 |
| `?audio=2`、`?audio=1`、`?air=0` | 依次为上一版分层音效、初版音效、关闭三关环境声。前两项不切换配乐 |
| `?debug` | 显示判定圈等调试信息 |

## 验证

```sh
CHECK_ONLY=1 ./deploy.sh
npm run sim:replay -- public/replays/pressure.json --analyze
npm run sim:read -- tests/fixtures/replays/sf2-m0-3600-11.json --detail
npx tsx tools/sim/fourlock.ts tests/fixtures/replays/sf2-m0-3600*.json
npm run sim:bot -- --level m1b --bot all --analyze
npm run sim:bot -- --level m1b --reach
```

第一条只在本地运行 lint、单测、类型检查、构建和发布清单检查。开发者如需解析结果，使用 `npm run --silent sim:replay -- <文件> --json`。手机原始回放按版本保存在本地 [回放目录](docs/replay/README.md)，Git 只跟踪去除 UA 和录制时间的固定测试副本。仅 `public/replays/` 下的四个示例随网页构建。

浏览器自动检查需要已安装的 Google Chrome。生产流程测试另需 Playwright WebKit，首次可用 `npx playwright-core install webkit` 安装，或用 `WEBKIT_PATH` 指向可用的 Playwright WebKit 启动器。

```sh
npm run build
# 在 starfighter2-v2.0 标签上核对三关正式包
shasum -a 256 -c docs/releases/V2.0.sha256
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

清理只处理独立目录里 `manifest.jsonl` 登记且文件身份、大小、修改时间仍匹配的普通文件。跳过符号链接、手工添加或替换的文件、无法解析的清单。旧 `.checks/`、历史本机脚本、原始录屏和 `sim:bot --out` 手动输出都不纳入清理。历史脚本里写死的旧截图路径需要手工改为新运行目录。新脚本请复用 [缓存工具](tools/art/artifacts.ts)，需要长期保存的验收证据请另存到 `docs/tech/`，不要把唯一副本留在缓存。

## 工程与文档

| 目录 | 说明 |
| --- | --- |
| [src/contract](src/contract) · [src/sim](src/sim) | [接口 0.6.0](docs/CONTRACTS.md)、60 Hz 确定性模拟（M0 0.2.0，A 0.4.1，B 0.5.0）、[M0 波次和计分](docs/design/m0.md) |
| [src/engine](src/engine) · [src/input](src/input) · [src/ui](src/ui) | 固定步长、输入、回放会话、性能记录和机库 |
| [src/render](src/render) · [src/audio](src/audio) | Three.js 世界层、Canvas 判定层、Web Audio。见[第九轮音画实现](docs/tech/ROUND_09.md) |
| [art/blender](art/blender) · [tools/art](tools/art) | Blender 源文件、导出脚本和回归工具。详见[雨燕](docs/tech/SWIFT_V2.md)、[炮舰](docs/tech/GUNSHIP_V2.md)、[解体碎片](docs/tech/GUNSHIP_DEBRIS.md)和[敌方单位及环境](docs/M0_5.md) |
| [tools/music](tools/music) | [原创配乐和音效处理](docs/tech/AUDIO_V3.md) · [练习关公版曲源与电子配器](docs/tech/BGM.md) |
| [tools/sim](tools/sim) · [tests](tests) | 回放校验、可读性分析、机器人与自动测试 |
| [docs](docs) | [联合设计](docs/DESIGN_JOINT.md)、[历次工程基线](docs/M0.md)、[Claude 模型评审](docs/design/review-m0-5.md)、[M1 草案](docs/design/m1-gameplay-proposal.md)。历史方案中的旧参数仅用于追溯 |
