import { test } from "node:test";
import assert from "node:assert/strict";
import { Score, comboName, flipPoints, flipName, trickNames, trickPoints } from "./score";
import type { SimEvent, Trick } from "../sim/rider";
import { TRICKS, trickId } from "../sim/tricks";
import { T } from "../tuning";
const flip = (n: number, dir: "back" | "front" = "back"): Trick => ({ kind: "flip", dir, n });
const trick = (id: string, seconds: number = T.trickTap, flipped = false): Trick => ({ kind: "trick", id: trickId(id), seconds, flipped });
const land = (tricks: Trick[], grade: "perfect" | "buttery" | "clean" | "sketchy" = "perfect", apexTime = 0.8): SimEvent => ({ type: "land", grade, tricks, airTime: 1.6, angleError: 0, apexTime });
test("flip points follow the spec table", () => {
  assert.deepEqual([0, 1, 2, 3, 4].map(flipPoints), [0, 500, 1200, 2000, 3000]);
  assert.equal(flipName("front", 2), "Double Frontflip");
});
test("an air adds base x landing to the line, which banks at multiplier x Flow", () => {
  const s = new Score(),
    res = s.handle(land([flip(1), trick("bikefish")]))!;
  assert.equal(res.base, 500 + T.trickPoints[2]);
  assert.equal(res.multiplier, 2);
  assert.equal(res.name, "Bluegill Backflip");
  assert.equal(s.airPoints, 0, "nothing is safe until it banks");
  assert.equal(s.line.points, (500 + T.trickPoints[2]) * 1.5);
  s.bank();
  assert.equal(s.airPoints, (500 + T.trickPoints[2]) * 1.5 * 2 * (1 + 2 * T.flowScore));
});
test("a line links jumps, banks after 1.2 s of plain riding, and pumps and wheelies hold it", () => {
  const s = new Score(),
    paid: number[] = [],
    plain = (seconds: number, wheelie = 0) => {
      for (let i = 0; i < seconds * 100; i++) s.tick(0.01, true, 0, wheelie);
    };
  s.onBank = (b) => paid.push(b.multiplier);
  s.handle(land([flip(1)], "clean"));
  plain(1);
  s.handle({ type: "pump", gain: 2 });
  plain(1);
  plain(3, 1);
  s.handle({ type: "wheelie", dir: "back", seconds: 3, looped: false });
  s.handle(land([trick("fishslap")], "clean"));
  assert.deepEqual(s.line.labels, ["Backflip", "Wheelie", "Fish Slap"]);
  assert.deepEqual(paid, []);
  plain(1.3);
  assert.deepEqual(paid, [3]);
  assert.equal(s.line.active, false);
});
test("repeats go stale: 100, 60, 30, then 10 %, and never raise the multiplier", () => {
  const s = new Score(),
    added = [1, 2, 3, 4, 5].map(() => {
      const before = s.line.points;
      s.handle(land([flip(1)], "clean"));
      return Math.round(s.line.points - before);
    });
  assert.deepEqual(added, [500, 300, 150, 50, 50]);
  assert.equal(s.line.multiplier, 1);
});
test("a snag loses the line and Flow; looping out only banks it", () => {
  const s = new Score();
  s.handle(land([flip(1)]));
  s.snag();
  s.bank();
  assert.equal(s.airPoints + s.flow, 0);
  s.handle(land([flip(1)], "clean"));
  s.handle({ type: "wheelie", dir: "back", seconds: 2, looped: true });
  assert.equal(s.airPoints, 500);
});
test("a perfect pop adds its bonus to the next landing only", () => {
  const s = new Score();
  s.handle({ type: "pop", perfect: true });
  assert.equal(s.handle(land([flip(1)], "clean"))!.base, 500 + T.perfectPopPoints);
  assert.equal(s.handle(land([flip(1)], "clean"))!.base, 500);
});
test("a sketchy landing halves the whole line; Flow scales what banks", () => {
  const s = new Score();
  s.handle(land([flip(1)], "clean"));
  s.handle(land([trick("superman")], "sketchy"));
  assert.equal(s.line.points, (500 + T.trickPoints[0]) / 2);
  const t = new Score();
  t.flow = 4;
  t.handle(land([flip(1)], "clean"));
  t.bank();
  assert.equal(t.airPoints, 500 * (1 + 4 * T.flowScore));
});
test("Flow: +2 perfect, +1 buttery, -1 sketchy, capped 0..5", () => {
  const s = new Score();
  s.handle(land([], "perfect"));
  assert.equal(s.flow, 2);
  s.handle(land([], "buttery"));
  s.handle(land([], "perfect"));
  s.handle(land([], "perfect"));
  assert.equal(s.flow, 5);
  s.handle(land([], "sketchy"));
  assert.equal(s.flow, 4);
});
test("Flow decays a level for every flowDecay seconds grounded without a trick", () => {
  const s = new Score();
  s.flow = 3;
  let drops = 0;
  for (let i = 0; i < T.flowDecay * 120 * 2 + 4; i++) if (s.tick(1 / 120, true, 0)) drops++;
  assert.equal(drops, 2);
  assert.equal(s.flow, 1);
  assert.equal(s.tick(1, false, 0), false, "airtime never decays Flow");
});
test("landing a trick resets the Flow decay clock", () => {
  const s = new Score();
  s.flow = 3;
  for (let i = 0; i < 3 * 120; i++) s.tick(1 / 120, true, 0);
  s.handle(land([flip(1)], "clean"));
  for (let i = 0; i < 3 * 120; i++) s.tick(1 / 120, true, 0);
  assert.equal(s.flow, 3);
});
test("milking a trick pays more the longer it goes, and weird ones pay more to start", () => {
  const p = (s: number) => trickPoints(0, s);
  assert.equal(p(0.25), T.trickPoints[0]);
  assert.ok(p(1.3) - p(0.8) > p(0.8) - p(0.3));
  assert.ok(trickPoints(trickId("picnic"), 0.3) > trickPoints(trickId("nap"), 0.3));
});
test("airs get famous names or freshly made-up ones", () => {
  assert.equal(comboName([flip(3)]), "Lunker Loop");
  assert.equal(comboName([flip(2)]), "The Double Hookset");
  assert.equal(comboName([flip(1)]), undefined);
  assert.equal(comboName([trick("picnic")]), undefined);
  assert.equal(comboName([flip(1), trick("fishslap")]), "Flipped Fillet");
  assert.equal(comboName([flip(1), trick("bikefish")]), "Bluegill Backflip");
  assert.equal(comboName([trick("taffy"), trick("picnic")]), "Rubbery Picnic");
  assert.equal(comboName([flip(2), trick("disco"), trick("umbrella", 0.3, true)]), "Double Upside-Down Funky Umbrella");
  assert.equal(comboName(["wings", "taffy", "limo", "disco", "bath"].map((id) => trick(id))), "Department of Fish & Weird");
  assert.equal(comboName(["tailwhip", "cancan", "barspin", "nap", "paper", "superman"].map((id) => trick(id))), "Full Tackle Box");
  assert.deepEqual(trickNames([flip(1), trick("picnic", 0.3, true)]), ["Backflip", "Upside-Down Picnic"]);
  assert.ok(TRICKS.every((t) => t.name && t.adj && t.noun));
});
test("score total is distance plus banked air, and the best air is kept", () => {
  const s = new Score();
  s.handle(land([flip(1)]));
  s.handle(land([flip(2)]));
  s.bank();
  s.tick(0.01, true, 123.7);
  assert.equal(s.total, 123 + s.airPoints);
  assert.equal(s.best?.name, "The Double Hookset");
});
test("the depth/omen bonus multiplies air points; awards add straight to the score", () => {
  const s = new Score();
  s.bonus = 2;
  assert.equal(s.handle(land([flip(1)], "clean"))!.points, 1000);
  s.bank();
  s.award(750);
  assert.equal(s.airPoints, 1750);
});
test("repeating everything runs a line out of time, even with wheelies and pumps", () => {
  const s = new Score();
  let banked = 0;
  s.onBank = () => banked++;
  for (let jump = 0; jump < 12 && !banked; jump++) {
    s.handle(land([flip(1)], "clean"));
    for (let i = 0; i < 100; i++) s.tick(0.01, true, 0, 1);
    s.handle({ type: "wheelie", dir: "back", seconds: 1, looped: false });
    s.handle({ type: "pump", gain: 2 });
    for (let i = 0; i < 50; i++) s.tick(0.01, true, 0);
  }
  assert.equal(banked, 1);
});
