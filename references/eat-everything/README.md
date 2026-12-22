# Eat Everything

**You have 45 seconds to eat a city. The last burger runs away.**

[Play in your browser](https://eat-everything-two.vercel.app/) · [How to play](docs/playing.md) · [Run on iPhone](ios/README.md) · [☕ Buy me a coffee](https://buymeacoffee.com/anaslakhani)

<p align="center">
  <img src="docs/images/home.png" width="18%" alt="Munch on the Eat Everything title screen">
  <img src="docs/images/snack-city.png" width="18%" alt="Munch growing in a Snack City intersection">
  <img src="docs/images/jungle.png" width="18%" alt="Nova eating palms by a jungle bridge">
  <img src="docs/images/candy-cove.png" width="18%" alt="Taffy crossing a swirl in Candy Cove">
  <img src="docs/images/christmas.png" width="18%" alt="Sprout among presents in Christmas Village">
</p>

Start with fries and donuts. Grow big enough to swallow cars, shops and eventually whole towers. When the Mega Burger starts running, cut across the block to catch it.

Eat Everything is a mobile-friendly Three.js arcade game with six playable monsters, 14 achievements and eight islands. The clock starts on your first move. XP stays with you even on a timeout. Your monster starts small again each round.

## Play a round

- **Phone** — Drag to steer. Tap **Dash** with a second finger.
- **Computer** — Use WASD, the arrow keys or hold the mouse button to steer. Press Space to dash and Escape to pause.
- **Offline** — Download [the repository ZIP](https://github.com/AnasLakhani/eat-everything/archive/refs/heads/main.zip), extract it and open `dist/eat-everything.html` in a WebGL 2 browser. Everything needed to play is in that file.

Two special islands are open from your first run. In **Levels**, pick **Wild West** to dodge tumbleweeds and chase the Bandit Bean, or **Christmas Village** to collect golden bells and catch the sleigh. For the other islands, see the [level and unlock guide](docs/playing.md#levels-and-rewards).

No sign-in, ads or in-app purchases. Saves stay on the device. The default open-source build has no analytics connection.

## The prompt that started it

I started with a broad question about making a silly, replayable game for kids and adults. I wanted to see how much a quick movement, a sound and a very short round could do. My first concept felt boring. This was the prompt that changed the project.

> the entire concept was boring. lets try eat everything and build a small demo in three js

I built the game with help from OpenAI Codex. The next two questions shaped the version you can play today.

> But is this mobile friendly?

> add a timer to eat everything because there will be no challenge for the user

The timer gave the game a finish line. Making the final snack run away gave you a reason to save your dash. [Read the original brief and try a starter prompt](docs/prompts.md).

## Run locally

Install Node.js 22 or newer and npm. No account, API key or backend is needed.

```sh
git clone https://github.com/AnasLakhani/eat-everything.git
cd eat-everything
npm ci
npm run dev
```

Open [localhost on port 4174](http://127.0.0.1:4174/) and refresh after edits. To test on a phone, run `npm run lan` and open the printed address on the same trusted Wi-Fi network. Restart the LAN server after edits.

| Command | What it does |
| --- | --- |
| `npm test` | Tests movement, maps, timers, progression, sound and action counts |
| `npm run build` | Creates the single HTML file used by the browser and iPhone app |
| `node web-pages.mjs` | After a build, generates the website and policy pages in `dist/web/` |
| `node build.mjs --serve --bites` | Opens a local animation lab at [port 4186](http://127.0.0.1:4186/) where you can slow down a building bite |
| `npm ci --prefix receiver` | Installs the optional receiver dependencies |
| `node --test receiver/tests/*.test.mjs` | Tests the receiver without sending live events |

For your own deployment, run `SITE_URL=https://game.example node web-pages.mjs` with your HTTPS origin. Publish the full `dist/web/` folder so the home page and `/play/` both have a preview image when shared.

## What's inside

| Technology | What it does in the game |
| --- | --- |
| JavaScript, Three.js and WebGL 2 | Build the monsters, food, shops, islands and movement from code |
| HTML, CSS, SVG, Luckiest Guy and Nunito | Draw menus, badges, lettering and touch controls |
| Web Audio API | Generates and plays bite, dash, button and reward sounds |
| localStorage and iOS UserDefaults | Remember XP, characters, achievements and settings |
| Node.js, esbuild and Node's test runner | Bundle scripts, fonts and styles into one file and test the game |
| Swift, UIKit, WKWebView and XCTest | Run the same game offline on iPhone with native saves, haptics and UI tests |
| XcodeGen | Regenerate the included Xcode project when its configuration changes |
| Vercel and PostHog | Host the live site and process optional game counts through a separate receiver |

Read the [code map](docs/code-map.md) to find a specific mechanic. The [iOS guide](ios/README.md) covers signing your own build. For a fork, review the [optional analytics guide](ANALYTICS.md) and replace the support and policy text in `src/legal.js` before deploying your own site.

## Contribute

What should the next monster eat? [Open an issue](https://github.com/AnasLakhani/eat-everything/issues) with a level idea or a bug you can reproduce. For a code change, run the tests, rebuild the HTML and include a screenshot or short clip for visual changes. Keep local signing files and credentials out of pull requests.

## Support

If you enjoyed the game or used the code in a project, [buy me a coffee ☕](https://buymeacoffee.com/anaslakhani). Sharing your favorite route through Snack City helps too.

## License

The original game code, artwork, sounds and documentation are available under the [MIT License](LICENSE). The bundled Three.js library (MIT), Luckiest Guy (Apache 2.0) and Nunito (SIL Open Font License 1.1) retain their own licenses. The offline HTML includes their notices.
