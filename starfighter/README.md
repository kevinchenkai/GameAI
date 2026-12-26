# Star Fighter

当前版本：**v3.0 Deep Space**。移动优先的竖版科幻街机射击游戏，原生 Canvas，单文件，无构建步骤。

## 运行与操作

用浏览器打开 `index.html` 即可运行，素材使用相对路径。

- 手机：选择难度后开始；按住战场拖动，自动射击。拖动采用相对位移，按下时战机不跳位。
- 桌面：WASD 或方向键移动，Space 射击，也可按住鼠标左键拖动射击。
- Enter 开始，P 暂停或继续，E/X 释放 Omega Blast，R 重开；开始界面的左右键切换难度。
- 页面上的按钮同样支持开始、暂停、继续、大招与重开；右上角控制音效。
- 页面失焦自动暂停。暂停期间护盾、无敌时间、技能冷却和特效一起冻结。

## 美术

`images/v3/` 包含 14 张运行时 WebP：深空背景、五级玩家战机、四类敌机和四型 Boss，总计约 600KB。背景缓存原图和上下镜像形成连续滚动；精灵保留透明通道，并缓存白色受击遮罩。

原始生成图是 `images/fleet-v3-source.png` 和 `images/space-v3-source.png`。旧 PNG 保留为加载兜底，全部图片失败时仍有 Canvas 几何后备。发布排除所有源图。

离线重新裁切与压缩需要 Node.js 和 `sharp`：

```bash
node scripts/prepare-art.cjs images/fleet-v3-source.png images/space-v3-source.png
```

## 验证与发布

```bash
CHECK_ONLY=1 ./deploy.sh
node scripts/verify-game.cjs
DRY_RUN=1 ./deploy.sh
./deploy.sh
```

`verify-game.cjs` 需要开发环境安装 `playwright`、Chrome 和 Playwright WebKit。检查包括刷新率一致性、战斗、暂停、桌面/移动布局，以及图片、存储和旧接口兜底。截图和报告保存在被 Git 忽略的 `.checks/`。可以加 `--chromium-only` 单独验证 Chrome；默认运行仍要求两种浏览器都通过。浏览器创建页面超时会明确失败，不会被记作通过。

部署会先验证全部运行时图片和内联 JavaScript，清理本地检查文件，再同步到 `https://g.ismayday.mobi/starfighter/`。不需要重启 Nginx。
