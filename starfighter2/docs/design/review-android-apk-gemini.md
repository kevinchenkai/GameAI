# Star Fighter 2 Android APK 第 2 版审核（Gemini 补充归档）

- 日期：2026-12-25 · 审核：Gemini · 审核对象：[方案第 2 版](android-apk.md)（`starfighter2-m1-v1.3`，提交 `192dba86`）
- 关联文档：Codex 审核稿 [review-android-apk.md](review-android-apk.md)（本稿独立归档，不覆盖 Codex 稿，并标注相对其新增或细化的项）
- 核对基线：`index.html`、`src/main.ts`、`src/style.css`、`src/ui/i18n.ts`、`src/audio/effects.ts`、`src/audio/music.ts`、`src/input/controls.ts`、`deploy.sh`、`eslint.config.js`、`tsconfig.json`、`docs/releases/M1.3.sha256`、`docs/design/m1-2.md`、`docs/design/acceptance-m1.md`、`/Users/kk/Work/chenkai_airepo/Codex/openai-api/AGENTS.md`
- 审核结论：**修改后通过**

整体设计扎实：H5 唯一主线且零改动、逐字节 SHA-256 校验、`git archive` 干净构建、A/B/C 分阶段止损、签名密钥外置与 OpenAI 出图预算控制均合理。但在对照 v1.3 源码、Capacitor 9 机制与 Android 17（`targetSdk 37`）规则后，有 **5 项阻塞问题**（加上 Codex 稿指出的大回放 Bundle 风险与 A/B/C 签名顺序冲突）需先修订方案再开工。

---

## 一、阻塞项（修改方案后再开工）

### B1：`webview.html` 存放位置与“15 文件校验”口径冲突

- **依据**：
  - 方案第 4 节将 `webview.html` 放在 `android-app/webview.html`（`www/` 之外）；第 5.4 节要求 `server.errorPath` 指向 `webview.html`；第 6 节第 3–6 步只把 15 个 H5 产物复制到 `www/` 并核对文件总数为 15。
  - Capacitor `Bridge.getErrorUrl()` 会拼接 `https://localhost/<errorPath>`，经 `WebViewLocalServer` 从 `assets/public/<errorPath>`（即 `cap sync` 自 `www/` 复制过去的目录）读取；同时 Capacitor CLI 在同步时还会生成零字节的 `cordova.js`、`cordova_plugins.js`。若不把 `webview.html` 拷进 `www/`，旧 WebView 触发 `errorPath` 时会 404；若拷进 `www/`，`assets/public/` 不再是 15 个文件。
- **建议改法**：
  - 第 6 节拆清两层校验：第 3 步先对临时 H5 构建目录核对 [M1.3.sha256](../releases/M1.3.sha256) 且文件总数恰为 15；第 4 步复制到 `www/` 后再注入 `webview.html`（断言不与任何 H5 文件同名）；第 6 步解包核对 `assets/public/` 恰好为「15 个逐字节匹配的 H5 文件 + 1 个与 `android-app/webview.html` 哈希一致的文件 +（若有）零字节 `cordova.js`/`cordova_plugins.js`」，拒绝任何其他文件。
  - 明确 `shell.js` 在 `webview.html` 上（无 `main[data-screen]`、`html[data-ready]`）必须静默无操作且不抛错，返回键走系统默认退出。

### B2：`targetSdk 37` 默认强制预测性返回（Predictive Back），未规定 `OnBackPressedDispatcher` 动态开关（新增阻塞）

- **依据**：
  - 第 3 节采用 Capacitor 9 默认 `targetSdk 37`（Android 17），第 5.2 节要求在 `playing`/`paused`/`result` 拦截返回键、`title` 交给系统退后台。
  - 按 Android 16（API 36）起对 `targetSdk >= 36` 的强制变更，预测性返回默认启用，传统的 `Activity.onBackPressed()` 与 `KeyEvent.KEYCODE_BACK` **不再回调**。
- **建议改法**：
  - 在第 5.2 节明确使用 AndroidX `OnBackPressedDispatcher` + `OnBackPressedCallback`，由 `Sf2Shell.screen({ state, ready, lang })` **预先动态切换 `callback.isEnabled`**（仅当 `ready === true && state !== 'title'` 时启用；`title`、未就绪或 `webview.html` 时禁用）。

### B3：WebGL 上下文丢失期间 `#home` 被禁用，暂停界面连按两次返回键会卡死（与 Codex 稿共识）

- **依据**：
  - 核对 [src/main.ts](../../src/main.ts) 的 `setGraphicsLost(true)`：上下文丢失时会先调 `pause()` 进入 `main[data-screen="paused"]`，并把 `start`/`continue`/`demo`/`load`/`mission`/`home` 全部设为 `disabled = true`。此时按第 5.2 节在 `paused` 连按两次返回键去点 `#home` 会被浏览器忽略，而返回键又被壳拦截，用户既回不了机库也退不出应用。
  - 另注：[src/ui/i18n.ts](../../src/ui/i18n.ts) 的 `translatePage()` 在 `src/main.ts` 模块顶层即写入 `html[data-ready]`，早于 `createRange()`；WebGL 2 初始化失败时 `data-ready` 仍存在（此时 `data-screen` 仍为 `title`，不会触发卡死，需在契约中注明）。
- **建议改法**：
  - 执行返回动作前须检查目标按钮存在且未 `disabled`；处于 `paused` 且 `#home.disabled === true`（图形恢复中）时，提供退出到后台或双语确认重载路径，并将该场景写入 `contract.mjs`。

### B4：沉浸全屏 + `SystemBars` 在 WebView 108–139 与 140+ 下的挖孔安全区策略冲突（新增阻塞）

- **依据**：
  - 核对 [src/style.css](../../src/style.css)：H5 **只读标准 CSS `env(safe-area-inset-*)`**，不读 Capacitor `SystemBars` 注入的 `--safe-area-inset-*` 自定义变量。
  - 在 Android 15+/`targetSdk 37` 默认 edge-to-edge 下，即便隐藏了系统栏，**挖孔/刘海（`displayCutout`）inset 依然存在**。WebView 108–139（常见国产机默认区间）上 `env(safe-area-inset-top)` 常返回 `0px`：若 `SystemBars` 配置为 `insetsHandling: "css"` 或原生留边未纳入 `displayCutout`，顶部页眉会被挖孔遮挡；若与自定义 `WindowInsetsControllerCompat` 叠加，又可能在 WebView 140+ 上造成原生+CSS 双重留边或状态栏复现。
- **建议改法**：
  - 在第 5.3 节明确 `SystemBars.insetsHandling` 取值与全屏控制权归属；声明 `LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES`（兼容 Android 9–14）；写清分工——WebView < 140 时原生按 `WindowInsetsCompat.Type.displayCutout()` 给容器留边，WebView ≥ 140 时交由 CSS `env(safe-area-inset-*)` 处理、原生不重复留边。

### B5：`android-app/android/` 入库范围与 `cap sync` 生成文件冲突，会破坏正式包“工作区干净”门禁（新增阻塞）

- **依据**：
  - 第 4 节将 `android/` 整体入库，`.gitignore` 只列了 `*.jks`、`*.keystore`、`*.apk`、`www/`、`out/`；第 6 节要求正式包构建时 `android-app/` 无未提交改动。
  - `cap sync android` 会向 `android/app/src/main/assets/public/` 写入 3.5 MB H5 产物，并覆写 `android/app/src/main/assets/capacitor.config.json`、`assets/capacitor.plugins.json`、`android/capacitor.settings.gradle` 等生成文件。未排除这些路径会导致每次打包后仓库变脏、下次打 `release` 包失败或误把构建产物入库。
- **建议改法**：
  - 在 `android-app/.gitignore` 补全 `android/app/src/main/assets/public/`、`android/app/src/main/assets/capacitor.config.json`、`android/app/src/main/assets/capacitor.plugins.json`、`android/capacitor.settings.gradle`、`android/.gradle/`、`android/build/`、`android/app/build/`、`android/local.properties`。
  - 明确正式包的 `git status --porcelain android-app/` 干净检查必须在 `cap sync` 之前执行，且同步前清空旧 `www/` 与 `assets/public/`。

> 另附议 Codex 稿中已提出的两项阻塞，建议一并修入方案：
> 1. 大回放 JSON 避免经 `Plugin.startActivityForResult` 写入 Activity 保存状态 Bundle（防 `TransactionTooLargeException`），改用私有缓存文件 + Activity Result API + 短任务 ID。
> 2. 厘清 A/B/C 的签名与覆盖安装门禁顺序：A 用本机测试签名的 `perf` 包，正式签名与正式包覆盖升级验收移至 C。

---

## 二、建议项

### S1：脚本注入优先改用 `WebViewCompat.addDocumentStartJavaScript`

- **依据**：最低 WebView 为 108，AndroidX `addDocumentStartJavaScript` 全量支持，可消除 `onPageFinished` 晚于首次点击的竞态，且每次 `location.reload()` 自动生效。
- **建议改法**：优先采用 `addDocumentStartJavaScript`（限定 `https://localhost` origin，在 `DOMContentLoaded` 后启动 `MutationObserver` 并上报）；判断 `html[lang]` 时注意 [index.html](../../index.html) 与 [src/ui/i18n.ts](../../src/ui/i18n.ts) 写入的是 `zh-CN` 与 `en`（非 `zh`），应按 `=== 'en'` 或 `/^en\b/i` 分支。

### S2：`perf` 构建显式指定 Capacitor 9 的 `server.appStartPath = "/?perf=1"`

- **依据**：第 5.5 节要求 `perf` 构建以 `/?perf=1` 启动，但方案未说明注入机制；若启动后再调 `webView.loadUrl` 会二次加载并污染 `diagnostics.startup.launchMs` 与预取计时。
- **建议改法**：在 `perf` 构建配置中写入 `server.appStartPath = "/?perf=1"`，并在第 6 步解包校验中断言仅 `perf` 带该项、`release` 不带。（已核对 `src/main.ts` 的 `on('mission')` `replaceState` 与 `retry` 的 `location.reload()` 都会保留 `?perf=1`。）

### S3：移除 `INTERNET` 权限必须使用 `tools:node="remove"`，并预设兜底方案

- **依据**：`@capacitor/android` AAR 自带 `android.permission.INTERNET`，仅删 app 清单行会被 Manifest Merger 自动合回；同时 Capacitor `WebViewLocalServer` 走 `shouldInterceptRequest` 理论上可离线加载本地资源，但需实机确认兼容。
- **建议改法**：使用 `<uses-permission android:name="android.permission.INTERNET" tools:node="remove" />` 并用 `aapt2 dump permissions` 核验。若被迫恢复 `INTERNET`，同时加 `network_security_config.xml`（禁明文、空 CA）并在 `WebViewClient` 拒绝一切非 `localhost` 请求。

### S4：补全 `configChanges`、硬件音量键流类型、R8 保护、解包验签与 `vitest` 隔离

- **依据**：
  - 小米自由小窗、深色模式切换、DPI 缩放会触发 `density|uiMode|screenLayout|smallestScreenSize|locale`，漏配会导致对局中 Activity 重建丢局；`android:appCategory="game"` 须声明在 `<application>` 标签上；
  - 未设 `volumeControlStream = AudioManager.STREAM_MUSIC` 时，机库/暂停页按音量键默认调铃声音量；
  - `ACTION_CREATE_DOCUMENT` 保存完成无系统下载栏提示；`starfighter2` 根目录 `npm test`（`vitest run`）无独立排除配置，会扫描 `*.test.*`/`*.spec.*`。
- **建议改法**：
  - `configChanges` 补全 `orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode|density|fontScale`；
  - `MainActivity.onCreate` 设置 `volumeControlStream = AudioManager.STREAM_MUSIC`；
  - 为 `Sf2Shell` 写显式 ProGuard `-keep`、加导出并发锁防双击重入、清洗建议文件名，保存成功/失败弹一条跟随 `html[lang]` 的短 Toast；
  - 第 6 步用 `apksigner verify --verbose --print-certs` 核对预期证书 SHA-256 指纹，用 `aapt2` 核对 `debuggable=false`（`perf` 与 `release`）、包名、版本和权限，并输出记录完整 40 位 `webCommit`/`shellCommit`/`node -v` 的构建清单；
  - 保持 `android-app/` 内脚本不使用 `*.test.*`/`*.spec.*` 命名（当前 `contract.mjs` 合规）。

### S5：第 5.6 节素材补齐 `openai-api` 调用规范、透明边缘去灰边与 Splash 安全区

- **依据**：核对 `/Users/kk/Work/chenkai_airepo/Codex/openai-api/AGENTS.md`：必须用 `/opt/anaconda3/envs/mk/bin/python3` 调用（不可用裸 `python3`），显式传 `--size 1024x1024`、`--quality low/high`、`--timeout >= 180`；`--background transparent` 图在 `alpha=0` 处常残留 RGB 并在边缘有低 alpha 噪点；Android 12+ 启动页 `windowSplashScreenAnimatedIcon` 按直径 2/3 圆形裁切，直接复用自适应图标前景易裁掉雨燕翼尖。
- **建议改法**：在 5.6 节补写上述调用参数，定稿增加 alpha 清理后处理（`alpha=0` 清零 RGB、清理低 alpha 杂边并在纯深/纯浅底色合成检查），同时核查自适应图标 66/108 dp 安全区与 Android 12+ Splash 圆形安全区（必要时为 Splash 单独加 inset）。

### S6：A 步增设 Capacitor 9 止损线，并补充 H5 契约反向提示

- **依据**：Capacitor 9.2.1 绑定 Android Studio 2026.1.4+ 与 API 37，本机尚无 JDK/SDK；同时 [m1-2.md](m1-2.md) 记录 M2 计划含「分批拆分 HUD」「两阶段旗舰/新关卡」，未来重构 HUD 时可能无意改动契约 DOM。
- **建议改法**：A 步若在 API 37 工具链、`SystemBars` 或去 `INTERNET` 权限上受阻，及时切备选纯 Android `WebViewAssetLoader` 壳；并在后续合入 `android-app/` 时于 `starfighter2/README.md` 留一句指向壳契约清单的反向提示。

---

## 三、待真机项（建议并入第 10 节）

- **D1（`.json` 选择器灰显与取消卡死）**：[index.html](../../index.html) 为 `<input type="file" accept=".json,application/json">`，部分 Android/小米文件管理器可能将 `.json` 灰显不可选。实机走通「APK 导出 → 载入回放选中 `.json` → 播放并复算」闭环，并测「导出取消 / 载入取消」后仍能再次拉起；若实测灰显，在壳层 `WebChromeClient.onShowFileChooser` 放宽为 `*/*`。
- **D2（跨 App 音频焦点与音量键）**：[src/audio/effects.ts](../../src/audio/effects.ts) 的 `stop()` 不调 `ctx.suspend()`。实机测对局中切去播微信语音/系统视频再切回点“继续飞行”，确认音乐与音效无爆音恢复；测机库/暂停页音量键调媒体音量及拔耳机/断蓝牙表现。
- **D3（WebView <140 与 ≥140 挖孔避让、沉浸恢复与小窗切换）**：记录 `adb shell dumpsys webviewupdate` 包名与 `versionName`（含华为/魔改内核）；查挖孔遮挡与双重留边、从文件选择器/下拉栏返回后系统栏重隐、小窗/分屏切换不重载丢局。
- **D4（无 `INTERNET` 权限冷启动）**：清数据 + 飞行模式首启，验证 5 个 GLB、MP3、示例回放与 `blob:` 导出全部正常。
- **D5（双语热切换与多键覆盖安装）**：机库手动切换中↔英后**不重启**直接开局→暂停→按返回键，确认原生 Toast 实时跟随；英文系统下切中文强杀重启，确认未误读系统 `Locale`；覆盖安装同时验证 180s/60s 最高分、`sf2.audio`、`sf2.music`、`sf2.lang` 全部保留。
- **D6（Android 14+ / 16+ 预测性返回手势）**：实测四种界面返回与取消手势，无跳过拦截或闪退。

---

## 四、第 13 节 8 项重点核对一览

| 核对项 | 结论 |
| --- | --- |
| 1. §3 Capacitor 9 vs 手写壳 | 可采用 Capacitor 9，但建议在 A 步设工具链/适配止损线，受阻即切纯 `WebViewAssetLoader`（S6）。 |
| 2. §5.1 契约、注入与零改动 | H5 **可保持零改动**；需修 `setGraphicsLost(true)` 禁用 `#home` 导致的返回卡死（B3），优先用 `addDocumentStartJavaScript`（S1），补 R8 `-keep` 与大 JSON 缓存方案（S4）。 |
| 3. §5.3 沉浸、手势、`appCategory` 与 targetSdk 37 | `appCategory="game"` 享 Android 16/17 大屏方向锁定例外（须写在 `<application>`），沉浸态手势排除解除 200 dp 限制成立；需补 Predictive Back 动态开关（B2）、WebView <140 挖孔安全区（B4）与完整 `configChanges`（S4）。 |
| 4. §5.4 去 `INTERNET` 加载 `https://localhost` | 走 `shouldInterceptRequest` 理论上可行，须用 `tools:node="remove"` 抵消 AAR 合并并实机验证（S3、D4）；恢复时加 `network_security_config` 与非 `localhost` 拦截兜底。 |
| 5. §5.6 素材规模与检查 | ≤5 张预算与仅传战机裁图合规；需补 `openai-api` 解释器/显式尺寸质量/超时、透明图去灰边及 Android 12+ Splash 圆形安全区（S5）。 |
| 6. §6 构建、校验与签名 | 独立 `git archive` + SHA-256 思路正确；需修 `webview.html` 与 15 文件口径冲突（B1）、`cap sync` 污染 `.gitignore`（B5）、A/B/C 签名顺序，并补 `apksigner` 指纹与 `debuggable=false` 校验（S4）。 |
| 7. §8 H5 后续计划影响 | M1.3 冻结期不影响；中期 M2 计划含拆分 HUD/新关卡，需靠 `contract.mjs` 硬门禁 + README 反向提示防护（S6）。 |
| 8. §10 场景查漏 | 需补 `.json` 灰显/取消卡死（D1）、跨 App 音频焦点与音量键（D2、S4）、WebGL 丢失返回卡死（B3）、Predictive Back（B2、D6）、热切语言与多键升版（D5）、WebView <140 挖孔避让（B4、D3）。 |

---

## 最终结论：**修改后通过**

请结合本稿 **B1–B5** 与 Codex 审核稿 [review-android-apk.md](review-android-apk.md) 修订 [android-apk.md](android-apk.md) 后再启动 A 步。
