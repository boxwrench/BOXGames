import * as T from "three";
import { cubeGeo } from "./kit";
import { elevation } from "./city";
// Pooled effects: one instanced mesh for all debris, recycled dust sprites, additive flashes and rings.
const DEBRIS = 700,
  DUST = 160,
  FLASHES = 20,
  RINGS = 16,
  BEAMS = 8;
interface Dust {
  sprite: T.Sprite;
  velocity: T.Vector3;
  life: number;
  max: number;
  size: number;
  grow: number;
  opacity: number;
}
interface Flash {
  mesh: T.Mesh<T.SphereGeometry, T.MeshBasicMaterial>;
  life: number;
  max: number;
  size: number;
}
interface Ring {
  mesh: T.Mesh<T.RingGeometry, T.MeshBasicMaterial>;
  life: number;
  max: number;
  radius: number;
}
function softTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d")!,
    g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.45, "rgba(255,255,255,.55)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}
interface Beam {
  mesh: T.Mesh<T.CylinderGeometry, T.MeshBasicMaterial>;
  life: number;
  width: number;
}
const UP = new T.Vector3(0, 1, 0);
export class FX {
  root = new T.Group();
  reduced = false;
  private debris: T.InstancedMesh;
  private pos = new Float32Array(DEBRIS * 3);
  private vel = new Float32Array(DEBRIS * 3);
  private rot = new Float32Array(DEBRIS * 3);
  private spin = new Float32Array(DEBRIS * 3);
  private life = new Float32Array(DEBRIS);
  private max = new Float32Array(DEBRIS);
  private size = new Float32Array(DEBRIS);
  private next = 0;
  private dust: Dust[] = [];
  private flashes: Flash[] = [];
  private rings: Ring[] = [];
  private beams: Beam[] = [];
  private m = new T.Matrix4();
  private q = new T.Quaternion();
  private e = new T.Euler();
  private v = new T.Vector3();
  private s = new T.Vector3();
  private c = new T.Color();
  private shade = new T.Color();
  constructor() {
    this.root.name = "effects";
    this.debris = new T.InstancedMesh(cubeGeo, new T.MeshStandardMaterial({ roughness: 0.75 }), DEBRIS);
    this.debris.frustumCulled = false;
    this.debris.castShadow = true;
    this.m.makeScale(0, 0, 0);
    for (let i = 0; i < DEBRIS; i++) {
      this.debris.setMatrixAt(i, this.m);
      this.debris.setColorAt(i, this.c.set("#ffffff"));
    }
    this.root.add(this.debris);
    const map = softTexture();
    for (let i = 0; i < DUST; i++) {
      const sprite = new T.Sprite(new T.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 }));
      sprite.visible = false;
      this.root.add(sprite);
      this.dust.push({ sprite, velocity: new T.Vector3(), life: 0, max: 1, size: 1, grow: 1, opacity: 0.8 });
    }
    const sphere = new T.SphereGeometry(1, 20, 14);
    for (let i = 0; i < FLASHES; i++) {
      const mesh = new T.Mesh(
        sphere,
        new T.MeshBasicMaterial({ transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }),
      );
      mesh.visible = false;
      this.root.add(mesh);
      this.flashes.push({ mesh, life: 0, max: 1, size: 1 });
    }
    const rod = new T.CylinderGeometry(1, 1, 1, 12, 1, true);
    for (let i = 0; i < BEAMS; i++) {
      const mesh = new T.Mesh(rod, new T.MeshBasicMaterial({ transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, side: T.DoubleSide }));
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.root.add(mesh);
      this.beams.push({ mesh, life: 0, width: 1 });
    }
    const ring = new T.RingGeometry(0.86, 1, 64);
    for (let i = 0; i < RINGS; i++) {
      const mesh = new T.Mesh(
        ring,
        new T.MeshBasicMaterial({ transparent: true, side: T.DoubleSide, depthWrite: false, toneMapped: false }),
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.root.add(mesh);
      this.rings.push({ mesh, life: 0, max: 1, radius: 1 });
    }
  }
  /** A bolt of light from one point to another. */
  beam(from: T.Vector3, to: T.Vector3, color: T.ColorRepresentation, width: number) {
    const b = this.beams.find((p) => p.life <= 0) ?? this.beams[0],
      along = to.clone().sub(from);
    b.mesh.position.copy(from).addScaledVector(along, 0.5);
    b.mesh.quaternion.setFromUnitVectors(UP, along.clone().normalize());
    b.mesh.scale.set(width, along.length(), width);
    b.mesh.material.color.set(color).multiplyScalar(this.reduced ? 1 : 3);
    b.life = 0.3;
    b.width = width;
    b.mesh.visible = true;
    this.flash(to, color, width * 2.6, 0.3, 2);
  }
  confetti(at: T.Vector3, count: number) {
    for (let i = 0; i < count; i += 3) this.burst(at, ["#ff7bc1", "#7de2d1", "#ffe07a", "#8fb0ff"][(i / 3) % 4 | 0], 3, 1.1, 1);
  }
  /** Solid chunks that tumble, bounce and shrink away. */
  burst(at: T.Vector3, color: T.ColorRepresentation, count: number, power = 1, scale = 1) {
    if (this.reduced) return;
    this.c.set(color);
    for (let n = 0; n < count; n++) {
      const i = this.next;
      this.next = (this.next + 1) % DEBRIS;
      const a = Math.random() * Math.PI * 2,
        out = (2 + Math.random() * 6) * power;
      this.pos.set([at.x + (Math.random() - 0.5) * scale, at.y + (Math.random() - 0.5) * scale, at.z + (Math.random() - 0.5) * scale], i * 3);
      this.vel.set([Math.cos(a) * out, (4 + Math.random() * 7) * power, Math.sin(a) * out], i * 3);
      this.rot.set([Math.random() * 6, Math.random() * 6, Math.random() * 6], i * 3);
      this.spin.set([(Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14], i * 3);
      this.max[i] = this.life[i] = 0.9 + Math.random() * 1.1;
      this.size[i] = (0.1 + Math.random() * 0.32) * scale;
      // Slight per-chunk shade variation keeps rubble from looking flat.
      this.debris.setColorAt(i, this.shade.copy(this.c).offsetHSL(0, 0, (Math.random() - 0.5) * 0.12));
    }
    this.debris.instanceColor!.needsUpdate = true;
  }
  /** Soft billboard clouds: dust, smoke and fire. */
  puff(at: T.Vector3, color: T.ColorRepresentation, count: number, size = 1, spread = 1, rise = 1, life = 1.1, opacity = 0.75) {
    if (this.reduced) return;
    for (let n = 0; n < count; n++) {
      const d = this.dust.find((p) => p.life <= 0) ?? this.dust.reduce((a, b) => (a.life < b.life ? a : b));
      const a = Math.random() * Math.PI * 2,
        r = Math.random() * spread;
      d.sprite.position.set(at.x + Math.cos(a) * r * 0.4, at.y + Math.random() * 0.3, at.z + Math.sin(a) * r * 0.4);
      d.velocity.set(Math.cos(a) * r * 1.6, (0.6 + Math.random() * 1.4) * rise, Math.sin(a) * r * 1.6);
      d.max = d.life = life * (0.7 + Math.random() * 0.6);
      d.size = size * (0.6 + Math.random() * 0.6);
      d.grow = 1.6 + Math.random();
      d.opacity = opacity;
      d.sprite.material.color.set(color);
      d.sprite.material.rotation = Math.random() * Math.PI * 2;
      d.sprite.visible = true;
    }
  }
  /** A bright additive bubble; with bloom it reads as a blast of light. */
  flash(at: T.Vector3, color: T.ColorRepresentation, size: number, life = 0.28, intensity = 3) {
    const f = this.flashes.find((p) => p.life <= 0) ?? this.flashes[0];
    f.mesh.position.copy(at);
    f.mesh.material.color.set(color).multiplyScalar(this.reduced ? 1 : intensity);
    f.max = f.life = life;
    f.size = size;
    f.mesh.visible = true;
  }
  ring(x: number, z: number, radius: number, color: T.ColorRepresentation, life = 0.6) {
    if (this.reduced) return;
    const r = this.rings.find((p) => p.life <= 0) ?? this.rings[0];
    r.mesh.position.set(x, elevation(x) + 0.16, z);
    r.mesh.material.color.set(color).multiplyScalar(3);
    r.max = r.life = life;
    r.radius = radius;
    r.mesh.visible = true;
  }
  update(dt: number) {
    if (!dt) return;
    let dirty = false;
    for (let i = 0; i < DEBRIS; i++) {
      if (this.life[i] <= 0) continue;
      dirty = true;
      this.life[i] -= dt;
      const o = i * 3;
      if (this.life[i] <= 0) {
        this.m.makeScale(0, 0, 0);
        this.debris.setMatrixAt(i, this.m);
        continue;
      }
      this.vel[o + 1] -= 22 * dt;
      for (let k = 0; k < 3; k++) {
        this.pos[o + k] += this.vel[o + k] * dt;
        this.rot[o + k] += this.spin[o + k] * dt;
      }
      const floor = elevation(this.pos[o]) + this.size[i] * 0.5;
      if (this.pos[o + 1] < floor) {
        this.pos[o + 1] = floor;
        this.vel[o + 1] = Math.abs(this.vel[o + 1]) * 0.3;
        this.vel[o] *= 0.6;
        this.vel[o + 2] *= 0.6;
        for (let k = 0; k < 3; k++) this.spin[o + k] *= 0.6;
      }
      const s = this.size[i] * Math.min(1, this.life[i] / 0.45);
      this.q.setFromEuler(this.e.set(this.rot[o], this.rot[o + 1], this.rot[o + 2]));
      this.m.compose(this.v.set(this.pos[o], this.pos[o + 1], this.pos[o + 2]), this.q, this.s.set(s, s, s));
      this.debris.setMatrixAt(i, this.m);
    }
    if (dirty) this.debris.instanceMatrix.needsUpdate = true;
    for (const d of this.dust) {
      if (d.life <= 0) continue;
      d.life -= dt;
      if (d.life <= 0) {
        d.sprite.visible = false;
        continue;
      }
      const t = 1 - d.life / d.max;
      d.velocity.multiplyScalar(Math.exp(-dt * 2.2));
      d.sprite.position.addScaledVector(d.velocity, dt);
      d.sprite.scale.setScalar(d.size * (1 + t * d.grow));
      d.sprite.material.opacity = d.opacity * Math.min(1, t * 8) * (1 - t) * (1 - t);
    }
    for (const f of this.flashes) {
      if (f.life <= 0) continue;
      f.life -= dt;
      if (f.life <= 0) {
        f.mesh.visible = false;
        continue;
      }
      const t = 1 - f.life / f.max;
      f.mesh.scale.setScalar(f.size * (0.35 + 0.65 * Math.sqrt(t)));
      f.mesh.material.opacity = (1 - t) * (1 - t);
    }
    for (const b of this.beams) {
      if (b.life <= 0) continue;
      b.life -= dt;
      const k = Math.max(0, b.life / 0.3);
      b.mesh.visible = k > 0;
      b.mesh.scale.x = b.mesh.scale.z = b.width * k;
      b.mesh.material.opacity = k;
    }
    for (const r of this.rings) {
      if (r.life <= 0) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.mesh.visible = false;
        continue;
      }
      const t = 1 - r.life / r.max;
      r.mesh.scale.setScalar(r.radius * (1 - Math.pow(1 - t, 3)));
      r.mesh.material.opacity = 1 - t;
    }
  }
  clear() {
    this.life.fill(0);
    this.m.makeScale(0, 0, 0);
    for (let i = 0; i < DEBRIS; i++) this.debris.setMatrixAt(i, this.m);
    this.debris.instanceMatrix.needsUpdate = true;
    for (const d of this.dust) (d.life = 0), (d.sprite.visible = false);
    for (const f of this.flashes) (f.life = 0), (f.mesh.visible = false);
    for (const b of this.beams) (b.life = 0), (b.mesh.visible = false);
    for (const r of this.rings) (r.life = 0), (r.mesh.visible = false);
  }
}
