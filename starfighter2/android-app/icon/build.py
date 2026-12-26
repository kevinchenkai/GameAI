"""由 source.png 生成启动图标、主题图标和启动图。用法见 ../README.md。

需要 Pillow、numpy、opencv。source.png 是定稿原图（OpenAI 生成，透明底，1024 px）。
"""
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
RES = HERE.parent / 'android/app/src/main/res'
RADIUS = 32.5  # dp。安全圆半径是 33 dp，画布 108 dp。

image = np.array(Image.open(HERE / 'source.png').convert('RGBA'))
# 去掉几乎看不见的杂点，再清空透明像素残留的颜色，避免缩放时渗出灰边。
image[image[..., 3] < 12] = 0
points = np.argwhere(image[..., 3] > 40)[:, ::-1].astype(np.float32)
(cx, cy), reach = cv2.minEnclosingCircle(points)


def canvas(size: int) -> Image.Image:
    """把战机按安全圆居中放进 size × size 的 108 dp 画布，用预乘透明度缩放。"""
    scale = size * RADIUS / 108 / reach
    source = image.astype(np.float32) / 255
    source[..., :3] *= source[..., 3:]
    over = 4 if size < 500 else 2
    matrix = np.float32([[scale * over, 0, size * over / 2 - cx * scale * over], [0, scale * over, size * over / 2 - cy * scale * over]])
    big = cv2.warpAffine(source, matrix, (size * over, size * over), flags=cv2.INTER_AREA if scale * over < 1 else cv2.INTER_CUBIC)
    small = np.clip(cv2.resize(big, (size, size), interpolation=cv2.INTER_AREA), 0, 1)
    alpha = small[..., 3:]
    small[..., :3] = np.where(alpha > 0, small[..., :3] / np.maximum(alpha, 1e-4), 0)
    return Image.fromarray((np.clip(small, 0, 1) * 255).round().astype(np.uint8), 'RGBA')


def save(picture: Image.Image, path: Path):
    path.parent.mkdir(parents=True, exist_ok=True)
    picture.save(path, 'WEBP', quality=92, alpha_quality=100, method=6)
    print(path.relative_to(RES), picture.size, path.stat().st_size)


for name, size in dict(mdpi=108, hdpi=162, xhdpi=216, xxhdpi=324, xxxhdpi=432).items():
    save(canvas(size), RES / f'mipmap-{name}/ic_launcher_foreground.webp')
# 启动图显示为 288 dp，比图标大得多，单独给一张大图。
save(canvas(864), RES / 'drawable-nodpi/splash_ship.webp')

# 主题图标：战机剪影，镂空座舱、散热口和喷口接缝，由系统着色。坐标单位为 dp。
size = 1080
solid = (np.array(canvas(size))[..., 3] > 128).astype(np.uint8)
solid = (cv2.GaussianBlur(solid * 255, (0, 0), 3) > 127).astype(np.uint8)
dp = lambda *xy: np.int32([[x * size / 108, y * size / 108] for x, y in xy])
cv2.ellipse(solid, tuple(int(v) for v in dp((61.4, 46.3))[0]), (72, 37), 111, 0, 360, 0, -1)
for hole in [
    [(48.6, 45.4), (52.8, 45.4), (48.6, 55.6), (44.0, 55.4)],
    [(65.2, 53.6), (69.6, 53.6), (65.2, 63.4), (60.6, 62.8)],
    [(56.6, 53.4), (60.2, 54.2), (55.2, 65.0), (52.2, 63.6)],
]:
    cv2.fillPoly(solid, [dp(*hole)], 0)
for a, b in [((37.6, 62.2), (46.6, 66.4)), ((53.2, 69.4), (62.0, 73.4))]:
    cv2.line(solid, *[tuple(int(v) for v in q) for q in dp(a, b)], 0, 13)
contours, _ = cv2.findContours(solid, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
parts = []
for contour in contours:
    if cv2.contourArea(contour) < 260:
        continue
    line = cv2.approxPolyDP(contour, 2.2, True)[:, 0] * 108 / size
    parts.append('M' + ' L'.join(f'{x:.1f},{y:.1f}' for x, y in line) + ' Z')
(RES / 'drawable/ic_launcher_monochrome.xml').write_text(f'''<?xml version="1.0" encoding="utf-8"?>
<!-- 由 icon/build.py 从定稿轮廓生成，不要手改。 -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
    <path android:fillColor="#FFFFFF" android:fillType="evenOdd"
        android:pathData="{' '.join(parts)}" />
</vector>
''')
print('monochrome', len(parts), 'contours')
