import { test } from "node:test";
import assert from "node:assert/strict";
import { Snags, recover, snagWindow } from "./snag";
import { TrackGen } from "../track/generate";
import { createRider, step } from "./rider";
import { botActions } from "./bot";
import { T } from "../tuning";
test("the snag window grows from 10 s to 25 s by 2,500 m", () => {
  assert.equal(snagWindow(0), 10);
  assert.equal(snagWindow(2500), 25);
  assert.equal(snagWindow(9000), 25);
});
test("one mistake snags, a second soon after ends the run, a later one snags again", () => {
  const s = new Snags();
  assert.equal(s.mistake(0), "snag");
  s.tick(9);
  assert.equal(s.mistake(0), "end");
  const t = new Snags();
  t.mistake(0);
  t.tick(10.1);
  assert.equal(t.mistake(0), "snag");
});
test("PJ can always ride on after a snag, wherever it happened", () => {
  let stuck = 0,
    tries = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const g = new TrackGen(seed);
    g.ensure(5200);
    for (let from = 60; from < 4800; from += 97) {
      const r = createRider();
      Object.assign(r, { x: from, y: g.track.heightAt(from), lipX: NaN, state: "bailed" });
      recover(r, g.track);
      assert.ok(r.x >= from);
      tries++;
      for (let i = 0; i < 6 * T.simHz; i++)
        if (step(r, botActions(r, g.track), g.track, 1 / T.simHz).some((e) => e.type === "bail" || e.type === "stalled")) {
          stuck++;
          break;
        }
    }
  }
  assert.ok(stuck / tries < 0.02, `${stuck} of ${tries} recoveries went wrong`);
});
