import * as THREE from "three";
import { TRICKS } from "../sim/tricks";
import { POSES, ridingPose, type Pose } from "./trickPoses";
import { TrickProps, chromeMat, swimmer } from "./trickProps";
const UP = new THREE.Vector3(0, 1, 0),
  FACING = new THREE.Vector3(0, 0, 1);
export const WHEEL_RADIUS = 0.34;
/** x of the steering axis. */
const STEER_X = 0.45;
/** Soft, slightly glossy materials that catch the warm key light and cool rim light (see the art direction). */
export const mat = (color: THREE.ColorRepresentation, roughness = 0.55) => new THREE.MeshStandardMaterial({ color, roughness });
/** Kept as a hook for outlines; the reference art is soft-shaded, so it is a no-op. */
export function ink<M extends THREE.Mesh>(mesh: M, _scale?: [number, number, number]) {
  return mesh;
}
/** Unit cylinder stretched between two points; call again to re-aim it. */
export function aim(mesh: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) {
  const d = b.clone().sub(a),
    len = d.length();
  mesh.position.copy(a).addScaledVector(d, 0.5);
  mesh.quaternion.setFromUnitVectors(UP, d.divideScalar(len || 1));
  mesh.scale.set(1, len, 1);
  return mesh;
}
export function tube(parent: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, radius: number, material: THREE.Material) {
  const m = ink(new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 1, 10), material), [1.45, 1.02, 1.45]);
  m.castShadow = true;
  parent.add(m);
  return aim(m, a, b);
}
const v = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
const lerpV = (a: THREE.Vector3, b: THREE.Vector3, t: number) => a.clone().lerp(b, t);
export interface RiderPose {
  x: number;
  y: number;
  pitch: number;
  pumping: boolean;
  airborne: boolean;
  spinning: boolean;
  /** Index into TRICKS (−1 none), and how far into it PJ is, 0…1. */
  trick: number;
  trickBlend: number;
  wobble: number;
  /** Wheelie: +1 back wheel, −1 nose, and the bike's lean in radians. */
  wheelie: number;
  lean: number;
  /** Rod arm thrown forward for a cast, 0…1. */
  cast: number;
  /** Hanging in lake water: with nothing better to do in the air, PJ swims. */
  swim: boolean;
}
/** Two-bone IK: returns the joint for limbs of length l1/l2 from a to b, bending toward `bend`. */
function joint(a: THREE.Vector3, b: THREE.Vector3, l1: number, l2: number, bend: THREE.Vector3) {
  const reach = a.distanceTo(b);
  // Stretched past their length (PJ is sometimes made of taffy), limbs bend in the middle.
  if (reach > l1 + l2) return a.clone().lerp(b, 0.5);
  const d = Math.min(reach, l1 + l2 - 1e-3),
    along = (l1 * l1 - l2 * l2 + d * d) / (2 * d),
    off = Math.sqrt(Math.max(0, l1 * l1 - along * along)),
    dir = b.clone().sub(a).normalize();
  const side = bend.clone().sub(dir.clone().multiplyScalar(bend.dot(dir))).normalize();
  return a.clone().addScaledVector(dir, along).addScaledVector(side, off);
}
/** Tricks swell PJ up like a cartoon, more the weirder they are, so they read on a small screen. */
const SWELL = [1.1, 1.3, 1.5];
/** Tricks where the bike has turned into something else, and where PJ's legs have. */
const NO_BIKE = new Set(["umbrella", "bikefish", "bath", "bait", "limo", "surf", "mermaid", "figurehead"]),
  NO_LEGS = new Set(["mermaid", "bait", "taffy", "nap"]);
interface Tumbler {
  obj: THREE.Object3D;
  vel: THREE.Vector2;
  spin: number;
  radius: number;
}
/** The dirt-jump bike plus PJ, facing +x with the contact point at the origin. Toon-shaded with ink outlines. */
export class RiderView {
  readonly root = new THREE.Group();
  readonly bike = new THREE.Group();
  readonly body = new THREE.Group();
  yard = false;
  private wheels: THREE.Group[] = [];
  /** Fork, bars and front wheel, turning together about the head tube. */
  private front = new THREE.Group();
  /** The bluegill PJ keeps handy for Fish Slaps. */
  private slapper = new THREE.Group();
  /** PJ's fishing rod, out only for a cast; tip in its own space. */
  private rod = new THREE.Group();
  private cast = 0;
  private swim = 0;
  private limbs: THREE.Mesh[] = [];
  private torso: THREE.Mesh;
  private head = new THREE.Group();
  private pack = new THREE.Group();
  private gear: THREE.Object3D[] = [];
  private tumblers: Tumbler[] = [];
  private crouch = 0;
  private props = new TrickProps();
  /** The pose on screen, always easing toward the wanted one, so any trick flows into any other. */
  private now: Pose = ridingPose(0);
  /** PJ's size (tricks swell him, Fun Size shrinks him). */
  private size = 1;
  /** Shoes, knees, gloves and elbows, left then right. */
  private ends: THREE.Mesh[] = [];
  /** Two more PJs for the Pinwheel, copied from the real one part by part. */
  private twins: { root: THREE.Group; pairs: [THREE.Object3D, THREE.Object3D][] }[] = [];
  private chrome = chromeMat();
  private plain = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private whip = 0;
  private bars = 0;
  private prop = 0;
  private time = 0;
  constructor() {
    this.root.add(this.bike, this.body);
    const frame = mat("#9ad33a", 0.3),
      black = mat("#1b1b1f"),
      rim = mat("#e23b2e", 0.35);
    for (const x of [-0.55, 0.55]) {
      const w = new THREE.Group();
      w.position.set(x, WHEEL_RADIUS, 0);
      const tyre = new THREE.Mesh(new THREE.TorusGeometry(WHEEL_RADIUS - 0.06, 0.095, 12, 32), mat("#1d1a22", 0.9));
      tyre.castShadow = true;
      w.add(tyre, new THREE.Mesh(new THREE.TorusGeometry(WHEEL_RADIUS - 0.14, 0.035, 8, 28), rim));
      for (const a of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.03, (WHEEL_RADIUS - 0.1) * 2, 0.02), rim);
        spoke.rotation.z = a;
        w.add(spoke);
      }
      if (x > 0) {
        w.position.x -= STEER_X;
        this.front.add(w);
      } else this.bike.add(w);
      this.wheels.push(w);
    }
    tube(this.bike, v(-0.2, 0.86), v(0.42, 0.9), 0.05, frame);
    tube(this.bike, v(0.42, 0.9), v(0, 0.4), 0.055, frame);
    tube(this.bike, v(0, 0.4), v(-0.22, 0.95), 0.045, frame);
    for (const z of [-0.06, 0.06]) {
      tube(this.bike, v(0, 0.4, z), v(-0.55, WHEEL_RADIUS, z), 0.03, frame);
      tube(this.bike, v(-0.22, 0.9, z), v(-0.55, WHEEL_RADIUS, z), 0.027, frame);
      tube(this.front, v(0.42 - STEER_X, 0.95, z), v(0.55 - STEER_X, WHEEL_RADIUS, z), 0.035, frame);
    }
    tube(this.front, v(0.42 - STEER_X, 0.9), v(0.45 - STEER_X, 1.1), 0.04, frame);
    tube(this.front, v(0.45 - STEER_X, 1.1, -0.32), v(0.45 - STEER_X, 1.1, 0.32), 0.028, black);
    this.front.position.x = STEER_X;
    this.bike.add(this.front);
    const saddle = ink(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.13), black), [1.12, 1.4, 1.2]);
    saddle.position.set(-0.24, 0.98, 0);
    this.bike.add(saddle);
    // PJ: oversized orange tee, dark pants, teal helmet, pink goggles, backpack with a lure keychain.
    const tee = mat("#ff8c2a", 0.7),
      pants = mat("#23222b", 0.8),
      teal = mat("#3fd3b0", 0.3);
    // Limbs 0–3 are legs (shin, thigh ×2), 4–7 are sleeved arms (upper, forearm ×2), matching pose().
    for (let k = 0; k < 8; k++) {
      const leg = k < 4,
        r = leg ? 0.085 : 0.065,
        limb = ink(new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 10), leg ? pants : tee), [1.3, 1.02, 1.3]);
      limb.castShadow = true;
      this.body.add(limb);
      this.limbs.push(limb);
    }
    const glove = mat("#fff4e0", 0.7),
      shoeMat = mat("#e23b2e", 0.5);
    for (let k = 0; k < 8; k++) {
      const kind = k < 4 ? (k % 2 ? "knee" : "shoe") : k % 2 ? "elbow" : "glove",
        end = new THREE.Mesh(kind === "shoe" ? new THREE.CapsuleGeometry(0.095, 0.17, 5, 12).rotateZ(Math.PI / 2).translate(0.05, 0, 0) : new THREE.SphereGeometry({ knee: 0.092, elbow: 0.07, glove: 0.1 }[kind], 12, 10), { shoe: shoeMat, knee: pants, elbow: tee, glove }[kind]);
      end.castShadow = true;
      this.body.add(end);
      this.ends.push(end);
    }
    this.torso = ink(new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.55, 6, 14), tee), [1.14, 1.02, 1.14]);
    this.torso.castShadow = true;
    // Full-face MTB helmet seen side-on (facing +x): a long rounded shell, a chin bar jutting forward, a dark goggle
    // port with a mirrored lens, a short peak and vents.
    const shellGeo = new THREE.SphereGeometry(0.23, 28, 20),
      shell = new THREE.Mesh(shellGeo, teal),
      chin = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.2, 6, 12), teal),
      port = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.15, 0.32), mat("#0f0d14", 0.6)),
      lens = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.105, 0.3), new THREE.MeshStandardMaterial({ color: "#ff5a2e", roughness: 0.12, metalness: 0.5, emissive: "#b8401a", emissiveIntensity: 0.9 })),
      shine = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.022, 0.22), new THREE.MeshBasicMaterial({ color: "#fff1d6" })),
      gogFrame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.135, 0.34), mat("#15121c", 0.5)),
      peak = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.026, 0.3), teal),
      strap = new THREE.Mesh(new THREE.SphereGeometry(0.233, 28, 20, 0, Math.PI * 2, 1.45, 0.2), mat("#15121c", 0.5));
    shell.scale.set(1.12, 1, 0.92);
    strap.scale.set(1.12, 1, 0.92);
    chin.rotation.z = Math.PI / 2 + 0.5;
    chin.position.set(0.15, -0.155, 0);
    chin.scale.set(1, 1, 1.45);
    port.position.set(0.2, -0.015, 0);
    gogFrame.position.set(0.235, -0.005, 0);
    lens.position.set(0.262, -0.005, 0);
    shine.position.set(0.288, 0.025, 0);
    peak.position.set(0.21, 0.14, 0);
    peak.rotation.z = -0.35;
    for (const m of [shell, chin, peak, gogFrame]) m.castShadow = true;
    this.head.add(shell, strap, chin, port, gogFrame, lens, shine, peak);
    for (const z of [-0.06, 0, 0.06]) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.025), mat("#15121c", 0.6));
      vent.position.set(-0.02, 0.225, z);
      vent.rotation.z = 0.1;
      this.head.add(vent);
    }
    const bag = ink(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.4, 0.34), mat("#23222b", 0.8)), [1.12, 1.08, 1.08]),
      lure = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.04), mat("#ffd23a")),
      tail = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.07, 6), mat("#ff3b2f"));
    lure.position.set(-0.13, -0.21, 0.12);
    tail.position.set(-0.13, -0.31, 0.12);
    tail.rotation.z = Math.PI;
    this.pack.add(bag, lure, tail);
    this.body.add(this.torso, this.head, this.pack);
    // Yard-sale gear: water bottle, lure, bobber and the bluegill PJ was saving for later.
    const bottle = ink(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.24, 10), mat("#4fc3ff"))),
      bigLure = ink(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.06), mat("#ffd23a"))),
      bobber = new THREE.Group(),
      fish = new THREE.Group();
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat("#ff3b2f")),
      bottom = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat("#ffffff"));
    bobber.add(top, bottom);
    const fishBody = ink(new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), mat("#6aa7c9")), [1.1, 1.1, 1.3]),
      fishTail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.14, 4), mat("#ff9a3c"));
    fishBody.scale.set(1.3, 0.9, 0.35);
    fishTail.rotation.z = Math.PI / 2;
    fishTail.position.x = -0.24;
    fish.add(fishBody, fishTail);
    for (const g of [bottle, bigLure, bobber, fish]) {
      g.visible = false;
      this.gear.push(g);
      this.pack.add(g);
    }
    // Held by the tail, so the slap has some reach. It's the same bluegill Dad is.
    const { m: slap } = swimmer("bluegill", 1.25, 0.92);
    slap.position.x = 0.55;
    this.slapper.add(slap);
    this.slapper.visible = false;
    this.body.add(this.slapper);
    tube(this.rod, v(-0.25, 0), v(0.25, 0), 0.035, mat("#c98d55"));
    tube(this.rod, v(0.25, 0), v(1.9, 0.12), 0.016, mat("#1b1b1f", 0.3));
    const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 14), mat("#c6ff3d", 0.3));
    reel.rotation.x = Math.PI / 2;
    reel.position.set(0.12, -0.1, 0);
    this.rod.add(reel);
    this.rod.visible = false;
    this.body.add(this.rod);
    this.root.add(this.props.root);
    this.pose(0, undefined, 1);
    for (const turn of [1, 2]) {
      const root = new THREE.Group(),
        pairs: [THREE.Object3D, THREE.Object3D][] = [];
      for (const part of [this.bike, this.body]) {
        const copy = part.clone(true);
        root.add(copy);
        const mine: THREE.Object3D[] = [],
          theirs: THREE.Object3D[] = [];
        part.traverse((o) => mine.push(o));
        copy.traverse((o) => theirs.push(o));
        mine.forEach((o, i) => pairs.push([o, theirs[i]]));
      }
      root.rotation.z = (turn * Math.PI * 2) / 3;
      // All three stand on a hub just below the real one's wheels.
      root.position.copy(v(0, 0.8).applyAxisAngle(FACING, root.rotation.z)).sub(v(0, 0.8));
      root.visible = false;
      this.root.add(root);
      this.twins.push({ root, pairs });
    }
  }
  /** World position of the rod's tip, where the line starts. */
  rodTip() {
    this.rod.updateWorldMatrix(true, false);
    return this.rod.localToWorld(v(1.9, 0.12));
  }
  /** Moves the body toward a trick's pose, or a crouch of c (0…1) with none; k is how far to go this frame, 0…1. */
  private pose(c: number, trick: string | undefined, k: number) {
    const want = ridingPose(c),
      n = this.now;
    if (trick) POSES[trick]?.(want, this.time);
    else if (this.swim > 0) this.stroke(want);
    n.hip.lerp(want.hip, k);
    n.lean.lerp(want.lean, k);
    n.knees.copy(want.knees);
    n.head += (want.head - n.head) * k;
    for (const s of [0, 1]) {
      n.feet[s].lerp(want.feet[s], k);
      n.hands[s].lerp(want.hands[s], k);
    }
    const { hip } = n,
      shoulder = hip.clone().add(n.lean),
      back = v(-1, -0.3);
    let i = 0;
    for (const [s, z] of [[0, -0.12], [1, 0.12]]) {
      const hipZ = hip.clone().setZ(z * 0.8),
        knee = joint(n.feet[s], hipZ, 0.46, 0.46, n.knees);
      aim(this.limbs[i++], n.feet[s], knee);
      const shoe = this.ends[s * 2];
      shoe.position.copy(n.feet[s]).add(v(0.05, -0.03));
      // Toes point the way the shin faces.
      shoe.rotation.z = Math.atan2(knee.y - n.feet[s].y, knee.x - n.feet[s].x) - Math.PI / 2 + 0.15;
      this.ends[s * 2 + 1].position.copy(knee);
      aim(this.limbs[i++], knee, hipZ);
    }
    for (const [s, z] of [[0, -0.26], [1, 0.26]]) {
      let hand = n.hands[s];
      if (this.cast > 0 && s) {
        hand = lerpV(hand, v(0.5, 1.98, 0.34), this.cast);
        this.rod.position.copy(hand);
        this.rod.rotation.z = 1.9 - this.cast * 1.05;
      }
      if (trick === "fishslap" && s) {
        this.slapper.position.copy(hand);
        this.slapper.rotation.z = 0.35 + Math.sin(this.time * 16) * 1.1;
      }
      const sh = shoulder.clone().setZ(z * 0.7),
        elbow = joint(sh, hand, 0.32, 0.32, back);
      aim(this.limbs[i++], sh, elbow);
      this.ends[4 + s * 2].position.copy(hand);
      this.ends[5 + s * 2].position.copy(elbow);
      aim(this.limbs[i++], elbow, hand);
    }
    this.rod.visible = this.cast > 0;
    this.slapper.visible = trick === "fishslap";
    aim(this.torso, hip, shoulder);
    // The torso's own shape is one hip-to-shoulder long, so only stretch it when PJ is.
    this.head.position.copy(shoulder).add(v(0.12 * n.head, 0.24 * n.head));
    this.head.scale.setScalar(n.head);
    this.head.rotation.z = trick === "bobblehead" ? Math.sin(this.time * 19) * 0.3 : trick === "nap" ? 1.2 : 0;
    this.pack.position.copy(hip).lerp(shoulder, 0.6).add(v(-0.22, 0));
    this.pack.rotation.z = this.torso.rotation.z;
  }
  /** A lazy breaststroke for lake air: reach out, sweep round, tuck in, and kick. */
  private stroke(p: Pose) {
    const s = this.time * 3.4;
    for (const [i, z] of [[0, -1], [1, 1]]) {
      p.hands[i].lerp(v(0.62 + Math.cos(s) * 0.38, 1.62 + Math.sin(s) * 0.1, z * 0.26 * (2 - Math.sin(s) * 1.3)), this.swim);
      p.feet[i].lerp(v(-0.75, 1.05 + Math.sin(this.time * 7 + (z > 0 ? 0 : Math.PI)) * 0.28, z * 0.19), this.swim);
    }
  }
  /** Everything a trick does beyond PJ's own pose: the bike, the props, the copies, the size. */
  private transform(trick: string | undefined, dt: number) {
    const ease = 1 - Math.exp(-dt * 16),
      going = (id: string, was: number, rate: number) => (trick === id ? was + dt * rate : 0);
    this.whip = going("tailwhip", this.whip, 14);
    this.bars = going("barspin", this.bars, 17);
    this.prop = going("propeller", this.prop, 20);
    this.size += ((trick === "funsize" ? 0.45 : trick === "pinwheel" ? 1 : trick ? SWELL[TRICKS.find((d) => d.id === trick)!.weird] : 1) - this.size) * ease;
    if (!trick && Math.abs(this.size - 1) < 0.005) this.size = 1;
    this.bike.rotation.y = this.whip;
    // The Propeller whirls the bike about its own middle, 0.6 up.
    const roll = this.prop;
    this.bike.rotation.x = roll;
    this.bike.position.set(0, 0.6 - 0.6 * Math.cos(roll), -0.6 * Math.sin(roll));
    this.bike.visible = !NO_BIKE.has(trick ?? "");
    this.front.rotation.y = this.bars;
    this.root.scale.setScalar(this.size);
    // Grows and shrinks about PJ's middle, not the wheels.
    this.root.position.add(v(0, 1.1 * (1 - this.size)).applyAxisAngle(FACING, this.root.rotation.z));
    const legs = !NO_LEGS.has(trick ?? "");
    for (let i = 0; i < 4; i++) this.limbs[i].visible = this.ends[i].visible = legs;
    this.torso.visible = trick !== "bait" && trick !== "taffy";
    this.props.update(trick, this.time, dt, this.head.position);
    this.shine(trick === "figurehead");
    for (const { root, pairs } of this.twins) {
      root.visible = trick === "pinwheel";
      if (root.visible)
        for (const [from, to] of pairs) {
          to.position.copy(from.position);
          to.quaternion.copy(from.quaternion);
          to.scale.copy(from.scale);
          to.visible = from.visible;
        }
    }
  }
  /** Chrome-plates PJ, or puts the colours back. */
  private shine(on: boolean) {
    if (on === this.plain.size > 0) return;
    if (on)
      this.body.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        this.plain.set(o, o.material);
        o.material = this.chrome;
      });
    else {
      for (const [m, was] of this.plain) m.material = was;
      this.plain.clear();
    }
  }
  /** Gets every trick's materials and pictures ready while the title is up, so none of them stutters the first time. */
  warmUp(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    renderer.compile(scene, camera);
    this.props.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.Sprite)) return;
      const { map } = o.material as { map?: THREE.Texture | null };
      if (map?.image) renderer.initTexture(map);
    });
  }
  /** Drops whatever PJ was doing at once. */
  private settle() {
    this.now = ridingPose(0);
    this.whip = this.bars = this.prop = 0;
    this.size = 1;
    this.transform(undefined, 0);
    this.props.hide();
  }
  /** Soak up a landing: a crouch spike proportional to k (0…1). */
  absorb(k: number) {
    this.crouch = Math.max(this.crouch, Math.min(1, k));
  }
  update(p: RiderPose, speed: number, dt: number) {
    this.time += dt;
    this.cast = p.cast;
    this.swim += ((p.swim && p.airborne ? 1 : 0) - this.swim) * Math.min(1, dt * 5);
    if (this.swim < 0.01) this.swim = 0;
    // On one wheel the bike turns about that wheel's hub, so the tyre stays on the dirt.
    const hub = v(-0.55 * p.wheelie, WHEEL_RADIUS),
      turned = (angle: number) => hub.clone().applyAxisAngle(FACING, angle);
    this.root.position.set(p.x, p.y, 0);
    if (p.wheelie) this.root.position.add(turned(p.pitch - p.lean)).sub(turned(p.pitch));
    this.root.rotation.z = p.pitch + (p.wobble > 0 ? Math.sin(this.time * 45) * 0.1 * (p.wobble / 0.5) : 0);
    for (const w of this.wheels) w.rotation.z -= ((p.airborne ? speed * 0.6 : speed) * dt) / WHEEL_RADIUS;
    const target = p.pumping && !p.airborne ? 1 : p.spinning ? 0.75 : p.airborne ? 0.35 : 0;
    this.crouch += (target - this.crouch) * Math.min(1, dt * 12);
    const trick = p.trick >= 0 ? TRICKS[p.trick].id : undefined;
    this.pose(this.crouch, trick, 1 - Math.exp(-dt * (trick || p.airborne ? 24 : 40)));
    this.transform(trick, dt);
  }
  /** Bail: PJ, the bike and PJ's gear each fly off on their own arcs into the scene (spec §7 "yard sale"). */
  yardSale(from: { vx: number; vy: number }, scene: THREE.Object3D, dir: number) {
    this.yard = true;
    this.settle();
    this.pose(0, undefined, 1);
    this.root.updateMatrixWorld(true);
    const throwIt = (obj: THREE.Object3D, vx: number, vy: number, spin: number, radius: number) => {
      obj.visible = true;
      scene.attach(obj);
      this.tumblers.push({ obj, vel: new THREE.Vector2(vx, vy), spin, radius });
    };
    const up = Math.max(2, Math.abs(from.vy) * 0.3);
    throwIt(this.body, from.vx * 0.8, up + 4, 8 * dir, 0.35);
    throwIt(this.bike, from.vx * 1.05, up + 1.5, -12 * dir, 0.35);
    this.gear.forEach((g, i) => throwIt(g, from.vx * (0.5 + Math.random() * 0.7), up + 3 + Math.random() * 5, (Math.random() - 0.5) * 30, 0.1 + i * 0.02));
  }
  updateYard(dt: number, groundAt: (x: number) => number) {
    for (const t of this.tumblers) {
      t.vel.y -= 20 * dt;
      t.obj.position.x += t.vel.x * dt;
      t.obj.position.y += t.vel.y * dt;
      t.obj.rotation.z += t.spin * dt;
      const floor = groundAt(t.obj.position.x) + t.radius;
      if (t.obj.position.y < floor) {
        t.obj.position.y = floor;
        t.vel.y = Math.abs(t.vel.y) * 0.4;
        t.vel.x *= 0.65;
        t.spin *= 0.6;
      }
    }
  }
  /** What the camera should follow: PJ, even mid yard sale. */
  focus() {
    return this.yard ? this.body.position : this.root.position;
  }
  reassemble() {
    for (const t of this.tumblers) {
      t.obj.rotation.set(0, 0, 0);
      t.obj.position.set(0, 0, 0);
    }
    this.root.add(this.bike, this.body);
    this.bike.position.set(0, 0, 0);
    this.body.position.set(0, 0, 0);
    for (const g of this.gear) {
      g.visible = false;
      this.pack.add(g);
      g.position.set(0, 0, 0);
    }
    this.tumblers = [];
    this.yard = false;
    this.crouch = 0;
    this.settle();
  }
}