# Star Fighter 2 · H5 v2.0 RC1 验收记录

**Codex 已完成本轮自动验收，未发现阻塞 H5 复核的问题。** 第七轮线上内容作为 RC1 保持不变。待 Opus、Neon 独立复核和 KK 确认冻结。当前尚未创建正式发布提交或标签，也未制作 APK。

[RC1 文件清单](releases/rc/V2.0-rc1.sha256) · [两份并行验收任务](design/v2-rc1-review.md) · [第七轮 iPhone](replay/h2.6/round-02/README.md) · [联合方案](design/stages-02-03-v02.md) · [Android 封装规则](../android-app/README.md)

## 验收对象

- 生产主入口 `index.html` 与 `index-C5CubNJI.js`。断环突围、冰彗裂谷、日冕回声各 180 秒，另保留 60 秒练习。包含中英文切换、竖屏适配、选关、连续通关、分关最高分与回放。H1、H2 独立试飞入口仅留开发环境。
- 基于主干 `45804fca` 之后的工作区。单独检出该提交不包含三关。独立临时目录复制当前 H5 的源码、资源、工具、测试及配置共 260 个文件，包含未跟踪文件。安装锁定依赖后构建，验收后复查输入逐字节未变。
- Node.js 26.15.0，npm 11.21.3，Vite 7.3.8，Playwright Core 1.66.1，WebKit 2413。锁文件 SHA-256 为 `1d75f0a3aa23fb0e914ff68f3a98c7d15ea327d282d7b6346c8d6998a6421406`。
- 独立产物和现有 dist 的相对路径与内容一致。逐一读取线上当前入口及清单内资源，24 项 HTTPS 200，解压后 SHA-256 全部相符。共 4,646,009 字节，其中 HTML 1、JS 4、CSS 1、GLB 10、WebP 3、MP3 1、公开示例 JSON 4。未包含手机回放、原始场景工程与调试页面。服务器上旧的哈希资源不计入本清单。
- 候选清单 SHA-256 为 `2ecf7389516a8902f8041547cf50a515f55a7097d647829ba16f30bfee7eabe9`。保存在 `docs/releases/rc/`，避免被 Android 打包脚本匹配为正式发布清单。

## 验收结果

| 项目 | 本轮实测与范围 |
| --- | --- |
| 干净构建 | npm ci、类型检查、生产构建、Lint 通过。52 个测试文件，563 项通过，1 项预期失败 |
| 回放 | 82 份、8,244 个逐秒哈希、六个机器人基准一致。含历史副本和夹具。第七轮三关 540 个哈希与 45 处跳转续录均一致 |
| Chrome / WebKit | 生产入口冷启、双语与语言记忆、选关、跨关导入、暂停与尺寸变化、恢复、重开、音乐、下载均通过 |
| 三关联飞 | 独立加速测试构建，两个引擎分别通过 01 → 02 → 03、分关记录及 540 个哈希。人为延迟冰关机群下载 8.6 秒，各只请求一次，Chrome 8,630.5 ms、WebKit 8,630 ms 就绪 |
| 旧存档与封闭资源检查 | 用独立生产包和本地预览，除测试注入的回放 JSON 外，只允许清单内的同源文件。两个引擎各访问 20 个生产文件，均无额外请求。逐关从第七轮输入的第 178 秒回放至结算并导出，三份文件名、结算和哈希一致。预置 M0、M1 A/B 成绩、英文、关闭音乐与音效，存储内容未被改写 |
| 美术回归 | 源码夹具 402 × 714、DPR 3、低档。2,338 帧零告警，净距 ≤48 px 的 444 个近弹样本最低对比度 3.92∶1。含相邻弹的整圈口径有 118 帧低于 3∶1，排除邻弹后背景最低 3.48∶1。覆盖旧关与第一关，冰彗和日冕另交 Neon 走查 |
| Android Web 契约 | 当前工作区壳脚本、真实生产文件、桌面 Chrome 模拟原生桥接，14/14。覆盖首次中文、语言记忆、系统返回逻辑、跨关回放、导出和加载失败恢复。原生插件、系统文件选择、签名和覆盖安装留到 APK |
| 归档 | 回放整理涉及的 62 个旧路径都有对应文件，39 张图片内容未变。项目 README 与 docs 下的相对文件链接检查通过。原始手机 JSON 继续保留在本地 |

### 已知限制

1. [既有预期失败](../tests/sim/h2-review.test.ts)衡量熟练代理能否看到至少半数录针和合弦开火。它涉及敌人出手前被击毁的比例。保留失败预期和当前排波，未用改动断言来消除提示。
2. [第七轮](replay/h2.6/round-02/README.md)三关无伤，自动中档均为 60 FPS。两次预取分别提前约 6 秒和 4 秒，冰关起飞仍有一次 47 ms 间隔。桌面慢网和加速测试未测出手机立即切关的实际耗时。
3. 建议 KK 补一轮[小米 H5](https://g.ismayday.mobi/starfighter2/?v=h26r7&perf=1&lang=zh)，01 结算尽快继续，02 结算稍等再继续，观察首屏替换、发热、外放与触控，三关各导出一份。新手难度仍需独立样本。手机未测项与软件缺陷分别记录。

## 复核方式

在独立的 starfighter2 副本中执行。保留 H5 工作区新增文件及当前 Android 契约所需文件。未归档的手机样本只在原机执行回放复核。浏览器检查需要 Chrome 与匹配的 Playwright WebKit。

```sh
set -eo pipefail
npm ci --no-audit --no-fund
CHECK_ONLY=1 ./deploy.sh
manifest=docs/releases/rc/V2.0-rc1.sha256
shasum -a 256 -c "$manifest"
diff -u <(cut -c67- "$manifest") <(find dist -type f | LC_ALL=C sort)
npm run test:browser
npm run test:campaign -- --slow
node android-app/contract.mjs dist
ART_WIDTH=402 ART_HEIGHT=714 ART_DPR=3 npm run art:check -- --vfx --low --capture=none
npx tsx tools/sim/m1-final-review.ts compat
npx tsx tools/sim/h25-review.ts tapes docs/replay/h2.6/round-02
```

## 冻结与 APK 交接

1. Codex 汇总 Opus 与 Neon 回执。若修改游戏或构建输入，用新候选重新生成清单和相关回归记录。复核前后均以清单和实际文件集合为准。
2. 经 KK 确认后，整理 H5 源码、Blender 工程、资产、测试及文档，按仓库约定提交。正式产物与 `docs/releases/V2.0.sha256` 应能从同一个提交独立重建并逐项核对。正式标签计划为 `starfighter2-v2.0`。当前 `android-app/` 由 Opus 负责，H5 不代为提交或改动。发布、推送和打标签按 KK 的后续指令执行。
3. 交给 Opus 的材料包括正式标签、来源提交、正式清单、锁文件、[第七轮样本与压力 tick](replay/h2.6/round-02/README.md)和[旧存档键](../src/ui/stages.ts)。当前壳契约检查所用 `shell.js` 的 SHA-256 为 `a41534b810234efea08236fe84ad2dd567d6cdfc31e26372acb35794cf9385d6`。若壳变动，重新验证契约。
4. KK 通知后由 Opus 从正式 H5 标签制作 perf 测试包，核对包内 H5，检查小米离线首启、全屏安全区、首次中文与 EN/CN 记忆、返回键、切后台恢复、三关联飞和回放导入导出。perf 使用单独包名，无法证明正式版覆盖安装会保留存档。正式包另验签名、原包名及从 v1.4 升级的数据保留。
