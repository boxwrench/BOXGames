import type { CastTarget, Jump, Track } from "../track/track";
import { T } from "../tuning";
import type { Rider } from "./rider";
/** A throw that comes down on a designed landing ramp, at the ramp's own angle. */
export interface Arc {
  vx: number;
  vy: number;
  time: number;
  jump: Jump;
}
/** Slightly steeper than the ramp, so the arc crosses it cleanly instead of grazing along it. */
const CROSS = 0.06;
const landingOf = (track: Track, jump: Jump) => ({ x: jump.landX, y: track.heightAt(jump.landX), m: track.slopeAt(jump.landX) - CROSS });
/** The one arc from (x, y) that arrives at the jump's sweet spot already pointing down its ramp. */
function arcTo(track: Track, jump: Jump, x: number, y: number, g: number): Arc | undefined {
  const land = landingOf(track, jump),
    dx = land.x - x,
    drop = land.y - y - land.m * dx;
  if (dx <= 0 || drop <= 0) return undefined;
  const time = Math.sqrt((2 * drop) / g),
    vx = dx / time;
  return { vx, vy: land.m * vx + g * time, time, jump };
}
/** True if the arc stays above the trail until it reaches the ramp. */
function clears(track: Track, { vx, vy, time }: Arc, x: number, y: number, g: number, room: number) {
  for (let i = 1; i < 40; i++) {
    const u = i / 40,
      t = time * u;
    if (y + vy * t - 0.5 * g * t * t < track.heightAt(x + vx * t) + Math.min(room, (1 - u) * 2)) return false;
  }
  return true;
}
/** Where a cast (or a tail flick) from (x, y) sends PJ: the first landing ahead that makes a long, safe, upward throw. */
export function slingArc(track: Track, x: number, y: number, g: number): Arc | undefined {
  for (let jump = track.nextJump(x); jump && jump.landX - x < T.slingReach; jump = track.nextJump(jump.lipX + 0.01)) {
    const arc = jump.aim && arcTo(track, jump, x, y, g);
    if (arc && arc.time >= T.slingTime && arc.vy >= T.slingLift && arc.vx >= 6 && arc.vx <= T.hardSpeed && clears(track, arc, x, y, g, 0.5)) return arc;
  }
  return undefined;
}
/** Throws PJ along an arc. Tricks already done this air still count. */
export function sling(r: Rider, { vx, vy, jump }: Arc) {
  Object.assign(r, { vx, vy, heldBack: 0, lipX: jump.lipX, popped: true, slung: true, apexTime: NaN, state: "air" } satisfies Partial<Rider>);
}
/** The giant hook's ride: up to a point high above the trail, let go there, and float down onto a landing. */
export interface Reel {
  x: number;
  y: number;
  arc: Arc;
}
export function reelPlan(track: Track, x: number): Reel | undefined {
  const g = T.airGravity * T.reelGravity;
  for (let jump = track.nextJump(x); jump; jump = track.nextJump(jump.lipX + 0.01)) {
    if (!jump.aim) continue;
    const land = landingOf(track, jump),
      // Let go at a standstill (up and down, that is) this far back and the ramp's angle comes out right.
      from = land.x - (2 * T.reelHeight) / -land.m,
      top = land.y + T.reelHeight;
    if (!(land.m < 0) || from < x + T.reelAhead) continue;
    const arc = arcTo(track, jump, from, top, g);
    if (arc && arc.vx <= T.reelSpeed && clears(track, arc, from, top, g, 3)) return { x: from, y: top, arc };
  }
  return undefined;
}
/** The unused cast target PJ can reach right now, if any. */
export function targetInReach(track: Track, r: Rider): CastTarget | undefined {
  if (r.state !== "air") return undefined;
  for (let jump = track.nextJump(r.x - 60); jump && jump.lipX < r.x + T.castReach; jump = track.nextJump(jump.lipX + 0.01)) {
    const t = jump.target;
    if (t && !t.used && t.x - r.x < T.castReach && r.x - t.x < T.castBehind && Math.abs(t.y - r.y) < T.castReach * 1.5) return t;
  }
  return undefined;
}
