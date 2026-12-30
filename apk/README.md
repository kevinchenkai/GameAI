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

更新 App 后要同步改页面。以下在 2026-12-29 从安装包读取。

| App | 版本 | 最低系统 | 大小 | 联网权限 |
| --- | --- | --- | --- | --- |
| Star Fighter 2 | 2.3-b1 | Android 8.0 | 8.9 MB | 没有申请 |
| PeakCompass | 1.0-b3 | Android 8.0 | 1.9 MB | 没有申请 |
| 废土重燃 | 0.1.0 候选包，开发中 | 页面未写 | 页面未写 | 没有申请 |

**下载。** KK 于 2026-12-29 决定开放 Star Fighter 2 和 PeakCompass 的公开下载，清单见 [packages.sha256](packages.sha256)。废土重燃还在开发，不提供下载。微信会拦截安装包，页面在微信里会提示换浏览器打开。

## 素材来源

| 素材 | 来源 |
| --- | --- |
| `orbit-*`、`ridge-*`、`desert-*` | OpenAI `gpt-image-2.6-sunburst`，以两款游戏的原画为参考，[提示词](art/prompts.md)，原尺寸留存在 `art/` |
| `sf2-*` | H5 v2.3 播放真实通关回放时的画面，桌面 Chrome 按手机尺寸截取，中英各录一次 |
| `peak-*` | 1.0-b3 调试包在 Android 14 模拟器上的画面，使用内置的虚构演示数据 |
| `waste-*` | 游戏在桌面 Godot 中以 1200 × 540 运行的画面。英文版取自 2026-12-29 双语开发版，界面字体比中文截图新 |
| `icon-*` | 三个 App 的图标原画 |
| `share-*.jpg` | 用上面的素材拼成的分享图，默认用英文版 |
| `inter-display-1.woff` | Inter 的英文数字子集，[OFL 许可](assets/Inter-OFL.txt) |
