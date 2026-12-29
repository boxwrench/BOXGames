// Robot riders of different habits and skill: skill must always pay, and one held button must never play the game.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TrackGen } from "../track/generate";
import { mulberry32 } from "../rng";
import { createRider, step, NO_ACTIONS, type Actions, type Rider } from "./rider";
import { Snags, recover } from "./snag";
import { botActions } from "./bot";
import type { Track } from "../track/track";
import { T } from "../tuning";
type Robot = (r: Rider, t: Track) => Actions;
const SEEDS = 120;
/** Median distance over many trails, stopping at `to` metres, with snags as in the real game. */
function median(make: (seed: number) => Robot, to = 3000) {
  const reached: number[] = [];
  for (let seed = 1; seed <= SEEDS; seed++) {
    const g = new TrackGen(seed),
      r = createRider(),
      snags = new Snags(),
      robot = make(seed);
    g.ensure(to + 400);
    r.y = g.track.heightAt(r.x);
    for (let i = 0, over = false; i < 900 * T.simHz && r.x < to && !over; i++) {
      snags.tick(1 / T.simHz);
      for (const e of step(r, robot(r, g.track), g.track, 1 / T.simHz))
        if (e.type === "bail" || e.type === "stalled") {
          over = snags.mistake(r.distance) === "end";
          if (!over) recover(r, g.track);
        }
    }
    reached.push(r.x);
  }
  return reached.sort((a, b) => a - b)[SEEDS / 2];
}
/** A person who flips on every jump, with every press up to `err` seconds early or late. */
function flipper(err: number): (seed: number) => Robot {
  return (seed) => {
    const rand = mulberry32(seed),
      off = () => (rand() - 0.5) * 2 * err;
    let lip = NaN,
      popAt = 0,
      eye = 0,
      air = false,
      from = 0,
      until = 0;
    return (r, t) => {
      if (r.state === "air") {
        if (!air) {
          air = true;
          const landY = t.nextJump(r.lipX)?.aim?.landY ?? r.y,
            hang = (r.vy + Math.sqrt(Math.max(0, r.vy ** 2 + 2 * T.airGravity * (r.y - landY)))) / T.airGravity,
            flips = Math.max(0, Math.floor((hang + 3 * off() - 0.35) / 0.95));
          from = 0.05 + rand() * 0.15;
          until = flips ? from + (flips * 2 * Math.PI - 0.6) / T.spinRate + 0.12 + off() : 0;
        }
        return { ...NO_ACTIONS, spin: r.airTime > from && r.airTime < until ? -1 : 0 };
      }
      air = false;
      const jump = t.nextJump(r.x);
      if (jump && jump.lipX !== lip) {
        lip = jump.lipX;
        popAt = 0.15 + off();
        eye = off();
      }
      if (jump && jump.lipX - r.x <= T.lipFace) return botActions(r, t, popAt);
      return { ...NO_ACTIONS, pump: t.slopeAt(r.x + eye * r.v) < -0.05 && (r.pump ? r.stroke > 0 : r.stroke > 0.3) };
    };
  };
}
test("holding pump forever doesn't play the game", () => {
  const m = median(() => () => ({ ...NO_ACTIONS, pump: true }));
  assert.ok(m > 100 && m < 800, `${m.toFixed(0)} m`);
});
test("perfect pops go at least as far as ordinary ones", () => {
  const ordinary = median(() => (r, t) => botActions(r, t)),
    perfect = median(() => (r, t) => botActions(r, t, 0.05));
  // Both can finish the whole test trail, a hair apart.
  assert.ok(perfect >= ordinary - 5, `perfect ${perfect.toFixed(0)} m, ordinary ${ordinary.toFixed(0)} m`);
});
test("a sloppy person flipping everything gets a decent run, and a sharper one goes farther", () => {
  const sloppy = median(flipper(0.08)),
    sharp = median(flipper(0.03));
  assert.ok(sloppy >= 600 && sloppy <= 1500, `sloppy ${sloppy.toFixed(0)} m`);
  assert.ok(sharp > sloppy * 1.3, `sharp ${sharp.toFixed(0)} m, sloppy ${sloppy.toFixed(0)} m`);
});
