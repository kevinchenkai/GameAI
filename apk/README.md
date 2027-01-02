# 安卓 App 首页

**[g.ismayday.mobi/apk](https://g.ismayday.mobi/apk/)** 介绍两款游戏和一个工具：Star Fighter 2、废土重燃、PeakCompass。

单个静态页，没有构建步骤。样式和脚本都写在 [index.html](index.html) 里，素材在 `assets/`。页面从轨道、雪山一路降到荒野，右侧高度计随滚动变化。三个 App 按场景高度排列。

## 中英双语

语言与站点首页共用 `localStorage` 里的 `codex-games-lang`（`zh` 或 `en`），任一页面切换，另一页跟着变。没选过时，取浏览器语言列表里靠前的中文或英文，都没有就显示英文。这条规则在首页 `index.html` 里也有一份，要一起改。明确选过语言后，“在网页上试玩”会带上 `?lang=`，这也与首页相同。

- 正文成对写 `<span class="zh">` 和 `<span class="en">`，用样式隐藏一种。
- `alt` 和 `aria-label` 写在 `data-zh`、`data-en` 里。标题和分享信息在脚本的 `text` 表里。
- 手机截图中英各一张，英文文件名带 `-en-`。隐藏的那张不会下载。
- 废土重燃的英文名是 **Wastefire**，人名、地名以游戏的 `strings.en.json` 为准。

## 发布

```bash
CHECK_ONLY=1 ./deploy.sh   # 本地检查
./deploy.sh                # 预演，远端只读
DRY_RUN=0 ./deploy.sh      # 正式发布，并核对线上文件
```

更换安装包的步骤：

1. 把正式签名包复制到本目录，文件名带版本号，删掉旧的本地副本。`*.apk` 不入库。
2. 用 `apksigner verify --print-certs` 核对证书与各项目的 `signing.sha256` 一致。
3. 运行 `shasum -a 256 *.apk > packages.sha256`，再改 `index.html` 里的下载链接、版本和大小。

脚本会检查安装包、清单和下载链接三者一致。只写站点的 `apk/` 子目录，不删除远端文件。**换图要换文件名**（例如 `-1` 改 `-2`），服务器让图片缓存 30 天。

## 页面上的事实

更新 App 后要同步改页面。以下在 2026-12-29 从安装包读取，废土重燃的测试范围来自它的交接单。

| App | 版本 | 最低系统 | 大小 | 联网权限 |
| --- | --- | --- | --- | --- |
| Star Fighter 2 | 2.3-b1 | Android 8.0 | 8.9 MB | 没有申请 |
| PeakCompass | 1.0-b3 | Android 8.0 | 1.9 MB | 没有申请 |
| 废土重燃 | 0.1.3 第一篇正式包，构建 0d22a6f | 声明 Android 7.0，只在 Android 14 和 17 的模拟器上完整测过 | 69.7 MB | 没有申请，只申请震动 |

**下载。** KK 于 2026-12-29 决定开放 Star Fighter 2 和 PeakCompass 的公开下载，清单见 [packages.sha256](packages.sha256)。同日又决定开放废土重燃的试玩包。

2027-01-02 KK 发布废土重燃第一篇的正式包 `Wastefire-0d22a6f-arm64.apk`，替换前一天的 Dev 试玩包。两种包是独立的应用：

| | 正式包（现在提供） | Dev 包 |
| --- | --- | --- |
| 最近一版 | 0.1.3，构建 0d22a6f | 0.1.3，构建 6f58743 |
| 包名 | `mobi.ismayday.wastefire` | `mobi.ismayday.wastefire.debug` |
| 桌面名称 | 废土重燃 | 废土重燃 Dev |
| 签名 | Android 13 及以上是正式证书 `34a6de5d…8392`，更早的系统仍认开发证书 | 开发证书 `61efbdcd…39ed9` |
| 存档 | 从 0.1.1 覆盖安装会保留，游戏项目在 Android 14 和 17 的模拟器上实测过 | 自己一份，不互通 |
| 试玩记录 | 没有 | 首次打开时询问，只存在手机里 |

旧文件 `Wastefire-2a31ea7-arm64.apk`、`Wastefire-6913ce3-arm64.apk` 和 `Wastefire-Dev-6f58743-arm64.apk` 留在服务器上，页面不再链接。页面上的 Godot 署名保留。

微信会拦截安装包，页面在微信里会提示换浏览器打开。

## 废土重燃宣传页

[`wastefire/`](wastefire/) 是单独的宣传页，每种语言各有可以直接分享的地址：

| 地址 | 内容 |
| --- | --- |
| https://g.ismayday.mobi/apk/wastefire/ | 按 `codex-games-lang` 或浏览器语言跳到下面两页，规则和首页、`/apk` 一致 |
| https://g.ismayday.mobi/apk/wastefire/zh/ | 中文 |
| https://g.ismayday.mobi/apk/wastefire/en/ | 英文 |

三个 `index.html` 都由 [`build.mjs`](wastefire/build.mjs) 生成，不要直接改。文案和版本号在 `build.mjs`，样式在 `page.css`，脚本在 `page.js`，改完运行 `node wastefire/build.mjs`。`deploy.sh` 会一起检查和发布。

内容约定：

- 2026-12-30 KK 决定介绍全部五篇主线，让玩家了解整个故事。剧情以《世界观与全篇剧情终稿 v2.0》为准，文稿在游戏自己的仓库里。
- 第一篇标“现在能玩”，其余标“策划中”，并在五篇开头提醒有剧透。某一篇做好后，改 `build.mjs` 里判断状态的那一行和说明文字。
- 不写时长、地图数和上线时间。概念图都要标明，称为游戏画面的必须是游戏真实运行时的截图。
- 英文名称以游戏的英文文字表为准。桥市、鸣铁岭、铁颚、食铁鲸、封河工长和后四篇的篇名还没有定名，页面上是暂译，游戏定名后要跟着改。

站点首页和 `/apk` 各有一个入口，都指向不带语言的地址。首页横幅的素材在 `images/promo/wastefire/`。

## 素材来源

| 素材 | 来源 |
| --- | --- |
| `orbit-*`、`ridge-*`、`desert-*` | OpenAI `gpt-image-2.6-sunburst`，以两款游戏的原画为参考，[提示词](art/prompts.md)，原尺寸留存在 `art/` |
| `sf2-*` | H5 v2.3 播放真实通关回放时的画面，桌面 Chrome 按手机尺寸截取，中英各录一次 |
| `peak-*` | 1.0-b3 调试包在 Android 14 模拟器上的画面，使用内置的虚构演示数据 |
| `waste-*` 和 `wastefire/assets/` 的 `screen-*` | 构建 0d22a6f 的代码在桌面 Godot 中以 1600 × 720 运行的画面。其中 17 张拍自 6f58743，用 0d22a6f 重拍比对过，画面相同，用游戏自带的测试存档摆好场景，中英一一对应。重拍方法见下 |
| `icon-*` | 三个 App 的图标原画 |
| `wastefire/assets/` 的 `hero-*`、`mine`、`river-*`、`sunken-*`、`salt-*`、`bridge-*`、`ridge-*`、`street-*`、`dam-*` | OpenAI `gpt-image-2.6-sunburst` 概念图，[提示词](art/prompts.md)，原尺寸留存在 `art/wastefire-*` |
| `wastefire/assets/` 的 `story-*` | 安卓模拟器画面，构建 6913ce3，只取对话框上方的部分。到 0d22a6f 为止剧情画面没有变，不用重拍 |
| `wastefire/assets/` 的 `art-*`、`icon-1.png` | 游戏里的战车、首领和图标原画 |
| `wastefire/assets/logo-*` | 按游戏标题画面的画法转成矢量，中文用 HarmonyOS Sans，英文用 Chakra Petch |
| `wastefire/assets/chakra-*` | Chakra Petch 的西文子集，[OFL 许可](wastefire/assets/ChakraPetch-OFL.txt) |
| `share-*.jpg` | 用上面的素材拼成的分享图，默认用英文版 |
| `inter-display-1.woff` | Inter 的英文数字子集，[OFL 许可](assets/Inter-OFL.txt) |

## 重拍截图

换了新包、界面有变化时重拍。全部场景由 [`tools/wastefire-shots.gd`](tools/wastefire-shots.gd) 一次拍完，每种语言约 10 秒：

1. 用 `git archive <构建号> game tools` 把游戏代码导出到临时目录，不要在游戏项目里直接跑。
2. 在副本的 `project.godot` 里加上 `config/use_custom_user_dir=true` 和一个自己的 `config/custom_user_dir_name`，免得写到本机的游戏存档。
3. 把脚本放进副本的 `tools/art/`，运行 `godot --path game --resolution 1600x720 --audio-driver Dummy --script ../tools/art/wastefire-shots.gd -- <输出目录>`，英文版在末尾加 `--en`。输出目录要先建好。
4. 看到 `failures=[]` 后逐张看图。`phone-*` 缩到 1200 × 540，用作 `waste-*`；其余用作 `screen-*`，缩到 1280 × 576，`screen-road` 保持 1600 × 720。先和现有的图比对，只换有变化的。换图要用新编号，宣传页的编号登记在 `build.mjs` 的 `editions`，再同步图片说明。
