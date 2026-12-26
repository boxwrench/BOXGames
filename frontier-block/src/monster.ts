import * as T from "three";
import { cubeGeo } from "./kit";
import { sculpt, type Sway } from "./sculpts";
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
    color: "#9a86ff",
    tint: "#ece6ff",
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
  sway: Sway[] = [];
  eyes: T.Group[] = [];
  float = new T.Group();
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
    const { limbs, halo, sway, eyes, float } = sculpt(model.id, toy);
    this.limbs = limbs;
    this.halo = halo;
    this.sway = sway;
    this.eyes = eyes;
    this.float = float;
    // Sized by the body: rings and crowns may float above it.
    toy.remove(halo, float);
    const bounds = new T.Box3().setFromObject(toy);
    toy.scale.multiplyScalar(model.height / (bounds.max.y - bounds.min.y));
    // A little wider than modelled: these are heavyweights.
    toy.scale.x *= 1.1;
    toy.scale.z *= 1.1;
    toy.position.y = -new T.Box3().setFromObject(toy).min.y;
    toy.add(halo, float);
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
    // Tails and scarves trail behind a running monster; eyes blink every few seconds, and squint in a rampage.
    const busy = reduced ? 0 : moving ? 1.8 : 1;
    for (const { g, amount, phase } of this.sway) {
      g.rotation.y = Math.sin(time * (moving ? 7 : 2.2) - phase) * amount * busy;
      g.rotation.x = reduced ? 0 : Math.sin(time * 1.7 - phase) * amount * 0.35 + (moving ? amount * 0.5 : 0);
    }
    this.float.position.y = reduced ? 0 : Math.sin(time * 1.6) * 0.14 + rampage * 0.35;
    this.float.rotation.z = reduced ? 0 : Math.sin(time * 1.1) * 0.035;
    const blink = !reduced && time % 3.7 < 0.13 ? 0.1 : 1 - rampage * 0.25;
    for (const e of this.eyes) e.scale.y = blink;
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
