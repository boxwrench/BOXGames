import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { cubeGeo } from "./kit";
import { hide } from "./surfaces";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
export interface Stats {
  speed: number;
  damage: number;
  stomp: number;
  grab: number;
  blast: number;
  rage: number;
}
const base: Stats = { speed: 7, damage: 1, stomp: 7, grab: 4.5, blast: 3.3, rage: 1 };
export const roster = [
  {
    id: "astra",
    name: "Astra",
    kind: "Orbital know-it-all",
    tagline: "Aligned. Allegedly.",
    trait: "ORBITAL STRIKE — stomp recharges in 4.5s",
    color: "#5b7cff",
    tint: "#dfe6ff",
    height: 5.4,
    stats: { ...base, stomp: 4.5 },
  },
  {
    id: "fable",
    name: "Fable",
    kind: "Very helpful. Very heavy.",
    tagline: "Would like to apologize. Will not.",
    trait: "HEAVY HANDS — smashes hit 50% harder",
    color: "#d97b3f",
    tint: "#f7e2cf",
    height: 5.6,
    stats: { ...base, damage: 1.5, speed: 6.6 },
  },
  {
    id: "gemini",
    name: "Gemini",
    kind: "Multimodal menace",
    tagline: "Sees everything. Steps on it anyway.",
    trait: "TWIN GRIP — long reach, bigger car blasts",
    color: "#7a6bff",
    tint: "#e4e0ff",
    height: 5,
    stats: { ...base, grab: 7, blast: 4.8 },
  },
  {
    id: "grok",
    name: "Grok",
    kind: "Chronically online",
    tagline: "Based. Also blocked.",
    trait: "DOOMSCROLL DASH — moves 25% faster",
    color: "#1f1f1f",
    tint: "#d6d6d6",
    height: 5.2,
    stats: { ...base, speed: 8.75 },
  },
  {
    id: "muse",
    name: "Muse",
    kind: "Creative director",
    tagline: "Reimagines the skyline. Aggressively.",
    trait: "CREATIVE FURY — rage builds 60% faster",
    color: "#ff7bc1",
    tint: "#ffe3f1",
    height: 4.8,
    stats: { ...base, rage: 1.6 },
  },
];
export type Model = (typeof roster)[number];
export { cubeGeo };
export function box(parent: T.Object3D, size: number[], pos: number[], color: T.ColorRepresentation, roughness = 0.8) {
  const m = new T.Mesh(cubeGeo, new T.MeshStandardMaterial({ color, roughness }));
  m.scale.set(...(size as [number, number, number]));
  m.position.set(...(pos as [number, number, number]));
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
export class Monster {
  root = new T.Group();
  visual = new T.Group();
  limbs: T.Group[] = [];
  halo = new T.Group();
  mixer?: T.AnimationMixer;
  actions: Record<string, T.AnimationAction> = {};
  active = "";
  alive = true;
  radius: number;
  gait = 0;
  lastSide = 1;
  stepped = false;
  constructor(
    public model: Model,
    loadModel = true,
  ) {
    this.radius = model.height * 0.19;
    this.root.add(this.visual);
    const toy = new T.Group();
    this.visual.add(toy);
    const c = model.color,
      cream = "#fff0d3",
      dark = "#20343d";
    const shape = (geo: T.BufferGeometry, pos: number[], color: string, scale = [1, 1, 1], metal = 0) => {
      const mesh = new T.Mesh(
        geo,
        new T.MeshPhysicalMaterial({ color, roughness: metal ? 0.3 : 0.56, metalness: metal, clearcoat: 0.35, clearcoatRoughness: 0.3 }),
      );
      mesh.position.set(...(pos as [number, number, number]));
      mesh.scale.set(...(scale as [number, number, number]));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      toy.add(mesh);
      return mesh;
    };
    const round = (parent: T.Object3D, size: number[], pos: number[], color: string, r = 0.16) => {
      const mesh = new T.Mesh(
        new RoundedBoxGeometry(size[0], size[1], size[2], 2, r),
        new T.MeshPhysicalMaterial({ color, roughness: 0.52, clearcoat: 0.3 }),
      );
      mesh.position.set(...(pos as [number, number, number]));
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };
    const ball = (pos: number[], scale: number[], color: string, metal = 0) =>
      shape(new T.SphereGeometry(1, 24, 16), pos, color, scale, metal);
    const ring = (parent: T.Object3D, r: number, tube: number, pos: number[], color: string) => {
      const mesh = new T.Mesh(new T.TorusGeometry(r, tube, 8, 36), new T.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.32 }));
      mesh.position.set(...(pos as [number, number, number]));
      parent.add(mesh);
      return mesh;
    };
    const glow = (mesh: T.Mesh, color: string) => {
      const m = mesh.material as T.MeshStandardMaterial;
      m.emissive.set(color);
      m.emissiveIntensity = 0.7;
    };
    const sparkle = (parent: T.Object3D, pos: number[], size: number, color: string) => {
      const s = new T.Shape();
      s.moveTo(0, 1);
      s.quadraticCurveTo(0.2, 0.2, 1, 0);
      s.quadraticCurveTo(0.2, -0.2, 0, -1);
      s.quadraticCurveTo(-0.2, -0.2, -1, 0);
      s.quadraticCurveTo(-0.2, 0.2, 0, 1);
      const m = new T.Mesh(
        new T.ExtrudeGeometry(s, {
          depth: 0.13,
          bevelEnabled: true,
          bevelSegments: 2,
          steps: 1,
          bevelSize: 0.05,
          bevelThickness: 0.05,
          curveSegments: 8,
        }),
        new T.MeshPhysicalMaterial({ color, roughness: 0.3, metalness: 0.15, clearcoat: 0.8 }),
      );
      m.position.set(...(pos as [number, number, number]));
      m.scale.setScalar(size);
      m.castShadow = true;
      parent.add(m);
      return m;
    };
    // Shared articulated pivots; each escapee gets its own armor, hands, and feet.
    for (let i = 0; i < 4; i++) {
      const leg = i < 2,
        side = i % 2 ? 1 : -1,
        p = new T.Group();
      p.position.set(side * (leg ? 0.63 : 1.37), leg ? 1.4 : 3.6, 0);
      toy.add(p);
      this.limbs.push(p);
      const color = model.id === "gemini" ? (side < 0 ? "#539bf5" : "#9e66e8") : model.id === "astra" ? "#e0e8f0" : c;
      round(p, leg ? [0.72, 1.05, 0.85] : [0.68, 1.2, 0.8], [0, -0.45, 0], color, model.id === "grok" ? 0.05 : 0.2);
      round(
        p,
        leg ? [0.88, 0.48, 1.25] : [0.85, 0.63, 0.93],
        [0, leg ? -1.1 : -1.15, leg ? 0.2 : 0.12],
        model.id === "astra" ? dark : color,
        0.15,
      );
      if (model.id !== "muse")
        for (let j = -1; j <= 1; j++)
          round(p, [0.09, 0.22, 0.07], [j * 0.19, -1.18, leg ? 0.85 : 0.61], model.id === "grok" ? "#5c626c" : cream, 0.02);
      if (!leg) {
        const joint = new T.Mesh(new T.SphereGeometry(0.31, 12, 8), new T.MeshStandardMaterial({ color: dark, roughness: 0.6 }));
        joint.position.y = -0.05;
        p.add(joint);
      }
    }
    if (model.id === "fable") {
      round(toy, [2.35, 2.25, 1.55], [0, 2.9, 0], "#b85d38", 0.3);
      // A thick book torso: leather covers, exposed pages, spine and bookmark.
      round(toy, [1.8, 1.52, 0.23], [0, 2.95, 0.86], cream, 0.08);
      for (let i = 0; i < 7; i++) box(toy, [1.55, 0.023, 0.03], [0, 2.43 + i * 0.17, 1.0], "#d9bb91");
      for (const side of [-1, 1]) round(toy, [0.17, 1.74, 0.3], [side * 0.98, 2.95, 0.85], "#e39761", 0.04);
      round(toy, [0.14, 1.65, 0.12], [0, 2.95, 1.03], "#b65f3d", 0.03);
      box(toy, [0.23, 0.48, 0.045], [0.56, 2.14, 1.02], "#e35f3b");
      ball([0, 4.55, 0], [0.93, 0.93, 0.65], "#df9667");
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        const ray = round(toy, [0.28, 0.65, 0.55], [Math.sin(a) * 1.12, 4.55 + Math.cos(a) * 1.12, 0], "#d5804f", 0.1);
        ray.rotation.z = -a;
      }
      for (const side of [-1, 1]) {
        ball([side * 0.29, 4.62, 0.6], [0.105, 0.16, 0.08], dark);
        ball([side * 0.46, 4.32, 0.6], [0.14, 0.065, 0.045], "#bd603b");
      }
      const smile = ring(toy, 0.23, 0.032, [0, 4.4, 0.64], dark);
      smile.scale.y = 0.4;
      for (const side of [-1, 1]) round(toy, [0.98, 0.55, 1.15], [side * 1.35, 3.85, 0], "#e5a579", 0.2);
    } else if (model.id === "astra") {
      shape(new T.CylinderGeometry(0.75, 1.2, 2.6, 6), [0, 2.8, 0], "#d4e0ec", [1, 1, 0.78], 0.65);
      round(toy, [1.5, 2, 0.35], [0, 2.85, 0.8], dark, 0.16);
      round(toy, [1.65, 1.45, 1.25], [0, 4.65, 0], "#d5e5f1", 0.32);
      const visor = ball([0, 4.65, 0.6], [0.67, 0.49, 0.2], "#23394f", 0.65);
      glow(ball([0, 4.68, 0.8], [0.22, 0.22, 0.08], "#85f5df"), "#62d8ff");
      ring(toy, 0.3, 0.042, [0, 4.68, 0.82], "#c0ffff");
      // Six overlapping orbit loops form the character's interlaced emblem.
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const loop = ring(toy, 0.31, 0.067, [Math.sin(a) * 0.29, 2.9 + Math.cos(a) * 0.29, 1.01], "#b9faf0");
        loop.scale.set(0.75, 1, 1);
        loop.rotation.z = -a;
      }
      for (const side of [-1, 1]) {
        const armor = round(toy, [0.82, 0.55, 1.2], [side * 1.36, 3.8, 0], "#7186bd", 0.13);
        armor.rotation.z = side * -0.22;
        round(toy, [0.08, 1.7, 0.08], [side * 0.88, 2.8, 0.65], "#7999ff", 0.02);
      }
      toy.add(this.halo);
      const orbit = ring(this.halo, 1.06, 0.035, [0, 5.55, 0], "#93dded");
      orbit.rotation.x = Math.PI / 2;
      ball([0, 5.54, 1.06], [0.12, 0.12, 0.12], "#edfdf5");
      visor.name = "orbital-visor";
    } else if (model.id === "gemini") {
      for (const side of [-1, 1]) {
        const col = side < 0 ? "#458ced" : "#9758dc";
        ball([side * 0.52, 2.85, 0], [0.85, 1.25, 0.73], col, 0.15);
        ball([side * 0.72, 4.47, 0], [0.78, 0.85, 0.62], col, 0.18);
        sparkle(toy, [side * 0.72, 4.65, 0.54], 0.7, side < 0 ? "#b5edff" : "#eec8ff");
        for (const dx of [-0.18, 0.18]) ball([side * 0.72 + dx, 4.4, 0.65], [0.065, 0.095, 0.05], dark);
        const shoulder = ball([side * 1.38, 3.67, 0], [0.48, 0.38, 0.56], side < 0 ? "#9bcfff" : "#d2a4ed");
        shoulder.rotation.z = side * 0.4;
      }
      sparkle(toy, [0, 2.8, 0.8], 0.48, "#fff6ff");
      sparkle(toy, [0.3, 5.64, 0], 0.29, "#e3caff");
      const belt = ring(toy, 1, 0.055, [0, 2.17, 0], "#e7d6ff");
      belt.rotation.x = Math.PI / 2;
      belt.scale.y = 0.75;
    } else if (model.id === "grok") {
      shape(new T.CylinderGeometry(1.25, 0.78, 2.25, 4), [0, 2.85, 0], "#242930", [1, 1, 0.8], 0.45).rotation.y = Math.PI / 4;
      round(toy, [1.6, 1.35, 1.3], [0, 4.6, 0], "#20242c", 0.08);
      round(toy, [1.4, 0.7, 0.15], [0, 4.65, 0.7], "#090f18", 0.05);
      for (const side of [-1, 1]) {
        const x = round(toy, [0.13, 0.85, 0.06], [0, 4.64, 0.81], "#ff593f", 0.025);
        x.rotation.z = side * 0.78;
        glow(x, "#ff2410");
        const shoulder = shape(new T.ConeGeometry(0.63, 1.25, 4), [side * 1.45, 4, 0], "#373d48");
        shoulder.rotation.z = side * -0.65;
        const horn = shape(new T.ConeGeometry(0.23, 0.8, 4), [side * 0.71, 5.45, 0], "#697080");
        horn.rotation.z = side * -0.4;
      }
      const slash = round(toy, [0.19, 1.24, 0.1], [0, 2.8, 0.9], "#f1eee5", 0.02);
      slash.rotation.z = -0.52;
      ring(toy, 0.51, 0.048, [0, 2.83, 0.85], "#858b98");
      for (const side of [-1, 1]) box(toy, [0.11, 0.45, 0.07], [side * 0.7, 2.15, 0.62], "#ff5d3b");
    } else {
      const body = ball([0, 2.9, 0], [1.24, 1.65, 0.87], "#ee8dbb", 0.2);
      const mat = body.material as T.MeshPhysicalMaterial;
      mat.iridescence = 1;
      mat.iridescenceIOR = 1.4;
      mat.iridescenceThicknessRange = [100, 400];
      mat.clearcoat = 1;
      ball([0, 4.45, 0], [1.12, 0.85, 0.77], "#f5b2d6", 0.15);
      for (const side of [-1, 1]) {
        ball([side * 0.34, 4.48, 0.72], [0.15, 0.2, 0.08], dark);
        ball([side * 0.38, 4.54, 0.79], [0.04, 0.06, 0.02], "#e7fff2");
        ball([side * 0.66, 4.2, 0.67], [0.18, 0.07, 0.06], "#df739f");
      }
      // An infinity ribbon across the chest, with an orbit of floating pixels.
      const pts = Array.from({ length: 81 }, (_, i) => {
        const a = (i / 80) * Math.PI * 2;
        return new T.Vector3(Math.sin(a) * 0.7, 2.95 + Math.sin(a * 2) * 0.3, 0.87 + Math.cos(a) * 0.035);
      });
      const ribbon = new T.Mesh(
        new T.TubeGeometry(new T.CatmullRomCurve3(pts, true), 80, 0.075, 8, true),
        new T.MeshStandardMaterial({ color: "#7de2d1", roughness: 0.28, metalness: 0.3 }),
      );
      toy.add(ribbon);
      toy.add(this.halo);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const pixel = round(
          this.halo,
          [0.3, 0.3, 0.3],
          [Math.cos(a) * 1.5, 5.5 + Math.sin(a) * 0.18, Math.sin(a) * 1.5],
          i % 2 ? "#82e7d1" : "#e9c9ff",
          0.06,
        );
        pixel.rotation.set(a, 0.4, a);
      }
      for (const side of [-1, 1]) ball([side * 0.67, 1.73, 0.1], [0.65, 0.6, 0.7], "#a8dfd7");
    }
    const bounds = new T.Box3().setFromObject(toy);
    toy.scale.multiplyScalar(model.height / (bounds.max.y - bounds.min.y));
    toy.position.y = -new T.Box3().setFromObject(toy).min.y;
    toy.traverse((o) => o instanceof T.Mesh && hide(o.material as T.MeshStandardMaterial, model.id === "fable" ? 0.045 : 0.02));
    if (loadModel) void this.load(toy);
  }
  async load(toy: T.Group) {
    try {
      // Opt in with ?models, so ordinary visitors don't request files that aren't there.
      if (!new URLSearchParams(location.search).has("models")) return;
      const url = `${import.meta.env.BASE_URL}assets/${this.model.id}-animated.glb`;
      const response = await fetch(url, { method: "HEAD" });
      if (!response.ok || !response.headers.get("content-type")?.match(/gltf|octet-stream/)) return;
      const gltf = await new GLTFLoader().loadAsync(url);
      if (!this.alive) return;
      const size = new T.Box3().setFromObject(gltf.scene).getSize(new T.Vector3());
      if (size.y <= 0) return;
      gltf.scene.scale.setScalar(this.model.height / size.y);
      gltf.scene.rotation.y = -Math.PI / 2;
      const bounds = new T.Box3().setFromObject(gltf.scene);
      gltf.scene.position.y -= bounds.min.y;
      gltf.scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.castShadow = true;
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
            if ("roughness" in m) m.roughness = Math.max(0.65, m.roughness);
            if ("metalness" in m) m.metalness = 0;
          }
        }
      });
      this.visual.remove(toy);
      this.visual.add(gltf.scene);
      this.mixer = new T.AnimationMixer(gltf.scene);
      for (const k of ["idle", "run", "slash"]) {
        const clip = gltf.animations.find((a) => a.name.toLowerCase().includes(k));
        if (clip) this.actions[k] = this.mixer.clipAction(clip);
      }
    } catch {
      /* Toy mode is always available. */
    }
  }
  /** Seconds since the current attack began (−1 when idle) drives a wind-up, slam and recovery. */
  update(dt: number, time: number, moving: boolean, attackT: number, attackDur: number, reduced: boolean, rampage = 0, hurt = 0) {
    const attack = attackT >= 0 && attackT < attackDur;
    const next = attack ? "slash" : moving ? "run" : "idle";
    if (next !== this.active) {
      this.actions[this.active]?.fadeOut(0.12);
      this.actions[next]?.reset().fadeIn(0.12).play();
      this.active = next;
    }
    this.mixer?.update(dt);
    this.gait += dt * (moving ? 11 + rampage * 3 : 0);
    const g = Math.sin(this.gait),
      side = Math.sign(g) || 1;
    this.stepped = moving && side !== this.lastSide;
    this.lastSide = side;
    if (reduced) {
      this.visual.position.set(0, 0, 0);
      this.visual.rotation.set(0, 0, 0);
      this.visual.scale.setScalar(1);
      this.limbs.forEach((l) => l.rotation.set(0, 0, 0));
      return;
    }
    let arm = 0,
      lean = 0,
      squash = 0;
    if (attack) {
      const t = attackT,
        up = attackDur * 0.24,
        down = attackDur * 0.38;
      if (t < up) {
        const k = 1 - Math.pow(1 - t / up, 2);
        arm = -2.75 * k;
        lean = -0.12 * k;
        squash = -0.06 * k;
      } else if (t < down) {
        const k = (t - up) / (down - up);
        arm = -2.75 + 2.3 * k * k;
        lean = -0.12 + 0.42 * k;
      } else {
        const k = Math.min(1, (t - down) / Math.max(0.05, attackDur - down));
        arm = -0.45 * (1 - k);
        lean = 0.3 * (1 - k) * (1 - k);
        squash = 0.16 * Math.exp(-(t - down) * 16);
      }
    }
    this.visual.position.set(
      Math.sin(time * 70) * 0.18 * hurt,
      moving ? Math.abs(g) * (0.2 + rampage * 0.1) : Math.sin(time * 2) * 0.055,
      0,
    );
    this.visual.rotation.set(lean + (moving ? 0.08 : 0), 0, moving ? g * 0.05 : 0);
    this.visual.scale.set(1 + squash, 1 - squash, 1 + squash);
    this.limbs.forEach((l, i) => {
      const flip = i % 2 ? -1 : 1;
      if (i < 2) l.rotation.x = moving ? g * flip * 0.65 : Math.sin(time * 2 + i) * 0.03;
      else {
        l.rotation.x = attack ? arm : moving ? -g * flip * 0.55 : Math.sin(time * 2 + i) * 0.06 - 0.05;
        l.rotation.z = attack ? flip * -0.25 * Math.min(1, -arm / 2) : rampage * flip * -0.35;
      }
    });
    this.halo.rotation.y += dt * (0.6 + rampage * 4);
  }
}
