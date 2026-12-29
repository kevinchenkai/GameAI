# Star Fighter 2 · Android 单机包

用 Capacitor 9.2.1 把 H5 生产构建装进 APK，离线运行。方案、验收标准和决策见 [android-apk.md](../docs/design/android-apk.md)。

**正式版 2.3-b1（9）已通过 KK 真机验收。** [正式归档与重建](../docs/V2.3_CHECKS.md#android-正式归档) · [签名包构建记录](../docs/releases/Android-2.3-b1.txt) · `starfighter2-android-v2.3-b1`。Android 标签用于检出壳工程，打包命令的 `--web` 使用 H5 标签 `starfighter2-v2.3`。机库显示 `H5 v2.3.0 · APK v2.3-b1 (9)`，APK 版本来自系统安装信息。

历史记录包括[首轮测试](../docs/replay/m1/apk/APK_01.md)、[全屏测试](../docs/replay/m1/apk/APK_02.md)和[三关版测试](../docs/replay/apk/perf/round-1/README.md)。

## 打包

需要 Node 24+、Google Chrome、Android Studio（自带 JDK）和 Android SDK 37。

```sh
cd starfighter2/android-app
./pack.sh --web starfighter2-v2.3 --type perf
```

H5 改动还没提交时，用 `--web worktree` 打测试包，只支持 debug 和 perf，构建记录会注明是未提交代码。

脚本从指定提交重建 H5，跑原有测试，核对发布清单，再检查契约、构建并解包校验。结果在 `out/`，每个 APK 附一份同名 `.txt` 构建记录。指定提交时不会混入工作区里未提交的 H5 改动。脚本不会推送或部署。

同一时间只能运行一次，打包途中不要改 `android-app/` 里的代码，否则结果作废。H5 新增资源类型时，要同时更新 `deploy.sh` 和 `pack.sh` 里的文件范围。

标签和发布清单的对应：`starfighter2-v2.3` 对应 `docs/releases/V2.3.sha256`，旧式的 `starfighter2-m1-v1.4` 对应 `M1.4.sha256`。契约检查只认当前 H5 的接口，要重打 v2.2 及更早的版本，请检出当时的 `android-app/`。

| 类型 | 包名 | 用途 |
| --- | --- | --- |
| `perf` | `mobi.ismayday.starfighter2.perf` | 真机测试，自动带 `?perf=1`，不可调试 |
| `debug` | `mobi.ismayday.starfighter2.debug` | 开发，可用 `chrome://inspect` 调试 |
| `release` | `mobi.ismayday.starfighter2` | 正式分发，见下节 |

SDK 默认在 `~/Library/Android/sdk`，可用 `ANDROID_HOME` 和 `JAVA_HOME` 覆盖。

## 正式签名

密钥已由 KK 在自己的终端生成，只做一次，不要重新生成：

```sh
./new-key.sh
```

- 密钥文件在 `~/Keys/starfighter2-android/release.p12`，不入库。换位置时用 `SF2_KEYSTORE` 指定完整路径。
- 密码存在 macOS 钥匙串的 `starfighter2-android-key` 条目，不写进文件。
- 证书指纹写入 `signing.sha256`，是公开信息，要入库。
- **密钥文件和密码都要在这台 Mac 以外各备份一份。** 丢失任何一样，就不能再给已安装的朋友覆盖升级。

打正式包：

```sh
./pack.sh --web starfighter2-v2.3 --type release
```

只接受带发布清单的 H5 发布标签，`version.json` 的版本要与标签一致，`android-app/` 不能有未提交的改动。开始时系统会弹窗询问是否允许读取密码，点“允许”，不要点“始终允许”。指纹不符时不会产出 APK。

## 与 H5 的契约

壳只依赖下面这些接口。改动它们时，要同步修改 [shell.js](android/app/src/main/assets/shell.js) 和 [contract.mjs](contract.mjs)。

- `main[data-screen]`：title、levels、playing、paused、result
- `html[data-ready]`、`html[lang]`
- `localStorage` 的 `sf2.lang`：`zh` 或 `en`。为空时壳在页面启动前写入 `zh`，所以应用首次打开是中文，之后沿用玩家的选择
- `#pause`、`#home`、`#close-levels` 及前两者的 `disabled` 状态
- `#graphics-status` 的显示与隐藏，表示图形丢失与恢复
- 机库的 `#version`：H5 写入自己的版本号。壳用样式在它前后补上“H5”和已安装的 APK 版本，不改页面文字
- 导出回放时点击带 `download` 的 `blob:` 链接
- `input[type=file]` 载入回放

`npm run contract` 可单独检查 `www/`，`node contract.mjs ../dist` 可检查当前 H5 构建。

## 代码位置

| 文件 | 作用 |
| --- | --- |
| `android/app/src/main/assets/shell.js` | 注入页面，设默认语言、显示版本号、上报状态、处理返回和失去焦点、后台挂起音频、接管导出 |
| `android/app/src/main/java/…/Sf2Shell.java` | 返回键、常亮、手势排除、保存回放、读取已安装的版本号 |
| `android/app/src/main/java/…/MainActivity.java` | 全屏与音量键 |
| `webview.html` | 系统 WebView 过旧或游戏无法加载时的提示页 |
| `icon/` | 图标定稿原画 `source.png`、出图提示词和生成脚本，用法见下节 |
| `version.json` | 版本号，每次对外发包都要递增 |

## 图标与启动图

当前为第二版「破环突袭」。`icon/source.png` 是定稿原画，不要改动或重新压缩。重建：

```sh
brew install webp        # 提供 cwebp，只需一次
npm ci
node icon/build.mjs
```

脚本用本机 Chrome 离线渲染，直接覆盖 `res/` 里的 8 个资源：5 档 `ic_launcher_foreground.webp`、图标背景、单色主题图标和 `splash_ship.webp`。遮罩预览在 `out/icon-preview.png`。不要手改这 8 个文件，也不要在图标 XML 里再加 inset 或底板。
