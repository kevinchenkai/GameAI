# 炮舰解体、爆炸与主炮命中

第七轮后的本地预览，接续 [战斗特效 V2](COMBAT_VFX_V2.md)。[13 秒无声预览](gunship-debris/preview.mp4) 由 Three.js 逐帧渲染，使用中档画质，按 60 tick/s 编码。视频帧率不代表设备性能。

| 片段 | 回放 | 观察点 |
| --- | --- | --- |
| 0–2 秒 | 第七轮 114–233 | 左右交替开火，同帧击中两架敌机时各自出现火花 |
| 2–10 秒 | 纯主炮机器人，种子 1，800–1279 | 两次崩甲、主炮击毁、引擎连爆，已经脱落的甲片不重复出现 |
| 10–13 秒 | 第七轮 2180–2359 | 第二舰拆核、外置支架脱落、清弹和解体 |

## 同一回放、同一帧

第七轮第 2275 tick。旧版仍能看出完整的舰体轮廓，新版左右翼、舰桥、引擎已经分离。两张图的实弹、碎晶、玩家位置和分数均取自同一次输入。

| 第七轮版本 | Blender 解体 |
| --- | --- |
| ![旧版](gunship-debris/r7-2275-before.png) | ![新版](gunship-debris/r7-2275-after.png) |
| 纯主炮第 851 tick，左侧肩甲飞离 | 第七轮第 2265 tick，主爆和碎晶 |
| ![肩甲](gunship-debris/shooter-851.png) | ![主爆](gunship-debris/r7-2265.png) |

## 资产和时间线

- [Blender 源文件](../../art/blender/gunship-debris.blend) 从炮舰 V2 提取 27 个可编辑零件，共用件搭配叉形或撞角舰首，第二舰另有外置支架。[GLB](../../src/assets/gunship-debris.glb) 为 175,088 字节。原点决定转轴，顶点色保留装甲分色。源文件默认隐藏第二舰专用件，导出时自动显示。
- [Three.js 碎片](../../src/render/debris.ts) 用甲板的世界矩阵定位，按零件原点在顶点着色器中分别旋转、沿三轴飞散。每艘舰的主体碎片合并为一次绘制，单独崩落的肩甲每侧再用一次。机心附近 26–46 逻辑像素内渐隐，26 以内隐藏。加载失败时回退到程序化碎片。
- 装甲降至 2/3 和 1/3 时，左右肩甲依次崩成三块，持续 32 tick。拆核以击毁事件为 T，清弹和断电反馈在 T 开始，第二舰支架在 T+2 脱离，T+8 主爆。主炮击毁在 T 立即主爆。主爆后 10 tick 内舰体淡出，紫色冲击波扩散，随后引擎连爆，T+100 移除残骸。
- [主炮反馈](../../src/render/ordnance.ts) 读取 shot 出生事件，跟随雨燕 GunL 和 GunR 挂点闪光 2 tick。命中取 damage 事件的撞点，每目标 3 tick 内合并重复火花，保留同帧不同目标。致命一击的火花向外散开，避开紫色爆心。左右炮口音效有轻微音高差，命中声限频。
- 实弹、机心和瞄准标记保留在覆盖层。纯主炮第 1226 tick 暴露了第 240 号实弹离屏后仍有橙色尾迹的问题，现按弹体是否仍在画面内绘制尾迹。
- 本轮只消费现有模拟事件。Claude 管理的 0.3.0 字段 fireIn 尚未接入蓄能表现。回放测试按当前合约版本检查重新导出的头部，继续比对输入、哈希和结算，不改变 m0。

| 画质参数 | 主体碎片上限 | A / B 三角面上限 | 粒子上限 | 连爆上限 |
| --- | ---: | ---: | ---: | ---: |
| quality=low | 6 | 544 / 436 | 80 | 1 |
| quality=medium | 12 | 940 / 836 | 200 | 2 |
| quality=high | 24 | 2480 / 2376 | 400 | 3 |

## 回归

| 桌面 Chrome 视口 | 纵深开关合计 | 排除邻弹最低对比度 | 净距 ≤48 的严格最低对比度 |
| --- | ---: | ---: | ---: |
| 390 × 844，DPR 1 | 3012 帧通过 | 3.27∶1 | 3.306∶1，304 个样本 |
| 360 × 800，DPR 2 | 726 帧通过 | 3.21∶1 | 3.293∶1，250 个样本 |

远处邻弹重叠时，未排除邻弹的整圈采样分别有 68 帧和 22 帧低于 3∶1。近身严格检查全部通过。另查低、高两档各 61 帧，预览连续 780 帧均通过。以上集合有重叠。

桌面 Chrome 的 pressure 压力段开启与关闭特效均约 60 FPS。手机 GPU 帧率和外放听感仍需小米、iPhone 和低端 Android 复测，重点看第二舰解体时能否分清实弹和碎片。

## 复现

在项目根目录执行。第一条从原舰重建，会覆盖碎片源文件。手工改过碎片后只用第二条导出。

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 -P tools/art/debris.py
/Applications/Blender.app/Contents/MacOS/Blender -b art/blender/gunship-debris.blend --python-exit-code 1 -P tools/art/debris.py -- --export
```

```sh
CHECK_ONLY=1 ./deploy.sh
npm run art:check -- --vfx --full
ART_WIDTH=360 ART_HEIGHT=800 ART_DPR=2 npm run art:check -- --vfx
npm run art:flight -- --vfx
```

本地启动后导入 [第七轮回放](../../tests/fixtures/replays/sf2-m0-3600-7.json)，在 37–39 秒查看第二舰。可加 `?quality=medium&perf=1` 固定中档，或用 `?vfx=off&perf=1` 测关闭装饰后的性能。
