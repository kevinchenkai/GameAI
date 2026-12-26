# Android 包代码复核 · 第 2 轮（Gemini 独立归档）

> 2026-12-25 · 审核：Gemini · 基线 `8f7a1439` · 审核范围：`starfighter2/android-app/` 拟入库文件 + `starfighter2/` 全屏 H5 改动。
> 关联文档：R1 复核 [review-android-apk-code-r1.md](review-android-apk-code-r1.md)、R2 Codex 复核 [review-android-apk-code-r2.md](review-android-apk-code-r2.md)（本稿单独归档，不覆盖后者）。
> 注：复核期间工作区已更新 `src/render/{bleed,channel,range,overlay}.ts`、`tools/art/browser.ts`、`tests/engine/bleed.test.ts`（晚于 r1），`android-app/` 尚未按 r1 修改；下文均以当前工作区代码为准。

## 1. 结论

**修改后提交。**

## 2. 新发现与升级的问题

1. **[阻塞提交] 回放保存失败时可能误删用户已有文件**（由 r1 存疑升级）
   - 位置：`starfighter2/android-app/android/app/src/main/java/mobi/ismayday/starfighter2/Sf2Shell.java:207-225`
   - 触发条件：用户在系统保存窗口确认覆盖已有文件，或缓存中的 `pending-replay.json` 在选择器打开期间被系统清理导致 `new FileInputStream(pending())` 抛出异常（尚未打开目标流），或写入中途 I/O 失败。
   - 后果：`ok` 为 `false`，第 221 行无条件调用 `DocumentsContract.deleteDocument(..., uri)`，会误删用户原有文件；且 `openOutputStream(uri, "wt")` 与 `FileInputStream` 写在同一 `try` 块中，未先确认待存文件有效。
   - 建议改法：打开目标输出流前先读取/确认待存文件可读且非空；移除 `DocumentsContract.deleteDocument`，失败时只清理私有缓存并提示重试。

2. **[阻塞 release] APK `assets/` 根目录与 `capacitor.config.json` 安全项未做完整白名单校验**
   - 位置：`starfighter2/android-app/pack.sh:99-106, 118-119`
   - 触发条件：误把 `.jks`/杂项文件放进 `android/app/src/main/assets/`（`public/` 外），或 `capacitor.config.json` 误配 `server.url`、`server.allowNavigation`、`android.webContentsDebuggingEnabled: true`、`loggingBehavior: "production"`。
   - 后果：`pack.sh` 只核对 `assets/public/`、`assets/shell.js` 和 `server.appStartPath`，上述文件或配置会进入正式 APK 且解包校验通过。
   - 建议改法：对 APK 内整个 `assets/` 建白名单（仅允许 `public/**`、`shell.js`、`capacitor.config.json`、`capacitor.plugins.json`、`native-bridge.js`）；第 118 行同时断言 `server.url` 与 `server.allowNavigation` 为空、非 debug 包未显式开启远程调试与生产日志。

3. **[非阻塞] `onPageStarted` 与旧页面 `screen()` 异步乱序可致返回拦截与常亮残留**
   - 位置：`starfighter2/android-app/android/app/src/main/java/mobi/ismayday/starfighter2/Sf2Shell.java:89-93, 108-115`
   - 触发条件：页面重载或跳转到 `webview.html` 时，`onPageStarted` 在主线程 `main.post(() -> applyScreen("", false))`，旧页面此前发出的 `screen({state:"playing", ready:true})` 经 `taskHandler` 晚一步到达再 `main.post(...)`。
   - 后果：新页面未就绪或落在提示页，但 `back` 回调保持启用、`FLAG_KEEP_SCREEN_ON` 与手势排除区未解除。
   - 建议改法：引入页面代次（`onPageStarted` 递增，或由 `shell.js` 每次文档起始带唯一 token），丢弃旧页面迟到的 `screen` 更新。

4. **[非阻塞] Activity 生命周期保护缺失与 `lostDialog` 未自动关闭**
   - 位置：`starfighter2/android-app/android/app/src/main/java/mobi/ismayday/starfighter2/Sf2Shell.java:98-102, 118-124, 153-166, 206-215, 253`
   - 触发条件：(a) `evaluateJavascript` 回调执行 `askReload()` 时 Activity 正在销毁；(b) 图形丢失弹窗显示期间 WebGL 自动恢复或页面重载；(c) 销毁边缘触发 `files.execute()` 或后台线程引用 Activity `Context`。
   - 后果：(a) `AlertDialog.show()` 抛 `WindowManager.BadTokenException`；(b) 画面已恢复后弹窗仍停留，误点“重新加载”丢局；(c) `files.shutdown()` 后投递任务抛 `RejectedExecutionException`。
   - 建议改法：`askReload()` 与 `applyScreen()` 检查 `isFinishing() || isDestroyed()`；离开 `paused` 或 `!ready` 时 dismiss `lostDialog`；文件读写与 Toast 改用 `applicationContext`，`files.isShutdown()` 时不提交。

5. **[非阻塞] `pack.sh` 参数缺值、`m2` 标签正则与 `build-tools` 选取边界**
   - 位置：`starfighter2/android-app/pack.sh:11-17, 57, 98`
   - 触发条件：(a) `./pack.sh --web` 缺值；(b) 未来出现 `starfighter2-m2-v2.0` 标签；(c) `$ANDROID_HOME` 含空格或环境 `sort` 不支持 `-V`。
   - 后果：(a) `shift 2` 抛 bash 原始错退出；(b) 第 57 行写死 `^starfighter2-m1-v[0-9.]+$`，未来 `m2` 静默跳过清单校验；(c) 第 98 行 `ls -d` 解析失败。
   - 建议改法：解析参数前检查 `$# -ge 2`；正则改为 `^starfighter2-m[0-9]+-v[0-9.]+$`；用 `node` 枚举并排序 `build-tools`。

6. **[非阻塞] 竖屏 ≤600 px 下 `#boot-error` 贴顶显示**
   - 位置：`starfighter2/src/style.css:16-27, 813-817`
   - 触发条件：竖屏且宽度 ≤600 px 时主脚本加载失败，显示 `#boot-error`。
   - 后果：`body` 改为 `place-items: start center`，无顶边距的 `#boot-error` 贴到屏幕上沿，易被状态栏/挖孔遮挡。
   - 建议改法：在竖屏全屏媒体查询中给 `#boot-error` 加 `align-self: center;`。

7. **[非阻塞] 模板残留文件与方案目录名不一致**
   - 位置：`starfighter2/android-app/android/app/src/test/java/com/getcapacitor/myapp/ExampleUnitTest.java:1`、`starfighter2/android-app/android/app/src/main/res/layout/activity_main.xml`、`starfighter2/docs/design/android-apk.md:52`
   - 触发条件：提交入库后跑单测或按方案查目录。
   - 后果：`ExampleUnitTest.java` 残留 `com.getcapacitor.myapp` 包名；`activity_main.xml` 未被 `BridgeActivity` 使用；方案第 4 节写 `art/`，实际入库为 `icon/`。
   - 建议改法：清理或改包名处理模板测试，方案文档 `art/` 同步为 `icon/`。

## 3. 上一轮逐条判断

### 安卓壳与打包脚本（r1 §1）

| r1 项 | 判断 | 严重度调整 | 代码依据 |
| --- | --- | --- | --- |
| A1 保存跨 Activity 竞态 | 成立 | 保持：阻塞提交 | `Sf2Shell.java:48, 186, 206-236` 共用单文件 `pending-replay.json`，`saveReplay` 在 `taskHandler` 写、`onDocumentPicked` 在 `files` 读删；重建后 `saving` 复位且回调未抢占，可并发覆写/错删。 |
| A2 `rm -rf www && cp` 失败可能打进旧 H5 | 成立 | 保持：阻塞提交 | 实测 `bash -c 'set -Eeuo pipefail; false && echo skipped; echo REACHED'` 输出 `REACHED`（exit 0）。`pack.sh:70` 与 `L99` 的 `&&` 左端失败不会触发 `set -e`，需拆成独立行。 |
| A3 额外文件可能进入 APK | 成立 | 拆分：原生 `assets/` 调为**阻塞 release**；`worktree` `public/` 调为**非阻塞** | `pack.sh:29` 已禁止 `worktree` 打 `release`；但 `L99-106` 未对 `assets/public/` 外做白名单，误放密钥仍可进 `release` APK。 |
| A4 正式包校验不完整 | 成立 | 保持：阻塞 release | 放开 `pack.sh:20` 后，`L35` 脏工作区不中止，`L120-122` 未比对固定证书指纹，`L118` 未核对来源/调试/日志。 |
| A5 旧返回请求可能影响新页面 | 成立 | 保持：非阻塞 | `Sf2Shell.java:135-151` 未限制单在途请求，也未在 `onPageStarted`/`handleOnDestroy` 取消 `leave` 定时。 |
| A6 发布清单检查可被跳过 | 成立 | 保持：非阻塞 | `pack.sh:57` 仅查 `git tag --points-at` 且 `|| true` 吞错；传入无标签的同树提交（如 `HEAD`）会跳过 `M1.3.sha256`。 |
| A7 `worktree` 追溯不完整 | 成立 | 保持：非阻塞 | `pack.sh:44-51` `-f` 未拒绝符号链接、摘要 8 位且排除了 `tests/`、已有 `node_modules/@capacitor/cli` 时不核对锁文件。 |
| A8 渲染进程被回收退出 | 成立 | 保持：非阻塞 | `Sf2Shell.java` 未覆写 `onRenderProcessGone`，`BridgeWebViewClient.java:90-102` 默认返回 `false`，低内存回收（`didCrash=false`）同样杀进程。 |
| A9 缺文档起始注入静默降级 | 成立 | 保持：非阻塞 | `Sf2Shell.java:64-68` 仅记日志；`shell.js:82` `.catch(() => {})` 吞掉 `fetch` 错。 |
| A10 忽略规则遗漏与过宽 | 部分成立 | 保持：非阻塞 | `output-metadata.json` 在 `android/app/build/` 下已由 `android/.gitignore:23` 忽略；`*.apk.idsig`、`keystore.properties` 确有遗漏，`android/app/src/perf/assets/` 整目录忽略偏宽。 |
| A11 模板设备测试必败 | 成立 | 保持：非阻塞 | `ExampleInstrumentedTest.java:24` 断言 `"com.getcapacitor.app"`。 |
| A-存疑 1 失败无条件删 URI | 成立 | **升为：阻塞提交** | 见第 2 节第 1 条，`FileInputStream` 失败也会调用 `deleteDocument`。 |
| A-存疑 2 4 MiB vs 1 MB | 成立 | 保持：存疑/非阻塞 | `Sf2Shell.java:44` 为 4 MiB，`src/main.ts:521` 导入限 1,000,000 字节。 |

### H5 手机竖屏全屏（r1 §2）

| r1 项 | 判断 | 当前工作区状态 | 代码依据 |
| --- | --- | --- | --- |
| H1 离场炮舰左右翻转 | 原结论成立 | **已修复** | `bleed.ts:78-83` 按父 `gunship` 一起裁剪 `core`；核对 `src/sim/systems/ai.ts:297-311` 与 `world.ts:165-167`，`core` 仅随 `gunship` 同帧级联离场；`tests/engine/bleed.test.ts:111-138` 已补 390×520 单测通过。 |
| H2 画面回归缺口 | 原结论成立（调为**非阻塞**） | **部分已修** | `tools/art/browser.ts:175-200, 252-260` 已补 320×568 真全屏像素、HUD 起拖与双轴位移校验；`tools/art/check.html` 仍无 `section`。 |
| H3 背景循环接缝 | 原结论成立 | **已修复** | `channel.ts:132-201` 已按 `extended = layered && projection.bleed.top > 0` 扩至 16 段甲板、4 座塔楼与 2480 周期，普通布局不变。 |
| H4 降级/关纵深无展开 | 原结论成立 | **已修复** | `range.ts:406, 457` 已对两条模型路径统一按 `bleed.top > 0` 应用 `unfold(y)`。 |
| H5 弹体高光像素对齐 | 原结论成立 | **已修复** | `overlay.ts:1046-1047` 已加减 `bleed.left`/`bleed.top` 对齐。 |
| H6 测试参数拼错静默通过 | 原结论成立 | **已修复** | `browser.ts:605-607` 未知或多余参数现直接抛错。 |
| H7 离场临时分配 | 原结论成立 | **已修复** | `bleed.ts:62-91` 改为原地 `splice` 与复用 `this.last`；`range.ts:400-403` 改为双段索引循环。 |

## 4. 存疑

1. **导出 4 MiB 与导入 1,000,000 字节口径差**：缺少带大 `meta`/极端长帧诊断的真实回放体积上限样本，无法判断是否应统一为 1 MB。
2. **多机型 WebView <140 与国产 SAF 提供器兼容**：`SystemBars` 原生 `displayCutout` 留边、国产文件管理器覆盖同名文档及 `input[type=file]` 选 `.json` 的表现，缺少小米以外机型（尤其 WebView 108–139、华为 WebView）的实机日志。
3. **`browser.ts` 新增 `checkFullScreen()` 的实跑结果**：复核期间新增，受限于不启浏览器，尚未实际运行 `npm run test:browser` 验证通过。

## 5. 验证边界

- **实际运行**：`git rev-parse --short HEAD`（`8f7a1439`）、`git ls-files -co --exclude-standard starfighter2/android-app`、`git status`/`git diff`；在 `starfighter2/` 运行 `npm run typecheck`、`npm run lint`、`npm test`（37 文件 411 项全过，含更新后 `bleed.test.ts` 6 项）；`bash -c 'set -Eeuo pipefail; false && echo skipped; echo REACHED'` 验证 `set -e` 行为。
- **仅静态阅读**：`android-app/` 全部拟入库文件、本地 `node_modules/@capacitor/android` 9.2.1 源码（`Bridge.java`、`BridgeActivity.java`、`BridgeWebViewClient.java`、`CapConfig.java`、`MessageHandler.java`、`SystemBars.java`、`WebViewLocalServer.java`、`proguard-rules.pro`）与 H5 全部 diff；未运行 `pack.sh`、Gradle、`contract.mjs`、`npm run test:browser`，未上真机/模拟器，未联网，未读取 `.env` 或密钥文件。
