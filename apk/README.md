# 安卓 App 首页

**[g.ismayday.mobi/apk](https://g.ismayday.mobi/apk/)** 介绍两款游戏和一个工具：Star Fighter 2、废土重燃、PeakCompass。

单个静态页，没有构建步骤。样式和脚本都写在 [index.html](index.html) 里，素材在 `assets/`。页面从轨道、雪山一路降到荒野，右侧高度计随滚动变化。三个 App 按场景高度排列。

## 发布

```bash
CHECK_ONLY=1 ./deploy.sh   # 本地检查
./deploy.sh                # 预演，远端只读
DRY_RUN=0 ./deploy.sh      # 正式发布，并核对线上文件
```

只写站点的 `apk/` 子目录，不删除远端文件。**换图要换文件名**（例如 `-1` 改 `-2`），服务器让图片缓存 30 天。

## 页面上的事实

更新 App 后要同步改页面。以下在 2026-12-29 从安装包读取。

| App | 版本 | 最低系统 | 大小 | 联网权限 |
| --- | --- | --- | --- | --- |
| Star Fighter 2 | 2.3-b1 | Android 8.0 | 8.9 MB | 没有申请 |
| PeakCompass | 1.0-b3 | Android 8.0 | 1.9 MB | 没有申请 |
| 废土重燃 | 0.1.0 候选包，开发中 | 页面未写 | 页面未写 | 没有申请 |

**安装包没有放到网站上。** 此前的约定是只给自己和朋友试用，公开下载需要 KK 决定。

## 素材来源

| 素材 | 来源 |
| --- | --- |
| `orbit-*`、`ridge-*`、`desert-*` | OpenAI `gpt-image-2.6-sunburst`，以两款游戏的原画为参考，[提示词](art/prompts.md)，原尺寸留存在 `art/` |
| `sf2-*` | H5 v2.3 播放真实通关回放时的画面，桌面 Chrome 按手机尺寸截取 |
| `peak-*` | 1.0-b3 调试包在 Android 14 模拟器上的画面，使用内置的虚构演示数据 |
| `waste-*` | 游戏在桌面 Godot 中以 1200 × 540 运行的画面 |
| `icon-*` | 三个 App 的图标原画 |
| `share-1.jpg` | 用上面的素材拼成，供微信等分享卡片使用 |
| `inter-display-1.woff` | Inter 的英文数字子集，[OFL 许可](assets/Inter-OFL.txt) |
