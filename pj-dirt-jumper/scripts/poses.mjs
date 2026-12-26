// Close-up sheet of every trick and both wheelies, for art review: node scripts/poses.mjs. Needs the dev server.
import { chromium } from "playwright-core";
import { readdirSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
const root = join(homedir(), ".cache/ms-playwright"),
  dir = readdirSync(root).filter((d) => /^chromium-\d+$/.test(d)).sort().at(-1);
mkdirSync("smoke-out", { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? join(root, dir, "chrome-linux64/chrome"), args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }),
  page = await browser.newPage({ viewport: { width: 420, height: 380 } });
page.on("pageerror", (e) => console.log("page error", e.message));
await page.goto("http://127.0.0.1:5200/?seed=1&autopilot&closeup");
await page.waitForFunction(() => window.game?.rider.distance > 1);
await page.addStyleTag({ content: ".hud{display:none}" });
const tricks = await page.evaluate(async () => (await import("/src/sim/tricks.ts")).TRICKS.map((t) => t.id)),
  shots = [...tricks, "wheelie", "nose-wheelie"];
for (const [i, id] of shots.entries()) {
  await page.evaluate(([i, wheelie]) => {
    const g = window.game;
    g.reset();
    g.launchRocket = () => {};
    const r = g.rider, x = 40, y = g.gen.track.heightAt(x) + (wheelie ? 0 : 3);
    // Hold the pose still: the sim is skipped while PJ is in a made-up state.
    Object.assign(r, { state: "posing", x, y, wheelie, tilt: 0.6, trick: wheelie ? -1 : i, trickBlend: wheelie ? 0 : 1 });
    r.pitch = wheelie ? g.gen.track.angleAt(x) + wheelie * 0.6 * 0.96 : 0;
    g.prev = { x: r.x, y: r.y, pitch: r.pitch };
    g.cam.update = () => { const c = g.stage.camera; c.position.set(r.x + 0.6, r.y + 2.1, 8.6); c.lookAt(r.x + 0.1, r.y + 1.5, 0); };
  }, [i, id === "wheelie" ? 1 : id === "nose-wheelie" ? -1 : 0]);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `smoke-out/pose-${id}.png` });
}
await browser.close();
console.log("poses in smoke-out/pose-*.png");
