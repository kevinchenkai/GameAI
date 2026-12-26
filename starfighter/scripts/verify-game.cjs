"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");
const { chromium, webkit } = require("playwright");
const root = path.resolve(__dirname, "..");
const output = path.join(root, ".checks");
const types = { ".html": "text/html; charset=utf-8", ".webp": "image/webp", ".png": "image/png" };

async function bounded(operation, label, ms = 15000) {
  let timer;
  try {
    return await Promise.race([operation, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    })]);
  } finally { clearTimeout(timer); }
}

async function main() {
  await fs.mkdir(output, { recursive: true });
  const server = http.createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
      const file = path.resolve(root, `.${pathname === "/" ? "/index.html" : pathname}`);
      if (!file.startsWith(root + path.sep)) throw new Error("Invalid path");
      const data = await fs.readFile(file);
      res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
      res.end(data);
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  const reports = [];
  try {
    const engines = [
      ["chromium", chromium, { channel: "chrome" }], ["webkit", webkit, {}]
    ].filter(([name]) => !process.argv.includes("--chromium-only") || name === "chromium");
    for (const [name, engine, options] of engines) {
      console.log(`Checking ${name}...`);
      const browser = await engine.launch({ headless: true, timeout: 15000, ...options });
      try {
        const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
        context.setDefaultTimeout(15000);
        console.log(`${name}: context ready`);
        // A controlled RAF clock tests refresh-rate independence without wall-clock flakiness.
        await context.addInitScript(() => {
          let time = 0;
          let id = 0;
          const callbacks = new Map();
          performance.now = () => time;
          window.requestAnimationFrame = callback => { callbacks.set(++id, callback); return id; };
          window.cancelAnimationFrame = key => callbacks.delete(key);
          window.__advance = (duration, hz = 60) => {
            const steps = Math.round(duration * hz / 1000);
            for (let i = 0; i < steps; i++) {
              time += 1000 / hz;
              const pending = [...callbacks.values()];
              callbacks.clear();
              pending.forEach(callback => callback(time));
            }
          };
        });
        const page = await bounded(context.newPage(), `${name}: create blank page`);
        const errors = [];
        page.on("pageerror", error => errors.push(error.message));
        await page.goto(url);
        console.log(`${name}: page loaded`);
        await page.waitForFunction(() => Object.values(window.assets).every(asset => asset.loaded));
        await page.evaluate(() => window.game.draw());
        console.log(`${name}: assets ready`);
        await page.screenshot({ path: path.join(output, `${name}-desktop-start.png`) });
        await page.getByRole("button", { name: "Hard", exact: true }).click();
        assert.equal(await page.evaluate(() => game.difficulty.name), "Hard");
        await page.getByRole("button", { name: "Normal", exact: true }).click();
        await page.getByRole("button", { name: "开始出击", exact: true }).click();
        assert.equal(await page.evaluate(() => game.state), "playing");
        const positions = [];
        for (const hz of [30, 60, 120, 144]) {
          await page.evaluate(() => game.restart());
          await page.keyboard.down("w");
          await page.evaluate(hz => window.__advance(1000, hz), hz);
          await page.keyboard.up("w");
          positions.push(await page.evaluate(() => game.player.y));
        }
        assert.ok(Math.max(...positions) - Math.min(...positions) < 0.01, `${name}: inconsistent movement: ${positions}`);
        const pointerChecks = await page.evaluate(() => {
          game.restart();
          const original = { x: game.player.x, y: game.player.y };
          const canvas = game.canvas;
          const rect = canvas.getBoundingClientRect();
          const send = (type, id, x, y) => canvas.dispatchEvent(new PointerEvent(type, {
            pointerId: id, pointerType: "touch", button: 0, bubbles: true,
            clientX: rect.x + x * rect.width, clientY: rect.y + y * rect.height
          }));
          send("pointerdown", 7, 0.7, 0.8);
          window.__advance(100);
          const noJump = game.player.x === original.x && game.player.y === original.y;
          send("pointerdown", 8, 0.1, 0.1);
          send("pointerup", 8, 0.1, 0.1);
          const retained = input.pointerActive && input.pointerId === 7;
          send("pointermove", 7, 0.5, 0.8);
          window.__advance(300);
          const moved = game.player.x < original.x - 50;
          send("lostpointercapture", 7, 0.5, 0.8);
          const released = !input.pointerActive;
          game.restart();
          return { noJump, retained, moved, released };
        });
        assert.ok(Object.values(pointerChecks).every(Boolean), JSON.stringify(pointerChecks));
        await page.keyboard.down("Space");
        await page.evaluate(() => window.__advance(500));
        await page.keyboard.up("Space");
        assert.ok(await page.evaluate(() => game.playerBullets.length > 0));
        await page.evaluate(() => { game.player.addShield(); game.activateUltimate(); });
        await page.keyboard.press("p");
        const frozen = await page.evaluate(() => [game.time, game.frame, game.player.shieldUntil, game.ultimateReadyAt]);
        await page.evaluate(() => {
          window.__advance(8000);
          window.dispatchEvent(new KeyboardEvent("keydown", { key: "p", repeat: true }));
        });
        assert.deepEqual(await page.evaluate(() => [game.time, game.frame, game.player.shieldUntil, game.ultimateReadyAt]), frozen);
        assert.equal(await page.evaluate(() => game.state), "paused");
        await page.getByRole("button", { name: "继续战斗", exact: true }).click();
        await page.evaluate(() => window.__advance(20));
        assert.equal(await page.evaluate(() => game.state), "playing");
        const combat = await page.evaluate(() => {
          game.restart();
          game.score = 2500;
          game.checkLevelUp();
          game.spawnEnemy();
          const boss = game.enemies.find(enemy => enemy.type === "boss");
          const normal = new Enemy(game, "normal", 120, 220);
          game.enemies.push(normal);
          game.enemyBullets.push(new EnemyBullet(100, 400, 0, 2));
          const before = game.score;
          game.activateUltimate();
          game.cleanup();
          const result = { boss: !!boss && !boss.dead, enemies: game.enemies.length,
            bullets: game.enemyBullets.length, gain: game.score - before, expected: normal.score };
          boss.damage(boss.hp);
          const afterKill = game.score;
          boss.damage(1);
          result.doubleScore = game.score !== afterKill;
          const shots = [];
          for (let level = 1; level <= 5; level++) {
            game.player.weaponLevel = level;
            game.player.lastShot = -1000;
            game.playerBullets.length = 0;
            game.player.shoot(game.time);
            shots.push(game.playerBullets.length);
          }
          result.shots = shots;
          game.enemies.length = 0;
          game.playerBullets.length = 0;
          game.player.lives = 1;
          game.player.invincibleUntil = 0;
          game.player.shieldUntil = 0;
          game.enemyBullets = [new EnemyBullet(game.player.x, game.player.y, 0, 0)];
          game.powerUps = [new PowerUp(game.player.x, game.player.y, "life")];
          game.handleCollisions();
          result.death = game.state === "gameover" && game.player.lives === 0;
          game.restart();
          game.score = 100;
          game.highScore = 0;
          game.player.lives = 1;
          const lethalBoss = new Enemy(game, "boss", game.player.x, game.player.y);
          lethalBoss.hp = 1;
          game.enemies = [lethalBoss];
          game.handleCollisions();
          result.lethalBossRecord = game.state === "gameover" && game.score === 700 && game.highScore === 700;
          game.draw();
          return result;
        });
        assert.equal(combat.boss, true);
        assert.equal(combat.enemies, 1);
        assert.equal(combat.bullets, 0);
        assert.equal(combat.gain, combat.expected);
        assert.equal(combat.doubleScore, false);
        assert.deepEqual(combat.shots, [1, 2, 3, 5, 7]);
        assert.equal(combat.death, true);
        assert.equal(combat.lethalBossRecord, true);
        await page.getByRole("button", { name: "再次出击", exact: true }).click();
        await page.evaluate(() => {
          game.level = 5;
          game.bossLevelSpawned = 5;
          game.score = 2050;
          game.player.weaponLevel = 5;
          game.player.y = 570;
          game.player.shieldUntil = game.time + 5000;
          game.enemies = [new Enemy(game, "boss", 240, 190),
            ...["normal", "fast", "heavy", "elite"].map((type, i) => new Enemy(game, type, 62 + i * 117, 340))];
          game.bossActive = true;
          game.powerUps = [new PowerUp(90, 455, "weapon"), new PowerUp(380, 460, "life")];
          game.enemyBullets = [new EnemyBullet(180, 410, 0.5, 2), new EnemyBullet(280, 425, -0.5, 2)];
          game.player.lastShot = -1000;
          game.player.shoot(game.time);
          game.draw();
        });
        await page.screenshot({ path: path.join(output, `${name}-desktop-combat.png`) });
        await page.locator(".game-shell").screenshot({ path: path.join(output, `${name}-combat.png`) });
        for (const [label, viewport] of [
          ["mobile", { width: 390, height: 844 }], ["small", { width: 320, height: 568 }],
          ["landscape", { width: 844, height: 390 }], ["short-desktop", { width: 1024, height: 500 }]
        ]) {
          await page.setViewportSize(viewport);
          await page.evaluate(() => { window.__advance(100); game.resize(); game.reset(); game.state = "start"; game.draw(); });
          const layout = await page.evaluate(() => {
            const shell = document.querySelector(".game-shell").getBoundingClientRect();
            const launch = document.getElementById("launchButton").getBoundingClientRect();
            return { x: shell.x, y: shell.y, right: shell.right, bottom: shell.bottom,
              launchBottom: launch.bottom, launchTop: launch.top, shellBottom: shell.bottom };
          });
          assert.ok(layout.x >= -1 && layout.y >= -1 && layout.right <= viewport.width + 1 && layout.bottom <= viewport.height + 1);
          assert.ok(layout.launchBottom < layout.shellBottom && layout.launchTop >= layout.y);
          await page.screenshot({ path: path.join(output, `${name}-${label}-start.png`) });
          await page.getByRole("button", { name: "开始出击", exact: true }).click();
          await page.evaluate(() => game.draw());
          const box = await page.locator("canvas").boundingBox();
          await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.75);
          await page.mouse.down();
          await page.mouse.move(box.x + box.width * 0.65, box.y + box.height * 0.6);
          await page.evaluate(() => window.__advance(300));
          await page.mouse.up();
          assert.ok(await page.evaluate(() => game.playerBullets.length > 0));
          await page.evaluate(() => game.draw());
          await page.getByRole("button", { name: "PAUSE", exact: true }).click();
          await page.evaluate(() => game.draw());
          assert.equal(await page.evaluate(() => game.state), "paused");
          await page.getByRole("button", { name: "RESUME", exact: true }).click();
          await page.evaluate(() => {
            window.dispatchEvent(new Event("blur"));
            game.draw();
          });
          assert.equal(await page.evaluate(() => game.state), "paused");
        }
        const fallback = await context.newPage();
        await fallback.route("**/images/**", route => route.abort());
        await fallback.addInitScript(() => {
          Object.defineProperty(window, "localStorage", { get() { throw new Error("Storage blocked"); } });
          Object.defineProperty(window, "PointerEvent", { value: undefined });
          CanvasRenderingContext2D.prototype.roundRect = undefined;
        });
        fallback.on("pageerror", error => errors.push(error.message));
        await fallback.goto(url);
        await fallback.waitForFunction(() => Object.values(window.assets).every(asset => asset.error));
        await fallback.evaluate(() => game.draw());
        await fallback.getByRole("button", { name: "开始出击", exact: true }).click();
        const touch = await fallback.evaluate(() => {
          const canvas = document.getElementById("gameCanvas");
          const rect = canvas.getBoundingClientRect();
          const original = { x: game.player.x, y: game.player.y };
          const finger = { identifier: 7, clientX: rect.x + rect.width * 0.7, clientY: rect.y + rect.height * 0.8 };
          const send = (type, touches, changedTouches) => {
            const event = new Event(type, { cancelable: true });
            Object.defineProperties(event, { touches: { value: touches }, changedTouches: { value: changedTouches } });
            canvas.dispatchEvent(event);
          };
          send("touchstart", [finger], [finger]);
          window.__advance(100);
          const noJump = Math.abs(game.player.x - original.x) < 1 && Math.abs(game.player.y - original.y) < 4;
          finger.clientX -= 50;
          send("touchmove", [finger], [finger]);
          window.__advance(300);
          const moved = game.player.x < original.x - 10;
          send("touchend", [], [finger]);
          const released = !input.pointerActive;
          game.draw();
          const pixels = game.ctx.getImageData(0, 0, game.canvas.width, game.canvas.height).data;
          let lit = 0;
          for (let i = 0; i < pixels.length; i += 4) if (pixels[i] + pixels[i + 1] + pixels[i + 2] > 100) lit++;
          return { noJump, moved, released, shots: game.playerBullets.length, lit };
        });
        assert.ok(touch.noJump && touch.moved && touch.released && touch.shots > 0 && touch.lit > 1000, JSON.stringify(touch));
        await fallback.screenshot({ path: path.join(output, `${name}-fallback.png`) });
        assert.deepEqual(errors, [], `${name}: browser exceptions`);
        reports.push({ engine: name, positions, pointerChecks, combat, fallback: touch, errors });
        await fs.writeFile(path.join(output, "report.json"), JSON.stringify(reports, null, 2));
        console.log(`${name}: all checks passed`);
        await context.close();
      } catch (error) {
        console.error(`${name}: ${error.message}`);
        throw error;
      } finally { await bounded(browser.close(), `${name}: close browser`, 5000); }
    }
    await fs.writeFile(path.join(output, "report.json"), JSON.stringify(reports, null, 2));
    console.log(JSON.stringify(reports, null, 2));
    console.log(`Passed ${reports.map(report => report.engine).join(" and ")} game checks. Screenshots: ${output}`);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
