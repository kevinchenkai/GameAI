# Star Fighter 2 Android APK 第 2 版审核

2026-12-26 · Codex · [方案第 2 版](android-apk.md) · 审核对象为 `starfighter2-m1-v1.3`，提交 `192dba861a5947a77672f2d3657aa74b636e0095`。

**修改后通过。** 保留 Capacitor 9.2.1、包内 H5 和独立壳工程。三项阻塞都能在壳或打包流程内解决，首包无需修改 H5。建议 Opus 先把下面的处理方式写回方案，按原分工等 KK 通知开工。

## 核验范围

- 当前项目受 Git 跟踪的内容与标签一致。现有 `dist/` 恰好 15 个文件，按 [M1.3.sha256](../releases/M1.3.sha256) 校验全部通过。这次没有从归档重建。
- 对照了 npm 发布的 [Android 9.2.1 源码](https://www.npmjs.com/package/@capacitor/android/v/9.2.1) 和 [CLI 9.2.1 及其 Android 模板](https://www.npmjs.com/package/@capacitor/cli/v/9.2.1)。下文 Java 行号均指该版本。
- 用项目已有的 Playwright 和桌面 Chrome 159，将 `https://localhost` 请求映射到上述 15 个本地文件，在内存中模拟捕获导出、切换语言、重载和 WebGL 异常。没有运行 Capacitor、安装环境、打 APK、生成素材或上真机。

## 阻塞

### 1. A 步要避免把整份回放放进 Activity 保存状态

**依据**　方案 §5.1、§9。若直接把 `saveReplay({name,json})` 收到的调用传给 Capacitor 的 `Plugin.startActivityForResult`，打开系统保存窗口后，Activity 可能进入保存状态。默认的 `Plugin.java:749–763` 会把调用参数写进插件 Bundle，`Bridge.java:1083–1103` 又把参数和该 Bundle 一起保存。Android 的 [Binder 事务缓冲区由进程内并行事务共享，约 1 MB](https://developer.android.com/reference/android/os/TransactionTooLargeException)。

[导入上限](../../src/main.ts#L565-L574) 为 1,000,000 字节，[回放会保留 meta](../../src/sim/replay/replay.ts#L48-L61)。用公开样本在内存中加入 30 万个 ASCII 字符的备注，301,262 字节的文件能载入、暂停并再次导出。两份转义后的参数按 UTF-16 估算约 1,206,528 字节。这是体积估算，未在 Android 上复现崩溃。

**改法**　保留两个 JS 接口。原生侧把 JSON 暂存到应用私有缓存，用预先注册的 [Activity Result API](https://developer.android.com/training/basics/intents/result) 打开 [创建文档窗口](https://developer.android.com/training/data-storage/shared/documents-files)，只保存短任务 ID，避免带正文的调用走上述默认持久化路径。限制一次一个任务，写入并关闭成功后才报成功。取消、空间不足、进程重建或缓存失效时清理并允许重试。文件名仅作建议名，使用系统返回的 URI，不申请存储权限。验证普通、完整 perf 和大样本三条路径，检查保存状态中无正文。

### 2. B 步要给图形故障留下退出或重载路径

**依据**　方案 §5.1–5.2、§8。[翻译函数](../../src/ui/i18n.ts#L238-L250) 写入空字符串 `data-ready=""`，调用早于 [WebGL 初始化](../../src/main.ts#L20-L30)。Chrome 禁用 WebGL 后仍得到 `ready=true`、`screen=title`，页面显示 3D 启动失败。对局中主动丢失上下文时，[游戏暂停并禁用 home 和 continue](../../src/main.ts#L576-L592)。实测这时点击 `#home` 仍在 paused，恢复上下文后才可回机库。若一直未恢复，壳会反复吞掉返回，网页的刷新提示在 APK 里也无法执行。

**改法**　用 `hasAttribute('data-ready')` 判断页面标记，单独检查目标按钮存在且可用。执行返回动作前在当前文档复核状态，执行后确认目标状态。图形丢失时允许等待恢复和导出，提供双语“重新加载游戏”确认，说明会丢失当前局，并允许交还系统返回。恢复成功仍停在暂停页。重载、失焦、离开 paused 或打开文件选择器时清除双击计时。把 [现有上下文丢失测试](../../tools/art/browser.ts#L44-L72) 扩展为壳契约用例，覆盖恢复与持续未恢复。

### 3. A、B、C 的签名和覆盖安装条件互相冲突

**依据**　方案 §5.5、§7、§9–10。A 需要可安装的 perf 包，模板的 release 开启压缩但没有配置正式签名。B 要求第 10 节全过，其中包含正式签名和覆盖升级，C 才生成正式密钥。三个包名互相独立，perf 覆盖测试不能证明正式包存档连续。

**改法**　A 明确 perf 使用本机测试签名，保持不可调试和与 release 相同的 R8 配置。B 验收 perf、自动契约和壳代码，正式签名与正式包升级留给 C。C 可在隔离设备上先装同包名、同正式证书的内部 `versionCode=1`，再用更高编号覆盖，若分发升级后的包就按 §7 使用 `1.3-b2`。若首发必须为 b1，则将升版样包限定在独立测试设备，避免主力机需要降级或卸载。用 [apksigner verify --verbose --print-certs](https://developer.android.com/tools/apksigner) 核对预期证书 SHA-256，错签必须失败。

## 建议

| 项目 | 依据与建议改法 |
| --- | --- |
| 选型与环境 | §3 的 Node 24+、[Android Studio 要求](https://capacitorjs.com/docs/updating/9-0) 和模板 SDK 26/37/37 相符。纯离线加载用 [WebViewAssetLoader](https://developer.android.com/develop/ui/views/layout/webapps/load-local-content) 也能完成。当前还需要文件选择、桥接和跨版本安全区，保留 Capacitor 可少维护这些代码。两条路线都要自己处理返回、导出和生命周期。固定 core、android、cli 版本和 Gradle Wrapper。 |
| 注入与返回 | §5.1 的 DOM 名称和四种状态与 [show()](../../src/main.ts#L215-L266) 一致，语言实际是 `zh-CN` 或 `en`。只在完成加载时注入会漏掉更早的点击，补发状态无法补回导出。优先在插件加载时为精确来源注册[文档起始脚本](https://developer.android.com/reference/androidx/webkit/WebViewCompat#addDocumentStartJavaScript(android.webkit.WebView,java.lang.String,java.util.Set))，只在顶层游戏页生效，先绑定捕获，DOM 可用后观察并立即读一次。保留加载完成后的幂等补装。主文档开始导航就清旧状态、常亮和手势区，忽略旧页面迟到的消息。用 [AndroidX 返回回调](https://developer.android.com/guide/navigation/custom-back/predictive-back-gesture)，仅在可处理时启用。 |
| 导出与桥接 | [download()](../../src/main.ts#L425-L474) 将链接挂入 DOM，同步点击、移除，30 秒后撤销 URL。实测普通和 perf 各捕获一次，浏览器默认下载均为零，事件 `isTrusted=false`。须同步取消默认动作、复制 URL 和名称并立即读取，不能等选完位置再读。只接受本源 blob、合法文件名和限长的回放 JSON。保持默认主框架来源限制，禁止外部页面进入桥接 WebView。回放含 UA 和时间，`Bridge.java:807–817` 可记录完整参数，分发包关日志和 WebView 调试，调试样本脱敏。 |
| 插件与 R8 | `BridgeActivity.java:22–55` 在父类创建时即构造桥，先注册公开的 `Sf2Shell` 再调用 `super.onCreate`。库已通过 `consumerProguardFiles` 保留插件、注解与回调，先沿用，避免全包禁用优化。浏览器模拟接口无法验证注册、混淆或原生回调，压缩后的 perf、release 各实际调用两种方法。 |
| 离线与权限 | §5.4 建议先去掉 INTERNET。无权限时 [WebSettings 默认阻止网络加载](https://developer.android.com/reference/android/webkit/WebSettings#setBlockNetworkLoads(boolean))。Chromium 的 [URL 检查](https://chromium.googlesource.com/chromium/src/+/main/android_webview/browser/network_service/net_helpers.cc) 和 [拦截流程](https://chromium.googlesource.com/chromium/src/+/main/android_webview/browser/network_service/aw_proxying_url_loader_factory.cc) 仍允许应用返回本地 HTTPS 响应，预计可用。不要强行设 `blockNetworkLoads=false`。查最终清单并清数据离线首启，若失败先定位具体缺失资源或异常，再决定是否恢复权限。 |
| 旧内核与错误页 | `Bridge.java:278–315` 对 `com.huawei.webview` 单独读取 `android.minHuaweiWebViewVersion`，默认 10。普通 `android.minWebViewVersion=108` 无法覆盖它。华为版号不能直接按 Chromium 108 比较。增加对 dvh、cqw、容器查询和 :has 的能力检查，缺能力时显示双语提示。按 `BridgeWebViewClient.java:45–88`，主文档错误也会进入 `server.errorPath`，提示要兼顾加载失败。确保 `webview.html` 在同步后可访问，错误页自身失败时避免循环加载。 |
| 显示与手势 | [Android 17 仍列出游戏例外](https://developer.android.com/about/versions/17/changes/ff-restrictions-ignored)，保留 `appCategory="game"` 和竖屏。API 29+ 才设置[手势排除](https://developer.android.com/reference/android/view/View#setSystemGestureExclusionRects(java.util.List%3Candroid.graphics.Rect%3E))，布局变化后更新。200 dp 限制的豁免有导航栏持续隐藏的前提，底边 Home 仍要测。[临时显示系统栏](https://developer.android.com/develop/ui/views/layout/immersive)后再测。140 是 Capacitor `SystemBars.java:205–267` 的分流阈值，[WebView 自身支持分阶段推出](https://chromium.googlesource.com/chromium/src/+/main/android_webview/docs/insets.md)，防止重复留边。 |
| 包内校验 | §6 从解析后的完整提交归档，首包强制使用标签内 M1.3 清单。比对 `dist/`、干净的 `www/` 和最终 APK 的 `assets/public/` 相对路径与摘要。CLI 的 `copy.js` 会重建目标目录，`cordova.js` 的 `createEmptyCordovaJS` 在无 Cordova 插件时也生成空的 `cordova.js`、`cordova_plugins.js`。单列这两个零字节文件和错误页，拒绝其他多余项、重复路径或替换。15 只适用于 v1.3 的 H5。记录网页和壳的完整提交、变体、证书指纹与 APK 摘要。核对仅 perf 有 `server.appStartPath="/?perf=1"`。 |
| 存档与主线 | `allowBackup=false` 可禁用云备份，[部分设备仍可进行设备间迁移](https://developer.android.com/identity/data/autobackup)。删除绝对保证。固定来源、包名和签名，分别验证两个关卡最高分与设置。[M1 后续计划](../M1_FINAL.md)及[验收报告 §6](acceptance-m1.md)未见已确定的 DOM 改名，诊断字段和教学可能变化。每次打包复跑契约，性能解析按诊断版本检查。 |
| 素材 | §5.6 的 3 张草图、1 张定稿、最多 1 次修改以及仅外发提示词和战机裁图合理。去掉裁图元数据，计费未知时停下。按[自适应图标规范](https://developer.android.com/develop/ui/compose/system/icon_design_adaptive)在 108 × 108 画布中央直径 66 的安全区保住主体，另测主题单色、启动页遮罩与 48 dp 实显。 |

## 待真机

| 阶段 | 检查与判定依据 |
| --- | --- |
| A · 离线和性能 | 小米清数据后飞行模式首启，核实模型、音乐、180 秒完整对局和保存。按 §10 同机对比两端 `?perf=1`，核对两份 `diagnostics.build=index-gaN5jNFj.js`、10,800 tick、`frames.all`、画质档位和上下文丢失次数。建议把 §10 的 ≥58 FPS、P95 ≤20 ms、零丢失写入 A 的通过条件，避免只采到数字就进入 B。低端机另记 P95 ≤25 ms。 |
| A · 回放往返 | 暂停和结算均测保存、取消、重复点击、同名、空间不足、选择器期间切后台或重建。导出后用 `sim:replay` 复算并在 APK 载入，核对 tick、最终哈希和诊断。取消后仍可再次导出，系统同名自动改名允许。 |
| B · 中断与返回 | 拖动中来电、锁屏、切应用、拔耳机、临时失去音频焦点，核实静音、松指无残留、回前台不自动开战，点继续后音乐只恢复一次。快速连按、取消预测返回、暂停后跨局再按、左右贴边各 20 次、底边滑动和三键导航都要测。进程被系统回收后允许回机库，已保存纪录应仍在。 |
| B · 启动与布局 | 中文、英文各清数据首启，手动切换后重启、改系统语言、改最大字体。核对返回提示、加载失败重试、重载后只绑定一次。覆盖刘海、折叠或分屏尺寸变化、旧内核和 WebGL 不可用。缺设备的组合列为未测。 |
| C · 正式分发 | 正式包离线冷启，确认无 perf 参数、无调试、权限与签名符合预期。分别在 60 秒和 180 秒模式留纪录，修改音乐、总静音和语言，强停重启再同签升版，逐项核对。回放观看不得覆盖个人纪录。 |

**最终结论：修改后通过。**
