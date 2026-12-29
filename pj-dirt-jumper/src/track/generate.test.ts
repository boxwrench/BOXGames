import { test } from "node:test";
import assert from "node:assert/strict";
import { TrackGen } from "./generate";
import { createRider, NO_ACTIONS, steer, step } from "../sim/rider";
import type { Deck } from "./track";
import { botActions, stuntActions } from "../sim/bot";
import { T } from "../tuning";
test("same seed builds the same trail", () => {
  const a = new TrackGen(42),
    b = new TrackGen(42);
  a.ensure(1000);
  b.ensure(1000);
  assert.deepEqual(a.track.knots, b.track.knots);
});
test("different seeds build different trails", () => {
  const a = new TrackGen(1),
    b = new TrackGen(2);
  a.ensure(500);
  b.ensure(500);
  assert.notDeepEqual(a.track.knots.slice(0, 40), b.track.knots.slice(0, 40));
});
test("ensure extends the trail past the requested distance", () => {
  const g = new TrackGen(1);
  g.ensure(750);
  assert.ok(g.track.end >= 750);
});
test("knots move forward with no cliffs and the trail descends gently", () => {
  const g = new TrackGen(9);
  g.ensure(3000);
  const k = g.track.knots;
  for (let i = 1; i < k.length; i++) {
    assert.ok(k[i].x > k[i - 1].x);
    assert.ok(Math.abs(k[i].y - k[i - 1].y) < 14, `jump in height at x=${k[i].x.toFixed(1)}`);
  }
  // Landings climb back only part of their drop (T.climbBack), so the trail descends gently, like a mountain run.
  assert.ok(k.every((p) => p.y <= 8 && p.y >= -0.1 * p.x - 25), "trail descends gently");
});
test("the first jump comes straight after the run-in", () => {
  for (const seed of [1, 2, 3]) assert.equal(new TrackGen(seed).track.sections[1].kind, "tabletop");
});
test("every run starts on a downhill run-in", () => {
  const g = new TrackGen(7);
  assert.equal(g.track.sections[0].kind, "runin");
  assert.ok(g.track.slopeAt(6) < -0.1);
});
test("sections tile the trail with no gaps", () => {
  const g = new TrackGen(3);
  g.ensure(1200);
  const s = g.track.sections;
  assert.equal(s[0].x0, 0);
  for (let i = 1; i < s.length; i++) assert.equal(s[i].x0, s[i - 1].x1);
  assert.equal(s.at(-1)!.x1, g.track.end);
});
test("the backyard mixes rollers and tabletops", () => {
  const g = new TrackGen(11);
  g.ensure(1000);
  const kinds = new Set(g.track.sections.map((s) => s.kind));
  assert.ok(kinds.has("rollers") && kinds.has("tabletop"));
});
test("the reference rider clears every jump it designs, landing on the sweet spot", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const g = new TrackGen(seed);
    g.ensure(3000);
    assert.equal(g.failures, 0, `seed ${seed}: reference rider failed`);
    for (const j of g.track.jumps.filter((j) => j.lipX < 2900)) {
      const land = g.landings.find((l) => l.lipX === j.lipX);
      assert.ok(land, `seed ${seed}: no landing for lip ${j.lipX.toFixed(1)}`);
      assert.ok(Math.abs(land.x - j.landX) < 0.6, `seed ${seed}: landed ${land.x.toFixed(2)} vs ${j.landX.toFixed(2)}`);
      assert.ok(land.grade === "perfect" || land.grade === "buttery", `seed ${seed}: ${land.grade}`);
    }
  }
});
test("later tiers bring bigger features", () => {
  const g = new TrackGen(5);
  g.ensure(5000);
  const kindsIn = (a: number, b: number) => new Set(g.track.sections.filter((s) => s.x0 >= a && s.x0 < b).map((s) => s.kind));
  assert.ok([...kindsIn(32, 390)].every((k) => k === "rollers" || k === "tabletop"));
  const late = kindsIn(4000, 5000);
  assert.ok(late.has("canyon") || late.has("megahip"));
});
function ride(seed: number, to: number, popAt: number) {
  const g = new TrackGen(seed),
    r = createRider();
  let jumps = 0;
  g.ensure(to + 300);
  for (let i = 0; i < 600 * T.simHz && r.x < to && (r.state === "riding" || r.state === "air"); i++)
    for (const e of step(r, botActions(r, g.track, popAt), g.track, 1 / T.simHz)) if (e.type === "takeoff") jumps++;
  return { r, jumps };
}
test("a perfect-popping rider overshoots but still lands", () => {
  let bails = 0,
    jumps = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const out = ride(seed, 2000, 0.05);
    jumps += out.jumps;
    if (out.r.state === "bailed") bails++;
  }
  assert.ok(bails / 30 <= 0.1, `${bails} of 30 perfect-pop runs bailed (${jumps} jumps)`);
});
test("a rider who never pops can still get through the backyard", () => {
  for (let seed = 1; seed <= 30; seed++) {
    const { r } = ride(seed, 390, -1);
    assert.ok(r.x >= 390 && r.state !== "bailed", `seed ${seed}: ${r.state} at ${r.x.toFixed(0)} m`);
  }
});
test("the stunt autopilot lands its tricks without bailing", () => {
  let tricks = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const g = new TrackGen(seed),
      r = createRider();
    g.ensure(1300);
    for (let i = 0; i < 400 * T.simHz && r.x < 1000 && (r.state === "riding" || r.state === "air"); i++)
      for (const e of step(r, stuntActions(r, g.track), g.track, 1 / T.simHz))
        if (e.type === "land") tricks += e.tricks.length;
    assert.notEqual(r.state, "bailed", `seed ${seed}`);
  }
  assert.ok(tricks > 80, `${tricks} tricks`);
});
test("going too fast never lands flat: any extra speed, any pop, still comes down on a slope", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const g = new TrackGen(seed);
    g.ensure(4000);
    for (const j of g.track.jumps) {
      if (!j.aim || j.lipX > 3800) continue;
      const angle = g.track.angleAt(j.lipX - 1e-6);
      for (const more of [3, 6, 10])
        for (const lift of [T.autoPop, T.popBoost, T.popBoost + T.perfectPopBonus]) {
          const v = Math.min(T.hardSpeed, (j.aim.vyRef - T.popBoost) / Math.sin(angle) + more),
            y = g.track.heightAt(j.lipX),
            vy = v * Math.sin(angle) + lift,
            r = Object.assign(createRider(), { state: "air", x: j.lipX, y, lipX: j.lipX, vy, popped: true, pitch: angle });
          r.vx = steer(j, j.lipX, y, v * Math.cos(angle), vy, g.track);
          for (let i = 0; i < 12 * T.simHz && r.state === "air"; i++) step(r, NO_ACTIONS, g.track, 1 / T.simHz);
          const slope = (r.deck?.line ?? g.track).angleAt(r.x);
          assert.ok(slope < T.downslope, `seed ${seed} ${j.kind} +${more} m/s lift ${lift}: landed on ${slope.toFixed(2)} at ${(r.x - j.landX).toFixed(1)} m past`);
        }
    }
  }
});
test("high lines are there to find, only by popping perfectly, and roll back onto the trail", () => {
  let found = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const g = new TrackGen(seed),
      r = createRider();
    g.ensure(3000);
    let deck: Deck | undefined;
    for (let i = 0; i < 400 * T.simHz && r.x < 2500; i++) {
      for (const e of step(r, botActions(r, g.track, 0.05), g.track, 1 / T.simHz)) if (e.type === "deck") found++;
      if (deck && !r.deck && r.state === "riding") assert.ok(Math.abs(r.y - g.track.heightAt(r.x)) < 0.05 && r.v > 3);
      deck = r.deck;
    }
  }
  assert.ok(found > 30, `${found} high lines ridden`);
});
test("any real pop reaches the high lines, rushed or perfect, and riding off them is safe", () => {
  for (const popAt of [0.05, 0.15, 0.25]) {
    let decks = 0,
      hit = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const g = new TrackGen(seed),
        r = createRider();
      g.ensure(3000);
      r.y = g.track.heightAt(r.x);
      let on = -Infinity;
      for (let i = 0; i < 300 * T.simHz && r.x < 2600 && (r.state === "riding" || r.state === "air"); i++) {
        const next = r.state === "riding" ? g.track.nextJump(r.x) : undefined;
        for (const e of step(r, botActions(r, g.track, popAt), g.track, 1 / T.simHz)) {
          if (e.type === "takeoff" && next?.deck) decks++;
          if (e.type === "deck") {
            hit++;
            on = r.x;
          }
          assert.ok(e.type !== "bail" || r.x - on > 60, `seed ${seed}: crashed off a high line at ${r.x.toFixed(0)}`);
        }
      }
    }
    assert.ok(hit > decks * 0.9, `pop ${popAt} s early: ${hit} of ${decks}`);
  }
});
test("high lines are for ordinary riders too: a pop at any speed from 40 to 80 km/h gets up there and lands safely", () => {
  let tries = 0,
    up = 0,
    crashed = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const g = new TrackGen(seed);
    g.ensure(3400);
    for (const j of g.track.jumps.filter((j) => j.deck && j.lipX < 3000))
      for (const v of [12, 14, 16, 19, 22]) {
        const x = j.lipX - 6,
          climb = g.track.heightAt(j.lipX - 0.01) - g.track.heightAt(x),
          // Set off so that PJ reaches the lip at speed v.
          r = Object.assign(createRider(), { x, y: g.track.heightAt(x), v: Math.sqrt(v * v + 2 * T.gravity * Math.max(0, climb)) });
        let on = false;
        tries++;
        for (let i = 0; i < 8 * T.simHz && r.x < j.deck!.x1 + 15; i++) for (const e of step(r, botActions(r, g.track), g.track, 1 / T.simHz)) {
          if (e.type === "deck") on = true;
          if (e.type === "bail") crashed++;
        }
        if (on) up++;
      }
  }
  assert.ok(up > tries * 0.95 && crashed <= tries * 0.005, `${up} up of ${tries}, ${crashed} crashed`);
});
