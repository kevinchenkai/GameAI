# Android 单机版 APK 封装方案

> 状态：**正式版（第 3 版），A 步已通过，B 步代码复核意见已处理并入库。C 步的正式密钥已生成，首个正式包版本 `1.4-b3`（网页 `starfighter2-m1-v1.4`）待真机验收。三关版 perf 测试包 `2.0-b1`（网页 `starfighter2-v2.0`）已于 2026-12-27 通过[小米真机验收](../replay/apk/perf/round-1/README.md)，正式包版本为 `2.0-b2`。**
> 日期：2026-12-25　方案与施工：Claude Opus 5.6　决策与真机验收：KK
> 审核：[astra（Codex）](review-android-apk.md) · [neon（Gemini）](review-android-apk-gemini.md)，两份结论均为“修改后通过”，处理结果见第 13 节。审核稿引用的章节号与本版一致。
> 进度（2026-12-25）：环境已安装，`pack.sh` 全流程通过，包已在 Android 17（WebView 145）和 Android 14（WebView 113）模拟器上断网跑通启动、返回、切后台、回放保存与载入。小米真机验收通过，60 FPS，P95 16.7 ms，见 [APK 第一轮](../replay/m1/apk/APK_01.md)。全屏版第二轮同样通过，见 [APK 第二轮](../replay/m1/apk/APK_02.md)。代码经 Codex 两轮、Gemini 一轮复核，处理结果见第 13 节末尾。
> 与第 9 节的差异：全屏、返回键、手势排除、`webview.html` 和契约检查从 B 步提前到 A 步。全屏会改变渲染像素数，边缘误触会中断测试，不先做则 A 步的数据不可信。
> KK 决定（2026-12-25）：图标先用 A，后改用 Codex 制作的第二版「破环突袭」（5.6）；保持 60 FPS，不追高刷新率；画面做成[自适应全屏](fullscreen.md)。全屏改的是 H5，壳没有为此增加代码，因此朋友版不再使用 v1.3，改用包含全屏的下一版 H5。A 版图标用了 4 张出图额度。
> KK 决定（2026-12-26）：三关正式版标签为 `starfighter2-v2.0`；APK 首次打开默认中文，手动选过语言后沿用上一次选择，网页版不变。依据见 [H2.5 验收第 5 节](review-h2-5-opus.md)。

**KK 已确认**：首包用中英双语版 `starfighter2-m1-v1.3`；只给自己和朋友试玩，不上架；包名 `mobi.ismayday.starfighter2`；Claude 主导施工，可用 OpenAI API 生成图标。

## 1. 目标与结论

把 Star Fighter 2 做成可离线安装、离线运行的 Android APK。H5 仍是唯一主线，以后每次发版用同一条命令打出对应的 APK。

**方案：Capacitor 9.2.1 薄壳，加载包内的 H5 生产构建。** 三条约束：

1. **网页文件逐字节不变。** APK 内的 H5 文件与同一提交的网页构建 SHA-256 一致。
2. **依赖只有一个方向。** 壳依赖 H5，H5 不引入 Capacitor，游戏代码零改动。
3. **壳不碰玩法。** 模拟、数值、渲染、回放格式都不在范围内。

**首版不做**：上架、AAB、热更新、云存档、内购与广告、iOS 包、平板专门适配、H5 最高分迁移。

## 2. 现状依据

| 事实 | 依据 |
| --- | --- |
| 首包标签对应提交 `192dba86`，产物 15 个文件，约 3.5 MB，运行时不访问外网 | [M1.3 校验清单](../releases/M1.3.sha256)，现有 `dist/` 核对全部一致 |
| 界面状态写在 `main[data-screen]`，取值 title、levels（选关页，v2.0 起）、playing、paused、result | `src/main.ts` 的 `show()`、`src/ui/stages.ts` |
| `html[data-ready]` 是空字符串，且**早于 WebGL 初始化**写入，只能说明脚本已加载 | `src/ui/i18n.ts` 的 `translatePage()` |
| WebGL 上下文丢失时，游戏暂停并禁用 `#home`、`#continue` | `src/main.ts` 的 `setGraphicsLost()` |
| 导出使用 blob 链接加 `a[download]`，Capacitor 核心没有下载处理 | `src/main.ts` 的 `download()`、Capacitor 源码 |
| 完整一局的性能回放约 80–130 KB，网页载入上限 2 MB（v1.x 为 1 MB） | 本地真机回放、`src/main.ts` |
| 存档只用 localStorage：`sf2.best.*`、`sf2.audio`、`sf2.music`、`sf2.lang` | `src/main.ts` |
| 布局要求 `dvh`、`cqw` 和 `:has()`，最低 Chromium 108 | `src/style.css` |
| 小米浏览器平均 91.1 FPS，P95 11 ms | [第九轮小米](../replay/m1/M1_09.md)，为 v1.0 浏览器数据。v1.3 和 WebView 均无真机数据 |
| 本机为 arm64 Mac，Node 26.15.0，没有 JDK 和 Android SDK | 本机检查 |

## 3. 方案选择

采用 **Capacitor 9.2.1**，它提供本地 HTTPS 服务、消息桥、文件选择和跨版本安全区处理。备选是基于 `WebViewAssetLoader` 的手写壳，第 5.1 节的契约和 `shell.js` 可以原样复用。TWA 依赖线上网页，原生重写会形成两条主线，均不采用。

环境要求：Node 24+、Android Studio 2026.1.4+、minSdk 26、compileSdk 与 targetSdk 37。`core`、`android`、`cli` 使用同一精确版本，Gradle Wrapper 和 npm 锁文件入库。

**止损线**：

- 工具链、桥接或安全区等 Capacitor 自身问题，在 A 步无法解决时，改用手写壳。
- **帧率或声音不达标时直接停下，不换壳。** 两种壳使用同一个系统 WebView，换壳解决不了。

## 4. 目录与边界

```text
starfighter2/
├── eslint.config.js          加一行，忽略 android-app/**
├── README.md                 加一行，指向壳的契约说明
└── android-app/              新增
    ├── package.json          独立依赖和锁文件
    ├── capacitor.config.json
    ├── version.json          versionName、versionCode
    ├── signing.sha256        正式证书指纹（公开信息，C 步写入）
    ├── new-key.sh            生成正式签名密钥，只运行一次
    ├── pack.sh               一键打包与校验
    ├── contract.mjs          壳与 H5 的契约检查
    ├── webview.html          启动失败或内核过旧时的双语提示页
    ├── icon/                 图标定稿原画、提示词和生成脚本
    ├── README.md             构建、签名、安装、排错、契约清单
    ├── www/  out/            打包时生成，不入库
    └── android/              原生工程，入库
```

- `src/`、`public/`、`index.html`、`deploy.sh` 都不改。
- 保留 Capacitor 模板自带的 `android/.gitignore`，它已排除 `assets/public`、生成的配置和构建目录。
- `capacitor.settings.gradle` 和 `capacitor.build.gradle` **要入库**。它们由锁定的依赖生成，被主工程直接引用，缺失时新检出的工程无法打开。
- `android-app/.gitignore` 排除 `www/`、`out/`、`*.apk`、`*.jks`、`*.keystore` 和 perf 的生成配置。签名文件和密码始终放在仓库外。

## 5. 壳的设计

### 5.1 与 H5 的契约

| 接口 | 用途 |
| --- | --- |
| `main[data-screen]`、`html[data-ready]`、`html[lang]` | 读取界面、加载状态和语言（`zh-CN` 或 `en`） |
| `#pause`、`#home` 及其 `disabled`，`#close-levels` | 执行返回动作 |
| `localStorage` 的 `sf2.lang` | 为空时在页面启动前写入 `zh`，存储不可用则跳过 |
| `#graphics-status` 是否显示 | 识别图形丢失，机库里也有效 |
| 点击 `a[download]` 且 `href` 为本源 `blob:` | 接管回放导出，沿用原文件名 |
| `input[type=file]` | 载入回放，由 Capacitor 自带的文件选择处理 |

**注入**：`shell.js` 放在网页目录之外，由 `Sf2Shell` 插件在 `load()` 中调用 `addDocumentStartJavaScript` 注册，只对 `https://localhost` 生效。它在每次加载和重载时自动执行，早于任何点击，不需要再做“加载完成后补装”。

- 插件须在 `super.onCreate()` **之前**注册。
- 按 9.2.1 源码，插件的 `load()` 早于 Capacitor 注册自己的桥，所以 `shell.js` 会先于 `window.Capacitor` 执行。**脚本只能在发送消息时再取桥**，启动时不能依赖它。
- 脚本只在顶层页面工作。在 `webview.html` 上只上报一次空状态，用来覆盖上一页迟到的消息。
- 内核不支持文档起始注入时，直接转到提示页。
- 原生侧在主文档开始加载时，先清除旧状态、常亮和手势排除。

**插件提供两个方法**

- `screen({ page, state, ready, lost, lang })`：状态变化时上报。`page` 是页面打开的时间，原生据此丢弃旧页面的消息。
- `saveReplay({ name, json })`：保存回放，流程见 5.7。

### 5.2 返回键

使用 AndroidX `OnBackPressedCallback`。targetSdk 36 以上在 Android 16+ 设备上不再触发 `onBackPressed()`，不能用旧接口。回调**提前**按状态开关：仅当 `ready` 且界面不是 title，或图形丢失时启用，其余情况由系统处理。

按下返回时，原生调用页面里的 `__sf2Back()`，由它在当前页面复核状态、检查按钮是否可用，执行后确认结果：

| 当前情况 | 页面动作 | 返回值 | 原生动作 |
| --- | --- | --- | --- |
| playing | 点击 `#pause` | done | 无 |
| levels（选关页） | 点击 `#close-levels` | done | 无 |
| paused，首次 | 无 | again | 按当前语言提示“再按一次返回主界面” |
| paused，2 秒内再按 | 点击 `#home` | done | 无 |
| result | 点击 `#home` | done | 无 |
| 暂停页，图形丢失 | 无 | lost-run | 弹窗：重新加载（本局作废）/ 继续等待。仍可导出回放 |
| 机库或结算页，图形丢失 | 无 | lost | 弹窗：重新加载 / 继续等待 |
| 其他情况，或 1 秒内无响应 | 无 | none 或超时 | 退到后台，**任何时候都不吞掉返回** |

继续游戏、离开暂停页、失去焦点或重新加载都会清除双击计时。系统栏隐藏时，第一次侧滑只会叫出系统栏，之后的侧滑才算返回，这是 Android 沉浸模式的规则；返回键不受影响。图形恢复后弹窗自动关闭。

同一时间只处理一次返回。请求带 1 秒期限，页面过期后不再点击任何按钮。页面重新加载或应用销毁时，未完成的请求作废。

### 5.3 显示与触控

| 项目 | 设计 |
| --- | --- |
| 全屏 | `SystemBars` 设 `hidden: true`、`style: "DARK"`。`MainActivity` 设置边缘滑动时临时显示，重新获得焦点后再隐藏 |
| 安全区 | `insetsHandling: "native"`（9.2.1 默认值）和 `initialViewportFitValueHint: "cover"`。WebView 低于 140 时原生留边，140 及以上交给 CSS `env()`，两者互斥，壳不再自行处理。挖孔区延伸由模板的 `EdgeToEdge.enable()` 完成 |
| 误触返回手势 | API 29+ 且仅在 playing 时，为整个 WebView 设置手势排除区，布局变化后更新 |
| 方向 | 锁定竖屏，在 `<application>` 上声明 `android:appCategory="game"` |
| 重建 | `configChanges` 保留模板全部项目，再加 `fontScale` |
| 字体与音量 | `textZoom` 固定 100；音量键固定控制媒体音量 |
| 失去焦点 | 打开最近任务或下拉通知栏时，页面仍可见，WebView 也不通知网页。壳在窗口失去焦点时调用 `__sf2Blur()`，飞行中即点击 `#pause`（2026-12-27 实测发现，Android 14、17 均需要） |
| 后台音频 | 页面不可见时挂起 `AudioContext`，可见时恢复。否则静音的播放流一直占着 `AudioMix` 唤醒锁，锁屏后仍耗电 |
| 启动与常亮 | 启动页、窗口和 WebView 背景统一为 `#040a15`；仅 playing 时保持常亮 |

### 5.4 离线与兼容

- 不配置 `server.url` 和 `allowNavigation`。
- 去掉模板清单里的 `INTERNET` 权限，用 `tools:node="remove"` 防止以后的依赖带回，并检查最终 APK 的权限。若包内页面因此无法加载，先定位原因，再决定是否恢复。
- **内核检查分两层**：`minWebViewVersion` 设 108 并配置 `server.errorPath`；`shell.js` 再检测 `dvh`、`cqw`、`:has()`，缺失时转到提示页。第二层是为了覆盖华为 WebView，它有独立版本号，Capacitor 默认只要求 10。
- `webview.html` 只用基础 HTML 和 CSS，中英文同时显示。主文档加载出错也会进入此页，文案要同时适用于两种情况。
- 壳只负责首次默认中文（5.1），之后由 H5 读取玩家的选择，不传 `?lang=`。从旧包升级、又没手动选过语言的玩家也会变成中文。页面上报之前，原生提示同样用中文。
- `allowBackup` 设为 false。部分设备换机迁移仍可能带走数据，不承诺“卸载后绝对清空”。

### 5.5 三种构建

| 构建 | 包名后缀 | 签名 | 说明 |
| --- | --- | --- | --- |
| debug | `.debug` | 本机测试签名 | 开发，可远程调试 |
| perf | `.perf` | 本机测试签名 | 不可调试，R8 配置与 release 相同，配置中写入 `server.appStartPath: "/?perf=1"` |
| release | 无 | 正式签名 | 分发，不含 perf 参数 |

三者可同时安装，存档互不影响。Capacitor 默认只在可调试包中输出桥接日志和开放远程调试，保持默认，由打包检查确认。

### 5.6 图标与启动图

采用 Codex 制作的第二版「破环突袭」：雨燕冲破断环，保留白灰机身、青绿识别条和双引擎尾焰，不放文字。第一版（A）由本方案原流程制作，已替换。

| 素材 | 做法 |
| --- | --- |
| 原画 | `icon/source.png`，1254 × 1254 不透明，提示词在 `icon/prompt.txt` |
| 图标前景 | 战机和断环在同一层，四周和尾焰渐隐为透明，拖动图标时两者不会错位。原画宽 62 dp，机头半径约 32 dp，翼尖约 29 dp，都在 33 dp 安全半径内 |
| 图标背景 | 纯色 `#040a15`，不加细环或底板 |
| 单色主题图标 | 单独绘制的矢量剪影，由系统着色 |
| 启动图 | 单独渲染，864 px 透明 WebP。288 dp 画布内渐隐外半径约 92 dp，小于 96 dp 可见半径，四周不会露出方框 |

8 个资源都由 `icon/build.mjs` 从原画生成，重建结果与定稿逐字节一致，不手改。重建命令见 [README](../../android-app/README.md)。

### 5.7 回放保存

1. `shell.js` 拦截点击后立即读取 blob 内容，再发给原生。
2. 原生校验文件名和大小（上限 4 MB），把内容写入应用缓存中**本次专用的待存文件**，文件名随 Activity 状态保存。
3. 用预先注册的 Activity Result `CreateDocument` 打开系统保存窗口，由用户选位置，不申请存储权限。
4. 选定后先读出整份待存文件，确认有效再打开目标，写入并关闭成功才提示“已保存”。取消、失败或完成都只删除自己的待存文件。**任何情况下都不删除用户选的文件**，因为它可能是原来就有的。
5. 保存窗口打开期间拒绝第二次导出。界面或应用若在此期间被系统回收，返回后仍能完成写入。窗口没有回应就消失时，回到游戏即可重新导出。

**不使用** Capacitor 的 `Plugin.startActivityForResult`：它会把整份回放写入 Activity 保存状态，且参数会存两份，有超过系统事务上限而崩溃的风险。

## 6. 打包流程

```sh
./pack.sh --web <标签或提交> --type perf
./pack.sh --web starfighter2-v2.0 --type release
```

1. 取得打包锁，同一时间只能有一次打包。把 `--web` 解析为完整提交，记录壳源码摘要。release 要求 `android-app/` 没有未提交改动，**此检查在同步之前执行**。
2. 用 `git archive` 导出该提交到临时目录，运行 `CHECK_ONLY=1 ./deploy.sh`，沿用现有 lint、单测、类型检查和构建。不使用当前工作区和现有 `dist/`。
3. 核对 H5 产物。只接受 `deploy.sh` 发布范围内的文件，不接受符号链接。带发布标签的提交必须与对应清单完全一致：`starfighter2-v2.0` 对应 `V2.0.sha256`，旧式 `starfighter2-m1-v1.4` 对应 `M1.4.sha256`。
4. 清空 `www/`，复制 H5 产物，运行 `contract.mjs`，再加入 `webview.html`，重名即失败。
5. 先删除上次生成的网页和配置，再执行 `cap sync android`，因为它复制失败时退出码仍是 0。确认文件已重新生成后运行 Gradle 构建。
6. 解包检查，任一项不符即失败：
   - `assets/public/` 只含 H5 文件、`webview.html`，以及 Capacitor 生成的两个零字节文件 `cordova.js`、`cordova_plugins.js`。v1.3 合计 18 个。
   - `assets/` 的其余部分只含固定的几个文件，全包没有疑似密钥。
   - 包内配置与入库的完全一致，仅 perf 多一项 `appStartPath`。
   - 包名、版本、权限完整清单、`debuggable=false`（perf 与 release）。
   - `apksigner verify --print-certs` 的证书指纹符合预期。
7. 再算一次壳源码摘要，打包途中有改动则作废。输出检查过的同一份 `sf2-<版本>-web-<提交前 8 位>-<构建类型>.apk`、SHA-256 和构建记录，记录含网页与壳的完整提交、工具版本和证书指纹。

脚本不推送、不上传、不部署网站。

**契约检查**：`contract.mjs` 用本机 Chrome 加载本次要打包的网页文件，按真实顺序先注入 `shell.js` 再注入模拟桥，用例并行运行，覆盖第 10 节“自动检查”的契约项。主线改掉接口时，打包会直接失败。它不能替代插件注册、R8 和系统窗口的真机检查。

## 7. 首版即冻结的三项

| 项目 | 值 | 改动后果 |
| --- | --- | --- |
| 包名 | `mobi.ismayday.starfighter2` | 被视为另一个应用 |
| 签名密钥 | KK 在本机终端运行 `new-key.sh` 生成并设密码，仓库外保存，另行备份。密码只存钥匙串，不经过对话 | 丢失后无法覆盖升级 |
| 页面来源 | `https://localhost` | 最高分和设置不再可见 |

`versionName` 前半段跟随 H5 版本，`b` 后数字是该版本的第几个包。`versionCode` 每次发包加 1，不随 H5 版本重置。

- **1.3-b1、1.4-b1、1.4-b2**：都是测试签名的 perf 包，只装 KK 的小米，不外发。
- **1.4-b3**：首个正式签名的包，KK 验收后发给朋友。覆盖升级已用一次性测试密钥在 Android 14 和 17 模拟器上演练，纪录、语言和声音设置都保留。
- **2.0-b1**（5）：三关版首个 perf 测试包，网页为 `starfighter2-v2.0`，小米真机验收通过。
- **2.0-b2**（6）：三关版正式签名包。壳代码与 2.0-b1 相同，只有版本号不同。2026-12-27 从 `5ddb5514` 打出，SHA-256 `d52d3e1fe1106ddecec52b994fbac787a804be6aa3ef685d071dc181ae5f517f`。从 1.4-b3 覆盖升级已在 Android 14 和 17 模拟器上通过，纪录、语言和声音设置都保留。小米装机待 KK 确认。

## 8. 后续如何跟随 H5 主线

1. H5 按现有流程开发、验收、提交，施工期间也可并行。
2. 用新的标签或提交运行 `pack.sh`，契约和校验通过即得到同版 APK。
3. 只改玩法、美术或音频时，壳通常不用动。[M1.2 文档](m1-2.md)提到以后会拆分 HUD，届时最可能触及契约，由契约检查把关。
4. 使用更新的浏览器能力时，同步提高最低 WebView 版本和能力检测。

平台差异优先在壳内解决，必须改 H5 的单独提出。已知两处文案不贴合 APK：“请刷新页面”和“请检查网络”。前者由返回键弹窗提供重新加载，首版都不改 H5。

## 9. 实施步骤

| 步骤 | 内容 | 通过条件 |
| --- | --- | --- |
| **A 跑通** | 安装 Android Studio 与 SDK；最小工程；注入、状态上报、回放保存；基础 `pack.sh`；v1.3 perf 包 | 小米飞行模式打完 180 秒，声音正常；回放能保存并复算；**平均 ≥58 FPS，P95 ≤20 ms，上下文丢失 0 次** |
| **B 补齐** | 返回键、全屏、手势、提示页、图标、契约检查、完整打包校验、README | 自动检查全过；perf 包通过除“正式分发”外的真机检查；Codex 复核代码 |
| **C 发布** | 正式签名；b1 装机并留下存档；升级到 b2 | “正式分发”检查全过，KK 验收后发给朋友 |

A 不通过就停下。每步结束向 KK 汇报。

**分工**：Claude 负责环境、代码、素材、脚本、自动检查和文档。KK 负责真机试玩、选图标、保管密钥和分发。

**需要 KK 的四个时点**：

1. A、B 步真机试玩。
2. B 步选图标。
3. B 步结束时授权提交代码，因为 release 要求工作区干净。推送另行授权。
4. C 步生成并备份密钥。

**用时**：Claude 净编写约 10 分钟内，图标每张约 40–96 秒。SDK 下载、Gradle 首次构建和真机试玩另算，没有实测依据，不估计。

## 10. 验收

### 自动检查

- 现有 lint、单测、类型检查和构建全过，第 6 节解包检查全过。
- 契约，中英文各跑：状态与语言上报；英文系统首次为中文、切换后重新加载仍沿用；存储不可用；选关页返回；失去焦点时暂停；后台挂起音频；三关导出的文件名；5.2 表中各种情况；刚打开页面就连按返回；继续后重新计时；重新加载后只绑定一次；普通与 perf 回放的文件名和内容。
- 故障：图形丢失后持续未恢复与恢复成功、WebGL 不可用、主脚本加载失败后重试、缺少 CSS 能力时转到提示页。

### 真机检查

首台为 KK 的小米，朋友的机型另行记录。开始前记下 WebView 包名与版本。

| 步骤 | 类别 | 内容 |
| --- | --- | --- |
| A | 离线 | 清数据，飞行模式首次启动，模型、音乐、示例回放均正常 |
| A | 性能 | 同一台手机、相近电量与温度，线上 v1.3 `?perf=1` 和 perf 包各打一局，自动画质。核对两份回放的构建均为 `index-gaN5jNFj.js`、共 10,800 tick。接近门槛时各加测一局。稳定 60 FPS 视为达标，只记录与浏览器的差异 |
| A | 回放 | 保存、取消、重复点击、同名、保存时切后台。结果用 `sim:replay` 复算，并能在 APK 内载入。若 `.json` 在选择器中不可选，由壳放宽类型 |
| B | 返回 | 5.2 各情况；左右贴边各拖 20 次；底部滑动；手势与三键导航；取消预测返回 |
| B | 中断 | 来电、锁屏、切应用、播放其他音频、拔耳机后保持暂停；继续后音乐只恢复一次 |
| B | 双语 | 中英文系统首次启动都是中文；切换后不重启，提示立即跟随；重启后保留 |
| B | 布局 | 刘海、最大字体、小窗与分屏切换不遮挡、不丢局；无双重留边 |
| B | 图标 | 桌面、主题图标、最近任务和启动页无白边、无裁切 |
| B | 插件 | 压缩后的 perf 包中，两个插件方法均实际可用 |
| C | 正式分发 | 权限、签名和参数正确，离线冷启动正常。b1 中留下 180 秒和 60 秒纪录并改动音乐、总静音、语言，强停重启后再升级 b2，逐项保留 |

低端 Android 至少补测一台，低档目标 P95 ≤25 ms。旧内核、华为设备等缺少条件的项目记为“未测”，不写成已支持。

## 11. 风险

| 风险 | 级别 | 应对 |
| --- | --- | --- |
| WebView 帧率或音频不如浏览器 | 高 | A 步先测，不达标即停 |
| v1.3 本身没有真机记录，问题可能来自网页 | 中 | 同机对比线上版，先分清来源 |
| 厂商系统的手势、沉浸和文件选择行为不同 | 中 | 小米实测；保留顶部暂停按钮，返回误触只会暂停 |
| 去掉 INTERNET 后加载异常 | 中 | 审核推断可用，A 步首次启动即验证 |
| 渲染进程崩溃，或内存不足被系统回收时，应用退出 | 低 | 首版接受，本局丢失，已保存的纪录不受影响 |
| Google 开发者验证扩大 | 低 | 目前不限制直接安装，2027 年起扩大到全球认证设备，每次分发前重新核对 |

**回退**：删除 `android-app/`，撤回 lint 和 README 各一行即可，线上网页不受影响。

## 12. 决策状态

首包版本、分发范围、包名、分工均已由 KK 确认，应用名使用 “Star Fighter 2”。**没有未决项阻碍 A 步开工。**

## 13. 审核意见处理

判断依据是 v1.3 源码、Capacitor 9.2.1 源码与模板、AndroidX Activity 1.13.0 源码和 Android 官方文档。另用 v1.3 产物在桌面 Chrome 跑了 `shell.js` 原型，6 组用例通过。**原型没有覆盖 Android 原生部分和 CSS 能力检测。**

### 阻塞项

| 来源 | 意见 | 判断 | 处理 |
| --- | --- | --- | --- |
| astra 1 | 回放进入 Activity 保存状态 | **采纳，做法简化** | 源码属实。改用单个固定待存文件，不需要任务 ID（5.7） |
| astra 2、neon B3 | 图形丢失时返回键卡死 | **采纳** | 原型复现按钮禁用，恢复后正常返回。增加弹窗和兜底（5.2） |
| astra 3 | A、B、C 签名与升级条件冲突 | **采纳** | perf 用测试签名，正式升级移到 C，b1 内部、b2 分发（5.5、7、9） |
| neon B1 | 提示页与 15 文件口径冲突 | **采纳** | 先校验 H5，再加提示页，最终核对 18 个文件（6） |
| neon B2 | 预测性返回需动态开关 | **采纳** | 官方文档证实（5.2） |
| neon B4 | 安全区策略冲突 | **降为配置说明** | 9.2.1 默认的 `native` 已按 140 分流并计入挖孔，模板也已处理挖孔延伸。写明配置，真机确认（5.3） |
| neon B5 | 同步产物弄脏仓库 | **部分采纳** | 模板已忽略网页与配置产物。采纳“先检查再同步”。**不采纳**忽略 `capacitor.settings.gradle`，否则新检出的工程无法打开（4、6） |

### 主要建议

| 来源 | 意见 | 判断 |
| --- | --- | --- |
| 两份 | 文档起始注入 | 采纳。补充两份都未提到的执行顺序问题（5.1）。最低内核已支持此接口，不做加载后补装 |
| astra | 华为内核与能力检测 | 采纳（5.4） |
| astra | 性能门槛写入 A 步 | 采纳（9） |
| neon | 换用手写壳的止损线 | 采纳，但限于 Capacitor 自身问题，性能不达标时换壳无效（3） |
| neon | INTERNET 来自 Capacitor 库 | 事实有误，9.2.1 的库清单为空，权限来自应用模板。仍保留移除标记作为防护 |
| neon | 恢复权限时加空证书配置 | 暂不采纳，先定位原因 |
| neon | `configChanges` 清单 | 模板已含所列项目，只需补 `fontScale`。照抄会漏掉 `navigation` |
| neon | 为插件另写 R8 保留规则 | 不采纳，Capacitor 自带规则已覆盖，用压缩包实测 |
| neon | 启动页需单独缩小图标 | 不需要，66/108 的安全圆小于启动页的 2/3 圆（5.6） |
| neon | 音量键、出图参数、README 提示、真机 D1–D6 | 采纳，已并入对应章节 |

原型还发现一个两份审核都未提到的缺陷：双击计时初值为 0 时，页面打开 2 秒内的第一次返回会被当成第二次，直接丢局。已修正，并列为固定用例。

### 代码复核（2026-12-25）

报告：[第 1 轮 Codex](review-android-apk-code-r1.md) · [第 2 轮 Codex](review-android-apk-code-r2.md) · [第 2 轮 Gemini](review-android-apk-code-r2-gemini.md)。结论均为“修改后提交”。

| 意见 | 处理 |
| --- | --- |
| 回放保存跨 Activity 竞态 | **已修**。本方案第 3 版没有采纳 astra 的任务 ID，这个判断是错的，现已改为每次导出用独立文件（5.7） |
| 保存失败时删除用户文件 | **已修**，去掉外部删除 |
| 旧网页或旧配置进包、并行打包、额外文件 | **已修**（6）。锁冲突、删除失败、同步失败、符号链接、多余网页、密钥、途中改动各注入一次，均中止且没有产出 APK |
| 机库图形丢失无法重载 | **已修**（5.2） |
| 迟到的返回结果和旧页面状态 | **已修**（5.1、5.2） |
| 弹窗不自动关闭、销毁后弹窗 | **已修** |
| 契约检查断言不足 | **已修**，当时 9 组用例，三关版增至 16 组。WebGL 不可用改为真正禁用后检查 |
| 不支持注入时静默降级、提示页建议重装会丢档、错误提示贴顶 | **已修**。最后一项改了 `src/style.css` |
| 忽略规则、模板测试、未用布局、参数缺值、构建记录不全 | **已修** |
| 渲染进程被回收 | 接受，见第 11 节 |
| 保存上限 4 MB，网页载入上限 1 MB（v2.0 起 2 MB） | 保留。完整一局约 0.12 MB，拒绝保存会丢数据 |
| 正式包：壳工作区必须干净、固定证书指纹、只接受发布标签 | **已实现**。构建前核对标签、版本、工作区和密钥指纹，构建后再核对包内证书。签名由 `apksigner` 完成，密码不经过 Gradle |

## 14. 参考

- [Capacitor 9 升级说明](https://capacitorjs.com/docs/updating/9-0) · [环境要求](https://capacitorjs.com/docs/getting-started/environment-setup)
- [Android 16 行为变更（预测性返回、大屏方向）](https://developer.android.com/about/versions/16/behavior-changes-16) · [Android 17 行为变更](https://developer.android.com/about/versions/17/behavior-changes-17)
- [WebView 安全区](https://chromium.googlesource.com/chromium/src/+/main/android_webview/docs/insets.md) · [手势排除区](https://developer.android.com/reference/android/view/View#setSystemGestureExclusionRects(java.util.List%3Candroid.graphics.Rect%3E)) · [启动页尺寸](https://developer.android.com/develop/ui/views/launch/splash-screen)
- [文档起始脚本](https://developer.android.com/reference/androidx/webkit/WebViewCompat) · [创建文档](https://developer.android.com/training/data-storage/shared/documents-files) · [事务大小限制](https://developer.android.com/reference/android/os/TransactionTooLargeException)
- [Android 开发者验证](https://developer.android.com/developer-verification) · [常见问题](https://developer.android.com/developer-verification/guides/faq)
