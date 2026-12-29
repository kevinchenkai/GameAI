# Star Fighter 2 · 断环突袭

**[H5 v2.3 正式版](https://g.ismayday.mobi/starfighter2/)** · [冻结记录与限速实测](docs/V2.3_CHECKS.md) · [发布清单](docs/releases/V2.3.sha256) · `starfighter2-v2.3`。

**Android v2.3-b1 正式版** · [真机验收与归档](docs/V2.3_CHECKS.md#android-正式归档) · [构建记录](docs/releases/Android-2.3-b1.txt) · `starfighter2-android-v2.3-b1`。KK 已验收，机库在最高分下方显示 H5 与 APK 版本。

三关各 180 秒，另有 60 秒练习。拖动战机，主炮自动攻击。用准星扫过下层目标，移开仍保锁，抬指齐射。机库可选关、切换中英文。网页版在最高分右侧显示 H5 版本。

## 本地启动

使用 Node.js 22.12+ 或 24 LTS 和支持 WebGL 2 的浏览器。常规启动无需 Blender 或 API 密钥。

```sh
cd starfighter2
npm ci
npm run dev
```

[01 断环突围](http://localhost:5174/) · [02 冰彗裂谷](http://localhost:5174/?level=ice) · [03 日冕回声](http://localhost:5174/?level=corona) · [60 秒练习](http://localhost:5174/?level=m0)

## 验证

在本项目目录执行。浏览器检查需要本机 Chrome 和 Playwright WebKit，后者可用 `npx playwright-core install webkit` 安装。

```sh
npm run lint
npm test
npm run build
npm run test:campaign
npm run test:browser
npx tsx tools/sim/m1-final-review.ts compat
node android-app/contract.mjs dist
```

## 发布

`CHECK_ONLY=1 ./deploy.sh` 只做本地检查。正式发布按[子项目规范](AGENTS.md)执行。仅对同版本干净构建核验清单，例如在 `starfighter2-v2.3` 标签下运行 `npm run build` 后执行 `shasum -a 256 -c docs/releases/V2.3.sha256`。

## 文档入口

- [开发参考与调试参数](docs/DEVELOPMENT.md) · [回放目录](docs/replay/README.md) · [模拟与回放接口](docs/CONTRACTS.md)
- [历史版本、验收与清单](docs/HISTORY.md) · [音频](docs/tech/AUDIO_V3.md) · [Android 封装](android-app/README.md)

### 美术检查缓存

[命令、容量与清理规则](docs/DEVELOPMENT.md#美术检查缓存)
