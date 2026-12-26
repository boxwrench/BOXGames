import type { Track } from "../track/track";
import { T } from "../tuning";
import { freshAir, type Rider } from "./rider";
/**
 * The Pikeminnow Rocket's drop zone: just past the sweet spot of the first designed landing at least `meters` ahead,
 * so PJ comes back to earth on a downslope with speed, the way a real landing would.
 */
export function dropPoint(track: Track, from: number, meters: number) {
  let jump = track.nextJump(from + meters);
  while (jump && !jump.aim) jump = track.nextJump(jump.lipX + 0.01);
  return jump ? jump.landX + T.rocketDropPast : from + meters;
}
/** Puts PJ back on the trail at x, riding flat out: the ride wipes any half-done trick. */
export function dropRider(r: Rider, track: Track, x: number) {
  r.distance += x - r.x;
  Object.assign(r, {
    ...freshAir(),
    x,
    y: track.heightAt(x),
    v: T.maxSpeed,
    vx: 0,
    vy: 0,
    pitch: track.angleAt(x),
    pump: false,
    preload: 0,
    stroke: T.pumpStroke,
    wobble: 0,
    lipX: NaN,
    popped: false,
    state: "riding",
  } satisfies Partial<Rider>);
}
