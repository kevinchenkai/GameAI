# Star Fighter 2 协作规范

适用于 `starfighter2/`。先读 [README](README.md)。仓库边界、远端、提交署名和部署纪律遵循[根规范](../AGENTS.md)。

## 分工

- KK 决定版本范围、真机验收和发布授权。
- Codex 负责 H5 主开发、Three.js 与 Blender、音画、性能、回归和发布归档。
- Opus 负责模拟与回放的独立复核、Android 壳、离线签名打包与交接。Neon 负责独立复核美术、读屏、移动端体验和工程风险。
- 在主干协作。动手前检查工作区，按任务划分文件，只暂存自己负责的改动。保留其他人的未提交内容。H5 任务不顺带修改 Android 壳和封装设计。

## 回放兼容

- 关卡规则、60 Hz 模拟顺序、指纹和逐秒哈希是已发布回放的基线。表现层、加载、语言和设备诊断不得改变判定。规则变化先明确版本与旧关卡兼容方式。
- 统一使用 `src/sim/replay/` 和[共享契约](docs/CONTRACTS.md)。元数据向后兼容，观看、跳转、再导出保留原录制信息。禁止用当前构建覆盖旧回放的录制版本。
- 用 `npx tsx tools/sim/m1-final-review.ts compat` 核对各组数量、逐秒哈希、结算和六条机器人基准。差异要查明原因，不能重写旧回放或基准来消除失败。注明本机缺少的样本。
- 真机原件只留在本地 `docs/replay/`，按[回放索引](docs/replay/README.md)补充摘要。入库测试副本须脱敏。临时图像使用[受管缓存](docs/DEVELOPMENT.md#美术检查缓存)，保留源素材和验收证据。

## H5 冻结与发布

1. 版本以 `package.json` 为准，锁文件随 npm 同步。按 README 完成项目检查，向 KK 提交改动、结果和未测项。未获授权不部署、不推送、不打标签。
2. KK 确认后以干净副本重建。冻结本版 `dist/` 文件清单，在项目目录用 `find dist -type f | LC_ALL=C sort | xargs shasum -a 256` 生成新的 `docs/releases/VX.Y.sha256`，不覆盖历史清单。记录构建环境、主包、验证结果与回滚版本。
3. 将 `SF2_MANIFEST` 设为本版清单，先执行 `CHECK_ONLY=1 ./deploy.sh`，再执行 `DRY_RUN=1 ./deploy.sh` 核对影响范围。获准正式发布后才用 `DRY_RUN=0 ./deploy.sh`，仅同步站点的 `starfighter2/`。核对入口、资源、HTTPS 响应与清单。HTTP 压缩副本不进入 APK。
4. 经授权提交并按根规范同步 GitHub main 和 Ezone master。在干净、测试和构建通过、主干与远端一致的副本创建附注标签 `starfighter2-vX.Y`，写明范围、未做事项和回滚方法。分别推送并核对两端标签指向。不移动已发布标签。

## Android 交接

H5 冻结后将正式标签、提交、清单路径与摘要、壳契约结果交给 Opus。按 [Android 说明](android-app/README.md) 执行 `./pack.sh --web starfighter2-vX.Y --type release`，递增 Android 版本号，核验原签名、离线资源、覆盖升级与存档、飞行模式三关、中英切换和回放保存。签名密钥、APK 和 R8 映射留在本地。KK 验收并授权后归档构建记录，另打 `starfighter2-android-vX.Y-bN` 附注标签。
