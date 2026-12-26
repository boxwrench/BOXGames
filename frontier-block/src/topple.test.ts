import { test } from "node:test";
import assert from "node:assert/strict";
import { crush, fallDir, LOT, MAX_SLIDE, neighbour, slideTo } from "./topple";
import { bossHealth, bossScore, createRound, dominoScore, hurt, startRampage } from "./rules";
import { DISTRICTS, districtFor } from "./districts";
import { Quality } from "./quality";
test("buildings fall away from the hitter, along the street grid", () => {
  assert.deepEqual(fallDir({ x: 0, z: 0 }, { x: 5, z: 1 }), { x: 1, z: 0 });
  assert.deepEqual(fallDir({ x: 0, z: 0 }, { x: 1, z: -5 }), { x: 0, z: -1 });
  assert.deepEqual(fallDir({ x: 5, z: 5 }, { x: 5, z: 5 }), { x: 1, z: 0 }, "standing on it still picks a way");
});
test("neighbours stop at the edge of the block", () => {
  assert.equal(neighbour(0, { x: 1, z: 0 }), 1);
  assert.equal(neighbour(0, { x: 0, z: 1 }), 4);
  assert.equal(neighbour(0, { x: -1, z: 0 }), -1);
  assert.equal(neighbour(3, { x: 1, z: 0 }), -1, "doesn't wrap to the next row");
  assert.equal(neighbour(15, { x: 0, z: 1 }), -1);
});
test("three storeys reach the next lot, two don't", () => {
  const half = 1.5,
    tall = (floors: number) => slideTo(floors * 0.83 + 0.2, half, half);
  assert.ok(Number.isNaN(tall(2)));
  assert.ok(tall(3) <= MAX_SLIDE);
  assert.equal(slideTo(LOT, half, half), 0, "a giant needn't skid at all");
});
test("taller buildings land harder", () => {
  assert.deepEqual([3, 5, 8].map(crush), [3, 4, 6]);
});
test("longer chains pay more and the best one is remembered", () => {
  const r = createRound();
  assert.equal(dominoScore(r, 2), 300);
  assert.equal(dominoScore(r, 4), 900);
  dominoScore(r, 2);
  assert.equal(r.dominoes, 4);
  assert.equal(r.score, 1500);
});
test("Sutro Tower visits every second block, tougher each time, and pays time", () => {
  assert.deepEqual([1, 2, 3, 4].map(bossHealth), [0, 24, 0, 32]);
  const r = createRound();
  r.state = "playing";
  assert.equal(bossScore(r), 3000);
  assert.equal(r.seconds, 57);
  assert.equal(r.bosses, 1);
});
test("a stamp costs more than a zap, and rampaging shrugs both off", () => {
  const r = createRound();
  r.state = "playing";
  assert.ok(hurt(r, 3));
  assert.equal(r.seconds, 42);
  r.rage = 100;
  startRampage(r);
  assert.equal(hurt(r, 3), false);
  assert.equal(r.seconds, 42);
});
test("neighbourhoods come round again", () => {
  assert.equal(districtFor(1), DISTRICTS[0]);
  assert.equal(districtFor(DISTRICTS.length + 1), DISTRICTS[0]);
  assert.equal(new Set(DISTRICTS.slice(0, 4).map((d) => d.mood)).size, 4, "each looks different");
});
test("quality drops only after sustained slow frames", () => {
  const q = new Quality(1.5);
  assert.equal(q.frame(0.5), false, "one hitch is ignored");
  let changes = 0;
  for (let i = 0; i < 40; i++) if (q.frame(0.05)) changes++;
  assert.equal(changes, 1);
  assert.ok(Math.abs(q.ratio - 1.2) < 1e-9);
  const fast = new Quality(1.5);
  for (let i = 0; i < 1000; i++) assert.equal(fast.frame(1 / 60), false);
});
