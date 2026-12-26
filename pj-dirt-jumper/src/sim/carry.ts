import type { Track } from "../track/track";
import { freshAir, type Rider } from "./rider";
import { dropRider } from "./slipstream";
import { sling, type Arc } from "./sling";
/** Where a carrier holds PJ this frame. */
export interface CarryPose {
  x: number;
  y: number;
  pitch: number;
  speed: number;
  /** 0…1 strength of the hyperspace effect. */
  warp: number;
  /** PJ has let go and is falling back to earth. */
  dropping: boolean;
}
/** Anything that can take PJ for a ride: the Pikeminnow Rocket, the giant hook. */
export interface Carrier {
  /** Where on the trail PJ comes down. */
  readonly landing: number;
  /** Set by carriers that let go in mid-air: PJ flies this arc instead of being set down. */
  readonly release?: { arc: Arc; gravity: number };
  /** Advances the ride; null once PJ has touched down. */
  update(dt: number, groundAt: (x: number) => number, angleAt: (x: number) => number): CarryPose | null;
  /** Ends the ride early (restart, crash). */
  stop(): void;
}
/** Hands PJ from the physics to a carrier and back. One carrier at a time; distance keeps counting on the way. */
export class Carry {
  warp = 0;
  /** PJ has let go and is falling back to the trail: no more tricks. */
  dropping = false;
  private by?: Carrier;
  private from = { x: 0, distance: 0 };
  get active() {
    return !!this.by;
  }
  carriedBy(c: Carrier) {
    return this.by === c;
  }
  /** Picks PJ up; false if something else already has them or they aren't riding or flying. */
  take(by: Carrier, r: Rider) {
    if (this.by || (r.state !== "air" && r.state !== "riding")) return false;
    this.by = by;
    this.dropping = false;
    this.from = { x: r.x, distance: r.distance };
    return true;
  }
  cancel() {
    this.by?.stop();
    this.by = undefined;
    this.warp = 0;
  }
  /** Moves PJ with the carrier. "warp" the moment hyperspace starts, "landed" when PJ is back on the trail, "released" in mid-air. */
  advance(r: Rider, track: Track, dt: number): "warp" | "landed" | "released" | undefined {
    const by = this.by;
    if (!by) return undefined;
    const pose = by.update(
      dt,
      (x) => track.heightAt(x),
      (x) => track.angleAt(x),
    );
    if (!pose) {
      this.by = undefined;
      this.warp = 0;
      if (by.release) {
        // Whatever PJ did on the way up still counts.
        const { airTricks } = r;
        Object.assign(r, { ...freshAir(), airTricks, place: "hook", gravity: by.release.gravity });
        sling(r, by.release.arc);
        return "released";
      }
      dropRider(r, track, by.landing);
      return "landed";
    }
    const started = pose.warp > 0 && this.warp === 0;
    this.warp = pose.warp;
    this.dropping = pose.dropping;
    Object.assign(r, { x: pose.x, y: pose.y, pitch: pose.pitch, vx: Math.min(pose.speed, 60), vy: 0, distance: this.from.distance + (pose.x - this.from.x) });
    if (pose.dropping) Object.assign(r, { trick: -1, queued: false, trickBlend: Math.max(0, r.trickBlend - dt * 4) });
    return started ? "warp" : undefined;
  }
}
