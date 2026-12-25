// Equally skilled robot riders with different habits: mixing tricks must beat repeating one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TrackGen } from "../track/generate";
import { mulberry32 } from "../rng";
import { createRider, step, NO_ACTIONS, type Actions, type Rider } from "./rider";
import { Snags, recover } from "./snag";
import { botActions } from "./bot";
import { Score } from "../score/score";
import type { Track } from "../track/track";
import { T } from "../tuning";
const DIRS = [0, -1, 1];
/** Plans each air as [flips, grab ids] and works through it, with timing up to `err` seconds out. */
export function trickster(seed: number, err: number, plan: (air: number, room: number) => { flips: number; grabs: number[] }, wheelies: boolean) {
  const rand = mulberry32(seed),
    off = () => (rand() - 0.5) * 2 * err;
  let airs = 0,
    air = false,
    lip = NaN,
    popAt = 0.15,
    script: { until: number; a: Actions }[] = [];
  return (r: Rider, t: Track): Actions => {
    if (r.state === "air") {
      if (!air) {
        air = true;
        const landY = t.nextJump(r.lipX)?.aim?.landY ?? r.y,
          hang = (r.vy + Math.sqrt(Math.max(0, r.vy ** 2 + 2 * T.airGravity * (r.y - landY)))) / T.airGravity,
          { flips, grabs } = plan(airs++, hang + 2 * off());
        let at = 0.08;
        script = [{ until: at, a: NO_ACTIONS }];
        if (flips) script.push({ until: (at += (flips * 2 * Math.PI - 0.6) / T.spinRate + 0.12 + off()), a: { ...NO_ACTIONS, spin: -1 } }, { until: (at += 0.12), a: NO_ACTIONS });
        for (const g of grabs) script.push({ until: (at += 0.45 + off()), a: { pump: false, spin: DIRS[Math.floor(g / 3)], grab: [0, 1, 2].map((i) => i === g % 3) as Actions["grab"] } }, { until: (at += 0.05), a: NO_ACTIONS });
      }
      return script.find((s) => r.airTime < s.until)?.a ?? NO_ACTIONS;
    }
    air = false;
    const jump = t.nextJump(r.x),
      toLip = jump ? jump.lipX - r.x : Infinity;
    if (jump && jump.lipX !== lip) {
      lip = jump.lipX;
      popAt = 0.15 + off();
    }
    if (toLip > T.lipFace && wheelies && t.slopeAt(r.x) > -0.12) return r.tilt < 0.4 ? { ...NO_ACTIONS, spin: airs % 2 ? -1 : 1 } : NO_ACTIONS;
    return botActions(r, t, popAt);
  };
}
export function scoreRun(seed: number, robot: (r: Rider, t: Track) => Actions, to = 3000) {
  const g = new TrackGen(seed),
    r = createRider(),
    snags = new Snags(),
    score = new Score(),
    lines: number[] = [];
  score.onBank = (b) => lines.push(b.tricks);
  g.ensure(to + 400);
  r.y = g.track.heightAt(r.x);
  for (let i = 0, over = false; i < 900 * T.simHz && r.x < to && !over; i++) {
    snags.tick(1 / T.simHz);
    for (const e of step(r, robot(r, g.track), g.track, 1 / T.simHz)) {
      score.handle(e);
      if (e.type === "bail" || e.type === "stalled") {
        over = snags.mistake(r.distance) === "end";
        score.snag();
        if (!over) recover(r, g.track);
      }
    }
    score.tick(1 / T.simHz, r.state === "riding", r.distance, r.wheelie);
  }
  // Riding out the end of the trail banks what's left; a crash has already lost it.
  if (r.x >= to) score.bank();
  return { x: r.x, score: score.total, lines };
}
const one = (_: number, room: number) => ({ flips: 0, grabs: room > 0.9 ? [0] : [] }),
  flips = (_: number, room: number) => ({ flips: room > 1.4 ? 1 : 0, grabs: [] }),
  /** Goes round all nine grabs, two or three an air when there's room, with a flip every other jump. */
  varied = (air: number, room: number) => {
    const flip = air % 2 && room > 1.9 ? 1 : 0,
      n = Math.max(0, Math.min(3, Math.floor((room - 0.45 - flip) / 0.5)));
    return { flips: flip, grabs: Array.from({ length: n }, (_, i) => (air * 2 + i * 4) % 9) };
  };
export const HABITS = { one, flips, varied };
const median = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1];
test("variety outscores repeating one trick at least 3 to 1, at the same skill", () => {
  const scores = (plan: typeof varied, wheelies: boolean) => median(Array.from({ length: 80 }, (_, i) => scoreRun(i + 1, trickster(i + 1, 0.05, plan, wheelies)).score)),
    mixed = scores(varied, true),
    grab = scores(one, false),
    flip = scores(flips, false);
  assert.ok(mixed > 3 * grab && mixed > 3 * flip, `varied ${mixed}, Superman only ${grab}, backflip only ${flip}`);
});
