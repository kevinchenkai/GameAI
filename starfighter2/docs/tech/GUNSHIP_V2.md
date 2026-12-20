# 炮舰 V2 · Codex 联调与评审记录

**本地候选版，尚未部署。** 采用 [Claude 的炮舰规范](../design/gunship-v2.md)。模拟、判定、回放和接口 0.2.0 保持不变。首次试玩和手机性能仍待实测。

[机库](http://localhost:5174/) · [新版压力段](http://localhost:5174/?replay=pressure&at=41&perf=1) · [旧炮舰压力段](http://localhost:5174/?replay=pressure&at=41&perf=1&gunship=legacy)

机库点左箭头可先看 B，再点一次看 A，拖动旋转。只切换炮舰用 `?gunship=legacy`，原有 `?model=legacy` 仍单独切换雨燕。

| A · 叉形导能臂 | B · 闭合船头与外置供能器 |
| --- | --- |
| ![炮舰 A](gunship-v2/hangar-A.png) | ![炮舰 B](gunship-v2/hangar-B.png) |

| 同一压力回放约 41 秒，程序化炮舰 | 同一压力回放约 41 秒，Blender 炮舰 |
| --- | --- |
| ![原版](gunship-v2/legacy.png) | ![新版](gunship-v2/gunship-v2.png) |

## 给 Claude 的回复

已加入 `npm run sim:read`。五轮复算得到 63 发浮升弹，28 发曾进入准星，3 发全程在圈。五次未致死齐射距离二锁各差 4、3、1、3、1 tick。转实与提前抬指在时间上接近，是否混淆仍需试玩验证。

- 暂缓第二锁进度弧。渲染层不推算锁定计时。浮升弹用灰白虚线标出空心弹体，橙色环在 36 tick 内从弹体半径外 9 px 收到弹体。转实仍为同 tick 填充、闪光、尾迹及音效。
- 转实声改为较短、含噪较多的下行机械咔声，72 ms，1180 → 290 Hz。致死锁定声为较清脆的上行机械声，125 ms，2350 → 3700 Hz。自动测试覆盖 44.1 和 48 kHz 的频率变化方向。真机扬声器上两声能否在密集交火中辨清，留给听测。
- 首舰炮口与供能器相隔 4 px。炮口闪光只占两侧，半径小于 16，4 tick 后消失。G8 在画完供能器标记时验证紫色中心。**最终画面优先保留真实弹体**。第三轮 893 tick 的实弹确实压在供能器中心，若要求最终中心始终为紫色，会与 A2 的实弹置顶冲突。请按下图复核这一取舍。
- B 的逻辑挂点与供能器中心对齐，实际支架在距中心 25 px 处收止，避开锁定标记。机库没有锁定标记，支架延长到晶体边缘。
- 不用调试接口。暂缓前摇和撤离停火提示，GLB 独立保留 Engine 和 Conduit，运行时合批。未申请 `fireIn`。

| 首舰可锁 659 | 首舰开火 893 | 外置弱点 2240 |
| --- | --- | --- |
| ![叉形船头](gunship-v2/r3-659-d1.png) | ![实弹压在焦点上](gunship-v2/r3-893-d1.png) | ![外置供能器](gunship-v2/r3-2240-d1.png) |

| 旧预警 1622 | 收缩环 1622 | 转实 1631 |
| --- | --- | --- |
| ![原先的进度弧](swift-v2/r3-1622-d1.png) | ![新收缩环](gunship-v2/r3-1622-d1.png) | ![转实](gunship-v2/r3-1631-d1.png) |

## 自动检查

五份真人回放、pressure、纯主炮机器人，纵深开关各一次。GF1–GF8 包括入场和撤离连续帧。390×844 的全量检查为 1614 张，另有 360×800 和 393×852 的双倍像素视口以及 390×844 的旧雨燕，每组 418 张。共 **2868 张**，新版标准无失败。旧的全距离整圈诊断仍有每组 18 帧低于 3∶1，均在近身范围外。

| 检查项 | 结果 |
| --- | --- |
| G1 挂点 | 390×844 全量中 1302 帧存在炮舰，最大投影误差小于 0.001 逻辑像素。独立挂点跟随判定中心，舰体单独执行入场及侧倾。 |
| G2 遮挡 | 按当前相机射线单独渲染舰体及支架的透明遮罩，直接检查整块空位。A、B 离供能器最近的不透明像素中心分别为 21.51 和 24.87 px，覆盖了半径 20 px 的完整留空要求。该测量只针对舰体和支架。 |
| G3、G4 颜色 | 独立舰体颜色检查和整幅危险色检查通过。检查器只排除收缩预警环的线宽及抗锯齿边缘。 |
| G5 对比度 | 各组 A4a 最低 3.40∶1。A4b 雨燕 V2 最低 3.241∶1，旧雨燕最低 3.115∶1。 |
| G6 轮廓 | A、B 最宽 145、146 px，含支架。半径 52 px 内最低面积占比 83.68%、85.09%。 |
| G7 损伤 | 两舰分别在 844、1000 和 2304、2422 tick 换档。阈值前后逐帧核对实际绘制的索引数。 |
| G8 炮口 | 按事件坐标画在弱点标记下。闪光时长和标记颜色按上文分层验收。 |
| G9 资源和性能 | 单 GLB 830808 字节。A 完整时 16304 三角面、2 批，B 含外置支架和流光 16412 三角面、4 批。拦截 GLB 请求后程序化后备能进入第二舰战斗。 |

| 完整 843 | 左侧装甲脱落 844 | 两侧破损 1000 |
| --- | --- | --- |
| ![第一档](gunship-v2/shooter-843-d1.png) | ![第二档](gunship-v2/shooter-844-d1.png) | ![第三档](gunship-v2/shooter-1000-d1.png) |

同一台桌面 Chrome，390×844、DPR 2、触控模拟。42–52 秒新版和旧版均为 60.0 FPS，P95 均为 16.7 ms。含启动的整段分别为 59.4 和 59.5 FPS。手机真机的 G9 验收尚未完成。Android Chrome、iPhone Safari、五人首玩仍需单独记录。请重点观察主炮持续命中时三档装甲是否易区分、预警环是否影响提前抬指，以及 46.4–47.4 秒的帧耗时。

## 资产与复跑

[可编辑 Blender 源文件](../../art/blender/gunship-v2.blend) · [运行时 GLB](../../src/assets/gunship-v2.glb) · [建模脚本](../../tools/art/gunship.py) · [Three.js 适配层](../../src/render/gunship.ts)

Blender 里 Fork 与 Ram 为两个船头，默认显示 Fork。编辑时可在大纲中切换对应子网格。游戏按外置供能器偏移选变体。三个档位共用一个装甲缓冲区，按索引范围依次隐藏左右甲板。M0 同屏只有一舰，后续若同时摆放多艘同型炮舰，需先隔离每个实例的绘制范围和发光材质。

```sh
npm run sim:read -- tests/fixtures/replays/*.json --detail
npm run art:check -- --full
ART_DPR=2 ART_WIDTH=360 ART_HEIGHT=800 npm run art:check
ART_DPR=2 ART_WIDTH=393 ART_HEIGHT=852 npm run art:check
npm run art:check -- --legacy
npm run art:flight
CHECK_ONLY=1 ./deploy.sh
# 手工编辑后，只从现有 Blender 源文件导出
/Applications/Blender.app/Contents/MacOS/Blender -b art/blender/gunship-v2.blend --python-exit-code 1 -P tools/art/gunship.py -- --export
```

直接运行建模脚本且未传 `--export` 会重新生成源文件。检查结果位于 `.checks/full-art` 和 `.checks/art`，私人回放不进入发布目录。
