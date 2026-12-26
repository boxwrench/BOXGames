import * as T from "three";
import { bake, clad, clay, part } from "./kit";
import { elevation } from "./city";
export const BOSS_REACH = 4.6,
  STAMP_RADIUS = 3.6,
  WINDUP = 1.15;
export type BossEvent = "land" | "aim" | "stamp" | "gone";
/** Sutro Tower: three striped legs, a narrow waist, three antennas and, it turns out, opinions. */
export class Boss {
  readonly root = new T.Group();
  readonly at = new T.Vector3();
  /** Where the next stamp lands; shown as a circle while it winds up. */
  readonly aim = new T.Vector3();
  health: number;
  phase: "arrive" | "walk" | "windup" | "rest" | "dying" = "arrive";
  flash = 0;
  private t = 0;
  private gait = 0;
  private body = new T.Group();
  private legs: T.Group[] = [];
  private material = clay(0.5, 0.1);
  private circle: T.Mesh<T.CircleGeometry, T.MeshBasicMaterial>;
  private rim: T.Mesh<T.RingGeometry, T.MeshBasicMaterial>;
  constructor(readonly maxHealth: number, x: number, z: number) {
    this.health = maxHealth;
    this.at.set(x, elevation(x), z);
    const red = "#ff4f2e",
      white = "#fff6ea";
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6,
        leg = new T.Group(),
        g = new T.Group();
      // Straight striped legs, splayed like the real thing.
      const shin = new T.Group();
      for (let s = 0; s < 6; s++) part(shin, [0.9 - s * 0.06, 1.53, 0.9 - s * 0.06], [0, -8.2 + s * 1.5, 0], s % 2 ? white : red);
      shin.position.z = 0.55;
      shin.rotation.x = -0.18;
      // Steel lattice up the inside of each leg.
      for (let s = 0; s < 11; s++) clad(part(shin, [0.09, 1.05, 0.09], [0, -8.5 + s * 0.78, -0.5], "#c9402a"), "ribbed").rotation.z = s % 2 ? 0.7 : -0.7;
      for (const e of [-0.36, 0.36]) part(shin, [0.08, 8.6, 0.08], [e, -4.5, -0.5], "#e8553a");
      g.add(shin);
      part(g, [1.3, 0.4, 1.7], [0, -8.75, 2.25], "#3a4450");
      const mesh = bake(g, this.material);
      leg.add(mesh);
      leg.position.y = 9;
      leg.rotation.y = a;
      this.body.add(leg);
      this.legs.push(leg);
    }
    const top = new T.Group();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6,
        x1 = Math.sin(a),
        z1 = Math.cos(a);
      for (let s = 0; s < 6; s++) part(top, [0.3 - s * 0.03, 1.3, 0.3 - s * 0.03], [x1 * (0.75 + s * 0.12), 10 + s * 1.28, z1 * (0.75 + s * 0.12)], s % 2 ? red : white);
      part(top, [0.26, 0.26, 0.26], [x1 * 1.36, 17.2, z1 * 1.36], "#ffb0a0", "#ff3a2a", new T.SphereGeometry(1, 8, 6));
    }
    // Cross-bracing between the three masts.
    const steel = (from: T.Vector3, to: T.Vector3) => {
      const m = clad(part(top, [0.08, from.distanceTo(to), 0.08], [0, 0, 0], "#d9482f"), "ribbed");
      m.position.copy(from).add(to).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), to.clone().sub(from).normalize());
    };
    const mast = (i: number, s: number) => {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
      return new T.Vector3(Math.sin(a) * (0.75 + s * 0.12), 9.6 + s * 1.28, Math.cos(a) * (0.75 + s * 0.12));
    };
    for (let i = 0; i < 3; i++)
      for (let s = 1; s < 4; s++) {
        steel(mast(i, s), mast(i + 1, s + 1));
        steel(mast(i + 1, s), mast(i, s + 1));
        steel(mast(i, s), mast(i + 1, s));
      }
    for (const [y, w] of [
      [8.8, 2.3],
      [11.4, 2.2],
      [14.4, 2.6],
    ])
      part(top, [w, 0.34, w], [0, y, 0], white);
    part(top, [1.9, 1.5, 1.9], [0, 9.9, 0], red);
    // Eyes, and a brow that has read the zoning report.
    for (const s of [-1, 1]) {
      part(top, [0.52, 0.52, 0.2], [s * 0.46, 10.1, 1], "#fffbe8", "#ffe07a");
      part(top, [0.2, 0.26, 0.1], [s * 0.4, 10.02, 1.12], "#20242c");
      part(top, [0.72, 0.18, 0.24], [s * 0.48, 10.46, 1.04], "#20242c").rotation.z = s * 0.38;
    }
    part(top, [0.8, 0.13, 0.12], [0, 9.42, 1], "#20242c");
    this.body.add(bake(top, this.material));
    this.root.add(this.body);
    const flat = <G extends T.BufferGeometry>(geo: G, opacity: number) => {
      const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: "#ff3b2f", transparent: true, opacity, depthWrite: false, depthTest: false, toneMapped: false }));
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      m.renderOrder = 3;
      return m;
    };
    this.circle = flat(new T.CircleGeometry(1, 40), 0.35);
    this.rim = flat(new T.RingGeometry(0.93, 1, 48), 0.95);
    this.place();
  }
  /** Add these to the scene too: they stay on the ground while the tower moves. */
  get marks() {
    return [this.circle, this.rim];
  }
  get alive() {
    return this.phase !== "dying";
  }
  /** True if this blow finishes it. */
  hurt(amount: number) {
    if (!this.alive || this.phase === "arrive") return false;
    this.health = Math.max(0, this.health - amount);
    this.flash = 1;
    if (this.health) return false;
    this.phase = "dying";
    this.t = 0;
    return true;
  }
  update(dt: number, target: T.Vector3): BossEvent | undefined {
    this.t += dt;
    this.flash = Math.max(0, this.flash - dt * 5);
    this.material.emissive.setScalar(this.flash * 0.6);
    let event: BossEvent | undefined;
    const dx = target.x - this.at.x,
      dz = target.z - this.at.z,
      d = Math.hypot(dx, dz);
    if (this.phase === "arrive") {
      if (this.t >= 0.9) {
        this.phase = "rest";
        this.t = 0;
        event = "land";
      }
    } else if (this.phase === "walk") {
      const step = Math.min(3.1 * dt, Math.max(0, d - 2));
      this.at.x += (dx / (d || 1)) * step;
      this.at.z += (dz / (d || 1)) * step;
      this.gait += dt * 5;
      if (d < BOSS_REACH && this.t > 0.6) {
        this.phase = "windup";
        this.t = 0;
        this.aim.set(target.x, elevation(target.x) + 0.2, target.z);
        event = "aim";
      }
    } else if (this.phase === "windup") {
      if (this.t >= WINDUP) {
        this.phase = "rest";
        this.t = 0;
        event = "stamp";
      }
    } else if (this.phase === "rest") {
      if (this.t > 1.5) {
        this.phase = "walk";
        this.t = 0;
      }
    } else if (this.t > 1.7) event = "gone";
    if (this.alive) this.root.rotation.y += Math.atan2(Math.sin(Math.atan2(dx, dz) - this.root.rotation.y), Math.cos(Math.atan2(dx, dz) - this.root.rotation.y)) * Math.min(1, dt * 3);
    this.place();
    return event;
  }
  private place() {
    const { phase, t } = this,
      wind = phase === "windup" ? t / WINDUP : 0;
    this.at.y = elevation(this.at.x);
    this.root.position.copy(this.at);
    this.body.position.y = phase === "arrive" ? 40 * Math.pow(1 - Math.min(1, t / 0.9), 2) : phase === "walk" ? Math.abs(Math.sin(this.gait)) * 0.25 : phase === "windup" ? wind * 1.1 : 0;
    const squash = phase === "rest" ? 0.12 * Math.exp(-t * 7) * Math.cos(t * 22) : 0;
    this.body.scale.set(1 + squash, 1 - squash, 1 + squash);
    // Timber: it goes over backwards.
    this.body.rotation.x = phase === "dying" ? -Math.min(1.5, Math.pow(t / 1.2, 2.4) * 1.5) : wind * -0.16;
    this.legs.forEach((l, i) => {
      l.rotation.x = phase === "walk" ? Math.sin(this.gait + (i * Math.PI * 2) / 3) * 0.16 : i === 0 ? wind * -0.55 : 0;
    });
    const show = phase === "windup";
    this.circle.visible = this.rim.visible = show;
    if (show) {
      this.circle.position.copy(this.aim);
      this.rim.position.copy(this.aim);
      this.circle.scale.setScalar(STAMP_RADIUS * wind);
      this.rim.scale.setScalar(STAMP_RADIUS);
    }
  }
}
