import * as T from "three";
import { bake, clad, clay, part } from "./kit";
import { elevation, GRID, type Building } from "./city";
const COUNT = 64,
  EDGE = 23,
  SHIRTS = ["#ff5f6d", "#ffd23f", "#3fc7b8", "#5b9cff", "#ff9f4a", "#c58cff", "#ffffff", "#7fd05f"];
interface Local {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  spin: number;
  fear: number;
  phase: number;
}
/** The locals: one draw call of tiny people who stroll, bolt, get bounced and get straight back up. */
export class People {
  readonly mesh: T.InstancedMesh;
  private all: Local[] = [];
  private m = new T.Matrix4();
  private q = new T.Quaternion();
  private e = new T.Euler();
  private p = new T.Vector3();
  private s = new T.Vector3(1, 1, 1);
  constructor() {
    const g = new T.Group();
    part(g, [0.3, 0.34, 0.2], [0, 0.42, 0], "#ffffff");
    part(g, [0.24, 0.26, 0.17], [0, 0.13, 0], "#5a6a8a");
    clad(part(g, [1, 1, 1], [0, 0.73, 0], "#ffffff", undefined, new T.SphereGeometry(0.16, 12, 8)), "face");
    part(g, [0.17, 0.11, 0.17], [0, 0.83, -0.02], "#5a4436", undefined, new T.SphereGeometry(1, 10, 6));
    // Both arms up. They live here; they know the drill.
    for (const s of [-1, 1]) clad(part(g, [0.08, 0.34, 0.08], [s * 0.21, 0.68, 0], "#ffffff"), "face").rotation.z = s * -0.35;
    const body = bake(g, clay(0.8));
    this.mesh = new T.InstancedMesh(body.geometry, body.material, COUNT);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    const c = new T.Color();
    for (let i = 0; i < COUNT; i++) {
      this.mesh.setColorAt(i, c.set(SHIRTS[i % SHIRTS.length]));
      this.all.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, spin: 0, fear: 0, phase: Math.random() * 6 });
    }
    this.scatter();
  }
  /** Back to strolling along the kerbs. */
  scatter() {
    for (const l of this.all) {
      const kerb = (Math.floor(Math.random() * 5) - 2) * GRID + (Math.random() < 0.5 ? 2.05 : -2.05),
        along = (Math.random() * 2 - 1) * EDGE,
        way = Math.random() < 0.5 ? 1 : -1,
        onX = Math.random() < 0.5;
      Object.assign(l, { x: onX ? along : kerb, z: onX ? kerb : along, y: 0, vy: 0, fear: 0, vx: onX ? way * 0.7 : 0, vz: onX ? 0 : way * 0.7 });
    }
  }
  /** A shock through the ground bounces everyone nearby. */
  bounce(x: number, z: number, radius: number, power: number) {
    let n = 0;
    for (const l of this.all) {
      const dx = l.x - x,
        dz = l.z - z,
        d = Math.hypot(dx, dz);
      if (d > radius || l.y > 0) continue;
      const k = (1 - d / radius) * 0.7 + 0.3;
      Object.assign(l, { y: 0.01, vy: power * k, vx: (dx / (d || 1)) * power * 0.55 * k, vz: (dz / (d || 1)) * power * 0.55 * k, spin: (Math.random() - 0.5) * 16, fear: 3 });
      n++;
    }
    return n;
  }
  update(dt: number, time: number, monster: T.Vector3, buildings: Building[]) {
    this.all.forEach((l, i) => {
      const dx = l.x - monster.x,
        dz = l.z - monster.z,
        d = Math.hypot(dx, dz);
      if (l.y > 0) {
        l.vy -= 20 * dt;
        l.y += l.vy * dt;
        if (l.y <= 0) Object.assign(l, { y: 0, vy: 0, spin: 0 });
      } else {
        if (d < 7) l.fear = 1.6;
        l.fear = Math.max(0, l.fear - dt);
        if (l.fear) {
          // Away from the monster, a little to one side, as fast as tiny legs go.
          const a = Math.atan2(dz, dx) + (i % 2 ? 0.4 : -0.4);
          l.vx += (Math.cos(a) * 4.6 - l.vx) * Math.min(1, dt * 6);
          l.vz += (Math.sin(a) * 4.6 - l.vz) * Math.min(1, dt * 6);
        } else {
          const v = Math.hypot(l.vx, l.vz) || 1;
          l.vx *= 1 + (0.8 / v - 1) * Math.min(1, dt * 2);
          l.vz *= 1 + (0.8 / v - 1) * Math.min(1, dt * 2);
        }
        for (const b of buildings) {
          if (b.collapse >= 0 || b.topple) continue;
          const ox = b.w / 2 + 0.35 - Math.abs(l.x - b.x),
            oz = b.d / 2 + 0.35 - Math.abs(l.z - b.z);
          if (ox <= 0 || oz <= 0) continue;
          if (ox < oz) l.x += ox * (Math.sign(l.x - b.x) || 1);
          else l.z += oz * (Math.sign(l.z - b.z) || 1);
        }
        l.yaw = Math.atan2(l.vx, l.vz);
      }
      l.x += l.vx * dt;
      l.z += l.vz * dt;
      if (Math.abs(l.x) > EDGE) (l.x = Math.sign(l.x) * EDGE), (l.vx *= -1);
      if (Math.abs(l.z) > EDGE) (l.z = Math.sign(l.z) * EDGE), (l.vz *= -1);
      const run = l.fear ? 16 : 7,
        hop = l.y > 0 ? 0 : Math.abs(Math.sin(time * run + l.phase)) * (l.fear ? 0.14 : 0.05);
      this.q.setFromEuler(this.e.set(l.y > 0 ? l.spin * l.y * 0.4 : 0, l.yaw, l.y > 0 ? l.spin * l.y * 0.2 : Math.sin(time * run + l.phase) * 0.1));
      this.m.compose(this.p.set(l.x, elevation(l.x) + l.y + hop, l.z), this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
