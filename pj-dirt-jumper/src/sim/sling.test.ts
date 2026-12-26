// Every cast, hook ride and tail flick must end in a landing PJ can ride away from.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TrackGen } from "../track/generate";
import { T } from "../tuning";
import { NO_ACTIONS, airGravity, createRider, freshAir, step, type Actions, type Rider } from "./rider";
import { botActions, stuntActions } from "./bot";
import { reelPlan, sling, slingArc, targetInReach } from "./sling";
import { troutBack } from "./trout";
const SEEDS = 60,
  DT = 1 / T.simHz;
/** Flies PJ to touchdown with the given hands, then rides the bot on for `after` seconds. */
function finish(r: Rider, g: TrackGen, hands: (r: Rider) => Actions, after = 6) {
  let grade = "",
    air = 0,
    crash = "";
  for (let i = 0; i < 12 * T.simHz && r.state === "air"; i++)
    for (const e of step(r, hands(r), g.track, DT)) {
      if (e.type === "land") (grade = e.grade), (air = r.airTime);
      if (e.type === "bail") crash = `${e.reason} at x ${r.x.toFixed(1)}`;
    }
  r.gravity = 1;
  for (let i = 0; i < after * T.simHz && !crash; i++) for (const e of step(r, botActions(r, g.track), g.track, DT)) if (e.type === "bail" || e.type === "stalled") crash = `${e.type} later at x ${r.x.toFixed(1)}`;
  return { grade, air, crash };
}
const start = (seed: number, to = 5200) => {
  const g = new TrackGen(seed),
    r = createRider();
  g.ensure(to);
  r.y = g.track.heightAt(r.x);
  return { g, r };
};
test("every cast on every trail lands clean, even holding the dive or doing tricks on the way", () => {
  let casts = 0,
    seen = 0,
    none = 0,
    later = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const { g, r } = start(seed);
    let hands = 0;
    for (let i = 0; i < 260 * T.simHz && r.x < 4600; i++) {
      step(r, botActions(r, g.track), g.track, DT);
      if (r.state !== "air" && r.state !== "riding") break;
      const target = targetInReach(g.track, r);
      // Press at different moments of the window: as it opens, or a little later.
      if (!target || target.x - r.x > [T.castReach, 5, 0, -3][hands % 4]) continue;
      seen++;
      target.used = true;
      const arc = slingArc(g.track, r.x, r.y, airGravity(r));
      // Now and then there's nowhere good to land; the game then never offers the cast.
      if (!arc) {
        none++;
        continue;
      }
      const probe = structuredClone({ ...r });
      sling(probe, arc);
      const dive = hands++ % 2,
        end = finish(probe, g, dive ? () => ({ ...NO_ACTIONS, pump: true }) : (p) => stuntActions(p, g.track));
      // The throw itself must always work; the next jump may still beat the robot once in a blue moon, as it does without casting.
      if (end.crash.includes("later")) later++;
      else assert.equal(end.crash, "", `seed ${seed}, cast at x ${r.x.toFixed(1)}`);
      assert.ok(["perfect", "buttery", "clean"].includes(end.grade), `seed ${seed}: ${end.grade}`);
      assert.ok(arc.time >= T.slingTime);
      casts++;
    }
  }
  assert.ok(none < seen * 0.03, `${none} of ${seen} targets can't be cast at`);
  assert.ok(later < casts * 0.01, `${later} of ${casts} crashed soon after`);
  assert.ok(casts > SEEDS * 5, `only ${casts} casts (${seen} seen)`);
});
test("the giant hook can lift PJ from anywhere, and the long float down lands clean", () => {
  let air = 0,
    n = 0,
    later = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const { g, r } = start(seed);
    for (let x = 200 + seed; x < 4300; x += 410) {
      const plan = reelPlan(g.track, x);
      assert.ok(plan, `seed ${seed}: no ride from x ${x}`);
      assert.ok(plan.x < x + 300, `seed ${seed}: hauled ${(plan.x - x).toFixed(0)} m from x ${x}`);
      Object.assign(r, { ...freshAir(), x: plan.x, y: plan.y, pitch: 0, gravity: T.reelGravity });
      sling(r, plan.arc);
      const end = finish(r, g, () => NO_ACTIONS);
      if (end.crash.includes("later")) later++;
      else assert.equal(end.crash, "", `seed ${seed}, hooked at x ${x}`);
      assert.ok(["perfect", "buttery"].includes(end.grade), `seed ${seed}: ${end.grade}`);
      air += end.air;
      n++;
    }
  }
  assert.ok(later < n * 0.01, `${later} of ${n} crashed soon after`);
  assert.ok(air / n > 4.5, `${(air / n).toFixed(1)} s in the air`);
});
test("the Land Trout can be ridden snout to tail at any speed, and its tail throws PJ onto a landing", () => {
  let later = 0;
  for (let seed = 1; seed <= SEEDS; seed++)
    for (const from of [320, 1500, 2700, 4200]) {
      const { g, r } = start(seed, from + 1200),
        back = troutBack(g.track, from, 40);
      assert.ok(back, `seed ${seed}: nowhere to surface`);
      for (let x = back.x0 + 4; x < back.x1; x += 0.5) {
        assert.ok(back.line.heightAt(x) > g.track.heightAt(x) + 0.3, `seed ${seed}: the trail pokes through at ${x - back.x0}`);
        assert.ok(Math.abs(back.line.slopeAt(x)) < 0.85, `seed ${seed}: slope ${back.line.slopeAt(x).toFixed(2)}`);
      }
      g.track.trout = back;
      Object.assign(r, { x: back.x0 - 0.5, y: g.track.heightAt(back.x0 - 0.5), v: [3, 9, 16, 28][seed % 4] });
      const log: string[] = [];
      for (let i = 0; i < 15 * T.simHz && !log.includes("flick"); i++) log.push(...step(r, botActions(r, g.track), g.track, DT).map((e) => e.type));
      assert.ok(log.includes("deck") && log.includes("flick"), `seed ${seed}, from ${from}: ${[...new Set(log)]} (${r.state} at ${(r.x - back.x0).toFixed(0)})`);
      const end = finish(r, g, () => NO_ACTIONS);
      if (end.crash.includes("later")) later++;
      else assert.equal(end.crash, "", `seed ${seed}, trout at ${back.x0.toFixed(0)}`);
      assert.ok(end.air >= T.slingTime * 0.9, `flicked for only ${end.air}`);
    }
  assert.ok(later <= 2, `${later} crashed soon after`);
});
test("underwater gravity is no harder to ride than dry land", () => {
  let bails = 0,
    airs = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const { g, r } = start(seed);
    // The lake comes and goes, changing over only while PJ is on the ground, as in the game.
    for (let i = 0; i < 260 * T.simHz && r.x < 4800; i++) {
      if (r.state === "riding") r.gravity = Math.floor(i / (16 * T.simHz)) % 2 ? T.lakeGravity : 1;
      const lake = r.gravity === T.lakeGravity;
      for (const e of step(r, botActions(r, g.track), g.track, DT)) {
        if (lake && e.type === "land") airs++;
        if (e.type !== "bail") continue;
        if (lake) bails++;
        Object.assign(r, { state: "riding", v: 14 });
      }
    }
  }
  assert.ok(airs > 500 && bails <= airs * 0.004, `${bails} crashes in ${airs} lake airs`);
});
