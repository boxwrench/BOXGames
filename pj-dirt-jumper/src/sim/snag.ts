import type { Track } from "../track/track";
import { T } from "../tuning";
import type { Rider } from "./rider";
import { dropRider } from "./slipstream";
/** Seconds a snag stays dangerous: longer the farther PJ has gone. */
export function snagWindow(distance: number) {
  const [a, b] = T.snagWindow;
  return a + (b - a) * Math.min(1, Math.max(0, distance / T.snagFull));
}
/** Forgives one mistake: the first is a snag, another before the line has mended ends the run. */
export class Snags {
  /** Seconds until the line has mended (0 = whole), out of `total`. */
  left = 0;
  total = 0;
  mistake(distance: number): "snag" | "end" {
    if (this.left > 0) return "end";
    this.left = this.total = snagWindow(distance);
    return "snag";
  }
  tick(dt: number) {
    this.left = Math.max(0, this.left - dt);
  }
}
/** Where PJ gets back on: on the landing ramp if the jump beat them, otherwise right where they stopped. */
export function recoverPoint(r: Rider, track: Track) {
  // The last jump already launched from, or the one being climbed when PJ ran out of speed.
  const inAir = track.jumps.find((j) => j.lipX <= r.x && r.x < j.landX),
    climbing = track.nextJump(r.x),
    jump = inAir ?? (climbing && climbing.lipX - r.x < 12 ? climbing : undefined);
  return jump ? jump.landX + 0.5 : r.x;
}
/** Sets PJ rolling again after a snag. */
export function recover(r: Rider, track: Track) {
  dropRider(r, track, recoverPoint(r, track));
  r.v = Math.max(T.snagSpeed, T.snagPace * (track.paceAt(r.x) ?? 0));
}
