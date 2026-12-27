# Star Fighter 2 · 60 秒战斗配乐

[第十轮回放混音 · 26.7 秒](audio/SF2-BWV847.mp4) · [完整配乐 · 60 秒](../../src/assets/bwv847.mp3) · [第十轮记录](../replay/m0/ROUND_10.md)

混音样片用桌面 Chrome 重放第十轮最后约 27 秒，录下新配乐和游戏实时音效。原手机试玩时尚未加入配乐。建议先听第二艘炮舰开火和拆核，再听最后十秒的连续锁定与浮升弹转实。

## 曲源与改编

选用约翰·塞巴斯蒂安·巴赫《平均律键盘曲集》第一卷第二首 C 小调前奏曲 BWV 847。底本为 Breitkopf & Härtel 1866 年版。[Mutopia 作品页](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=550)标明 Public Domain，录谱者 Davide Castellone，编号 Mutopia-2006/07/02-550。

项目保留[上游 MIDI](https://www.mutopiaproject.org/ftp/BachJS/BWV847/bwv847a/bwv847a.mid)的[本地副本](../../tools/music/bwv847a.mid)。[渲染脚本](../../tools/music/render.py)校验其 SHA-256 后读取两个声部，用合成器、低音脉冲、合成打击乐和立体声延迟重新配器。全部音色由脚本合成，未使用第三方演奏录音或采样包。

原谱 38 小节保留。前 27 小节以稳定的十六分音符推进，43.2 秒进入急板，衔接第二舰撤离和炮台交错段。51 秒短暂减速，随后以快板和延长的终止和弦收束到 60 秒。速度跟随关卡时间，玩家提前拆核不会打断乐句。

## 游戏内混音

- 音乐和总声音都开启时，机库低优先级预取压缩 MP3。浏览器报告省流量模式时推迟至战斗。点按开局后才解码和播放，预取失败会在开局重试。音乐按钮独立开关并记录偏好，扬声器控制全部声音。用 `?music=0` 和 `?music=1` 对比同一段回放。
- [播放器](../../src/audio/music.ts)按模拟 tick 定位。下载较晚、恢复、跳转和重开都会对齐当前进度。暂停停播，提前结算淡出。下载或解码失败仍保留战斗音效，点音符可以重试。
- 音乐基础增益 0.32。获得锁定、浮升弹转实、受击、拆核或炮舰击毁时，音乐短时再降约 5.4 dB，100 毫秒后开始恢复。持续主炮不触发压低，播放音乐时[主炮音量](../../src/audio/effects.ts)降约 2.9 dB。
- 成品 44.1 kHz 双声道 MP3，128 kbps，约 0.96 MB。48 kHz 设备解码后约占 22 MiB。网页只发布压缩音频，示例视频、脚本与 MIDI 留在仓库。

## 本地重建与检查

在项目目录运行。需要 Python 3 和带 libmp3lame 的 FFmpeg。平时启动游戏无需安装这些制作工具。

```sh
python3 -m pip install numpy scipy mido
python3 tools/music/render.py
CHECK_ONLY=1 ./deploy.sh
```

自动测试覆盖暂停恢复、静音、重开、开关偏好和加载失败等路径。Chrome、WebKit 的桌面测试已通过。手机还需验证首次下载时的帧率、切到后台后恢复、单扬声器低音量下的锁定与转实提示，尤其是第十轮最后一座炮台。
