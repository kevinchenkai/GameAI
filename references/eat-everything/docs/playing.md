# Playing Eat Everything

## Play

**Christmas Village** and **Wild West** are always unlocked at the top of **Levels**. Choose either and press **Play**. Each has its own badge and saves separately from the six campaign islands.

Open `dist/eat-everything.html` in a WebGL 2 browser. The single file includes the game and its fonts. You can play offline.

For the standalone iPhone version, open [the Xcode project](../ios/EatEverything.xcodeproj). See the [iPhone installation and build guide](../ios/README.md). The app includes the whole game, runs without a server and keeps its own save.

- **Touch** — Drag to steer. Tap the lightning button to dash. A second finger can dash while you steer.
- **Keyboard** — Use WASD or the arrow keys to move and Space to dash. Escape or P pauses and resumes.
- **Mouse** — Hold the mouse button in the direction you want to move. Drag to turn.

Your first move or dash starts the countdown. It keeps running through the chase, even when you stop moving. Pause the game or switch tabs to freeze the clock. Catching the target stops the clock immediately.

In Snack City, dodge moving cars at sizes 1 and 2. A hit bounces you back and ends an active dash. You keep your size and XP. Parked cars stay harmless. At size 3 you can eat both moving and parked cars.

In Snack City, look for the giant burger and pink donut across the first intersection. Every neighborhood has burger, donut, pizza, fries and soda shops. You can eat the whole storefront at size 4. Follow the center road north to watch the tugboats. They also sail around Jungle, Antarctica and Candy Cove. The boats stay offshore and don't count toward your XP or the win condition.

The clock turns red with ten seconds left. Listen for a tick during the last five seconds. If the timer reaches zero, **Try again** starts the same level with the same character and a full clock. You keep the XP and badges you earned. Only a win opens the next island.

## Island obstacles

Outside Snack City, watch for red-and-white rings. At **size 4** the rings disappear and you can smash through obstacles. Hits cost no XP or size, but the clock keeps ticking.

| Island | What to watch for | How to dodge |
| --- | --- | --- |
| Jungle | Rolling logs knock you back. | Jump over them using the flowers. |
| Antarctica | Ice blocks send you skidding in the arrow’s direction. | Dash to regain control. |
| Candy Cove | Purple gum slows you down. | Dash across it or use Dash to break free. |
| Pepper Peak | Vents launch you when they erupt. | Watch for an expanding ring. Cross when the vent goes dark. |
| Moon Base | Black holes pull you off course. | Steer away or dash to jump over the pull. |
| Christmas Village | Toy trains push you along their route. | Cross behind the last gift wagon. |
| Wild West | Tumbleweeds push you sideways and briefly jam Dash. | Cross behind a tumbleweed. Grab a golden horseshoe to refill Dash. |

## XP, ranks and achievements

You earn 1, 2, 4, 8 or 12 XP per bite, depending on the size of the food or object. A fast chain multiplies that XP. Catching the target adds 200 XP plus 10 per full second left. **Run XP** includes new badge bonuses. You keep your earnings across replays and timeouts.

Tap the trophy or your rank to check your total, progress to the next rank and 14 achievements. The eight islands each have a badge for the first clear. The other six reward eating 25 or 2,000 things, chaining 50 bites, eating 100 things while dashing, finishing with 10 seconds left and winning without a dash. Each badge pays its bonus only once.

Rank 2 takes 1,000 XP. Each later rank costs 500 XP more than the last. In **Characters**, pick Taffy at rank 4 (4,500 lifetime XP) for 25% faster growth or Orbit at rank 8 (17,500 lifetime XP) to dash through buildings. Your rank is permanent. Your monster’s size resets each run.

## Levels and rewards

You start in Snack City with Munch, whose combos last one extra second. On each of the first three islands, your first win equips a new character. Use **Levels** and **Characters** on the home screen to preview locked rewards or mix and match any unlocked pair.

| Level | Time | How to win | First win |
| --- | --- | --- | --- |
| 1. Snack City | 45s | Eat street snacks, then cars, shops and towers. Cut across a block to intercept the crowned burger. | Open Jungle and earn Sprout, who pulls in edible objects from 30% farther away. |
| 2. Jungle | 35s | Follow trails of fruit. Bounce on purple flowers to jump and refill your dash. Catch the king pineapple as it weaves around the tree houses. | Open Antarctica and earn Flurry, who can dash twice as often. |
| 3. Antarctica | 30s | Slide across the blue ice for extra speed. Eat igloos and mountains. Catch the giant sundae when it crosses the middle of its figure eight. | Open Candy Cove and earn Nova, who gets double XP for bites during a dash or jump. |
| 4. Candy Cove | 30s | Follow the icing spirals. Cross a pink swirl to pull in snacks from 60% farther away for two seconds. Cut across the cupcake’s route. | Open Pepper Peak and earn Cake thief. |
| 5. Pepper Peak | 28s | Dash across the lava trails for four times the usual recharge speed. Catch the taco as it turns. | Open Moon Base and earn Hot stuff. |
| 6. Moon Base | 26s | Use low-gravity dashes to jump over labs. Intercept the UFO as it crosses the center. | Earn Space ace and complete the six campaign islands. |
| Special · Christmas Village | 40s | Follow the snowflake paths, eat presents, pines and cookie cottages, then cut across the star to catch the sleigh. Each of four gold bells adds 2 seconds. | Earn the Sleigh bells badge and 500 XP. |
| Special · Wild West | 35s | Follow the food trails past the covered wagons. Grab any of eight golden horseshoes for an instant Dash refill. Cut across Main Street to catch the Bandit Bean on its figure-eight route. | Earn the Gold rush badge and 500 XP. |

Every fourth bite in a chain increases the multiplier up to 5×. The chain resets after a gap of 1.95 seconds, or 2.95 seconds for Munch. Dash temporarily increases speed and reach. It takes 2.25 seconds to recharge, or half that time for Flurry.

The game saves XP, achievement progress, unlocks, selected level, selected character and sound preference on the device. Updating from build 1 preserves the old wins and grants 2,000 XP per cleared island plus its badge bonus. The old game did not save historical bite counts or finish times. A saved win from the original island counts as a Snack City win. The downloaded file and web preview have separate saves. There are no ads or purchases. The default open-source build has no analytics receiver. [Read how action counts work](../ANALYTICS.md).
