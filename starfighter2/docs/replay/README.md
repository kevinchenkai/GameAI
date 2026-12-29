# Star Fighter 2 回放索引

下表只统计此目录里的 JSON，不重复计算测试副本或公开样例。

| 本地目录 | 内容 | 复盘 |
| --- | --- | --- |
| `apk/v2.2/` | 1 份小米正式包第一关 | 33,270 分，无伤，180/180 哈希一致，无性能诊断 |
| `h2.6/round-02/` | 3 份 iPhone 整关实玩 | [转场预取、双锚与双核、第一关抬指推演](h2.6/round-02/README.md) |
| `h2.6/round-01/` | 3 份 iPhone 整关实玩 | [默认顺序连飞、转场与冰锚补锁](h2.6/round-01/README.md) |
| `h2.5/round-01/` | 3 份 iPhone 整关实玩 | [三关无伤、切关时序和两次保锁推演](h2.5/round-01/README.md) |
| `h2.4/round-01/` | 2 份 iPhone 整关实玩 | [双锚补锁、换指受击和两份评审](h2.4/round-01/README.md) |
| `h2.3/round-01/` | 2 份 iPhone 整关实玩 | [冰锚补锁、日冕残弹与启动耗时](h2.3/round-01/README.md) |
| `h2.2/round-01/` | 2 份 Android 整关实玩 | [双锚合击、浮升弹受击与尾声对照](h2.2/round-01/README.md) |
| `h2.1/round-1/` | 2 份 Android 整关实玩 | [冰彗裂谷与日冕回声](h2.1/round-1/README.md) |
| `h1.2/round-01/` | 3 份 iPhone 片段 | [破冰犁、录点与回扫、冕蚀](h1.2/round-01/README.md) |
| `h1.2/round-01/paired/` | 1 份同输入对照 | [双锚 B 版](h1.2/round-01/README.md#同输入对照) |
| `m1/` | 10 份手机实玩，首轮 A，后九轮 B | [第一轮](m1/M1_01.md) · [第五、六轮合并](m1/M1_06.md) · [第十轮](m1/M1_10.md) |
| `apk/perf/round-1/` | 3 份小米 APK 整关实玩 | [v2.0 perf 包三关连飞，60 与 120 Hz](apk/perf/round-1/README.md) |
| `m1/apk/` | 2 份小米 APK 实玩 | [第一轮](m1/apk/APK_01.md) · [全屏复测](m1/apk/APK_02.md) |
| `m0/` | 11 份手机实玩，另有 7 份推演在 `round-06/` 至 `round-08/` | [前两轮](m0/ROUND_02.md) · [第十一轮](m0/ROUND_11.md) |
| `m0/mac/` | 2 份桌面实玩 | [第一轮](m0/mac/MAC_01.md) · [第二轮](m0/mac/MAC_02.md) |

## 如何归档

- 新试玩沿用 `版本/round-NN/`，例如 `h1.2/round-02/`。保留导出文件名。若同轮重复导出同名文件，分放到 `take-01/`、`take-02/`，避免覆盖。
- 实玩与推演分开。标有 `H1 paired inputs` 的文件放到该轮 `paired/`。旧轮次的截图和推演仍随对应复盘保存。
- JSON 可能包含设备、录制时间和操作轨迹，已由 Git 忽略。需要长期留存请单独备份。可公开的脱敏测试副本在 [tests/fixtures/replays](../../tests/fixtures/replays/)，网页示例在 [public/replays](../../public/replays/)。

## 校验

在 `starfighter2/` 执行。第一条只校验指定文件，第二条递归检查本地归档、公开样例和测试副本，并复核六条机器人基准。

```bash
npm run sim:replay -- docs/replay/h1.2/round-01/sf2-h1-eclipse-1801.json
npx tsx tools/sim/m1-final-review.ts compat
```
