# Star Fighter 2 · H5 v2.0 正式冻结

[正式文件清单](releases/V2.0.sha256) · [候选验收记录](V2_RC1.md) · [Opus 工程验收](design/acceptance-v2-rc1-opus.md) · [Neon 视觉与性能验收](design/acceptance-v2-rc1-neon.md) · [第七轮 iPhone 复盘](replay/h2.6/round-02/README.md)

**H5 通过联合验收。** KK 已确认冻结，正式附注标签为 `starfighter2-v2.0`。用 `git rev-parse 'starfighter2-v2.0^{commit}'` 获取来源提交。该标签只标记 H5 发布，Android 壳单独维护。

## 冻结内容

- 主入口包含断环突围、冰彗裂谷、日冕回声，每关 180 秒，支持选关与连续通关。保留 60 秒练习、双语界面、竖屏全屏、分关成绩、旧版回放兼容和下一关预取。Blender 工程、构建工具和验收记录随源码归档。
- 沿用第七轮线上包 `index-C5CubNJI.js`。从 RC1 到正式版没有变更游戏、资源或构建输入。正式清单与 [RC1 清单](releases/rc/V2.0-rc1.sha256)相同，清单自身 SHA-256 为 `2ecf7389516a8902f8041547cf50a515f55a7097d647829ba16f30bfee7eabe9`。线上 24 项均为 HTTP 200，解压后内容与清单一致，共 4,646,009 字节。无需重新部署。
- 参考环境为 Node.js 26.15.0、npm 11.21.3。标签含锁文件与 24 项正式清单。构建时不会将手机回放、独立试飞机库、设计文档或开发工具放入发布目录。
- 第七轮 iPhone 三关联飞无伤，自动中档，三关均为 60 FPS。第 2、3 关场景在起飞后 96、77 ms 就绪。冰关首个 47 ms 帧间隔继续观察。录针、合弦在熟练代理下的首发覆盖仍有一项既有预期失败。保留当前排波和测试。小米快速切关、长时间温升和新手难度未由本次验收确认。

## 从标签重建

在 GameAI 仓库中用 Bash 运行。使用独立临时目录，确认完成后可以清理该目录。检查构建文件集合与每一项内容，避免仅校验已列出的文件。

```bash
set -eo pipefail
out=$(mktemp -d)
git archive starfighter2-v2.0:starfighter2 | tar -xf - -C "$out"
(
  cd "$out"
  npm ci --no-audit --no-fund
  CHECK_ONLY=1 ./deploy.sh
  manifest=docs/releases/V2.0.sha256
  shasum -a 256 -c "$manifest"
  diff -u <(cut -c67- "$manifest") <(find dist -type f | LC_ALL=C sort)
)
```

需要恢复这个版本时从标签重建并核对清单，按部署流程预演后只发布到站点的 `starfighter2/`。上一个单关全屏版为 `starfighter2-m1-v1.4`，使用其自身的 `docs/releases/M1.4.sha256`。回滚线上包不改 Git 历史。

## Android 交接

由 Opus 在保留三关适配改动的 `android-app/` 中运行 `./pack.sh --web starfighter2-v2.0 --type perf`。脚本从标签提取 H5，使用当前工作区的 Android 壳。不要将 Android 壳回退到 H5 标签自带的旧版本。验收所用 `shell.js` 和 `contract.mjs` 的 SHA-256 如下。

```text
a41534b810234efea08236fe84ad2dd567d6cdfc31e26372acb35794cf9385d6  android-app/android/app/src/main/assets/shell.js
8929d796c610db38f2febcc97118122276c10484db996939d1955b3b6df6b5db  android-app/contract.mjs
```

首个测试包计划为 `2.0-b1`（5），包名 `mobi.ismayday.starfighter2.perf`。交付 APK 和同名构建记录，核对标签、包内 H5 与正式清单、壳摘要和 APK 哈希。小米真机重点验离线冷启、全屏安全区、中文首启与英文记忆、手势返回、锁屏恢复、三关联飞和系统文件窗口导出再导入。

正式签名和正式包覆盖安装另行验收。已保存的语言选择应保留。旧版在英文系统上从未保存语言的用户，升级到新版 APK 后默认中文，可从机库切回英文。测试包与正式包使用不同包名，测试包通过不能代替从正式版 1.4-b3 覆盖升级的存档检查。
