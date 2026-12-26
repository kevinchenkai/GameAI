# Star Fighter 2 · Android 单机包

用 Capacitor 9.2.1 把 H5 生产构建装进 APK，离线运行。方案、验收标准和决策见 [android-apk.md](../docs/design/android-apk.md)。

**当前进度：B 步。** 两个 perf 包都已通过小米真机验收（[第一轮](../docs/replay/APK_01.md)、[全屏版第二轮](../docs/replay/APK_02.md)）。`1.4-b2` 处理了代码复核意见，待真机复测。正式签名和 release 包稍后配置，在此之前 `pack.sh` 拒绝打 release。

## 打包

需要 Node 24+、Google Chrome、Android Studio（自带 JDK）和 Android SDK 37。

```sh
cd starfighter2/android-app
./pack.sh --web starfighter2-m1-v1.3 --type perf
```

H5 改动还没提交时，用 `--web worktree` 打测试包，只支持 debug 和 perf，构建记录会注明是未提交代码。

脚本从指定提交重建 H5，跑原有测试，核对发布清单，再检查契约、构建并解包校验。结果在 `out/`，每个 APK 附一份同名 `.txt` 构建记录。指定提交时不会混入工作区里未提交的 H5 改动。脚本不会推送或部署。

同一时间只能运行一次，打包途中不要改 `android-app/` 里的代码，否则结果作废。H5 新增资源类型时，要同时更新 `deploy.sh` 和 `pack.sh` 里的文件范围。

| 类型 | 包名 | 用途 |
| --- | --- | --- |
| `perf` | `mobi.ismayday.starfighter2.perf` | 真机测试，自动带 `?perf=1`，不可调试 |
| `debug` | `mobi.ismayday.starfighter2.debug` | 开发，可用 `chrome://inspect` 调试 |
| `release` | `mobi.ismayday.starfighter2` | 正式分发，C 步配置签名后开放 |

SDK 默认在 `~/Library/Android/sdk`，可用 `ANDROID_HOME` 和 `JAVA_HOME` 覆盖。

## 与 H5 的契约

壳只依赖下面这些接口。改动它们时，要同步修改 [shell.js](android/app/src/main/assets/shell.js) 和 [contract.mjs](contract.mjs)。

- `main[data-screen]`：title、playing、paused、result
- `html[data-ready]`、`html[lang]`
- `#pause`、`#home` 及其 `disabled` 状态
- `#graphics-status` 的显示与隐藏，表示图形丢失与恢复
- 导出回放时点击带 `download` 的 `blob:` 链接
- `input[type=file]` 载入回放

`npm run contract` 可单独检查 `www/`，`node contract.mjs ../dist` 可检查当前 H5 构建。

## 代码位置

| 文件 | 作用 |
| --- | --- |
| `android/app/src/main/assets/shell.js` | 注入页面，上报状态、处理返回、接管导出 |
| `android/app/src/main/java/…/Sf2Shell.java` | 返回键、常亮、手势排除、保存回放 |
| `android/app/src/main/java/…/MainActivity.java` | 全屏与音量键 |
| `webview.html` | 系统 WebView 过旧或游戏无法加载时的提示页 |
| `icon/` | 图标定稿原图和生成脚本，改图后运行 `python3 icon/build.py`（需要 Pillow、numpy、opencv） |
| `version.json` | 版本号，每次对外发包都要递增 |
