# 三关原创配乐与战斗音效

> 以下记录对应 v2.1，表中的试听链接指向当前资源。v2.2 已从相同母带改用 AAC-LC，参数和重制方法见 [v2.2 发布记录](../V2.2_FINAL.md)。

本轮只更新音频、选关时的加载流程及打包检查。沿用 H5 v2.0 的关卡时间、碰撞、得分与回放。已发布的 v2.0 和 Android b2 清单保持原样。

## 三首配乐

三首曲子均用 AudioGen 原创生成。每首 180 秒，无人声。母带做了低切、为提示音留出中高频、响度匹配和收尾淡出。表中响度按游戏 MP3 解码后测量。

| 关卡 | 曲目 | 听感 | 综合响度 |
|---|---|---|---:|
| 01 断环突围 · m1b / m1 | [破环升空](../../src/assets/sf2-ring.m4a) | 轻快的切分鼓点、弦乐和铜管，起飞后快速推进 | −17.4 LUFS |
| 02 冰彗裂谷 · ice | [冰脉穿行](../../src/assets/sf2-rift.m4a) | 玻璃质感的敲击声在稀疏空间里回荡，逐步引入低音和碎拍 | −17.3 LUFS |
| 03 日冕回声 · corona | [双日回声](../../src/assets/sf2-corona.m4a) | 低音脉冲托住两组相互应答的铜管，呼应双核战斗 | −17.5 LUFS |

练习关和旧演练沿用 [BWV 847](BGM.md)。游戏使用本地静态音频资源，运行时无需生成服务。每首新曲约 2.52 MB，三曲共约 7.56 MB。H5 和 Android 的构建检查都包含这三首曲子。

## 播放与混音

- 机库只预取所选关卡的压缩文件。总静音、关闭音乐、节省流量时跳过预取。选关不启动音频上下文。通过网址打开回放时，等待回放本身给出关卡。
- 开局后音乐从当前 tick 对应的秒数接入，暂停、后台恢复和跳转也用这个位置。正式关卡不在 60 或 120 秒重新开始。慢网不阻塞操控，加载失败可以手动重试。
- 重开同一关复用已解码音频。换曲时停止旧音源、清除缓存并取消下载，过期的解码结果直接丢弃。48 kHz 双声道下每首解码后约 66 MiB。切关时浏览器仍可能短暂持有旧缓冲区，需在真机观察峰值。
- 起飞、主炮、齐射、炮舰解体加入 AudioGen 的四组声音。分别保留原有引擎起音、短促炮击、齐射锁数增益和解体次爆。音效线程预先将采样与原合成声混为单声道，仍用八个短音效声部。线程不可用或尚未就绪时先用原合成声。
- 锁定、浮升弹转实、受击和拆核仍优先。战斗中相应事件短暂压低音乐。主炮连发不反复压低音乐。

## 维护与验证

常规构建读取 `src/assets/sf2-*.mp3` 和 `src/audio/*.wav`。原始录音及高质量母带只保存在本机，需独立备份。仅重新制作音频时需要 Python 3、带 libmp3lame 的 FFmpeg 和 `art/audio/masters/original/` 下的 ring、rift、corona、boost、pulse、salvo、breach 七个 WAV。运行 `python3 tools/music/master.py` 会从这些文件重新输出母带、游戏 MP3 和四个短音效，覆盖同名导出文件。

- `npm run test:campaign -- --slow` 检查生产包的主炮采样、连续配乐、跨关回放选曲、切关和 540 个逐秒哈希。
- `npm run test:browser` 检查练习关切换、资源晚到、暂停恢复、音乐开关、加载失败和重试。
- `?perf=1` 导出的 `diagnostics.music` 标识曲目，`musicSession` 记录起播、重同步和失败次数。`?audio=2` 可单独对照旧音效，`?music=0` 可单听音效。
- 真机复测重点为 iPhone 与小米外放时的锁定声和转实声、连续切关内存、后台恢复位置，以及重新封装后 Android 飞行模式下三关能否完整播放。

## H5 v2.1 发布记录

KK 已验收配乐和音效。本版沿用线上 Audio V3 构建，主入口为 `index-CsEl174o.js`，音效线程为 `warm.worker-DUoe5BwW.js`。[发布清单](../releases/V2.1.sha256)包含 27 个文件，共 12,382,709 字节，清单自身 SHA-256 为 `d3aa73ca5f195015cd2e09187389ad926ed3298c114b1cabc4d6d4bf89fe67f5`。

在 GameAI 仓库中从附注标签重建，核对清单及完整文件集合。使用 Bash、Node.js 26.15.0 和 npm 11.21.3 可复现发布环境。

```bash
set -eo pipefail
out=$(mktemp -d)
git archive starfighter2-v2.1:starfighter2 | tar -xf - -C "$out"
(
  cd "$out"
  npm ci --no-audit --no-fund
  CHECK_ONLY=1 ./deploy.sh
  shasum -a 256 -c docs/releases/V2.1.sha256
  diff -u <(cut -c67- docs/releases/V2.1.sha256) <(find dist -type f | LC_ALL=C sort)
)
```

Android 正式包由 Opus 使用当前 Android 壳和 `./pack.sh --web starfighter2-v2.1 --type release` 构建，另行记录签名与验收结果。H5 回滚时从 `starfighter2-v2.0` 重建并校验其 V2.0 清单，按原流程仅发布至 `starfighter2/`。
