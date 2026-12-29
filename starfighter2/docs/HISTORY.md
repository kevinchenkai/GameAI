# Star Fighter 2 版本记录

[当前版本](../README.md) · 各条描述以发布当时的构建为准。

**Android v2.3-b1 正式版**　[验收与重建](V2.3_CHECKS.md#android-正式归档) · [构建记录](releases/Android-2.3-b1.txt) · `starfighter2-android-v2.3-b1`。KK 已通过真机验收。机库同时显示 H5 与 APK 版本，签名 APK 与 2.2-b1 同为 8,881,652 字节。

**H5 v2.3 正式版**　[冻结记录与限速对照](V2.3_CHECKS.md) · [发布清单](releases/V2.3.sha256) · `starfighter2-v2.3`。机库优先加载雨燕，显示版本及当前曲名，普通回放保留录制版本和主包信息。

**Android v2.2 正式版**　[验收与重建](V2.2_FINAL.md#android-正式归档) · [构建记录](releases/Android-2.2-b1.txt) · `starfighter2-android-v2.2-b1`。KK 已验收，签名 APK 为 8.88 MB，较 v2.1 减少 18.9%。

**H5 v2.2 正式版 · [轻量化与 APK 交接](V2.2_FINAL.md)**　[发布清单](releases/V2.2.sha256) · `starfighter2-v2.2`　[断环突围](../src/assets/sf2-ring.m4a) · [冰彗裂谷](../src/assets/sf2-rift.m4a) · [日冕回声](../src/assets/sf2-corona.m4a)。三关采用 AAC-LC 立体声配乐，每曲 180 秒。Web 传输的模型采用无损压缩。

**H5 v2.1 正式版 · [三关原创配乐与战斗音效](tech/AUDIO_V3.md)**　[发布清单](releases/V2.1.sha256) · `starfighter2-v2.1`。练习关保留原曲。

**H5 v2.0 正式版**　[冻结记录与 APK 交接](V2_FINAL.md) · [发布清单](releases/V2.0.sha256) · [Opus 工程验收](design/acceptance-v2-rc1-opus.md) · [Neon 视觉验收](design/acceptance-v2-rc1-neon.md) · `starfighter2-v2.0`

**H5 v2.0 RC1 验收归档**　[验收结果与 APK 交接](V2_RC1.md) · [候选清单](releases/rc/V2.0-rc1.sha256) · [Opus 与 Neon 并行复核](design/v2-rc1-review.md)

**H2.6 第七轮线上修订版**　[三关联飞与预取实测](replay/h2.6/round-02/README.md) · [线上中文](https://g.ismayday.mobi/starfighter2/?v=h26r7&perf=1&lang=zh) · [English](https://g.ismayday.mobi/starfighter2/?v=h26r7&perf=1&lang=en) · [联合复核处理、慢网回归与真机复测](design/h2-6-round-07.md)

**H2.6 美术精修记录**　[第六轮三关复盘与本地修订](replay/h2.6/round-01/README.md) ·　[三关画面、Blender 源文件与回归结果](design/h2-6.md) · [Opus 与 Neon 审核分工](design/h2-6-review.md)

**H2.5 三关整合记录**　 [第五轮三关复盘](replay/h2.5/round-01/README.md)

**历史版本 · H5 v1.4 全屏双语版 · 断环突围**　[v1.4 发布清单](releases/M1.4.sha256)

宽度不超过 600 CSS 像素的手机竖屏下，背景和触控区铺满视口，保留 480 × 720 逻辑战场。机库右上角可切换语言。v1.4 沿用 v1.3 的玩法、模型、音乐和回放格式。入口脚本或依赖下载失败时，页面会按当前语言提示重试，重新加载保留网址中的关卡和语言选择。

默认 B 版分三段连续飞行，每分钟分别有 25、43、49 架飞行层敌机（含炮舰）。击毁空中或地面目标可更早升级雨燕，依次获得速射、双管齐发和外扩翼炮。无需额外按键，受击不掉级，重开回到一级。最后一艘旗舰在第 159 秒出现，左舷核心有 8 格血。回扫核心可补锁，两轮四锁可拆核，也能分多次打掉。坚持到 180 秒即成功。A、B 和 M0 各自保存最高分。

第二分钟起加入 3 种新敌机。蝠翼从中央射出三向弹，枪骑按箭头所示方向直冲，双砧发射两列平行弹，优先向外侧绕开。在机库点击左右箭头可查看战机，拖动可旋转。

- [M1 正式版冻结记录与真机验收](M1_FINAL.md) · [发布文件校验清单](releases/M1.sha256) · [最终验收报告（通过）](design/acceptance-m1.md)
- [v1.4 手机竖屏自适应全屏](design/fullscreen.md) · [v1.3 双语版历史清单](releases/M1.3.sha256)
- [Android 单机包：打包方法](../android-app/README.md) · [封装方案](design/android-apk.md) · [小米真机验收](replay/m1/apk/APK_01.md)、[全屏复测](replay/m1/apk/APK_02.md)
- [M1.2 加载、画质恢复与手机复测](design/m1-2.md) · [Opus 并行复核任务](design/m1-2-opus-brief.md)
- [炮舰拆核性能专项与真机对照](design/gunship-perf.md) · [第六轮 Opus 复核任务](design/m1-06-opus-brief.md)
- [M1 第一轮手机试玩](replay/m1/M1_01.md) · [第二轮手机试玩与性能复核](replay/m1/M1_02.md) · [第三轮 iPhone 试玩](replay/m1/M1_03.md) · [第四轮小米自动画质](replay/m1/M1_04.md) · [第五、六轮 iPhone 拆核对照](replay/m1/M1_06.md) · [第七轮 iPhone 低电量模式](replay/m1/M1_07.md) · [第八轮 iPhone 恢复 60 FPS](replay/m1/M1_08.md) · [第九轮小米全歼](replay/m1/M1_09.md) · [第十轮 iPhone 最终验收](replay/m1/M1_10.md)
- [M1.1 旗舰与四锁收益](design/m1-1.md) · [Opus 并行复核](design/m1-1-opus-brief.md)
- [M1 敌机图鉴](tech/m1-wings.png) · [Blender 源文件](../art/blender/wings-v1.blend) · [重新导出](design/m1-180.md#三种新敌机)
- [M1 关卡、升级和分工](design/m1-180.md) · [独立复核说明](design/m1-opus-brief.md)
- [M0.6 改动、同帧对照与阴影性能测试](M0_6.md) · [联合复核分工](M0_GEMINI_FOLLOWUP.md)
- [收尾说明、真机复测和验证记录](M0_FINAL.md) · [第十一轮复盘](replay/m0/ROUND_11.md) · [首玩记录表](design/m0-playtest.md)
- [结算界面](tech/m0-result.png) · [五类模型](tech/units-v1/lineup.png) · [环境对照](tech/orbit/compare.png) · [解体对照](tech/orbit/breakup.png)
- [实战混音](tech/audio/SF2-BWV847.mp4) · [60 秒音乐](../src/assets/bwv847.mp3) · [公版乐谱与制作方法](tech/BGM.md)

## 开发期入口

**H2 整关试飞**　[02 冰彗裂谷](http://localhost:5174/h2.html?level=ice&lang=zh) · [03 日冕回声](http://localhost:5174/h2.html?level=corona&lang=zh)。每关 180 秒。见 [H2.4 场景与新旧对照](design/h2-4.md) · [并行复核](design/h2-4-review.md) · [H2.3 排波与第二批 Blender 图鉴](design/h2-3.md) · [H2.2 基线](design/h2-2.md)。试飞成绩和正式机库分开。

**H1 试玩**　开发服务另有 [五个 H5 片段](http://localhost:5174/h1.html?lang=zh)，用于第二关、第三关的简模评审。参见 [试飞说明、A/B 链接与复核分工](design/h1-brief.md)。默认生产构建不生成这个页面。
