import * as THREE from "three";
import type { CastTarget, Track } from "../track/track";
import { paintFish } from "../weird/art";
import { softTexture } from "./fx";
import { discard } from "./discard";
import { mat } from "./riderView";
const LINE = 14;
/** The things hanging over jumps that PJ can hook, and the fishing line when he does. */
export class CastView {
  readonly root = new THREE.Group();
  private shown = new Map<CastTarget, THREE.Group>();
  private line = new THREE.Line(
    new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(LINE * 3), 3)),
    new THREE.LineBasicMaterial({ color: "#f4fbff", transparent: true }),
  );
  private glow = softTexture();
  private fishTex = (() => {
    const t = new THREE.CanvasTexture(paintFish("#e3923a"));
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  private time = 0;
  private left = 0;
  private hooked = new THREE.Vector3();
  constructor() {
    this.line.frustumCulled = false;
    this.line.visible = false;
    this.root.add(this.line);
  }
  clear() {
    for (const g of this.shown.values()) discard(g);
    this.shown.clear();
    this.left = 0;
    this.line.visible = false;
  }
  /** The line snaps out to a point and PJ swings from it for a moment. */
  hook(x: number, y: number) {
    this.hooked.set(x, y, 0);
    this.left = 0.55;
  }
  /** How far into the cast PJ's rod arm should be, 0…1. */
  get rod() {
    return Math.min(1, this.left * 6);
  }
  update(dt: number, camX: number, track: Track, tip: THREE.Vector3) {
    this.time += dt;
    for (let j = track.nextJump(camX - 70); j && j.lipX < camX + 110; j = track.nextJump(j.lipX + 0.01)) if (j.target && !j.target.used && !this.shown.has(j.target)) this.add(j.target);
    const { trout } = track;
    for (const [t, g] of this.shown) {
      g.visible = !trout || t.x < trout.x0 || t.x > trout.x1;
      if (t.used) {
        // The bobber's string stays behind.
        const string = g.getObjectByName("string");
        if (string) string.visible = false;
        // Yanked off its perch, spinning.
        g.position.y += dt * 14;
        g.position.x -= dt * 6;
        g.rotation.z += dt * 12;
        g.scale.multiplyScalar(Math.max(0, 1 - dt * 1.6));
      } else {
        g.position.set(t.x, t.y + Math.sin(this.time * 2.2 + t.x) * 0.3, 0);
        g.rotation.z = Math.sin(this.time * 1.7 + t.x) * 0.16;
      }
      if (t.x < camX - 80 || g.scale.x < 0.08) {
        discard(g);
        this.shown.delete(t);
      }
    }
    this.left = Math.max(0, this.left - dt);
    this.line.visible = this.left > 0;
    if (!this.left) return;
    // Out in the first tenth of a second, then taut.
    const out = Math.min(1, (0.55 - this.left) / 0.09),
      p = this.line.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < LINE; i++) {
      const u = (i / (LINE - 1)) * out;
      p.setXYZ(i, tip.x + (this.hooked.x - tip.x) * u, tip.y + (this.hooked.y - tip.y) * u + Math.sin(u * Math.PI) * (1 - out) * 2, tip.z * (1 - u));
    }
    p.needsUpdate = true;
    (this.line.material as THREE.LineBasicMaterial).opacity = Math.min(1, this.left * 5);
  }
  private add(t: CastTarget) {
    const g = new THREE.Group(),
      halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color: "#8ff7ff", transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })),
      ball = (color: string, r: number, x = 0, y = 0, z = 0) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), mat(color, 0.3));
        m.position.set(x, y, z);
        m.castShadow = true;
        g.add(m);
        return m;
      };
    halo.scale.setScalar(5);
    g.add(halo);
    if (t.kind === "bobber") {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.86, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat("#ff3b2f", 0.25)),
        stick = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.9, 8), mat("#1b1233")),
        up = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 60, 4), new THREE.MeshBasicMaterial({ color: "#f4fbff" }));
      ball("#fff4e0", 0.84);
      stick.position.y = 1.2;
      up.position.y = 31.5;
      up.name = "string";
      g.add(cap, stick, up);
    } else if (t.kind === "duck") {
      // A rubber duck. It has always been up here.
      ball("#ffd23a", 0.8).scale.set(1.25, 0.8, 0.9);
      ball("#ffd23a", 0.5, 0.62, 0.8);
      ball("#ffd23a", 0.3, -1, 0.35).scale.set(1.2, 0.8, 0.7);
      ball("#ff8c2a", 0.2, 1.15, 0.74).scale.set(1.4, 0.55, 1);
      for (const z of [-0.36, 0.36]) ball("#1b1233", 0.09, 0.86, 0.95, z);
    } else {
      const fish = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.fishTex, transparent: true }));
      fish.scale.set(3.6, 1.8, 1);
      g.add(fish);
    }
    this.shown.set(t, g);
    this.root.add(g);
  }
}
