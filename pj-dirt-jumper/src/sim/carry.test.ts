import { test } from "node:test";
import assert from "node:assert/strict";
import { TrackGen } from "../track/generate";
import { Carry, type Carrier } from "./carry";
import { createRider } from "./rider";
const setup = () => {
  const gen = new TrackGen(5);
  gen.ensure(1000);
  const r = createRider();
  Object.assign(r, { x: 100, distance: 98, state: "air", flips: 1, spun: 6 });
  return { track: gen.track, r };
};
/** Lifts PJ 10 m along per call, warping from the second call, and lands on the fourth. */
const ride = (): Carrier & { stopped: number } => {
  let n = 0;
  return {
    landing: 140,
    stopped: 0,
    update: () => (++n > 3 ? null : { x: 100 + n * 10, y: 50, pitch: 0, speed: 99, warp: n > 1 ? 0.5 : 0, dropping: n === 3 }),
    stop() {
      this.stopped++;
    },
  };
};
test("a carrier moves PJ, distance keeps counting, and the ride ends back on the trail", () => {
  const { track, r } = setup(),
    c = new Carry();
  assert.ok(c.take(ride(), r));
  assert.deepEqual([1, 2, 3].map(() => c.advance(r, track, 0.1)), [undefined, "warp", undefined]);
  assert.equal(r.x, 130);
  assert.equal(r.distance, 128);
  assert.equal(c.advance(r, track, 0.1), "landed");
  assert.equal(c.active, false);
  assert.equal(c.warp, 0);
  assert.equal(r.state, "riding");
  assert.equal(r.x, 140);
  assert.equal(r.distance, 138);
  assert.equal(r.flips, 0);
});
test("only one thing carries PJ at a time, and nothing picks up a crashed one", () => {
  const { r } = setup(),
    c = new Carry(),
    first = ride();
  assert.ok(c.take(first, r));
  assert.equal(c.take(ride(), r), false);
  c.cancel();
  assert.equal(first.stopped, 1);
  assert.equal(c.active, false);
  r.state = "bailed";
  assert.equal(c.take(ride(), r), false);
});
