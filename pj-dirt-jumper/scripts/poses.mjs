// Close-up sheet of every grab and both wheelies, for art review: node scripts/poses.mjs. Needs the dev server.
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
for (let id = 0; id < 11; id++) {
  await page.evaluate((id) => {
    const g = window.game;
    g.reset();
    const r = g.rider, wheelie = id === 9 ? 1 : id === 10 ? -1 : 0;
    // Hold the pose still: the sim is skipped while PJ is in a made-up state.
    Object.assign(r, { state: "posing", x: 40, y: g.gen.track.heightAt(40) + (wheelie ? 0 : 2), wheelie, tilt: 0.6, grab: wheelie ? -1 : id, grabBlend: wheelie ? 0 : 1 });
    r.pitch = g.gen.track.angleAt(40) + wheelie * 0.6 * 0.96;
    g.prev = { x: r.x, y: r.y, pitch: r.pitch };
    g.cam.update = () => { const c = g.stage.camera; c.position.set(r.x + 0.8, r.y + 1.7, 4.6); c.lookAt(r.x + 0.1, r.y + 1.1, 0); };
  }, id);
  await page.waitForTimeout(330);
  await page.screenshot({ path: `smoke-out/pose-${id}.png` });
}
await browser.close();
console.log("poses in smoke-out/pose-*.png");
