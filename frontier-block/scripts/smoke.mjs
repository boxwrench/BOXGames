// Plays scripted moments in a real browser and checks they work: npm run smoke [play|powers] [device names]. Needs the dev server
// (npx vite --port 5300). Screenshots go to smoke-out/. CHROMIUM_PATH overrides the Playwright browser.
import { chromium, devices } from "playwright-core";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
const root = join(homedir(), ".cache/ms-playwright"),
  dir = existsSync(root) && readdirSync(root).filter((d) => /^chromium-\d+$/.test(d)).sort().at(-1),
  args = process.argv.slice(2),
  // "play" or "powers" runs just that half, so the two can go side by side.
  half = ["play", "powers"].includes(args[0]) ? args.shift() : "",
  names = args.length ? args : ["desktop", "iPhone SE", "iPhone 14", "Pixel 7 landscape"],
  // The boss fight runs on a clock, so play at real speed on a graphics card when there is one.
  gpu = existsSync("/dev/dri") && !process.env.SOFTWARE,
  problems = [];
mkdirSync("smoke-out", { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? join(root, dir, "chrome-linux64/chrome"), args: gpu ? ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
for (const name of names) {
  const { defaultBrowserType: _, ...device } = name === "desktop" ? { viewport: { width: 1280, height: 720 } } : devices[name],
    page = await (await browser.newContext({ ...device, deviceScaleFactor: 1 })).newPage(),
    slug = name.toLowerCase().replace(/\W+/g, "-"),
    fail = (m) => problems.push(`${name}: ${m}`),
    // Software rendering is slow, so play at a low resolution and sharpen up only for the pictures.
    sharp = (ratio) => page.evaluate((r) => { const g = window.game; g.quality.ratio = r; g.renderer.setPixelRatio(r); g.air.key.castShadow = r === 1; g.resize(); g.renderer.shadowMap.needsUpdate = true; g.composer.render(); }, ratio),
    shot = async (what) => {
      await sharp(1);
      await page.screenshot({ path: `smoke-out/${slug}-${what}.png` });
      await sharp(gpu ? 1 : 0.35);
    },
    // Waits on game state, however slowly the software renderer draws.
    until = (what, check, arg) => page.waitForFunction(check, arg, { timeout: 15000 }).catch(() => fail(what));
  page.on("pageerror", (e) => fail(e.message));
  page.on("response", (r) => r.status() >= 400 && fail(`${r.status()} ${r.url()}`));
  await page.goto("http://127.0.0.1:5300/?block=7");
  await until("no portraits", () => document.querySelectorAll(".portrait[src]").length === 5);
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) fail("menu scrolls sideways");
  await shot("menu");
  await sharp(gpu ? 1 : 0.35);
  await page.locator("#start").click();
  await until("PLAY didn't start a round", () => window.game.round.state === "playing");
  // No surprises while things are being measured.
  await page.evaluate(() => {
    Object.assign(window.game, { spawnDrone() {}, pause() {} });
    window.game.quality.frame = () => false;
  });
  if (half !== "powers") {
  // Someone who only finds the big button still gets to break something.
  await page.evaluate(() => (window.game.attackHeld = true));
  await until("holding SMASH from the start hit nothing", () => window.game.round.score > 0);
  await page.evaluate(() => { const g = window.game; g.attackHeld = false; g.reset(7); g.start(); });
  // Everything on screen, nothing on top of anything else.
  const clashes = await page.evaluate(() => {
    window.game.onBoss(5, 10);
    const boxes = ["#score", "#timer", "#sound", "#pause", "#wave", "#buildings", "#rage", "#grab", "#stomp", "#smash", "#joystick", "#boss"].map((s) => [s, document.querySelector(s).getBoundingClientRect()]).filter(([, r]) => r.width),
      out = boxes.filter(([, r]) => r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight).map(([s]) => `${s} off screen`);
    boxes.forEach(([a, p], i) => boxes.slice(i + 1).forEach(([b, q]) => p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom && out.push(`${a} overlaps ${b}`)));
    window.game.onBoss(0, 0);
    return out;
  });
  clashes.forEach(fail);
  if (device.hasTouch) {
    const cdp = await page.context().newCDPSession(page),
      touch = (type, points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points }),
      { width, height } = page.viewportSize(),
      a = { x: width * 0.2, y: height * 0.7, id: 1 },
      b = await page.locator("#smash").boundingBox();
    await touch("touchStart", [a]);
    await touch("touchMove", [{ ...a, x: a.x + 60 }]);
    await until("dragging the left side didn't move", () => Math.hypot(window.game.monster.root.position.x, window.game.monster.root.position.z) > 0.5);
    await touch("touchStart", [{ ...a, x: a.x + 60 }, { x: b.x + b.width / 2, y: b.y + b.height / 2, id: 2 }]);
    await until("couldn't move and smash together", () => window.game.attackHeld && window.game.stick.x > 0.9);
    await touch("touchEnd", []);
    await until("letting go didn't stop", () => !window.game.attackHeld && window.game.stick.length() === 0);
  }
  // A softened row goes down like dominoes: one hit, four buildings.
  await page.evaluate(() => {
    const g = window.game;
    g.reset(7);
    g.start();
    g.dominoRow = [0, 4, 8, 12].find((s) => g.block.buildings.slice(s, s + 4).every((b) => b.kind !== "gas" && b.floors > 2)) ?? 8;
    const row = g.block.buildings.slice(g.dominoRow, g.dominoRow + 4);
    row.forEach((b) => (b.health = 1));
    g.monster.root.position.set(row[0].x - 3.4, 0, row[0].z);
    g.monster.root.rotation.y = Math.PI / 2;
    g.smash();
  });
  await until("the building never toppled", () => window.game.block.buildings.some((b) => b.topple && b.topple.t > 0.7 && b.topple.t < 1));
  await shot("topple");
  const expected = await page.evaluate(() => { const g = window.game; return g.block.buildings.slice(g.dominoRow, g.dominoRow + 4).every((b) => b.kind !== "gas" && b.floors > 2) ? 4 : 2; });
  await until(`no ${expected}-building domino chain`, (n) => window.game.round.dominoes >= n, expected);
  await shot("domino");
  // Sutro Tower: arrives, stamps, and falls to a dropped building and fists.
  await page.evaluate(() => {
    const g = window.game;
    g.reset(7);
    g.start();
    g.round.wave = 2;
    g.round.seconds = 90;
    g.spawnBlock();
    g.bossIn = 0.1;
  });
  await until("Sutro Tower never landed", () => window.game.boss && window.game.boss.phase !== "arrive");
  // Skip the stroll across town, which takes an age in software rendering.
  await page.evaluate(() => { const { boss, monster } = window.game, p = monster.root.position; boss.at.set(p.x + 5.5, 0, p.z); });
  await until("Sutro Tower never aimed a stamp", () => window.game.boss?.phase === "windup");
  await page.waitForTimeout(400);
  await shot("boss");
  await until("the stamp didn't cost any time", () => window.game.hurtTime > 0);
  await page.evaluate(() => (window.game.boss.health = 3));
  await until("Sutro Tower survived everything", () => (window.game.hitBoss(1), window.game.round.bosses === 1));
  await until("Sutro Tower never fell over", () => !window.game.boss);
  }
  if (half !== "play") {
  // Every neighbourhood, and every monster's power.
  for (const [wave, id] of [[3, "astra"], [4, "gemini"], [5, "grok"], [2, "muse"], [1, "fable"]]) {
    await page.evaluate(([wave, id]) => {
      const g = window.game;
      document.querySelector(`input[value=${id}]`).click();
      g.reset(7);
      g.start();
      g.round.wave = wave;
      g.spawnBlock();
      g.block.buildings.forEach((b) => (b.rise = 0.99));
      g.air.update(99);
      g.round.rage = 100;
    }, [wave, id]);
    await page.waitForTimeout(700);
    if (wave !== 1) await shot(`district-${wave}`);
    const before = await page.evaluate(() => { const g = window.game; g.rampage(); g.smash(); return g.block.buildings.reduce((n, b) => n + b.health, 0); });
    await until(`${id}'s power hit nothing`, (n) => window.game.block.buildings.reduce((m, b) => m + b.health, 0) < n, before);
    await shot(`power-${id}`);
  }
  // The clock runs out and the report shows.
  await page.evaluate(() => (window.game.round.seconds = 0.01));
  await until("no damage report", () => !document.querySelector("#results").classList.contains("hidden"));
  await page.waitForTimeout(300);
  await shot("results");
  await page.locator("#again").click();
  await until("couldn't play again", () => window.game.round.state === "playing" && window.game.round.score === 0);
  }
  console.log(`${name}: done`);
  await page.context().close();
}
await browser.close();
console.log(problems.length ? `PROBLEMS:\n${problems.join("\n")}` : "smoke OK");
process.exitCode = problems.length ? 1 : 0;
