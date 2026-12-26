import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createRound,
  tick,
  damageScore,
  demolish,
  multiplier,
  rank,
  mulberry32,
  clearSeconds,
  droneSeconds,
  extendFor,
  clearWave,
  addRage,
  startRampage,
  hurt,
  droneScore,
} from "./rules";
import { pickMissions, completeMissions, MISSION_REWARD } from "./missions";
test("round lasts 45 seconds and pause freezes every clock", () => {
  const r = createRound();
  r.state = "playing";
  tick(r, 40);
  assert.equal(r.seconds, 5);
  r.state = "paused";
  r.comboTime = 2;
  r.rampage = 3;
  tick(r, 20);
  assert.equal(r.seconds, 5);
  assert.equal(r.comboTime, 2);
  assert.equal(r.rampage, 3);
  r.state = "playing";
  tick(r, 5);
  assert.equal(r.state, "ended");
  assert.equal(r.seconds, 0);
});
test("demolition raises multiplier every two buildings, capped at five", () => {
  const r = createRound();
  assert.equal(damageScore(r), 20);
  assert.equal(demolish(r, 3).points, 330);
  assert.equal(demolish(r, 3).points, 660);
  assert.equal(multiplier(r), 2);
  for (let i = 0; i < 8; i++) demolish(r, 3);
  assert.equal(multiplier(r), 5);
  assert.equal(damageScore(r), 100);
  assert.equal(r.bestMultiplier, 5);
});
test("demolitions buy time, and later blocks buy less", () => {
  const r = createRound();
  r.state = "playing";
  r.seconds = 10;
  assert.equal(demolish(r, 2).extend, 3);
  assert.equal(r.seconds, 13);
  assert.equal(extendFor(3), 2);
  assert.equal(extendFor(9), 0.4);
  for (const f of [extendFor, clearSeconds, droneSeconds]) {
    for (let w = 1; w < 20; w++) assert.ok(f(w + 1) <= f(w) && f(w + 1) > 0, `${f.name} at block ${w + 1}`);
    assert.ok(f(12) <= f(1) / 3, `${f.name} dries up`);
  }
  assert.equal(demolish(r, 2, "golden").extend, 7);
});
test("golden towers triple points; gas stations are counted", () => {
  const r = createRound();
  const golden = demolish(r, 3, "golden");
  assert.equal(golden.points, 330 * 3);
  assert.equal(r.golden, 1);
  demolish(r, 1, "gas");
  assert.equal(r.gas, 1);
});
test("combo expires at 3.5 seconds; hits stretch a live combo but cannot start one", () => {
  const r = createRound();
  r.state = "playing";
  damageScore(r);
  assert.equal(r.comboTime, 0);
  demolish(r, 2);
  tick(r, 3);
  damageScore(r);
  assert.ok(Math.abs(r.comboTime - 0.85) < 1e-9);
  tick(r, 0.8);
  assert.equal(r.combo, 1);
  tick(r, 0.1);
  assert.equal(r.combo, 0);
  assert.equal(r.bestCombo, 1);
});
test("sixteen demolitions clear the block without ending the round", () => {
  const r = createRound();
  r.state = "playing";
  let last = { cleared: false };
  for (let i = 0; i < 16; i++) last = demolish(r, 3);
  assert.equal(last.cleared, true);
  assert.equal(r.state, "playing");
  const before = { score: r.score, seconds: r.seconds };
  assert.equal(clearWave(r), 1000);
  assert.equal(r.score - before.score, 1000);
  assert.equal(r.seconds - before.seconds, 8);
  assert.equal(r.wave, 2);
  assert.equal(r.waveDestroyed, 0);
  assert.equal(r.destroyed, 16);
});
test("rage fills to a rampage that doubles the multiplier and blocks damage", () => {
  const r = createRound();
  r.state = "playing";
  assert.equal(startRampage(r), false);
  addRage(r, 250);
  assert.equal(r.rage, 100);
  assert.equal(startRampage(r), true);
  assert.equal(r.rage, 0);
  assert.equal(multiplier(r), 2);
  addRage(r, 50);
  assert.equal(r.rage, 0, "rage does not build during a rampage");
  r.seconds = 20;
  assert.equal(hurt(r), false);
  assert.equal(r.seconds, 20);
  tick(r, 7);
  assert.equal(r.rampage, 0);
  assert.equal(multiplier(r), 1);
});
test("drone fire costs two seconds and the combo; swatting pays time", () => {
  const r = createRound();
  r.state = "playing";
  r.seconds = 1.5;
  demolish(r, 1);
  assert.equal(hurt(r), true);
  assert.equal(r.combo, 0);
  assert.ok(Math.abs(r.seconds - 2.5) < 1e-9);
  assert.equal(droneScore(r), 250);
  assert.equal(r.drones, 1);
  assert.ok(Math.abs(r.seconds - 4) < 1e-9);
});
test("rank boundaries", () => {
  assert.equal(rank(0), "MINOR INCONVENIENCE");
  assert.equal(rank(3), "NEIGHBORHOOD NUISANCE");
  assert.equal(rank(9), "CERTIFIED MENACE");
  assert.equal(rank(16), "BLOCKBUSTER");
  assert.equal(rank(32), "CITY-LEVEL EVENT");
  assert.equal(rank(48), "EXTINCTION-LEVEL MODEL");
});
test("seeded layouts reproduce independent of prior calls", () => {
  const a = mulberry32(20260920),
    b = mulberry32(20260920),
    c = mulberry32(2);
  const sequence = Array.from({ length: 100 }, () => a());
  assert.deepEqual(
    sequence,
    Array.from({ length: 100 }, () => b()),
  );
  assert.notEqual(sequence[0], c());
  assert.ok(sequence.every((n) => n >= 0 && n < 1));
});
test("missions are seeded, distinct, and pay out exactly once", () => {
  const a = pickMissions(42).map((m) => m.id);
  assert.deepEqual(a, pickMissions(42).map((m) => m.id));
  assert.equal(new Set(a).size, 3);
  const r = createRound(),
    done = new Set<string>(),
    list = pickMissions(7);
  const target = list[0];
  assert.equal(completeMissions(r, list, done).length, 0);
  // Push every counter past the first mission's goal (one more, as a one-knock domino is a chain of two).
  const probe = { ...r };
  for (const key of Object.keys(probe) as (keyof typeof r)[])
    if (typeof r[key] === "number") (r as unknown as Record<string, number>)[key] = target.goal + 1;
  const before = r.score;
  const first = completeMissions(r, list, done);
  assert.ok(first.some((m) => m.id === target.id));
  assert.equal(r.score - before, MISSION_REWARD * first.length);
  assert.equal(completeMissions(r, list, done).length, 0);
});
