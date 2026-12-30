# 背景画提示词

模型 `gpt-image-2.6-sunburst`，`quality=high`，2026-12-29 各出一张，未重绘。同目录的 WebP 为原尺寸留存。

公共部分：

> Polished hand-painted video game key art, crisp confident shapes, rich but controlled colour, soft painterly gradients, cinematic light. No text, no letters, no logos, no watermark, no UI, no frame, no people.

- **orbit-wide**，2048x1152，参考 Star Fighter 2 图标原画和锁定概念图：雨燕在右侧三分之一处向左下俯冲，身后是破碎的巨型轨道环，底部是带青紫色大气线的行星弧线，左半边留空放标题。
- **orbit-tall**，1024x1536，参考同上：雨燕在画面中上部，下方 45% 是平静的深靛蓝夜面，留给文字。
- **ridge**，2048x1152，参考《废土重燃》黄昏地景：云海上的雪山，主峰在右侧三分之一，峰后有一条很淡的绿色极光，天空从 `#1a2148` 过渡到暗紫，底部云层过渡到 `#b8707a`。
- **desert**，2048x1152，参考《废土重燃》的蜂鸟、老骡子和黄昏地景：蜂鸟停在龟裂公路上，老骡子在左后方，远处是断桥、红色台地和风车，顶部 `#b8707a`，底部 `#2a1712`。

要求沿用参考图里的机体和车辆，不重新设计。

## 废土重燃宣传页

模型同上，`quality=high`，2026-12-30 各出一张，未重绘。每条提示词末尾都接这一段：

> Style: polished hand-painted video game key art matching the reference background exactly: soft painterly dusk clouds, crisp confident shapes, rich but controlled colour, cinematic light. Keep every vehicle and character design from the references unchanged. No text, no letters, no numbers, no logos, no watermark, no UI, no frame, no border.

**wastefire-hero-wide**，2048x1152，参考蜂鸟原画和黄昏地景。另加 No people.

> Wide cinematic key art. The small yellow-orange tank from the first reference (rounded armoured turret with one red stripe, torn red pennant on the rear antenna, rolled bedding at the back, cyan glowing glass, dark navy tracks and barrel) drives along a cracked desert road, seen from a low three-quarter front view, barrel pointing right, headlights glowing. It sits in the lower right, about 40 percent of the picture width, kicking up a long trail of sunlit orange dust behind it. The world comes from the second reference: violet and coral dusk sky with streaked clouds, a low pale yellow sun close to the horizon near the centre, red mesas, a broken elevated highway far on the left, a windmill and leaning power poles far on the right. The upper left half is calm open violet sky with soft clouds, uncluttered, for a title to be added later. Long shadows, warm rim light on the tank. The bottom edge fades into dark plum ground.

**wastefire-hero-tall**，1024x1536，参考蜂鸟原画和黄昏地景。另加 No people.

> Tall portrait key art for a phone screen. The small yellow-orange tank from the first reference (rounded armoured turret with one red stripe, torn red pennant on the rear antenna, rolled bedding at the back, cyan glowing glass, dark navy tracks and barrel) stands on a cracked desert road, seen from a low three-quarter front view, barrel pointing right, headlights glowing, whole vehicle visible with a small margin on both sides. It is centred at about 58 percent of the picture height. World from the second reference: a pale yellow sun half set behind red mesas just above the tank, a small broken elevated highway on the left horizon, a windmill on the right. The upper 40 percent is calm open violet and coral dusk sky with soft clouds, uncluttered, for a title to be added later. The lower 25 percent is empty dark plum road surface with cracks and long shadows, uncluttered, for text to be added later.

**wastefire-mine**，1536x1024，参考蜂鸟、猎人原画和黄昏地景。

> Interior of an old abandoned mine workshop deep underground. A single shaft of warm orange evening light falls through a hole in the rock ceiling onto a raised steel service platform, where the small yellow-orange tank from the first reference stands covered in dust, its cyan glass just beginning to glow and its headlights flickering on. In the left foreground, seen from behind and small in the frame, stands the hunter from the second reference: orange helmet with a cream stripe, flowing red scarf, brown leather vest, blue trousers, holding up a lantern, no weapon. Rusted rails, chain hoists, timber props, dust motes drifting in the light, cool teal shadows in the depth of the tunnel against the warm light.

**wastefire-river**，2048x1152，参考河滩和黄昏地景。

> Wide establishing landscape of a post-collapse desert river valley at dusk. A long broad river winds from the far horizon toward the viewer between red mesas, catching violet and coral light. On the near left bank, survivors have built a cable winch out of an old building elevator: the elevator cab with sliding doors open hangs in a rusted steel frame beside a big cable drum, thick cables running out across the river. On the near right bank a battered old red fire truck has been rebuilt into an armoured water tanker, with riveted plates, a big round tank and hose reels, filling up at the water's edge. A few tiny people work around them, seen from far away. Laundry lines, reeds, warm lantern lights coming on. Generous sky.

**wastefire-sunken-wide**，2048x1152，参考河滩和黄昏地景。另加 No people, no boats.

> Split level view at the surface of a wide still lake at dusk. The waterline runs straight across the picture at about 30 percent from the top. Above it: a thin band of violet and coral evening sky, distant red mesas and a low pale yellow sun, no buildings. Below it: clear deep teal water, and far down in the quiet lies the drowned street of an old small city: flat rooftops, rows of street lamps, a road, a tilted utility pole, drifting water plants and a few small fish, all empty and silent, fading into dark teal. One single street lamp far away glows with a faint warm yellow light. Shafts of coral light slant down through the water. The centre of the water is open and uncluttered so text can be placed there later. The bottom edge fades into very dark teal, almost #0c2430.

**wastefire-sunken-tall**，1024x1536，参考河滩和黄昏地景。另加 No people, no boats.

> Tall portrait split level view at the surface of a wide still lake at dusk. The waterline runs straight across the picture at about 22 percent from the top. Above it: violet and coral evening sky, distant red mesas and a low pale yellow sun, no buildings. Below it: clear deep teal water with a large calm open middle area for text to be added later. In the bottom third lies the drowned street of an old small city: flat rooftops, rows of street lamps, a road, a few small fish, empty and silent, fading into dark teal. One single street lamp glows with a faint warm yellow light. Shafts of coral light slant down through the water. The bottom edge fades into very dark teal, almost #0c2430.

### 五篇主线

2026-12-30 为后四篇各出一张，未重绘，每条末尾接同样的一段风格说明。`street` 诊所墙上的红十字事后改成了绿色，因为红十字是受保护的标志。

**wastefire-salt**，2048x1152，参考蜂鸟、猎人原画和黄昏地景。

> Wide establishing landscape of a blinding white salt flat in a post-collapse desert, late afternoon. The ground is cracked white salt crust, the sky pale with a warm haze and thin rose clouds. Just right of centre, a battered red mail truck stands almost vertical, nose down, wedged into a wind-carved gully, its rear wheels crusted white with salt. A line of leaning utility poles runs from the left foreground into the distance, and dozens of dented aluminium lunch boxes hang from the sagging wires, swinging in the wind. Far on the left horizon stands a lone relay tower on a low rise. The small yellow-orange tank from the first reference is parked beside the red truck, a cable running from the tank to the truck. Tiny red scarf of the hunter visible at the truck door. The palette is white, bone and pale rose with a strong red accent. The bottom edge fades into plain white salt.

**wastefire-bridge**，1536x1024，参考猎人原画、黄昏和河滩地景。

> A broken elevated highway bridge high above a wide blue-green river at early evening, ending in mid-air. On its deck, a dozen scrapped old buses are parked nose to tail and turned into a street: awnings, serving windows with steam rising from food, strings of warm lamps, potted plants on the roofs, a few tiny travellers with bundles. Below the deck, narrow steel girders, catwalks and hanging chains, and a small figure of the hunter from the second reference (orange helmet, red scarf) climbing down from a bus floor hatch into the girders. Mist over the water. The palette is blue-green and teal with small warm yellow lights. The bottom edge fades into dark teal.

**wastefire-ridge**，1536x1024，参考蜂鸟原画和黄昏地景。

> A huge black mountain at dusk with a railway spiralling around it and through it, tunnel mouths glowing orange from furnaces inside. A heavy armoured train with riveted iron plates, thick smoke and glowing wheels climbs the spiral from left to right, carrying big folded demolition claws on flat wagons. On a rough maintenance track beside the rails, the small yellow-orange tank from the first reference chases the last armoured wagon, headlights on, sparks and dust flying. The palette is black, charcoal and burnt orange. Dramatic low angle. The bottom edge fades into near black.

**wastefire-street**，2048x1152，参考黄昏地景和 wastefire-sunken-wide。

> Wide view of a floating street on a calm turquoise lake in soft morning light. Houses built on pontoons, old barges and timber rafts are moored side by side to form a lively street: a small clinic with a brass bell, a repair workshop with a welding glow, a fish stall under a striped awning, blankets drying on roofs, plank walkways, a sleeping old dog, neighbours chatting, all seen from a slight high angle. On a floating jetty in the right foreground stands an old boxy grey-blue tow truck with one big cable drum on its side and a crooked brass horn on its cab roof, freshly repaired and polished. The water is so clear that in the foreground a drowned street with a zebra crossing and an old tram is visible beneath the surface, small fish swimming through the tram windows. Far behind, a long concrete dam closes the valley between red mesas. The palette is turquoise, aqua and cream with warm accents. The bottom edge fades into deep teal water.

**wastefire-dam**，2048x1152，参考蜂鸟原画和黄昏地景。

> Night thunderstorm on the crest of a gigantic concrete dam. A colossal tracked demolition fortress shaped like a whale, rusty iron plates, a gaping jaw of grinders, crane arms and a glowing furnace cannon, blocks the whole width of the dam road on the right. Facing it from the left stands the small yellow-orange tank from the first reference, headlights blazing, rain bouncing off its armour. Behind the tank a long convoy of old trucks and buses with warm headlights winds up the mountain road out of the dark. Beyond the parapet on the reservoir side, the tiny warm lights of floating houses rock on black waves. White water bursts from a jammed sluice gate below. The palette is deep slate blue and black with amber lights and one furnace-orange glow. Clear silhouettes, strong sense of scale. The bottom edge fades into near-black slate.
