// Emulated-phone checks with real touch events: node scripts/mobile.mjs. Needs the dev server running.
// For each device: title fits and taps start; the pump pad, flip buttons and TRICK button respond to touch; HUD
// controls stay on screen without overlapping; the results screen's buttons work; no page errors.
import { chromium, devices } from "playwright-core";
import { readdirSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
const root = join(homedir(), ".cache/ms-playwright"),
  dir = readdirSync(root).filter((d) => /^chromium-\d+$/.test(d)).sort().at(-1);
mkdirSync("smoke-out", { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? join(root, dir, "chrome-linux64/chrome"), args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ALL = ["iPhone SE", "iPhone 14", "iPhone 14 landscape", "Pixel 7", "Pixel 7 landscape", "Galaxy S9+ landscape", "iPad (gen 7)"],
  // Name devices to check only those, so groups can run side by side: node scripts/mobile.mjs "Pixel 7" "iPhone SE"
  DEVICES = process.argv.length > 2 ? process.argv.slice(2) : ALL,
  problems = [],
  sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (const name of DEVICES) {
  const { defaultBrowserType: _, ...device } = devices[name],
    context = await browser.newContext(device),
    page = await context.newPage(),
    cdp = await context.newCDPSession(page),
    slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    fail = (msg) => problems.push(`${name}: ${msg}`);
  page.on("pageerror", (e) => fail(`page error ${e.message}`));
  const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
  const center = async (sel) => {
    const b = await page.locator(sel).first().boundingBox();
    return b && { ...b, x: b.x + b.width / 2, y: b.y + b.height / 2, top: b.y };
  };
  // A finger tap (touch start + end) at an element's centre; the pulsing buttons never count as "stable" for page.tap.
  const tapOn = async (sel) => {
    const c = await center(sel);
    if (!c) return fail(`${sel} not visible to tap`);
    await touch("touchStart", c.x, c.y);
    await sleep(60);
    await touch("touchEnd");
  };
  await page.goto("http://127.0.0.1:5200/?seed=20260922");
  await sleep(1500);
  // Layout: no sideways scroll, and the start button is on screen and thumb-sized.
  const vp = page.viewportSize();
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) fail("page scrolls sideways");
  if (!(await page.evaluate(() => matchMedia("(pointer:coarse)").matches))) fail("not treated as a touch screen");
  const start = await center("[data-start]");
  if (!start || start.top + start.height > vp.height || start.height < 44) fail(`start button off screen or too small ${JSON.stringify(start)}`);
  await page.screenshot({ path: `smoke-out/mobile-${slug}-title.png` });
  await tapOn("[data-start]");
  await sleep(600);
  if ((await page.evaluate(() => window.game.mode)) !== "play") fail("tapping SEND IT didn't start a run");
  // Keep the controls test deterministic: no surprise Pikeminnow Rocket rides (they take over PJ).
  // Restarting a run allows rockets again, so keep them off after every reset too.
  await page.evaluate(() => {
    const g = window.game, reset = g.reset.bind(g);
    g.reset = (...args) => { reset(...args); g.rocketAt = 1e9; };
    g.rocketAt = 1e9;
  });
  // Any leftover hyperspace (e.g. a rocket from the title's demo ride) must be gone once the run starts.
  if (await page.evaluate(() => getComputedStyle(document.querySelector(".warp")).opacity !== "0" || document.querySelector("canvas").style.filter !== "")) fail("hyperspace effect still on after starting a run");
  // HUD: every control on screen, pad circle and trick button don't overlap each other or the stats.
  const rects = await page.evaluate(() =>
    Object.fromEntries(
      [
        ["stats", ".stats"],
        ["score", ".topright"],
        ["flow", ".flow"],
        ["pad", ".pad i"],
        ["trick", ".tricks"],
        ["flips", ".flips"],
        ["tip", ".tip"],
        ["song", ".nowplaying"],
      ].map(([k, sel]) => {
        const r = document.querySelector(sel).getBoundingClientRect();
        return [k, { x: r.x, y: r.y, w: r.width, h: r.height }];
      }),
    ),
  );
  const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  for (const [k, r] of Object.entries(rects)) if (r.w && (r.x < -1 || r.y < -1 || r.x + r.w > vp.width + 1 || r.y + r.h > vp.height + 1)) fail(`${k} off screen ${JSON.stringify(r)}`);
  for (const [a, b] of [
    ["pad", "trick"],
    ["pad", "flips"],
    ["flips", "trick"],
    ["flips", "flow"],
    ["flips", "stats"],
    ["flips", "tip"],
    ["flips", "song"],
    ["stats", "score"],
    ["tip", "score"],
    ["flow", "trick"],
    ["tip", "stats"],
    ["tip", "flow"],
    ["tip", "song"],
  ])
    if (rects[a].w && rects[b].w && overlap(rects[a], rects[b])) fail(`${a} overlaps ${b}`);
  // Waits for the game to respond (up to 4 s), however slowly the emulator draws.
  const responds = (check, arg = null) => page.waitForFunction(check, arg, { timeout: 4000 }).then(() => true, () => false);
  // Touch: hold the pad to pump (preload charges), let go; hold a flip button while airborne to spin; mash TRICK.
  const padAt = { x: vp.width * 0.25, y: vp.height * 0.6 };
  await touch("touchStart", padAt.x, padAt.y);
  await responds(() => window.game.rider.pump || window.game.rider.state !== "riding");
  const held = await page.evaluate(() => ({ pump: window.game.rider.pump, preload: window.game.rider.preload, state: window.game.rider.state }));
  await touch("touchEnd");
  if (held.state === "riding" && !(held.pump || held.preload > 0)) fail(`holding the pad didn't pump ${JSON.stringify(held)}`);
  // Air controls, tested from a fresh launch each time so the (slow, software-rendered) emulator's timing can't miss them.
  const launch = () => page.evaluate(() => {
    const r = window.game.rider;
    Object.assign(r, { state: "air", y: r.y + 3, vx: 10, vy: 9, airTime: 0, omega: 0, spun: 0, flips: 0, trick: -1, trickBlend: 0, airTricks: [], popped: true });
  });
  const back = await center("[data-flip]"),
    front = await center("[data-flip]:nth-child(2)");
  if (back.width < 56 || front.width < 56) fail(`flip buttons too small ${back.width}`);
  let spun = true;
  for (const [b, dir] of [[back, 1], [front, -1]]) {
    await launch();
    await touch("touchStart", b.x, b.y);
    spun &&= await responds((d) => window.game.rider.omega * d > 1, dir);
    await touch("touchEnd");
  }
  // Swiping the pump thumb sideways no longer does anything but pump or dive.
  await launch();
  await touch("touchStart", padAt.x, padAt.y);
  await touch("touchMove", padAt.x - 90, padAt.y);
  await responds(() => window.game.rider.airTime > 0.2);
  if (await page.evaluate(() => window.game.hud.lean !== 0)) fail("swiping the pump pad still flips");
  await touch("touchEnd");
  await launch();
  const g = await center("[data-trick]");
  if (g.width < 90) fail(`trick button too small ${g.width}`);
  const tapTrick = async () => {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: g.x, y: g.y, id: 2 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  // Taps shorter than a frame still count, and mashing moves on to new tricks.
  await tapTrick();
  const tricked = await responds(() => window.game.rider.airTricks.length === 1);
  await launch();
  for (let i = 0; i < 6; i++) await tapTrick();
  if (!(await responds(() => new Set(window.game.rider.airTricks.map((t) => t.id)).size >= 2))) fail("mashing didn't move on to another trick");
  // Two thumbs: flipping and tricks at once.
  const b = back;
  await launch();
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: b.x, y: b.y, id: 1 }, { x: g.x, y: g.y, id: 2 }] });
  if (!(await responds(() => window.game.rider.trick >= 0 && window.game.rider.omega > 1))) fail("flip and trick buttons don't work together");
  await touch("touchEnd");
  // The cast: next to a target the button appears, clear of everything else; without Flow it does nothing, with it PJ is thrown.
  const aim = (flow) => page.evaluate((flow) => {
    const g = window.game;
    g.reset();
    g.gen.ensure(2500);
    const j = g.gen.track.jumps.find((j) => j.target && j.landX - j.lipX > 14), t = j.target;
    Object.assign(g.rider, { state: "air", x: t.x - 8, y: t.y - 3, vx: 3, vy: 5, airTime: 0.3, lipX: j.lipX, popped: true });
    g.score.flow = flow;
    g.cam.snap();
  }, flow);
  await aim(5);
  if (!(await responds(() => document.querySelector(".cast.show")))) fail("no cast button beside a target");
  const cast = await page.evaluate(() => Object.fromEntries([".cast", ".pad i", ".tricks", ".flips", ".flow", ".stats", ".topright"].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [s, { x: r.x, y: r.y, w: r.width, h: r.height }]; })));
  for (const [s, r] of Object.entries(cast)) if (s !== ".cast" && overlap(cast[".cast"], r)) fail(`cast button overlaps ${s}`);
  if (cast[".cast"].w < 64 || cast[".cast"].x < 0 || cast[".cast"].x + cast[".cast"].w > vp.width) fail(`cast button small or off screen ${JSON.stringify(cast[".cast"])}`);
  await page.screenshot({ path: `smoke-out/mobile-${slug}-cast.png` });
  const castAt = { x: cast[".cast"].x + cast[".cast"].w / 2, y: cast[".cast"].y + cast[".cast"].h / 2 };
  for (const [flow, thrown] of [[0, false], [5, true]]) {
    await aim(flow);
    // Past the free first one.
    await page.evaluate(() => (window.game.castBefore = true));
    await responds(() => document.querySelector(".cast.show"));
    await touch("touchStart", castAt.x, castAt.y);
    await touch("touchEnd");
    const slung = thrown ? await responds(() => window.game.rider.slung) : (await sleep(250), await page.evaluate(() => window.game.rider.slung));
    if (slung !== thrown) fail(`casting with ${flow} Flow ${thrown ? "didn't throw" : "threw"} PJ`);
    if (thrown && (await page.evaluate(() => window.game.score.flow)) !== 4) fail("a cast didn't cost 1 Flow");
  }
  // Riding: the back button wheelies, the pump thumb never does.
  const roll = () => page.evaluate(() => { const g = window.game; g.reset(); Object.assign(g.rider, { x: 26, v: 9 }); });
  await roll();
  await touch("touchStart", padAt.x, padAt.y);
  if (await page.evaluate(() => window.game.rider.wheelie !== 0)) fail("a still thumb started a wheelie");
  await touch("touchEnd");
  await roll();
  await touch("touchStart", back.x, back.y);
  if (!(await responds(() => window.game.rider.wheelie === 1))) fail("the back button didn't wheelie while riding");
  await touch("touchEnd");
  // A flip button still held on touchdown must not turn into a wheelie.
  await roll();
  await page.evaluate(() => { const r = window.game.rider; Object.assign(r, { state: "air", y: r.y + 60, vx: 9, vy: 0, airTime: 0.3, omega: 0, spun: 0, popped: false }); });
  await touch("touchStart", back.x, back.y);
  if (!(await responds(() => window.game.rider.omega > 1))) fail("the held flip never started");
  // Only now, with the button surely down, set PJ just above the dirt and level with it.
  await page.evaluate(() => { const g = window.game, r = g.rider, t = g.gen.track; Object.assign(r, { x: 26, y: t.heightAt(26) + 0.05, pitch: t.angleAt(26), vx: 9, vy: -2, omega: 0, spun: 0, flips: 0 }); });
  if (await responds(() => window.game.rider.state === "riding")) {
    await sleep(300);
    if (await page.evaluate(() => window.game.rider.wheelie !== 0)) fail("a flip held through landing became a wheelie");
  } else fail("the held-flip landing never touched down");
  await touch("touchEnd");
  // The held pump thumb dives; a held flip button must not.
  const fall = async (flip) => {
    // A fresh run each time: PJ may have ridden on and crashed since the last check.
    await page.evaluate(() => {
      const g = window.game;
      g.reset();
      Object.assign(g.rider, { state: "air", y: g.rider.y + 150, vx: 10, vy: 0, airTime: 0.3, popped: true });
    });
    const at = flip ? back : padAt;
    await touch("touchStart", at.x, at.y);
    await responds((f) => (f ? Math.abs(window.game.rider.omega) > 1 : window.game.rider.pump), flip);
    // Timed by the game's own clock, so slow drawing can't spoil it.
    const from = await page.evaluate(() => ({ t: window.game.rider.airTime, vy: window.game.rider.vy }));
    await responds((t) => window.game.rider.airTime > t + 0.3, from.t);
    const g = await page.evaluate(({ t, vy }) => (vy - window.game.rider.vy) / (window.game.rider.airTime - t), from);
    if (!Number.isFinite(g)) console.log(name, "no air to measure:", JSON.stringify(from), await page.evaluate(() => { const g = window.game, r = g.rider; return JSON.stringify({ state: r.state, air: r.airTime, x: r.x, y: r.y, pump: r.pump, clock: g.clock, rocket: g.rocket.active, mode: g.mode, log: g.log.slice(-6) }); }));
    await touch("touchEnd");
    return g;
  };
  const dive = await fall(false), flip = await fall(true);
  if (!(dive > 13)) fail(`holding the pad in the air didn't dive (gravity ${dive})`);
  if (!(flip < 10)) fail(`flipping dived too (gravity ${flip})`);
  // The first crash is a snag: PJ tumbles, then rides on with no results screen; restarting mid-tumble is clean.
  await page.evaluate(() => window.game.reset());
  await sleep(700);
  await page.evaluate(() => window.game.crash(false));
  await sleep(500);
  await page.screenshot({ path: `smoke-out/mobile-${slug}-snag.png` });
  await page.waitForFunction(() => ["riding", "air"].includes(window.game.rider.state), null, { timeout: 20000 }).catch(() => fail("never got back on after a snag"));
  if (await page.locator("[data-end]:not(.hidden)").count()) fail("a snag showed the results screen");
  if (!(await page.locator(".snagline.show").count())) fail("no frayed-line warning after a snag");
  await sleep(500);
  const seen = await page.evaluate(() => { const g = window.game, p = g.screen(g.rider.x, g.rider.y); return p.x > 0 && p.x < innerWidth && p.y > 0 && p.y < innerHeight; });
  if (!seen) fail("PJ is off screen after getting back on");
  await page.screenshot({ path: `smoke-out/mobile-${slug}-remount.png` });
  await page.evaluate(() => { const g = window.game; g.reset(); g.crash(false); g.reset(); });
  await sleep(1500);
  if (await page.evaluate(() => window.game.snags.left > 0 || window.game.riderView.yard)) fail("restarting mid-tumble left the tumble behind");
  // A high line, so the art can be reviewed.
  await page.evaluate(() => {
    const g = window.game; g.reset(); g.gen.ensure(4000);
    const j = g.gen.track.jumps.find((j) => j.deck), r = g.rider;
    Object.assign(r, { x: j.deck.x0 + 2, deck: j.deck, v: 12, state: "riding" }); g.cam.snap();
  });
  await sleep(350);
  await page.screenshot({ path: `smoke-out/mobile-${slug}-highline.png` });
  await page.evaluate(() => { window.game.reset(); });
  await launch();
  await sleep(250);
  await page.screenshot({ path: `smoke-out/mobile-${slug}-air.png` });
  await page.evaluate(() => window.game.reset());
  await sleep(200);
  const fps = await page.evaluate(
    () =>
      new Promise((done) => {
        let n = 0;
        const t0 = performance.now(),
          tick = () => (++n < 30 ? requestAnimationFrame(tick) : done(Math.round((30 * 1000) / (performance.now() - t0))));
        requestAnimationFrame(tick);
      }),
  );
  console.log(`${name}: ${fps} fps in the software-rendered emulator`);
  if (!spun) fail("the flip buttons didn't spin PJ both ways");
  if (!tricked) fail("the TRICK button never did a trick in the air");
  await page.screenshot({ path: `smoke-out/mobile-${slug}-play.png` });
  // Results: crash, then the buttons must be on screen and SEND IT AGAIN must restart.
  const before = await page.evaluate(() => ({ state: window.game.rider.state, ended: window.game.ended }));
  await page.evaluate(() => window.game.crash());
  await page.waitForSelector("[data-end]:not(.hidden)", { timeout: 30000 }).catch(() => {});
  await sleep(400);
  const again = await center("[data-again]"),
    menu = await center("[data-menu]");
  if (!again) fail(`no results screen (before crash: ${JSON.stringify(before)})`);
  else if (again.top + again.height > vp.height || again.height < 44) fail(`SEND IT AGAIN off screen or small ${JSON.stringify(again)}`);
  if (!menu || menu.top + menu.height > vp.height) fail(`MENU off screen ${JSON.stringify(menu)}`);
  await page.screenshot({ path: `smoke-out/mobile-${slug}-end.png` });
  await tapOn("[data-again]");
  await sleep(500);
  if (await page.evaluate(() => window.game.rider.state === "bailed")) fail("SEND IT AGAIN didn't restart");
  await context.close();
  console.log(`${name}: done`);
}
await browser.close();
console.log(problems.length ? `\nPROBLEMS:\n${problems.join("\n")}` : "\nmobile OK — smoke-out/mobile-*.png");
