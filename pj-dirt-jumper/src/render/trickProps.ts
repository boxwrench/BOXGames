import * as THREE from "three";
import { FlexTube, canopy, chromeMat } from "./trickShapes";
export { chromeMat };
import bluegillPhoto from "../assets/bluegill.webp";
import landTroutPhoto from "../assets/landtrout.webp";
const mat = (color: THREE.ColorRepresentation, roughness = 0.55, more: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...more });
const mesh = (geo: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = !material.transparent;
  return m;
};
function paint(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  draw(el.getContext("2d")!);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const PHOTOS = { bluegill: bluegillPhoto, landtrout: landTroutPhoto };
const loaded = new Map<string, THREE.Texture>();
const photo = (which: keyof typeof PHOTOS) => {
  let t = loaded.get(which);
  if (!t) {
    t = new THREE.TextureLoader().load(PHOTOS[which]);
    t.colorSpace = THREE.SRGBColorSpace;
    loaded.set(which, t);
  }
  return t;
};
interface Prop {
  root: THREE.Group;
  /** Moves the prop while it's out; `head` is where PJ's head is. */
  move?: (t: number, head: THREE.Vector3) => void;
}
/** The things tricks conjure up, by trick id. Built once, hidden until wanted, and popped in and out by scale. */
export class TrickProps {
  readonly root = new THREE.Group();
  private props: Record<string, Prop> = { ...paper(), ...nap(), ...surf(), ...wings(), ...picnic(), ...bath(), ...umbrella(), ...limo(), ...bikefish(), ...disco(), ...mermaid(), ...jellyfish(), ...trophy(), ...bait(), ...taffy(), ...figurehead(), ...funsize(), ...propeller() };
  private size = new Map<string, number>();
  constructor() {
    for (const p of Object.values(this.props)) {
      p.root.visible = false;
      this.root.add(p.root);
    }
  }
  update(showing: string | undefined, t: number, dt: number, head: THREE.Vector3) {
    for (const [id, p] of Object.entries(this.props)) {
      const was = this.size.get(id) ?? 0,
        now = id === showing ? Math.min(1, was + dt * 9) : Math.max(0, was - dt * 11);
      this.size.set(id, now);
      p.root.visible = now > 0;
      if (!now) continue;
      // Overshoots a little on the way in.
      p.root.scale.setScalar(Math.max(0.01, now * (1 + 0.6 * Math.sin(now * Math.PI))));
      p.move?.(t, head);
    }
  }
  hide() {
    this.size.clear();
    for (const p of Object.values(this.props)) p.root.visible = false;
  }
}
const group = (x: number, y: number, ...parts: THREE.Object3D[]) => {
  const g = new THREE.Group();
  g.position.set(x, y, 0);
  if (parts.length) g.add(...parts);
  return g;
};
function paper(): Record<string, Prop> {
  const page = paint(256, 320, (c) => {
      c.fillStyle = "#f4ecd8";
      c.fillRect(0, 0, 256, 320);
      c.fillStyle = "#221a2b";
      c.font = "900 40px serif";
      c.textAlign = "center";
      c.fillText("FISH WRAP", 128, 46);
      c.fillRect(14, 58, 228, 4);
      c.font = "900 25px serif";
      c.fillText("LOCAL MAN STILL", 128, 92);
      c.fillText("IN THE AIR", 128, 120);
      c.fillStyle = "#8f8a86";
      c.fillRect(20, 136, 100, 84);
      for (let i = 0; i < 15; i++) c.fillRect(i < 7 ? 134 : 20, i < 7 ? 138 + i * 12 : 142 + i * 12, i < 7 ? 100 : 214, 5);
    }),
    m = mat("#ffffff", 0.9, { map: page, side: THREE.DoubleSide, emissive: "#ffffff", emissiveMap: page, emissiveIntensity: 0.5 });
  // The open paper stands across the bars, front page toward the camera.
  const left = mesh(new THREE.PlaneGeometry(0.62, 0.78).translate(-0.31, 0, 0), m),
    right = mesh(new THREE.PlaneGeometry(0.62, 0.78).translate(0.31, 0, 0), m);
  const g = group(0.42, 1.68, left, right);
  return {
    paper: {
      root: g,
      move: (t) => {
        const flap = 0.4 + Math.sin(t * 13) * 0.12;
        left.rotation.y = flap;
        right.rotation.y = -flap;
        g.position.z = 0.35;
      },
    },
  };
}
function nap(): Record<string, Prop> {
  const cap = group(0, 0, mesh(new THREE.ConeGeometry(0.22, 0.6, 14), mat("#5b7cff", 0.8), 0, 0.26), mesh(new THREE.SphereGeometry(0.09, 10, 8), mat("#ffffff", 0.9), 0, 0.58), mesh(new THREE.TorusGeometry(0.21, 0.05, 8, 18).rotateX(Math.PI / 2), mat("#ffffff", 0.9))),
    z = paint(64, 64, (c) => {
      c.font = "900 56px sans-serif";
      c.textAlign = "center";
      c.lineWidth = 8;
      c.strokeStyle = "#1b1233";
      c.strokeText("Z", 32, 52);
      c.fillStyle = "#ffffff";
      c.fillText("Z", 32, 52);
    }),
    zs = [0, 1, 2].map(() => new THREE.Sprite(new THREE.SpriteMaterial({ map: z, transparent: true, depthWrite: false }))),
    patches = paint(128, 128, (c) => {
      const colors = ["#ff5d8f", "#ffd23a", "#4fc3ff", "#9ad33a", "#ff8c2a", "#a779ff"];
      for (let i = 0; i < 16; i++) {
        c.fillStyle = colors[(i * 5 + (i >> 2)) % 6];
        c.fillRect((i % 4) * 32, (i >> 2) * 32, 32, 32);
        c.strokeStyle = "#fff8";
        c.setLineDash([4, 4]);
        c.strokeRect((i % 4) * 32 + 3, (i >> 2) * 32 + 3, 26, 26);
      }
    }),
    wood = mat("#8a5330", 0.6),
    white = mat("#fffaf0", 0.9),
    // A proper bed: mattress, rounded headboard and footboard, plump pillow, and a quilt that breathes.
    box = (w: number, h: number, d: number, r: number) => {
      const s = new THREE.Shape();
      s.moveTo(-w / 2 + r, -h / 2);
      s.absarc(w / 2 - r, -h / 2 + r, r, -Math.PI / 2, 0, false);
      s.absarc(w / 2 - r, h / 2 - r, r, 0, Math.PI / 2, false);
      s.absarc(-w / 2 + r, h / 2 - r, r, Math.PI / 2, Math.PI, false);
      s.absarc(-w / 2 + r, -h / 2 + r, r, Math.PI, Math.PI * 1.5, false);
      return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 6 }).translate(0, 0, -d / 2);
    },
    board = (x: number, h: number) => {
      const b = mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.09, 24, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), wood, x, h);
      b.scale.y = 0.8;
      return group(0, 0, b, mesh(new THREE.BoxGeometry(0.09, h - 0.78, 0.92), wood, x, (h + 0.78) / 2));
    },
    pillow = mesh(new THREE.SphereGeometry(0.3, 18, 12), white, -0.72, 1.32),
    quilt = mesh(new THREE.SphereGeometry(0.5, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), mat("#ffffff", 0.9, { map: patches }), 0.38, 1.17);
  pillow.scale.set(0.75, 0.42, 1.25);
  return {
    nap: {
      root: group(0, 0, cap, mesh(box(2.1, 0.24, 0.8, 0.1), white, 0.05, 1.08), board(-1.05, 1.35), board(1.15, 1.15), pillow, quilt, ...zs),
      move: (t, head) => {
        cap.position.copy(head).add(new THREE.Vector3(-0.16, 0.06, 0));
        cap.rotation.z = 1.2;
        quilt.scale.set(1.45, 0.62 + Math.sin(t * 5) * 0.06, 0.95);
        zs.forEach((s, i) => {
          const u = (t * 0.9 + i / 3) % 1;
          s.position.set(head.x - 0.1 + Math.sin(u * 6) * 0.15, head.y + 0.35 + u * 1.3, 0.4);
          s.scale.setScalar(0.2 + u * 0.45);
        });
      },
    },
  };
}
function surf(): Record<string, Prop> {
  // The wave, seen side-on: a fat back, a lip that throws forward over PJ, and a hollow face.
  const s = new THREE.Shape();
  s.moveTo(-2.7, 0.1);
  s.bezierCurveTo(-1.9, 0.5, -1.7, 2.5, -0.5, 2.85);
  s.bezierCurveTo(0.3, 3.05, 0.95, 2.6, 1.05, 2.05);
  s.bezierCurveTo(0.6, 2.45, -0.15, 2.4, -0.6, 1.75);
  s.bezierCurveTo(-1, 1.1, -0.5, 0.55, 0.5, 0.42);
  s.bezierCurveTo(1.2, 0.36, 1.7, 0.3, 2.1, 0.1);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.08, bevelSegments: 3, curveSegments: 16 }).translate(0, 0, -1.35),
    pos = geo.attributes.position,
    tint = new Float32Array(pos.count * 3),
    deep = new THREE.Color("#0b6fb8"),
    light = new THREE.Color("#7ff0ff"),
    c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) c.copy(deep).lerp(light, Math.min(1, Math.max(0, pos.getY(i) / 2.9)) ** 1.4).toArray(tint, i * 3);
  geo.setAttribute("color", new THREE.BufferAttribute(tint, 3));
  const wave = mesh(geo, mat("#ffffff", 0.18, { vertexColors: true, emissive: "#0a5f9a", emissiveIntensity: 0.35 })),
    foamMat = mat("#ffffff", 0.9, { emissive: "#cfefff", emissiveIntensity: 0.35 }),
    // Foam rides along the lip and boils under the board.
    crest = new THREE.CatmullRomCurve3([[-1.5, 1.9], [-0.9, 2.65], [-0.2, 2.95], [0.5, 2.85], [0.95, 2.4], [1.08, 1.95]].map(([x, y]) => new THREE.Vector3(x, y, -0.5))),
    foam = Array.from({ length: 26 }, (_, i) => mesh(new THREE.IcosahedronGeometry(0.1 + (i % 4) * 0.035, 1), foamMat)),
    outline = new THREE.Shape();
  outline.moveTo(-1.15, 0);
  outline.bezierCurveTo(-1, 0.34, 0.5, 0.36, 1.3, 0);
  outline.bezierCurveTo(0.5, -0.36, -1, -0.34, -1.15, 0);
  const board = mesh(new THREE.ExtrudeGeometry(outline, { depth: 0.05, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3 }).rotateX(-Math.PI / 2), mat("#9ad33a", 0.2), 0, 0.6),
    stripe = mesh(new THREE.BoxGeometry(2.1, 0.015, 0.07), mat("#e23b2e", 0.3), 0.05, 0.69),
    fin = mesh(new THREE.ConeGeometry(0.13, 0.32, 3).rotateX(Math.PI), mat("#e23b2e", 0.3), -0.85, 0.45),
    ride = group(0, 0, board, stripe, fin);
  return {
    surf: {
      root: group(0, 0, wave, ride, ...foam),
      move: (t) => {
        foam.forEach((f, i) => {
          if (i < 15) f.position.copy(crest.getPoint((i / 15 + t * 0.35) % 1)).add(new THREE.Vector3(Math.sin(t * 9 + i) * 0.05, Math.sin(t * 13 + i * 2) * 0.06, (i % 3) * 0.3 - 0.2));
          else f.position.set(-1.7 + (((i - 15) / 11 + 1 - ((t * 0.8) % 1)) % 1) * 2.9, 0.4 + Math.abs(Math.sin(t * 8 + i * 1.7)) * 0.2, 0.32 - (i % 3) * 0.25);
        });
        ride.position.y = Math.sin(t * 7) * 0.03;
      },
    },
  };
}
function wings(): Record<string, Prop> {
  const feather = (() => {
      // One feather hanging down from its quill: narrow at the root, full, then rounded off.
      const s = new THREE.Shape();
      s.moveTo(-0.035, 0);
      s.bezierCurveTo(-0.13, -0.3, -0.13, -0.8, -0.03, -1);
      s.quadraticCurveTo(0.02, -1.03, 0.06, -0.96);
      s.bezierCurveTo(0.13, -0.75, 0.1, -0.3, 0.035, 0);
      return new THREE.ShapeGeometry(s, 8);
    })(),
    shade = (color: string) => mat(color, 0.75, { side: THREE.DoubleSide, emissive: color, emissiveIntensity: 0.35 }),
    rows = [
      { n: 11, long: 1.25, mat: shade("#fffaf0"), z: 0 },
      { n: 10, long: 0.8, mat: shade("#ffd98a"), z: 0.03 },
      { n: 9, long: 0.45, mat: shade("#ff9a3c"), z: 0.06 },
    ],
    // The wing's arm, from shoulder up to the wrist and out to the tip, leaning back.
    arm = new THREE.CatmullRomCurve3([[0.1, 0], [0.32, 0.55], [0.12, 1.15], [-0.45, 1.75]].map(([x, y]) => new THREE.Vector3(x, y, 0))),
    side = (z: number) => {
      const w = new THREE.Group();
      for (const row of rows)
        for (let i = 0; i < row.n; i++) {
          const u = i / (row.n - 1),
            f = mesh(feather, row.mat);
          f.position.copy(arm.getPoint(u)).setZ(z * (row.z + i * 0.004));
          // Swept straight back at the shoulder, fanning up toward the tip.
          f.rotation.z = -1.25 - u * 0.95;
          f.scale.set(1.5, row.long * (0.7 + 0.45 * Math.sin(u * 2.4)), 1);
          w.add(f);
        }
      w.add(mesh(new THREE.TubeGeometry(arm, 16, 0.06, 8), rows[2].mat, 0, 0, z * 0.06));
      w.position.set(-0.15, 1.05, z * 0.14);
      return w;
    },
    a = side(1),
    b = side(-1);
  return {
    wings: {
      root: group(0, 0, a, b),
      move: (t) => {
        // Mostly raised, so they read from the side, beating down and out.
        const flap = 0.55 + Math.sin(t * 13) * 0.5;
        a.rotation.x = flap;
        b.rotation.x = -flap;
      },
    },
  };
}
function picnic(): Record<string, Prop> {
  const check = paint(128, 128, (c) => {
      c.fillStyle = "#fff7ea";
      c.fillRect(0, 0, 128, 128);
      c.fillStyle = "#e23b2ecc";
      for (let i = 0; i < 4; i++) {
        c.fillRect(i * 32, 0, 16, 128);
        c.fillRect(0, i * 32, 128, 16);
      }
    }),
    cloth = new THREE.PlaneGeometry(2.1, 1.3, 14, 4).rotateX(-Math.PI / 2),
    rest = (cloth.attributes.position.array as Float32Array).slice(),
    wicker = mat("#b9824a", 0.9),
    bread = mat("#e9b872", 0.8),
    basket = group(0.62, 1.36, mesh(new THREE.BoxGeometry(0.42, 0.26, 0.32), wicker, 0, 0.13), mesh(new THREE.TorusGeometry(0.17, 0.025, 8, 16, Math.PI), wicker, 0, 0.26)),
    melon = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 18, 1, false, 0, Math.PI).rotateX(Math.PI / 2), mat("#ff4d5e", 0.5), 0.2, 1.48, 0.42),
    rind = mesh(new THREE.TorusGeometry(0.2, 0.03, 6, 16, Math.PI).rotateZ(-Math.PI / 2), mat("#3fae4c", 0.5), 0.2, 1.48, 0.42),
    sandwich = group(-0.05, 2, mesh(new THREE.BoxGeometry(0.26, 0.05, 0.2), bread, 0, 0.05), mesh(new THREE.BoxGeometry(0.3, 0.03, 0.24), mat("#6fd14b", 0.6)), mesh(new THREE.BoxGeometry(0.26, 0.05, 0.2), bread, 0, -0.05));
  return {
    picnic: {
      root: group(0, 0, mesh(cloth, mat("#ffffff", 0.9, { map: check, side: THREE.DoubleSide }), 0.05, 1.3), basket, melon, rind, sandwich),
      move: (t) => {
        const p = cloth.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i++) p.setY(i, Math.sin(t * 9 + rest[i * 3] * 4) * 0.05 * Math.abs(rest[i * 3]) - Math.max(0, Math.abs(rest[i * 3 + 2]) - 0.35) * 0.6);
        p.needsUpdate = true;
        sandwich.position.set(-0.02, 2 + Math.sin(t * 11) * 0.09, 0.24);
      },
    },
  };
}
function bath(): Record<string, Prop> {
  const enamel = mat("#fdfdff", 0.15, { side: THREE.DoubleSide }),
    gold = mat("#ffce4a", 0.25),
    tub = mesh(new THREE.SphereGeometry(0.62, 28, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), enamel, 0.1, 1.08),
    rim = mesh(new THREE.TorusGeometry(0.62, 0.055, 8, 32).rotateX(Math.PI / 2), enamel, 0.1, 1.08),
    feet = [-0.45, 0.65].map((x) => mesh(new THREE.SphereGeometry(0.1, 10, 8), gold, x, 0.5, 0.2)),
    pipe = mesh(new THREE.TorusGeometry(0.35, 0.03, 8, 16, Math.PI), gold, -0.75, 2.5),
    riser = mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 8), gold, -1.1, 1.75),
    rose = mesh(new THREE.ConeGeometry(0.16, 0.14, 14), gold, -0.4, 2.45),
    bubble = mat("#ffffff", 0.1, { transparent: true, opacity: 0.85 }),
    ball = new THREE.SphereGeometry(1, 10, 8),
    suds = Array.from({ length: 22 }, () => mesh(ball, bubble)),
    duck = group(0.62, 1.22, mesh(new THREE.SphereGeometry(0.12, 12, 8), mat("#ffd23a", 0.35, { emissive: "#ffb000", emissiveIntensity: 0.35 })), mesh(new THREE.SphereGeometry(0.08, 12, 8), mat("#ffd23a", 0.35, { emissive: "#ffb000", emissiveIntensity: 0.35 }), 0.08, 0.13), mesh(new THREE.ConeGeometry(0.04, 0.09, 8).rotateZ(-Math.PI / 2), mat("#ff7a1a"), 0.18, 0.12)),
    drops = Array.from({ length: 9 }, () => mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 5), mat("#9be6ff", 0.2)));
  tub.scale.set(1.5, 1, 0.8);
  rim.scale.set(1.5, 1, 0.8);
  return {
    bath: {
      root: group(0, 0, tub, rim, ...feet, pipe, riser, rose, duck, ...suds, ...drops),
      move: (t) => {
        suds.forEach((s, i) => {
          const up = i > 14 ? (t * 0.7 + i * 0.37) % 1 : 0,
            a = i * 2.4;
          s.position.set(0.1 + Math.cos(a) * (0.3 + (i % 4) * 0.14), 1.13 + up * 1.3 + Math.sin(t * 5 + i) * 0.03, Math.sin(a) * 0.36);
          s.scale.setScalar(up ? 0.09 * (1 - up * 0.6) : 0.12 + (i % 3) * 0.05);
        });
        drops.forEach((d, i) => d.position.set(-0.5 + (i % 3) * 0.1, 2.35 - ((t * 2.4 + i / 9) % 1) * 0.6, ((i % 3) - 1) * 0.08));
        duck.position.y = 1.24 + Math.sin(t * 6) * 0.04;
        duck.rotation.z = Math.sin(t * 6) * 0.2;
      },
    },
  };
}
function umbrella(): Record<string, Prop> {
  const black = mat("#1b1b1f", 0.4),
    red = mat("#e23b2e", 0.35),
    top = canopy({ radius: 1.35, height: 0.8, panels: 8, scallop: 0.16, colors: ["#9ad33a", "#e23b2e"], roughness: 0.4 }),
    ribs = Array.from({ length: 8 }, (_, i) => {
      const a = (i * Math.PI) / 4,
        r = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.95, 5).rotateZ(Math.PI / 2 - 0.35).translate(0.5, 0, 0), black, 0, 0.42);
      r.rotation.y = a;
      return r;
    }),
    shade = group(0, 2.5, top, ...ribs, mesh(new THREE.ConeGeometry(0.05, 0.28, 8), black, 0, 0.92)),
    // What's left of the bike: one good wheel to stand on.
    wheel = group(0, -0.2, mesh(new THREE.TorusGeometry(0.29, 0.085, 12, 28), black), mesh(new THREE.TorusGeometry(0.21, 0.03, 8, 24), red));
  for (let i = 0; i < 3; i++) {
    const s = mesh(new THREE.BoxGeometry(0.03, 0.42, 0.02), red);
    s.rotation.z = (i * Math.PI) / 3;
    wheel.add(s);
  }
  return {
    umbrella: {
      root: group(0.02, 0, shade, mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 8), black, 0, 2.6), mesh(new THREE.TorusGeometry(0.1, 0.03, 8, 14, Math.PI).rotateX(Math.PI), mat("#8a5330", 0.5), 0.1, 1.86), wheel),
      move: (t) => {
        shade.rotation.y = t * 1.5;
        shade.scale.set(1 + Math.sin(t * 8) * 0.03, 1 - Math.sin(t * 8) * 0.07, 1 + Math.sin(t * 8) * 0.03);
        wheel.rotation.z = -t * 6;
      },
    },
  };
}
function limo(): Record<string, Prop> {
  // A pink '59 with far too much middle, tail fins first.
  const slab = (points: [number, number][], depth: number, material: THREE.Material, bevel = 0.06) => {
      const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
      return mesh(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 }).translate(0, 0, -depth / 2), material);
    },
    pink = mat("#ff5fa2", 0.18, { emissive: "#ff2f86", emissiveIntensity: 0.18 }),
    glass = mat("#aeeaff", 0.08, { emissive: "#58c8ff", emissiveIntensity: 0.45 }),
    chrome = chromeMat(),
    white = mat("#fff6ea", 0.4),
    body = slab([[-2.15, 0.5], [2.1, 0.5], [2.2, 0.68], [2.12, 0.86], [1.15, 0.94], [-1.35, 0.94], [-1.75, 0.98], [-2.35, 1.2], [-2.22, 0.8]], 0.62, pink),
    cabin = slab([[-1.4, 0.94], [1.12, 0.94], [0.72, 1.26], [-1.02, 1.26]], 0.5, white, 0.04),
    parts: THREE.Object3D[] = [body, cabin, mesh(new THREE.BoxGeometry(4.35, 0.05, 0.76), chrome, 0, 0.66), mesh(new THREE.BoxGeometry(0.16, 0.13, 0.78), chrome, 2.2, 0.57), mesh(new THREE.BoxGeometry(0.16, 0.13, 0.78), chrome, -2.2, 0.57)];
  for (let i = 0; i < 5; i++) parts.push(mesh(new THREE.BoxGeometry(0.31, 0.2, 0.6), glass, -0.84 + i * 0.37, 1.09));
  for (const z of [-0.24, 0.24]) {
    parts.push(mesh(new THREE.SphereGeometry(0.1, 12, 10), mat("#fff6c8", 0.3, { emissive: "#ffe27a", emissiveIntensity: 1.4 }), 2.2, 0.77, z));
    parts.push(mesh(new THREE.ConeGeometry(0.06, 0.22, 10).rotateZ(Math.PI / 2), mat("#ff3b2f", 0.3, { emissive: "#ff2010", emissiveIntensity: 1.2 }), -2.42, 1.02, z));
  }
  const wheels = [-1.45, 1.5].flatMap((x) =>
    [-0.36, 0.36].map((z) => {
      const w = group(x, 0.42, mesh(new THREE.TorusGeometry(0.24, 0.1, 12, 26), mat("#17141f", 0.8)), mesh(new THREE.TorusGeometry(0.2, 0.05, 8, 24), white, 0, 0, z * 0.12), mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 6).rotateX(Math.PI / 2), chrome, 0, 0, z * 0.1));
      w.position.z = z;
      return w;
    }),
  );
  return {
    limo: {
      root: group(0, 0, ...parts, ...wheels),
      move: (t) => {
        for (const w of wheels) w.rotation.z = -t * 14;
      },
    },
  };
}
/** A flat picture of a fish that swims: the tail end swings most. */
export function swimmer(which: keyof typeof PHOTOS, length: number, height: number) {
  // The art faces left; mirrored so it swims the way PJ is going.
  const geo = new THREE.PlaneGeometry(length, height, 16, 1).rotateY(Math.PI),
    rest = (geo.attributes.position.array as Float32Array).slice(),
    m = mesh(geo, new THREE.MeshBasicMaterial({ map: photo(which), transparent: true, alphaTest: 0.1, side: THREE.DoubleSide, toneMapped: false }));
  return {
    m,
    swim(t: number, speed = 11) {
      const p = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const x = rest[i * 3],
          back = Math.max(0, 0.5 - x / length);
        p.setXYZ(i, x, rest[i * 3 + 1] + Math.sin(t * speed + x * 2) * 0.1 * back, Math.sin(t * speed + x * 1.6) * 0.5 * back * back);
      }
      p.needsUpdate = true;
    },
  };
}
function bikefish(): Record<string, Prop> {
  const { m, swim } = swimmer("bluegill", 2.5, 1.83);
  m.position.set(0, 0.72, 0.02);
  return { bikefish: { root: group(0, 0, m), move: (t) => swim(t) } };
}
function disco(): Record<string, Prop> {
  const tiles = paint(128, 64, (c) => {
      for (let x = 0; x < 16; x++)
        for (let y = 0; y < 8; y++) {
          c.fillStyle = `hsl(${(x * 47 + y * 83) % 360} ${(x + y) % 3 ? 15 : 80}% ${60 + ((x * 7 + y * 5) % 4) * 10}%)`;
          c.fillRect(x * 8, y * 8, 7, 7);
        }
    }),
    ball = mesh(new THREE.SphereGeometry(0.42, 20, 14), new THREE.MeshBasicMaterial({ map: tiles }), 0, 3.05),
    // Bright at the ball, gone by the far end.
    fade = paint(4, 64, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 64);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(1, "#000000");
      c.fillStyle = g;
      c.fillRect(0, 0, 4, 64);
    }),
    beams = ["#ff4fa3", "#ffe14a", "#4fe3ff", "#9dff57"].map((color, i) => {
      const b = new THREE.Mesh(
        new THREE.ConeGeometry(0.55, 3.2, 14, 1, true).translate(0, -1.6, 0),
        new THREE.MeshBasicMaterial({ color, map: fade, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }),
      );
      b.position.set(0, 3.05, 0);
      b.userData.i = i;
      return b;
    });
  return {
    disco: {
      root: group(0, 0, ball, mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.4, 5), mat("#dddddd"), 0, 4.1), ...beams),
      move: (t) => {
        ball.rotation.y = t * 4;
        beams.forEach((b, i) => (b.rotation.z = (i - 1.5) * 0.62 + Math.sin(t * 5 + i * 1.4) * 0.35));
      },
    },
  };
}
function mermaid(): Record<string, Prop> {
  const scales = paint(128, 128, (c) => {
    c.fillStyle = "#12a98c";
    c.fillRect(0, 0, 128, 128);
    for (let row = 9; row >= -1; row--)
      for (let i = -1; i < 9; i++) {
        c.beginPath();
        c.arc(i * 16 + (row % 2 ? 8 : 0), row * 14, 10, 0, Math.PI);
        c.fillStyle = `hsl(${165 + ((i * 7 + row * 13) % 5) * 6} 75% ${46 + ((i + row) % 3) * 7}%)`;
        c.fill();
        c.strokeStyle = "#0b6f62";
        c.lineWidth = 1.5;
        c.stroke();
      }
  });
  scales.wrapS = scales.wrapT = THREE.RepeatWrapping;
  scales.repeat.set(3, 5);
  const tail = new FlexTube(18, 14, mat("#ffffff", 0.25, { map: scales, emissive: "#0a7a68", emissiveIntensity: 0.25 })),
    lobe = new THREE.Shape();
  lobe.moveTo(0, 0);
  lobe.bezierCurveTo(-0.1, 0.35, -0.5, 0.75, -0.95, 0.8);
  lobe.bezierCurveTo(-0.7, 0.5, -0.62, 0.2, -0.42, 0);
  const finMat = mat("#ff8fc7", 0.35, { side: THREE.DoubleSide, emissive: "#ff5aa8", emissiveIntensity: 0.3 }),
    half = new THREE.ShapeGeometry(lobe, 10),
    up = mesh(half, finMat),
    down = mesh(half, finMat),
    fluke = group(0, 0, up, down),
    belt = mesh(new THREE.TorusGeometry(0.25, 0.05, 8, 20).rotateY(Math.PI / 2), mat("#ffd23a", 0.3), -0.12, 1.4),
    points = Array.from({ length: 18 }, () => new THREE.Vector3());
  down.scale.y = -1;
  belt.rotation.z = 0.5;
  return {
    mermaid: {
      root: group(0, 0, tail.mesh, fluke, belt),
      move: (t) => {
        points.forEach((p, i) => p.set(-0.02 - i * 0.12, 1.46 - i * 0.03 + Math.sin(t * 8 - i * 0.28) * 0.022 * i, 0));
        tail.set(points, (u) => 0.05 + 0.23 * Math.cos(u * 1.45) + 0.03 * Math.sin(u * Math.PI));
        const a = points[17],
          b = points[15];
        fluke.position.copy(a);
        fluke.rotation.z = Math.atan2(b.y - a.y, b.x - a.x) + Math.cos(t * 8 - 5) * 0.3;
        fluke.rotation.x = 0.35;
      },
    },
  };
}
function jellyfish(): Record<string, Prop> {
  const glow = { transparent: true, side: THREE.DoubleSide, depthWrite: false } as const,
    bell = canopy({ radius: 1.15, height: 0.95, panels: 12, scallop: 0.14, colors: ["#ff9be6", "#d77bff"], roughness: 0.15, more: { ...glow, opacity: 0.72, emissive: "#b73fd0", emissiveIntensity: 0.55 } }),
    heart = mesh(new THREE.SphereGeometry(0.5, 18, 12), mat("#ffd6f6", 0.3, { ...glow, opacity: 0.45, emissive: "#ff8fe0", emissiveIntensity: 0.9 }), 0, 0.42),
    top = group(0, 2.4, bell, heart),
    thin = mat("#ffb8f0", 0.3, { emissive: "#d65fc6", emissiveIntensity: 0.6 }),
    frill = mat("#fff0fb", 0.4, { emissive: "#ff9be6", emissiveIntensity: 0.5 }),
    // Long trailing threads round the rim, and a few thick frilly arms inside.
    arms = Array.from({ length: 12 }, (_, i) => ({ tube: new FlexTube(12, 6, i < 9 ? thin : frill), a: i < 9 ? (i / 9) * Math.PI * 2 : i * 2.1, r: i < 9 ? 1 : 0.35, long: i < 9 ? 1.9 + (i % 3) * 0.4 : 1.1, fat: i < 9 ? 0.035 : 0.09 })),
    points = Array.from({ length: 12 }, () => new THREE.Vector3());
  return {
    jellyfish: {
      root: group(0, 0, top, ...arms.map((a) => a.tube.mesh)),
      move: (t) => {
        const beat = Math.sin(t * 6);
        top.scale.set(1 + beat * 0.12, 1 - beat * 0.14, 1 + beat * 0.12);
        for (const { tube, a, r, long, fat } of arms) {
          points.forEach((p, k) => {
            const u = k / 11,
              wave = Math.sin(t * 6 - u * 5 + a * 2) * 0.22 * u;
            p.set(Math.cos(a) * r * (1.05 + beat * 0.1 - u * 0.25) + wave, 2.45 - u * long, Math.sin(a) * r * (1.05 - u * 0.25) + wave * 0.5);
          });
          tube.set(points, (u) => fat * (1 - u * 0.75) * (fat > 0.05 ? 1 + Math.sin(u * 26 - t * 8) * 0.35 : 1));
        }
      },
    },
  };
}
function trophy(): Record<string, Prop> {
  const { m, swim } = swimmer("landtrout", 2.9, 1),
    glow = paint(64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.25, "#fffbe6cc");
      g.addColorStop(1, "#ffffff00");
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
    }),
    flashes = [0, 1].map(() => new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  m.position.set(0.05, 1.68, 0.56);
  return {
    trophy: {
      root: group(0, 0, m, ...flashes),
      move: (t) => {
        swim(t, 16);
        flashes.forEach((f, i) => {
          const u = (t * 2.6 + i * 0.5) % 1;
          f.position.set(i ? 1.5 : -1.3, 2.4 - i * 0.6, 1);
          f.scale.setScalar(2.4 * (1 - u));
        });
      },
    },
  };
}
function bait(): Record<string, Prop> {
  const worm = new FlexTube(34, 16, mat("#ff8f9d", 0.3, { emissive: "#c23a55", emissiveIntensity: 0.25 })),
    band = new FlexTube(6, 16, mat("#ffb7a8", 0.35)),
    points = Array.from({ length: 34 }, () => new THREE.Vector3()),
    // The hook's point comes out through the middle, for the look of the thing.
    s = new THREE.CatmullRomCurve3([[0.1, 3.4], [0.1, 1.6], [0.05, 0.85], [0.45, 0.5], [0.85, 0.85], [0.8, 1.25]].map(([x, y]) => new THREE.Vector3(x, y, 0))),
    steel = chromeMat(),
    barb = mesh(new THREE.ConeGeometry(0.09, 0.26, 10), steel, 0.79, 1.36);
  return {
    bait: {
      root: group(0, 0, worm.mesh, band.mesh, mesh(new THREE.TubeGeometry(s, 40, 0.045, 8), steel), barb),
      move: (t) => {
        points.forEach((p, i) => {
          const u = i / 33;
          p.set(Math.sin(t * 12 + (u - 0.5) * 4.5) * (0.12 + 0.3 * Math.abs(u - 0.75)), -0.15 + u * 1.95, 0);
        });
        // Fat in the middle, rounded at the tail, and ringed all the way along.
        worm.set(points, (u) => 0.27 * Math.min(1, Math.sqrt(u * 7)) * (1 + Math.sin(u * 105) * 0.045));
        band.set(points.slice(20, 26), () => 0.3);
      },
    },
  };
}
function taffy(): Record<string, Prop> {
  const stripes = paint(64, 64, (c) => {
    c.fillStyle = "#fff4f8";
    c.fillRect(0, 0, 64, 64);
    c.fillStyle = "#ff5fa2";
    for (let i = -1; i < 3; i++) {
      c.beginPath();
      for (const [x, y] of [[0, i * 32], [64, i * 32 + 32], [64, i * 32 + 48], [0, i * 32 + 16]]) c.lineTo(x, y);
      c.fill();
    }
  });
  stripes.wrapS = stripes.wrapT = THREE.RepeatWrapping;
  stripes.repeat.set(2, 5);
  const pull = new FlexTube(24, 16, mat("#ffffff", 0.22, { map: stripes, emissive: "#ff8fbc", emissiveIntensity: 0.2 })),
    points = Array.from({ length: 24 }, () => new THREE.Vector3());
  return {
    taffy: {
      root: group(0, 0, pull.mesh),
      move: (t, head) => {
        points.forEach((p, i) => {
          const u = i / 23;
          p.set(-0.12 + (head.x - 0.05) * u * u + Math.sin(t * 9 + u * 7) * 0.09 * Math.sin(u * Math.PI), 0.78 + (head.y - 0.95) * u, 0);
        });
        // Pulled thin in the middle, with a wobble running up it, and twisting as it goes.
        pull.set(points, (u) => (0.13 + 0.62 * (u - 0.5) ** 2) * Math.min(1, Math.sqrt((1.02 - u) * 9)) * (1 + Math.sin(u * 14 - t * 16) * 0.1));
        stripes.offset.set(t * 0.7, 0);
      },
    },
  };
}
function figurehead(): Record<string, Prop> {
  // The lady on the bonnet, but it's PJ: a stepped plinth and two swept-back wings, all chrome.
  const chrome = chromeMat(),
    vane = new THREE.Shape();
  vane.moveTo(0.25, 0);
  vane.bezierCurveTo(-0.3, 0.5, -1.1, 0.75, -1.9, 0.72);
  vane.bezierCurveTo(-1.5, 0.55, -1.45, 0.45, -1.6, 0.38);
  vane.bezierCurveTo(-1.2, 0.3, -1.15, 0.2, -1.3, 0.1);
  vane.bezierCurveTo(-0.8, 0.1, -0.4, -0.1, 0.05, -0.25);
  const geo = new THREE.ExtrudeGeometry(vane, { depth: 0.04, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 3, curveSegments: 14 }),
    fins = [1, -1].map((z) => {
      const f = mesh(geo, chrome, 0.35, 1.72, z * 0.2);
      f.rotation.x = z * 0.35;
      return f;
    });
  return {
    figurehead: {
      root: group(0, 0, ...fins, mesh(new THREE.CylinderGeometry(0.26, 0.42, 0.26, 24), chrome, -0.4, 0.62), mesh(new THREE.CylinderGeometry(0.52, 0.62, 0.14, 28), chrome, -0.4, 0.44), mesh(new THREE.SphereGeometry(0.14, 16, 12), chrome, -0.4, 0.78)),
      move: (t) => fins.forEach((f, i) => (f.rotation.x = (i ? -1 : 1) * (0.35 + Math.sin(t * 20) * 0.05))),
    },
  };
}
function funsize(): Record<string, Prop> {
  // You'll want this. PJ is small here, so the glass is built big.
  const gold = mat("#ffce4a", 0.2, { emissive: "#c98a00", emissiveIntensity: 0.3 }),
    glass = mesh(new THREE.CircleGeometry(1.75, 40), mat("#c9f4ff", 0.05, { transparent: true, opacity: 0.2, depthWrite: false }), 0, 0, 0.9),
    glint = mesh(new THREE.TorusGeometry(1.45, 0.07, 6, 18, 0.9), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.8 }), 0, 0, 0.95),
    handle = mesh(new THREE.CapsuleGeometry(0.17, 1.5, 6, 14), mat("#8a5330", 0.45), 2, -2, 0.9),
    lens = group(0, 1.15, glass, glint, mesh(new THREE.TorusGeometry(1.8, 0.14, 12, 48), gold, 0, 0, 0.9), handle);
  handle.rotation.z = Math.PI / 4;
  glint.rotation.z = 1.9;
  return { funsize: { root: group(0, 0, lens), move: (t) => lens.position.set(Math.sin(t * 6) * 0.12, 1.15 + Math.cos(t * 5) * 0.08, 0) } };
}
function propeller(): Record<string, Prop> {
  // Speed lines round the whirling bike.
  const line = new THREE.MeshBasicMaterial({ color: "#f6ffe0", transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false }),
    arcs = [-0.8, -0.3, 0.3, 0.8].map((x, i) => mesh(new THREE.TorusGeometry(0.72 - Math.abs(x) * 0.12, 0.028, 6, 30, 1.7).rotateY(Math.PI / 2), line, x, 0.6 + 0 * i));
  return { propeller: { root: group(0, 0, ...arcs), move: (t) => arcs.forEach((a, i) => (a.rotation.x = t * 20 + i * 1.6)) } };
}
