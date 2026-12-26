import type { Carrier, CarryPose } from "../sim/carry";
import type { Reel } from "../sim/sling";
import { T } from "../tuning";
/** The giant hook has PJ by the backpack: straight up into the sky, then it lets go. The rest is PJ's to fill with tricks. */
export class HookReel implements Carrier {
  private t = 0;
  private from = { x: 0, y: 0 };
  private plan?: Reel;
  get landing() {
    return this.plan?.arc.jump.landX ?? 0;
  }
  get release() {
    return this.plan && { arc: this.plan.arc, gravity: T.reelGravity };
  }
  start(x: number, y: number, plan: Reel) {
    this.t = 0;
    this.from = { x, y };
    this.plan = plan;
  }
  stop() {
    this.plan = undefined;
  }
  update(dt: number): CarryPose | null {
    if (!this.plan) return null;
    this.t += dt;
    const u = Math.min(1, this.t / T.reelSeconds);
    if (u >= 1) return null;
    // A jerk, then smoothly up, arriving at the speed the float starts with.
    const ease = u * u * (3 - 2 * u),
      { x, y } = this.plan,
      px = this.from.x + (x - this.from.x) * ease,
      speed = ((x - this.from.x) / T.reelSeconds) * 6 * u * (1 - u);
    return { x: px, y: this.from.y + (y - this.from.y) * ease, pitch: 0.35 * Math.sin(this.t * 9) * (1 - u), speed, warp: 0, dropping: false };
  }
}
