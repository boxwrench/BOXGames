import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { bake, clad, part } from "./kit";
import { hide, type Hide, type Surface } from "./surfaces";
type V = [number, number, number];
/** A piece that swings by itself: tails, scarves, bookmarks. */
export interface Sway {
  g: T.Group;
  amount: number;
  phase: number;
}
export interface Sculpt {
  /** Left leg, right leg, left arm, right arm. */
  limbs: T.Group[];
  halo: T.Group;
  sway: Sway[];
  /** Squashed for a moment now and then: a blink. */
  eyes: T.Group[];
  /** Something hovering by the monster, not counted in its height. */
  float: T.Group;
}
const vec = (p: number[]) => new T.Vector3(p[0], p[1], p[2]);
const UP = new T.Vector3(0, 1, 0);
/** Hands out shapes, remembers which moving piece each belongs to, and fuses every piece into one mesh at the end. */
class Clay {
  private pieces: { joint: T.Group; scratch: T.Group }[] = [];
  private to!: T.Group;
  constructor(
    readonly root: T.Group,
    readonly material: T.Material,
  ) {
    this.on(root);
  }
  /** Everything after this belongs to `joint`. */
  on(joint: T.Group) {
    let piece = this.pieces.find((p) => p.joint === joint);
    if (!piece) this.pieces.push((piece = { joint, scratch: new T.Group() }));
    this.to = piece.scratch;
    return joint;
  }
  joint(at: V, parent: T.Object3D = this.root) {
    const g = new T.Group();
    g.position.set(...at);
    parent.add(g);
    return this.on(g);
  }
  finish() {
    for (const { joint, scratch } of this.pieces) if (scratch.children.length) joint.add(bake(scratch, this.material));
  }
  add(geo: T.BufferGeometry, at: V, size: V, color: string, surface: Surface = "plain", glow?: string) {
    return clad(part(this.to, size, at, color, glow, geo), surface);
  }
  ball(at: V, size: V, color: string, surface: Surface = "plain", glow?: string) {
    const big = Math.max(...size);
    return this.add(new T.SphereGeometry(1, big > 0.6 ? 30 : big > 0.2 ? 16 : 9, big > 0.6 ? 20 : big > 0.2 ? 11 : 7), at, size, color, surface, glow);
  }
  slab(at: V, size: V, color: string, r = 0.08, surface: Surface = "plain", glow?: string) {
    return this.add(new RoundedBoxGeometry(size[0], size[1], size[2], 2, Math.min(r, ...size.map((s) => s * 0.49))), at, [1, 1, 1], color, surface, glow);
  }
  /** A ball of fur: a stack of shells, each showing fewer strands than the one below. */
  fur(at: V, size: V, color: string, length = 0.2) {
    const shells = 7,
      big = Math.max(...size) > 1;
    for (let i = 0; i < shells; i++) {
      const t = i / shells,
        m = this.add(new T.SphereGeometry(1, big ? 24 : 16, big ? 16 : 10), at, size.map((s) => s + t * length) as V, color, "fur");
      m.userData.layer = t * 0.98 + 0.005;
    }
  }
  /** A tapered drum standing on y. */
  drum(at: V, top: number, bottom: number, height: number, color: string, surface: Surface = "plain", glow?: string, sides = 24) {
    return this.add(new T.CylinderGeometry(top, bottom, height, sides), at, [1, 1, 1], color, surface, glow);
  }
  hoop(at: V, r: number, tube: number, color: string, surface: Surface = "plain", glow?: string, arc = Math.PI * 2) {
    return this.add(new T.TorusGeometry(r, tube, 8, Math.max(10, Math.round(arc * 5)), arc), at, [1, 1, 1], color, surface, glow);
  }
  /** Sweeps a circle along a curve, as thick as `width(t)` says at each point: arms, horns, tails, rays. */
  sweep(points: number[][], width: (t: number) => number, color: string, o: { sides?: number; flat?: boolean; surface?: Surface; glow?: string; steps?: number; squash?: number } = {}) {
    const curve = new T.CatmullRomCurve3(points.map(vec)),
      steps = o.steps ?? 10;
    let geo: T.BufferGeometry = new T.TubeGeometry(curve, steps, 1, o.sides ?? 12);
    const pos = geo.attributes.position,
      uv = geo.attributes.uv,
      v = new T.Vector3(),
      c = new T.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const t = uv.getX(i);
      curve.getPointAt(Math.min(1, t), c);
      v.fromBufferAttribute(pos, i).sub(c).multiplyScalar(Math.max(0.001, width(t)));
      if (o.squash) v.z *= o.squash;
      pos.setXYZ(i, c.x + v.x, c.y + v.y, c.z + v.z);
    }
    if (o.flat) geo = geo.toNonIndexed();
    geo.computeVertexNormals();
    return this.add(geo, [0, 0, 0], [1, 1, 1], color, o.surface, o.glow);
  }
  /** A pointed, slightly curved claw, horn or tooth. */
  claw(at: V, tip: V, r: number, color = "#f4e6c8", surface: Surface = "gloss", bend = 0.25) {
    const a = vec(at),
      b = vec(tip),
      mid = a.clone().lerp(b, 0.5).addScaledVector(UP, a.distanceTo(b) * bend);
    return this.sweep([a.toArray(), mid.toArray(), b.toArray()], (t) => r * Math.sqrt(1 - t) * (0.85 + 0.3 * Math.sin(t * 3)), color, { surface, sides: 10, steps: 6 });
  }
  /** A cut gemstone growing from `at` in direction `dir`. */
  crystal(at: V, dir: V, length: number, r: number, color: string, glow = color) {
    const d = vec(dir).normalize(),
      end = vec(at).addScaledVector(d, length);
    return this.sweep([at, vec(at).lerp(end, 0.5).toArray(), end.toArray()], (t) => r * (t < 0.42 ? 0.55 + t * 1.07 : (1 - t) / 0.58), color, { sides: 6, flat: true, surface: "crystal", glow, steps: 7 });
  }
  /** A flat strip through some points. */
  strip(points: number[][], width: number, color: string, across: V = [1, 0, 0], surface: Surface = "plain") {
    const curve = new T.CatmullRomCurve3(points.map(vec)),
      n = 14,
      x = vec(across),
      verts: number[] = [];
    const normals: number[] = [];
    const at = (i: number, s: number, lift: number) => {
      const t = i / n,
        tangent = curve.getTangentAt(t),
        side = x.clone().addScaledVector(tangent, -x.dot(tangent)).normalize();
      const out = new T.Vector3().crossVectors(side, tangent),
        p = curve.getPointAt(t).addScaledVector(side, (s * width) / 2).addScaledVector(out, lift);
      return { p, n: out.multiplyScalar(Math.sign(lift)) };
    };
    type Corner = ReturnType<typeof at>;
    const quad = (...[a, b, c, d]: Corner[]) =>
      [a, b, c, a, c, d].forEach(({ p, n }) => {
        verts.push(p.x, p.y, p.z);
        normals.push(n.x, n.y, n.z);
      });
    for (let i = 0; i < n; i++)
      for (const l of [0.025, -0.025]) {
        const [a, b, c, d] = [at(i, -1, l), at(i, 1, l), at(i + 1, 1, l), at(i + 1, -1, l)];
        if (l > 0) quad(a, b, c, d);
        else quad(d, c, b, a);
      }
    const geo = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(verts, 3)).setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
    return this.add(geo, [0, 0, 0], [1, 1, 1], color, surface);
  }
  extrude(outline: number[][], depth: number, at: V, color: string, surface: Surface = "plain", glow?: string, bevel = 0.03) {
    const shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)));
    return this.add(new T.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 }), at, [1, 1, 1], color, surface, glow);
  }
  /** A clenched fist hanging at `y`, knuckles forward. */
  fist(y: number, r: number, side: number, color: string, knuckle = color, surface: Surface = "plain") {
    this.ball([0, y, 0], [r * 0.92, r * 0.88, r], color, surface);
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * r * 0.46;
      this.slab([x, y - r * 0.02, r * 0.72], [r * 0.45, r * 0.62, r * 0.66], knuckle, r * 0.2, surface);
      this.slab([x, y - r * 0.55, r * 0.52], [r * 0.43, r * 0.5, r * 0.6], color, r * 0.19, surface);
    }
    this.slab([-side * r * 0.5, y - r * 0.42, r * 0.98], [r * 0.95, r * 0.36, r * 0.36], color, r * 0.16, surface).rotation.z = side * 0.25;
  }
  /** A big flat foot with claws, sole at `y`. */
  foot(y: number, w: number, color: string, claws = 3, tint = "#f4e6c8", surface: Surface = "plain") {
    this.ball([0, y + w * 0.44, 0.12], [w, w * 0.62, w * 1.18], color, surface);
    for (let i = 0; i < claws; i++) {
      const x = (i - (claws - 1) / 2) * w * (1.5 / claws);
      this.ball([x, y + w * 0.3, w * 0.98], [w * 0.36, w * 0.36, w * 0.5], color, surface);
      this.claw([x, y + w * 0.36, w * 1.25], [x * 1.08, y + w * 0.05, w * 1.85], w * 0.24, tint);
    }
  }
}
/** Four-pointed sparkle outline. */
const sparkle = (r: number, waist = 0.27) => Array.from({ length: 8 }, (_, i) => [Math.sin((i * Math.PI) / 4) * r * (i % 2 ? waist : 1), Math.cos((i * Math.PI) / 4) * r * (i % 2 ? waist : 1.12)]);
/** A soft arch with flared feet, two wide and rising from −0.92 to 0.92. */
const arch = (size: number) => {
  const outer = [[0, 0.92], [0.2, 0.85], [0.35, 0.62], [0.49, 0.2], [0.63, -0.25], [0.79, -0.58], [0.96, -0.76], [1, -0.86], [0.92, -0.92]],
    inner = [[0.75, -0.82], [0.6, -0.64], [0.45, -0.36], [0.3, -0.15], [0.13, -0.06], [0, -0.04]],
    right = [...outer, ...inner],
    all = [...right, ...right.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
  return new T.SplineCurve([...all, all[0]].map(([x, y]) => new T.Vector2(x * size, y * size))).getPoints(110).slice(0, -1).map((p) => [p.x, p.y]);
};
/** Blue feet, through green and yellow on one shoulder and violet on the other, to a red-hot top. */
const spectrum = (size: number, midY: number) => (v: T.Vector3, out: T.Color) => {
  const x = v.x / size,
    y = (v.y - midY) / size,
    up = T.MathUtils.smoothstep(y, -0.15, 0.8);
  out.set("#2f7dff").lerp(tone.set(x < 0 ? "#35c46a" : "#9a5cf0"), T.MathUtils.smoothstep(y, -0.35, 0.3) * Math.min(1, Math.abs(x) * 3));
  out.lerp(tone.set("#ffc21f").lerp(hotTone, T.MathUtils.smoothstep(x, -0.16, 0.14)), up);
};
const tone = new T.Color(),
  hotTone = new T.Color("#ff4a36");
const blob = (a: number, b: number) => (t: number) => a + (b - a) * t;
type Builder = (c: Clay, s: Sculpt) => void;
const limbs = (c: Clay, s: Sculpt, hip: V, shoulder: V, leg: (side: number) => void, arm: (side: number) => void) => {
  for (let i = 0; i < 4; i++) {
    const side = i % 2 ? 1 : -1,
      at = i < 2 ? hip : shoulder;
    s.limbs.push(c.joint([side * at[0], at[1], at[2]]));
    (i < 2 ? leg : arm)(side);
  }
  c.on(c.root);
};
const astra: Builder = (c, s) => {
  const pearl = "#efeae0",
    shell = "#d8d2c8",
    navy = "#242c52",
    dark = "#0c1122",
    teal = "#4dffe0",
    lit = "#1fd8bc",
    lamp = (at: V, size: V) => c.slab(at, size, teal, 0.05, "gloss", lit);
  // Padded suit, armour over it.
  c.ball([0, 2.5, 0], [0.98, 1.1, 0.78], navy);
  c.ball([0, 2.95, 0.06], [1.14, 0.86, 0.86], pearl);
  c.slab([0, 1.72, 0.02], [1.5, 0.26, 1.3], navy, 0.1);
  lamp([0, 1.72, 0.7], [0.5, 0.14, 0.08]);
  c.ball([0, 1.38, 0.04], [0.72, 0.46, 0.62], pearl);
  for (const x of [-1, 1]) {
    c.slab([x * 0.76, 1.5, 0.2], [0.5, 0.62, 0.8], pearl, 0.14).rotation.z = x * 0.22;
    c.slab([x * 0.62, 3.42, 0.66], [0.2, 0.86, 0.12], navy, 0.04).rotation.set(-0.55, 0, x * 0.32);
    c.slab([x * 0.66, 3.3, 0.78], [0.3, 0.22, 0.1], "#8d97a0", 0.03, "metal").rotation.set(-0.5, 0, x * 0.32);
  }
  // The orbital knot, glowing in a hexagonal window.
  c.drum([0, 2.72, 0.74], 0.72, 0.8, 0.34, shell, "plain", undefined, 6).rotation.x = Math.PI / 2;
  c.drum([0, 2.72, 0.8], 0.6, 0.6, 0.3, dark, "gloss", undefined, 6).rotation.x = Math.PI / 2;
  for (let i = 0; i < 3; i++) {
    const loop = c.hoop([0, 2.72, 0.99], 0.46, 0.042, teal, "gloss", lit);
    loop.scale.set(0.42, 1, 1);
    loop.rotation.z = (i * Math.PI) / 3 + 0.52;
  }
  c.ball([0, 2.72, 0.99], [0.1, 0.1, 0.08], "#ffffff", "gloss", teal);
  // Helmet.
  c.drum([0, 3.74, 0], 0.72, 0.82, 0.3, navy);
  c.ball([0, 4.78, -0.04], [1.28, 1.12, 1.18], pearl);
  c.ball([0, 4.72, 0.36], [1.03, 0.78, 0.92], dark, "gloss");
  const rim = c.hoop([0, 4.73, 0.6], 1, 0.09, shell);
  rim.scale.set(1.03, 0.8, 1);
  for (const x of [-0.52, 0.52]) c.hoop([x, 4.78, -0.06], 1.09, 0.014, "#9a948c").rotation.y = Math.PI / 2;
  c.slab([0, 5.86, -0.1], [0.52, 0.2, 1], shell, 0.08);
  lamp([0, 5.93, 0.1], [0.3, 0.14, 0.5]);
  for (const x of [-1, 1]) {
    c.drum([x * 1.26, 4.74, -0.1], 0.42, 0.46, 0.2, shell).rotation.z = Math.PI / 2;
    c.hoop([x * 1.37, 4.74, -0.1], 0.26, 0.06, teal, "gloss", lit).rotation.y = Math.PI / 2;
  }
  // One unimpressed eye.
  s.eyes.push(c.joint([0, 4.62, 1.26]));
  c.ball([0, 0, -0.03], [0.4, 0.38, 0.09], teal, "gloss", lit);
  c.ball([0, 0.02, 0.03], [0.2, 0.2, 0.07], dark, "gloss");
  c.ball([0.11, 0.11, 0.09], [0.06, 0.06, 0.03], "#ffffff", "gloss", "#ffffff");
  c.slab([0, 0.3, 0.02], [1, 0.3, 0.16], "#141a34", 0.1).rotation.z = -0.13;
  c.on(c.root);
  // Jetpack.
  c.slab([0, 3, -0.86], [0.5, 1.2, 0.5], navy, 0.14);
  lamp([0, 3.2, -1.13], [0.16, 0.5, 0.06]);
  for (const x of [-1, 1]) {
    c.ball([x * 0.52, 3.32, -1], [0.38, 0.5, 0.38], pearl);
    c.drum([x * 0.52, 2.72, -1], 0.38, 0.34, 0.9, pearl);
    c.drum([x * 0.52, 2.12, -1], 0.26, 0.4, 0.34, "#59636e", "metal");
    c.ball([x * 0.52, 1.96, -1], [0.3, 0.1, 0.3], teal, "gloss", lit);
    lamp([x * 0.52, 2.86, -1.37], [0.14, 0.5, 0.07]);
  }
  limbs(c, s, [0.66, 1.42, 0], [1.34, 3.42, 0],
    (x) => {
      c.sweep([[0, 0.15, 0], [x * 0.05, -0.4, 0.02], [x * 0.06, -0.95, 0]], blob(0.46, 0.42), navy);
      c.slab([x * 0.04, -0.38, 0.4], [0.56, 0.46, 0.24], pearl, 0.12);
      c.drum([x * 0.06, -0.8, 0.02], 0.48, 0.66, 0.42, pearl);
      c.hoop([x * 0.06, -0.62, 0.02], 0.49, 0.045, shell).rotation.x = Math.PI / 2;
      lamp([x * 0.62, -0.8, 0.1], [0.08, 0.28, 0.14]);
      c.foot(-1.42, 0.56, navy);
    },
    (x) => {
      c.sweep([[0, 0.05, 0], [x * 0.32, -0.45, 0], [x * 0.42, -1, 0.08]], blob(0.4, 0.36), navy);
      for (let i = 0; i < 3; i++) c.hoop([x * (0.2 + i * 0.08), -0.24 - i * 0.18, 0.02], 0.385, 0.03, "#181f3e").rotation.set(Math.PI / 2, x * -0.4, 0);
      c.ball([x * 0.12, 0.08, 0], [0.62, 0.44, 0.66], pearl).rotation.z = x * -0.4;
      lamp([x * 0.32, 0.26, 0.48], [0.34, 0.1, 0.1]);
      c.drum([x * 0.44, -1.12, 0.08], 0.46, 0.62, 0.7, pearl);
      c.hoop([x * 0.44, -0.8, 0.08], 0.47, 0.06, shell).rotation.x = Math.PI / 2;
      lamp([x * 0.62, -1.08, 0.58], [0.12, 0.4, 0.08]);
      c.joint([x * 0.46, 0, 0.1], s.limbs[s.limbs.length - 1]);
      c.fist(-1.78, 0.56, x, navy, pearl);
    });
  c.on(s.halo);
  for (const [r, tilt, y] of [[1.62, 0.32, 5.25], [1.48, -0.24, 4.45]]) {
    c.hoop([0, y, 0], r, 0.024, "#b9c2c8", "metal").rotation.set(Math.PI / 2 + tilt, 0, 0);
    for (const [a, size] of [[0.4, 0.26], [3.5, 0.15]]) {
      const m: V = [Math.cos(a) * r, y - Math.sin(a) * r * Math.sin(tilt), Math.sin(a) * r * Math.cos(tilt)];
      c.ball(m, [size, size, size], "#cfcac0", "stone");
    }
  }
};
const fable: Builder = (c, s) => {
  const clay = "#e08850",
    pale = "#eda676",
    mane = "#e8702a",
    leather = "#7d2626",
    gold = "#e0a93a",
    page = "#fbeccb",
    stone = "#73665c";
  // The body is an open book: leather boards, two swelling page blocks, brass corners, a ribbed spine.
  c.ball([0, 2.4, 0], [1.1, 1.3, 0.3], clay);
  c.ball([0, 3.62, 0], [0.9, 0.42, 0.55], clay);
  /** How far the open page swells forward, `u` across from the spine. */
  const swell = (u: number) => 0.36 + 0.44 * Math.sin(Math.PI * Math.pow(u / 1.34, 0.62) * 0.86);
  /** Ink that follows the curve of the paper. */
  const ink = (x: number, u: number, y: number, w: number, h: number, tint: string) => {
    for (let i = 0; i < 4; i++) {
      const at = u + ((i + 0.5) / 4 - 0.5) * w;
      c.slab([x * at, y, 0.045 + swell(at)], [w / 4 + 0.012, h, 0.03], tint, 0.005).rotation.y = -x * Math.atan((swell(at + 0.02) - swell(at - 0.02)) / 0.04);
    }
  };
  for (const x of [-1, 1]) {
    c.slab([x * 0.78, 2.5, -0.34], [1.58, 2.62, 0.2], leather, 0.06).rotation.y = x * -0.1;
    const bulge = Array.from({ length: 17 }, (_, i) => [(i / 16) * 1.34, swell((i / 16) * 1.34)]),
      half = [...bulge, [1.36, -0.24], [0, -0.24]].map(([a, b]) => [a * x, -b]);
    const block = c.extrude(half, 2.2, [0, 1.4, 0.04], page, "pages", undefined, 0.02);
    block.rotation.x = -Math.PI / 2;
    // Lines of text, and a picture of today's plan.
    for (let i = 0; i < 7; i++) {
      if (x > 0 && i < 3) continue;
      ink(x, 0.7 - (i % 3) * 0.05, 3.16 - i * 0.22, 0.8 - (i % 3) * 0.1, 0.06, "#a5835c");
    }
    for (const y of [-1, 1]) {
      c.slab([x * 1.3, 2.5 + y * 1.13, -0.28], [0.4, 0.4, 0.34], gold, 0.06, "metal").rotation.y = x * -0.1;
      c.ball([x * 1.3, 2.5 + y * 1.13, -0.1], [0.07, 0.07, 0.05], "#fff0b0", "metal");
    }
    for (let i = 0; i < 9; i++) c.slab([x * 1.36, 1.62 + i * 0.22, -0.47], [0.03, 0.12, 0.03], "#f0dcb8", 0.01);
  }
  for (const [px, h] of [[0.36, 0.34], [0.58, 0.56], [0.8, 0.42]]) ink(1, px + 0.08, 2.68 + h / 2, 0.19, h, "#cf5a2a");
  c.drum([0, 2.5, -0.46], 0.26, 0.26, 2.6, "#8f3030");
  for (let i = 0; i < 4; i++) c.hoop([0, 1.6 + i * 0.6, -0.46], 0.27, 0.055, "#a33a38").rotation.x = Math.PI / 2;
  // Mane: two rows of fat clay rays, with a few swept over the back.
  const ray = (a: number, len: number, z: number, tint: string, lean: number) => {
    const d = [Math.sin(a), Math.cos(a)];
    c.sweep([[d[0] * 0.4, 4.62 + d[1] * 0.4, z], [d[0] * (0.4 + len * 0.55), 4.62 + d[1] * (0.4 + len * 0.55), z + lean * 0.4], [d[0] * (0.4 + len), 4.62 + d[1] * (0.4 + len), z + lean]], (t) => 0.27 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.78)), 0.75), tint);
  };
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2,
      low = Math.cos(a) < -0.5;
    ray(a, low ? 0.72 : 1.2, low ? 0.5 : 0.1, mane, low ? 0.12 : -0.12);
    ray(a + 0.24, low ? 0.6 : 1.02, -0.2, "#cc551a", -0.3);
  }
  for (let i = 0; i < 9; i++) ray(i * 0.7, 0.78, -0.5, mane, -0.5);
  c.ball([0, 4.6, -0.18], [0.72, 0.72, 0.6], "#cc551a");
  // A kind, worried face.
  c.ball([0, 4.62, 0.3], [0.78, 0.8, 0.66], pale);
  c.ball([0, 4.36, 0.74], [0.58, 0.36, 0.42], pale);
  for (const x of [-1, 1]) {
    c.ball([x * 0.18, 4.5, 1.1], [0.04, 0.03, 0.03], "#a4552c");
    c.sweep([[x * 0.14, 5.12, 0.88], [x * 0.3, 5.08, 0.88], [x * 0.46, 4.94, 0.82]], () => 0.05, "#b55522");
    c.claw([x * 0.34, 4.27, 1.02], [x * 0.35, 4.02, 1.09], 0.075, "#fff6e2", "gloss", 0);
    c.hoop([x * 0.29, 4.6, 1.1], 0.17, 0.02, gold, "metal");
    c.ball([x * 0.5, 4.38, 0.86], [0.13, 0.09, 0.06], "#e88a62");
  }
  c.sweep([[-0.12, 4.6, 1.12], [0, 4.66, 1.15], [0.12, 4.6, 1.12]], () => 0.018, gold, { surface: "metal", steps: 5 });
  c.sweep([[-0.4, 4.32, 1.02], [-0.18, 4.23, 1.13], [0.18, 4.23, 1.13], [0.4, 4.32, 1.02]], () => 0.024, "#8a3f1e");
  for (const x of [-1, 1]) {
    s.eyes.push(c.joint([x * 0.3, 4.82, 0.9]));
    c.ball([0, 0, 0], [0.12, 0.14, 0.09], "#1c1414", "gloss");
    c.ball([0.035, 0.05, 0.07], [0.038, 0.038, 0.03], "#ffffff", "gloss", "#ffffff");
  }
  // The bookmark trails behind like a tail.
  s.sway.push({ g: c.joint([0, 1.3, 0.1]), amount: 0.22, phase: 0 });
  c.strip([[0, 0, 0], [0.04, -0.45, 0.24], [0.2, -0.9, 0.2], [0.3, -1.2, 0.45]], 0.32, "#c0242c");
  limbs(c, s, [0.66, 1.42, -0.05], [1.42, 3.36, -0.06],
    (x) => {
      c.sweep([[0, 0.1, 0], [x * 0.06, -0.5, 0], [x * 0.08, -1.2, 0.02]], (t) => 0.5 + t * 0.14, clay);
      for (const y of [-0.34, -0.78]) c.hoop([x * 0.06, y, 0], 0.55 + (y < -0.5 ? 0.03 : 0), 0.026, "#b9622f").rotation.x = Math.PI / 2;
      c.ball([x * 0.08, -1.12, 0.14], [0.68, 0.32, 0.78], clay);
      for (const t of [-1, 0, 1]) c.ball([x * 0.08 + t * 0.36, -1.16, 0.86 - Math.abs(t) * 0.13], [0.17, 0.22, 0.16], page, "gloss");
    },
    (x) => {
      c.ball([x * 0.06, 0, 0], [0.6, 0.62, 0.6], clay);
      c.sweep([[x * 0.1, -0.1, 0], [x * 0.3, -0.5, 0], [x * 0.38, -0.95, 0.06]], (t) => 0.5 + t * 0.04, clay);
      // Page-edge cuffs over fists of plain old rock.
      c.drum([x * 0.4, -1.02, 0.08], 0.58, 0.62, 0.52, page, "pages");
      for (const y of [-0.74, -1.3]) c.hoop([x * 0.4, y, 0.08], 0.57, 0.07, pale).rotation.x = Math.PI / 2;
      const rock = (at: V, r: number) => c.add(new T.IcosahedronGeometry(1, 1).toNonIndexed(), at, [r, r * 0.95, r], stone, "stone").rotation.set(at[0], at[1], at[2]);
      rock([x * 0.42, -1.72, 0.1], 0.62);
      for (let i = 0; i < 4; i++) rock([x * 0.42 + (i - 1.5) * 0.27, -1.78, 0.6], 0.21);
      rock([x * 0.42 - x * 0.42, -1.62, 0.5], 0.2);
    });
};
const gemini: Builder = (c, s) => {
  const blue = "#2f86ee",
    violet = "#9a46dc",
    sky = "#8fd4ff",
    lilac = "#e0a6ff",
    /** Blue on one side, violet on the other, melting together down the middle. */
    split = (m: T.Mesh, a = blue, b = violet) => {
      const p = new T.Color(a),
        q = new T.Color(b);
      m.userData.paint = (v: T.Vector3, out: T.Color) => out.copy(p).lerp(q, T.MathUtils.smoothstep(v.x, -0.16, 0.16));
    };
  split(c.ball([0, 2.35, 0], [1.2, 1.35, 0.95], blue));
  split(c.ball([0, 3.1, 0], [1.28, 0.8, 0.82], blue));
  split(c.ball([0, 2.12, 0.34], [0.92, 1.12, 0.78], sky), sky, lilac);
  for (let i = 0; i < 4; i++) {
    const y = 1.46 + i * 0.36,
      w = 0.8 * Math.sqrt(1 - ((y + 0.06 - 2.12) / 1.12) ** 2);
    c.sweep(Array.from({ length: 9 }, (_, k) => {
      const x = (k / 4 - 1) * w,
        h = y + 0.1 * (x / w) ** 2;
      return [x, h, 0.345 + 0.78 * Math.sqrt(Math.max(0, 1 - (x / 0.92) ** 2 - ((h - 2.12) / 1.12) ** 2))];
    }), () => 0.022, "#5a5ac8", { steps: 16, sides: 6 });
  }
  // An arch that ignores gravity: a small one on the chest, a great one hovering behind both heads.
  c.extrude(arch(0.62), 0.08, [0, 3.1, 0.76], "#ffffff", "gloss", undefined, 0.07);
  c.extrude(arch(0.62), 0.12, [0, 3.1, 0.84], "#ffffff", "gloss").userData.paint = spectrum(0.62, 3.1);
  c.on(s.float);
  const great = c.extrude(arch(2.15), 0.34, [0, 5.35, -1.25], "#ffffff", "gloss", undefined, 0.09);
  great.userData.paint = spectrum(2.15, 5.35);
  for (const [px, py, r, tint] of [[-2.3, 4.7, 0.16, "#35c46a"], [2.35, 5.3, 0.2, "#9a5cf0"], [-1.75, 6.5, 0.13, "#ffc21f"], [1.7, 6.8, 0.15, "#ff4a36"]] as const) c.crystal([px, py - r, -1.1], [0, 1, 0], r * 3, r, tint);
  c.on(c.root);
  for (const x of [-1, 1]) {
    const col = x < 0 ? blue : violet,
      gem = x < 0 ? "#7cc8ff" : "#d58cff",
      deep = x < 0 ? "#1a57b0" : "#6a2aa8",
      hx = x * 0.74;
    c.sweep([[x * 0.42, 3.3, 0], [x * 0.6, 3.85, 0.02], [hx, 4.4, 0.05]], (t) => 0.58 - t * 0.14, col);
    c.ball([hx, 4.78, 0.02], [0.68, 0.64, 0.64], col);
    c.ball([hx, 4.6, 0.5], [0.5, 0.33, 0.42], col);
    for (const n of [-0.14, 0.14]) c.ball([hx + n, 4.75, 0.86], [0.04, 0.03, 0.03], deep);
    c.extrude(sparkle(0.24), 0.05, [hx, 5.14, 0.5], "#ffffff", "crystal", "#ffffff").rotation.x = -0.45;
    if (x < 0) {
      // The curious one.
      c.ball([hx, 4.44, 0.76], [0.3, 0.12, 0.15], "#5a1830", "gloss");
      c.ball([hx, 4.38, 0.84], [0.16, 0.06, 0.08], "#ff8a9a");
      for (const t of [-0.24, 0.24]) c.claw([hx + t, 4.51, 0.84], [hx + t, 4.35, 0.88], 0.06, "#fff6e2", "gloss", 0);
    } else {
      // The grumpy one.
      c.sweep([[hx - 0.34, 4.4, 0.78], [hx, 4.5, 0.93], [hx + 0.34, 4.4, 0.78]], () => 0.026, deep);
      for (const t of [-0.26, 0.26]) c.claw([hx + t, 4.42, 0.84], [hx + t, 4.62, 0.93], 0.07, "#fff6e2", "gloss", 0);
    }
    for (const e of [-1, 1]) {
      c.sweep([[hx + e * 0.1, x < 0 ? 5.06 : 4.93, 0.63], [hx + e * 0.26, x < 0 ? 5.12 : 5.02, 0.58], [hx + e * 0.42, x < 0 ? 5.04 : 5.12, 0.46]], () => 0.055, deep);
      s.eyes.push(c.joint([hx + e * 0.26, 4.86, 0.52]));
      c.ball([0, 0, 0], [0.15, x < 0 ? 0.18 : 0.12, 0.11], "#ffffff", "gloss");
      c.ball([0, -0.01, 0.07], [0.09, x < 0 ? 0.11 : 0.09, 0.06], "#161228", "gloss");
      c.ball([0.03, 0.05, 0.12], [0.03, 0.03, 0.02], "#ffffff", "gloss", "#ffffff");
      c.on(c.root);
    }
    // Crystal crest, shoulder clusters.
    for (let i = 0; i < 7; i++) {
      const a = (i / 6 - 0.5) * 2.5;
      c.crystal([hx + Math.sin(a) * 0.5, 4.9 + Math.cos(a) * 0.45, -0.1], [Math.sin(a), Math.cos(a) + 0.2, -0.15], 0.8 - Math.abs(i - 3) * 0.09, 0.2, gem);
      if (i % 2) c.crystal([hx + Math.sin(a) * 0.4, 4.9 + Math.cos(a) * 0.3, -0.42], [Math.sin(a), Math.cos(a), -0.8], 0.6, 0.19, gem);
    }
  }
  // Gems down the back and onto the tail.
  for (let i = 0; i < 4; i++) c.crystal([0, 3.7 - i * 0.56, -0.72 - Math.sin(i * 0.8) * 0.18], [0, 1, -0.75], 0.8, 0.27, "#b79cff");
  let from: T.Object3D = c.root;
  for (let i = 0; i < 3; i++) {
    const g = c.joint(i ? [0, -0.12, -0.72] : [0, 1.5, -0.6], from);
    s.sway.push({ g, amount: 0.2, phase: i * 0.8 });
    split(c.sweep([[0, 0.02, 0.2], [0, -0.05, -0.3], [0, -0.14, -0.85]], (t) => (0.62 - i * 0.18) * (1 - t * 0.32) * (i === 2 ? Math.sqrt(1.02 - t) : 1), blue));
    c.crystal([0, 0.4 - i * 0.12, -0.2], [0, 1, -0.5], 0.5 - i * 0.08, 0.2, "#b79cff");
    if (i < 2) c.crystal([0, 0.32 - i * 0.12, -0.62], [0, 1, -0.5], 0.42 - i * 0.08, 0.17, "#b79cff");
    from = g;
  }
  limbs(c, s, [0.7, 1.45, 0], [1.3, 3.3, 0],
    (x) => {
      const col = x < 0 ? blue : violet;
      c.ball([0, -0.2, 0], [0.62, 0.72, 0.66], col);
      c.drum([x * 0.04, -0.85, 0.02], 0.5, 0.58, 0.6, col);
      c.hoop([x * 0.04, -0.62, 0.02], 0.52, 0.03, x < 0 ? "#1a57b0" : "#6a2aa8").rotation.x = Math.PI / 2;
      c.foot(-1.45, 0.58, col, 3, x < 0 ? "#bfe6ff" : "#ecc8ff");
    },
    (x) => {
      const col = x < 0 ? blue : violet,
        gem = x < 0 ? "#7cc8ff" : "#d58cff";
      c.ball([x * 0.04, 0, 0], [0.56, 0.56, 0.56], col);
      c.sweep([[0, 0.05, 0], [x * 0.34, -0.45, 0], [x * 0.46, -1.1, 0.1]], (t) => 0.48 + Math.sin(t * 3) * 0.05, col, { sides: 18 });
      c.ball([x * 0.46, -1.1, 0.1], [0.5, 0.42, 0.5], col);
      for (let i = 0; i < 5; i++) c.crystal([x * (0.02 + i * 0.09), 0.34 - i * 0.12, (i % 2 ? 1 : -1) * 0.18], [x * 1, 0.75 - i * 0.2, (i % 2 ? 1 : -1) * 0.35], 0.85 - i * 0.08, 0.21, gem);
      for (const y of [-0.8, -1.12]) c.crystal([x * 0.78, y, 0], [x, 0.7, 0], 0.5, 0.17, gem);
      const at = -1.6;
      c.ball([x * 0.5, at, 0.12], [0.58, 0.54, 0.6], col);
      for (let i = 0; i < 4; i++) {
        c.ball([x * 0.5 + (i - 1.5) * 0.26, at - 0.12, 0.6], [0.16, 0.22, 0.2], col);
        c.crystal([x * 0.5 + (i - 1.5) * 0.26, at - 0.18, 0.7], [0, -0.75, 0.6], 0.34, 0.11, "#e4ecff");
      }
    });
};
const grok: Builder = (c, s) => {
  const black = "#1b1e25",
    deep = "#101217",
    edge = "#2c313b",
    hot = "#e83a00",
    lit = "#c42800",
    flat = { flat: true, sides: 6 },
    /** A chunk of armour: a drum with few sides, every face its own plane. */
    plate = (at: V, top: number, bottom: number, h: number, tint = black, depth = 0.8, sides = 6) => {
      const g = new T.CylinderGeometry(top, bottom, h, sides).toNonIndexed();
      g.computeVertexNormals();
      return c.add(g, at, [1, 1, depth], tint);
    },
    seam = (at: V, size: V, turn = 0) => (c.slab(at, size, hot, 0.02, "gloss", lit).rotation.z = turn);
  plate([0, 3.02, 0], 1.32, 0.98, 1.1, black);
  plate([0, 2.18, 0], 0.98, 0.72, 0.7, deep);
  plate([0, 1.62, 0], 0.76, 0.82, 0.5, black);
  plate([0, 2.05, 0.42], 0.42, 0.2, 0.95, edge, 0.5, 5);
  // The slash, painted on in one angry stroke.
  const slash = c.extrude([[-0.72, -0.5], [-0.42, -0.36], [0.62, 0.42], [0.78, 0.62], [0.42, 0.56], [-0.5, -0.2]], 0.05, [0, 3.02, 0.99], "#f6f4ee", "plain", undefined, 0.01);
  slash.rotation.x = 0.06;
  for (const x of [-1, 1]) {
    for (const y of [2.36, 2.18]) seam([x * 0.6, y, 0.6], [0.44, 0.07, 0.1], x * 0.3);
    seam([x * 0.62, 3.6, 0.72], [0.5, 0.06, 0.1], x * 0.28);
    seam([x * 0.5, 3.3, -0.92], [0.34, 0.08, 0.1], x * -0.4);
  }
  plate([0, 3.82, 0], 0.62, 0.84, 0.6, deep, 0.9, 8);
  // Helmet: brow ridge, X for a face, underbite.
  plate([0, 4.62, 0], 1.02, 1.18, 0.8, black, 0.86, 8);
  plate([0, 5.16, -0.04], 0.5, 1.02, 0.44, edge, 0.86, 8);
  c.ball([0, 4.64, 0.34], [0.98, 0.42, 0.72], "#05070b", "gloss");
  for (const x of [-1, 1]) {
    const bar = c.sweep([[-0.62, -0.32 * x, 0], [0, 0, 0.12], [0.62, 0.32 * x, 0]], (t) => 0.03 + 0.075 * Math.sin(Math.PI * t), "#ff5a00", { surface: "gloss", glow: "#d83800" });
    bar.position.set(0, 4.66, 0.98);
    c.sweep([[x * 0.72, 5, 0], [x * 1.45, 4.98, 0.05], [x * 1.85, 5.35, 0.08], [x * 1.72, 6.1, 0.1]], (t) => 0.4 * Math.pow(1 - t, 0.62), edge, { ...flat, steps: 7 });
    c.sweep([[x * 0.8, 4.98, 0], [x * 1.06, 4.97, 0.02], [x * 1.16, 4.98, 0.03]], () => 0.42, deep, { ...flat, steps: 2 });
    c.claw([x * 0.55, 4.16, 0.92], [x * 0.58, 4.5, 1.06], 0.1, "#f6e8c8", "gloss", 0);
    c.sweep([[x * 0.95, 4.3, 0.2], [x * 1.3, 4.24, 0.05], [x * 1.55, 4.42, -0.2]], (t) => 0.24 * (1 - t), black, flat);
  }
  plate([0, 4.12, 0.34], 0.86, 0.6, 0.32, black, 0.8, 8);
  c.sweep([[0, 5.02, 0.86], [0, 5.42, 0.5], [0, 5.6, -0.1]], (t) => 0.2 * (1 - t * 0.5), edge, { flat: true, sides: 4 });
  // Fins from crown to tail tip.
  const fin = (at: V, size: number) => c.sweep([at, [at[0], at[1] + size * 0.5, at[2] - size * 0.45], [at[0], at[1] + size * 1.15, at[2] - size * 0.6]], (t) => size * 0.46 * (1 - t), edge, { flat: true, sides: 4, steps: 3 });
  fin([0, 5.2, -0.5], 0.5);
  fin([0, 4.6, -0.85], 0.62);
  fin([0, 3.6, -0.85], 0.72);
  fin([0, 2.95, -0.85], 0.68);
  fin([0, 2.3, -0.65], 0.58);
  let from: T.Object3D = c.root;
  for (let i = 0; i < 5; i++) {
    const g = c.joint(i ? [0, -0.1, -0.56] : [0, 1.62, -0.5], from),
      r = 0.52 - i * 0.09;
    s.sway.push({ g, amount: 0.17, phase: i * 0.6 });
    c.sweep([[0, 0.02, 0.1], [0, -0.05, -0.28], [0, -0.1, -0.62]], (t) => (i === 4 ? r * (1.02 - t) : r * (1 - t * 0.1)), black, { flat: true, sides: 7, steps: 3 });
    if (i < 4) c.hoop([0, -0.09, -0.56], r * 0.88, 0.035, hot, "gloss", lit);
    fin([0, r * 0.75, -0.2], 0.4 - i * 0.05);
    from = g;
  }
  limbs(c, s, [0.66, 1.5, 0], [1.38, 3.4, 0],
    (x) => {
      plate([0, -0.22, 0], 0.5, 0.56, 0.8, black, 1.05);
      plate([x * 0.05, -0.86, 0.02], 0.52, 0.66, 0.6, edge, 1.05);
      seam([x * 0.05 - 0.17, -0.5, 0.56], [0.36, 0.07, 0.1], 0.5);
      seam([x * 0.05 + 0.17, -0.5, 0.56], [0.36, 0.07, 0.1], -0.5);
      c.foot(-1.5, 0.56, deep);
    },
    (x) => {
      // Shoulder blade, literally.
      c.sweep([[x * -0.1, -0.05, 0], [x * 0.45, 0.22, 0], [x * 1.15, 0.72, -0.05]], (t) => 0.62 * Math.pow(1 - t, 0.8), black, { ...flat, sides: 5, steps: 4 });
      c.sweep([[0, -0.1, 0], [x * 0.26, -0.5, 0], [x * 0.38, -1, 0.06]], () => 0.4, deep, flat);
      c.hoop([x * 0.22, -0.46, 0.01], 0.41, 0.045, hot, "gloss", lit).rotation.set(Math.PI / 2, x * -0.45, 0);
      plate([x * 0.42, -1.16, 0.08], 0.46, 0.58, 0.72, black, 1);
      c.sweep([[x * 0.78, -1.62, 0.05], [x * 1.2, -1.05, 0.02], [x * 1.08, -0.2, -0.05]], (t) => 0.3 * Math.sin(Math.PI * (0.12 + t * 0.88)), "#8a929e", { flat: true, sides: 4, surface: "metal", squash: 0.35 });
      const fist = [x * 0.44, -1.74, 0.12];
      c.add(new T.IcosahedronGeometry(1, 1).toNonIndexed(), fist as V, [0.58, 0.52, 0.6], black);
      for (let i = 0; i < 4; i++) c.slab([fist[0] + (i - 1.5) * 0.26, -1.78, 0.62], [0.23, 0.42, 0.3], i % 2 ? black : edge, 0.05);
    });
};
const muse: Builder = (c, s) => {
  const fluff = "#ffffff",
    skin = "#f8dfc0",
    ribbon = "#4f7dff",
    lilac = "#a58bff",
    ink = "#241a22";
  // One big plush bean, face peeking out of its own hood.
  c.fur([0, 2.35, 0], [1.42, 1.42, 1.14], fluff, 0.26);
  c.fur([0, 3.35, 0], [1.3, 1.1, 1.06], fluff, 0.24);
  c.fur([0, 4.62, -0.08], [1.46, 1.3, 1.16], fluff, 0.28);
  c.ball([0, 4.5, 0.5], [1.02, 0.86, 0.86], skin);
  for (const x of [-1, 1]) {
    s.eyes.push(c.joint([x * 0.36, 4.62, 1.3]));
    c.ball([0, 0, 0], [0.11, 0.14, 0.08], ink, "gloss");
    c.ball([0.035, 0.05, 0.06], [0.036, 0.036, 0.03], "#ffffff", "gloss", "#ffffff");
    c.on(c.root);
    c.ball([x * 0.6, 4.36, 1.14], [0.18, 0.12, 0.06], "#ff9f9a").rotation.y = x * 0.5;
    c.claw([x * 0.13, 4.31, 1.33], [x * 0.14, 4.17, 1.35], 0.05, "#ffffff", "gloss", 0);
  }
  c.sweep([[-0.22, 4.4, 1.32], [-0.1, 4.31, 1.35], [0.1, 4.31, 1.35], [0.22, 4.4, 1.32]], () => 0.026, ink);
  // A scarf tied in an infinity loop.
  const wrap = c.hoop([0, 3.62, 0], 1.24, 0.17, ribbon, "gloss");
  wrap.scale.set(1.06, 0.96, 1);
  wrap.rotation.x = Math.PI / 2;
  c.sweep(Array.from({ length: 25 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    return [Math.sin(a) * 0.62, 3.44 + Math.sin(a * 2) * 0.27, 1.4 + Math.cos(a) * 0.07];
  }), () => 0.1, "#7fa4ff", { surface: "gloss", glow: "#1c46c8", steps: 48, sides: 10 });
  for (const x of [-1, 1]) {
    s.sway.push({ g: c.joint([x * 0.35, 3.62, -1.15]), amount: 0.32, phase: x });
    c.strip([[0, 0, 0], [x * 0.35, 0.05, -0.45], [x * 0.75, -0.25, -0.8], [x * 1.05, -0.1, -1.25], [x * 1.4, -0.4, -1.55]], 0.46, x < 0 ? ribbon : lilac, [0, 1, 0], "gloss");
    c.on(c.root);
  }
  s.sway.push({ g: c.joint([0, 1.75, -1.15]), amount: 0.25, phase: 0 });
  c.fur([0, 0, -0.1], [0.4, 0.4, 0.4], fluff, 0.24);
  c.on(c.root);
  limbs(c, s, [0.68, 1.3, 0], [1.3, 3.2, 0.02],
    (x) => {
      c.fur([x * 0.02, -0.4, 0], [0.6, 0.72, 0.62], fluff, 0.2);
      c.fur([x * 0.04, -0.94, 0.16], [0.62, 0.34, 0.74], fluff, 0.18);
      for (const t of [-1, 0, 1]) c.claw([x * 0.04 + t * 0.32, -0.98, 0.84], [x * 0.04 + t * 0.36, -1.24, 1.2], 0.13, "#d9c8ff");
    },
    (x) => {
      c.fur([x * 0.16, -0.22, 0], [0.5, 0.62, 0.52], fluff, 0.2);
      c.fur([x * 0.38, -0.8, 0.08], [0.5, 0.6, 0.52], fluff, 0.2);
      c.fur([x * 0.5, -1.38, 0.16], [0.6, 0.56, 0.62], fluff, 0.2);
      // Paw pads dipped in paint, because it is a creative director.
      const paint = x < 0 ? "#ff7bc1" : "#3fd6bd";
      c.ball([x * 0.5, -1.5, 0.86], [0.3, 0.24, 0.16], paint, "gloss");
      for (const t of [-1, 0, 1]) c.ball([x * 0.5 + t * 0.27, -1.13 - Math.abs(t) * 0.05, 0.94 - Math.abs(t) * 0.07], [0.12, 0.13, 0.11], paint, "gloss");
      for (const t of [-1, 0, 1]) c.claw([x * 0.5 + t * 0.28, -1.72, 0.66], [x * 0.5 + t * 0.3, -2.02, 0.84], 0.1, "#d9c8ff", "gloss", 0);
    });
};
const FINISH: Record<string, { build: Builder; skin: Hide }> = {
  astra: { build: astra, skin: { bump: 0.004, roughness: 0.42, clearcoat: 0.5 } },
  fable: { build: fable, skin: { bump: 0.035, roughness: 0.82, clearcoat: 0 } },
  gemini: { build: gemini, skin: { bump: 0.014, roughness: 0.55, clearcoat: 0.25 } },
  grok: { build: grok, skin: { bump: 0.006, roughness: 0.5, clearcoat: 0.2, rim: 1.5 } },
  muse: { build: muse, skin: { bump: 0.003, roughness: 0.85, clearcoat: 0, rim: 0.5 } },
};
/** Models a monster into `root` and returns the parts that move. */
export function sculpt(id: string, root: T.Group): Sculpt {
  const { build, skin } = FINISH[id],
    s: Sculpt = { limbs: [], halo: new T.Group(), sway: [], eyes: [], float: new T.Group() },
    c = new Clay(root, hide(skin));
  build(c, s);
  c.finish();
  root.add(s.halo, s.float);
  return s;
}
