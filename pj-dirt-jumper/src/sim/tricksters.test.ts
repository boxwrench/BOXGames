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
/** What a robot does with an air: flips first, then taps until `stop` s before touchdown, each held for `hold` s (0 = just taps). */
interface Plan {
  flips: number;
  taps: number;
  hold: number;
  stop: number;
}
/** Works through a plan for each air, with timing up to `err` seconds out. */
export function trickster(seed: number, err: number, plan: (air: number, room: number) => Plan, wheelies: boolean) {
  const rand = mulberry32(seed),
    off = () => (rand() - 0.5) * 2 * err;
  let airs = 0,
    air = false,
    lip = NaN,
    popAt = 0.15,
    flipUntil = 0,
    holdUntil = 0,
    script: { at: number; until: number }[] = [];
  return (r: Rider, t: Track): Actions => {
    if (r.state === "air") {
      if (!air) {
        air = true;
        holdUntil = 0;
        const landY = t.nextJump(r.lipX)?.aim?.landY ?? r.y,
          hang = (r.vy + Math.sqrt(Math.max(0, r.vy ** 2 + 2 * T.airGravity * (r.y - landY)))) / T.airGravity,
          { flips, taps, hold, stop } = plan(airs++, hang + 2 * off()),
          end = hang - stop + off(),
          every = Math.max(T.trickTap, hold) + 0.02;
        let at = 0.08;
        flipUntil = flips ? at + (flips * 2 * Math.PI - 0.6) / T.spinRate + 0.12 + off() : 0;
        script = [];
        for (let i = 0; i < taps && at + (hold || T.trickTap) <= end; i++, at += every) script.push({ at, until: at + hold });
      }
      const tap = !!script.length && r.airTime >= script[0].at,
        now = tap ? script.shift() : undefined;
      if (now) holdUntil = now.until;
      return { pump: false, spin: r.airTime > 0.08 && r.airTime < flipUntil ? -1 : 0, tap, hold: r.airTime < holdUntil };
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
/** One tap an air; one flip an air; mashing; milking one long trick; mashing with flips; and never knowing when to stop. */
export const HABITS = {
  one: () => ({ flips: 0, taps: 1, hold: 0, stop: 0.45 }),
  flips: (_: number, room: number) => ({ flips: room > 1.4 ? 1 : 0, taps: 0, hold: 0, stop: 0 }),
  mash: () => ({ flips: 0, taps: 99, hold: 0, stop: 0.2 }),
  milk: (_: number, room: number) => ({ flips: 0, taps: 1, hold: Math.max(0.3, room - 0.45), stop: 0.2 }),
  varied: (air: number, room: number) => ({ flips: air % 2 && room > 1.9 ? 1 : 0, taps: 99, hold: 0, stop: 0.2 }),
  greedy: (air: number, room: number) => ({ flips: air % 2 && room > 1.9 ? 1 : 0, taps: 99, hold: 0, stop: -1 }),
} satisfies Record<string, (air: number, room: number) => Plan>;
const median = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1];
const typical = (habit: keyof typeof HABITS, wheelies = false) => median(Array.from({ length: 80 }, (_, i) => scoreRun(i + 1, trickster(i + 1, 0.05, HABITS[habit], wheelies)).score));
test("mashing with flips and wheelies outscores one tap or one flip an air at least 3 to 1, at the same skill", () => {
  const mixed = typical("varied", true),
    one = typical("one"),
    flip = typical("flips");
  assert.ok(mixed > 3 * one && mixed > 3 * flip, `varied ${mixed}, one tap ${one}, backflip only ${flip}`);
});
test("knowing when to stop matters: mashing into the ground scores well below stopping in time", () => {
  const smart = typical("varied"),
    greedy = typical("greedy");
  assert.ok(smart > 1.6 * greedy, `smart ${smart}, greedy ${greedy}`);
});
