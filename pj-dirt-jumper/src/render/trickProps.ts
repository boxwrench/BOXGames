import * as THREE from "three";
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
const photo = (url: string) => {
  const t = new THREE.TextureLoader().load(url);
  t.colorSpace = THREE.SRGBColorSpace;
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
  private props: Record<string, Prop> = { ...paper(), ...nap(), ...surf(), ...wings(), ...picnic(), ...bath(), ...umbrella(), ...limo(), ...bikefish(), ...disco(), ...mermaid(), ...jellyfish(), ...trophy(), ...bait() };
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
    blanket = mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.95, 16, 1, true, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), mat("#ff5d8f", 0.9, { side: THREE.DoubleSide }), 0.35, 1.14);
  return {
    nap: {
      root: group(0, 0, cap, blanket, ...zs),
      move: (t, head) => {
        cap.position.copy(head).add(new THREE.Vector3(-0.16, 0.06, 0));
        cap.rotation.z = 1.2;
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
  const water = mat("#3fc4ff", 0.15, { transparent: true, opacity: 0.8, side: THREE.DoubleSide }),
    curl = mesh(new THREE.TorusGeometry(1.15, 0.34, 10, 28, Math.PI * 1.15), water, -0.75, 1),
    foam = Array.from({ length: 10 }, (_, i) => mesh(new THREE.SphereGeometry(0.13 + (i % 3) * 0.05, 8, 6), mat("#ffffff", 0.9)));
  curl.rotation.z = 0.35;
  curl.position.z = -0.55;
  return {
    surf: {
      root: group(0, 0, curl, ...foam),
      move: (t) => foam.forEach((f, i) => f.position.set(-1.5 + i * 0.32, 0.32 + Math.abs(Math.sin(t * 8 + i * 1.7)) * 0.28, 0.25 - (i % 3) * 0.3)),
    },
  };
}
function wings(): Record<string, Prop> {
  const white = mat("#fff6e2", 0.8, { side: THREE.DoubleSide, emissive: "#fff6e2", emissiveIntensity: 0.45 }),
    tip = mat("#ff9a3c", 0.8, { side: THREE.DoubleSide, emissive: "#ff9a3c", emissiveIntensity: 0.45 }),
    feather = new THREE.SphereGeometry(0.5, 10, 6),
    side = (z: number) => {
      const w = group(-0.1, 1);
      // Overlapping feathers, longest at the front, fanned out sideways and up.
      for (let i = 0; i < 7; i++) {
        const f = mesh(feather, i % 2 ? tip : white),
          len = 2 - i * 0.18;
        f.scale.set(0.34, 0.05, len);
        f.position.set(0.35 - i * 0.2, 0, (z * len) / 2);
        f.rotation.y = -z * i * 0.09;
        w.add(f);
      }
      w.position.z = z * 0.08;
      return w;
    },
    a = side(1),
    b = side(-1);
  return {
    wings: {
      root: group(0, 0, a, b),
      move: (t) => {
        const flap = 0.75 + Math.sin(t * 15) * 0.6;
        a.rotation.x = -flap;
        b.rotation.x = flap;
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
    duck = group(0.62, 1.22, mesh(new THREE.SphereGeometry(0.12, 12, 8), mat("#ffd23a", 0.35)), mesh(new THREE.SphereGeometry(0.08, 12, 8), mat("#ffd23a", 0.35), 0.08, 0.13), mesh(new THREE.ConeGeometry(0.04, 0.09, 8).rotateZ(-Math.PI / 2), mat("#ff7a1a"), 0.18, 0.12)),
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
  const parts: THREE.Object3D[] = [],
    lime = mat("#9ad33a", 0.4, { side: THREE.DoubleSide }),
    red = mat("#e23b2e", 0.4, { side: THREE.DoubleSide }),
    black = mat("#1b1b1f", 0.4);
  for (let i = 0; i < 8; i++) parts.push(mesh(new THREE.SphereGeometry(1.25, 5, 8, (i * Math.PI) / 4, Math.PI / 4, 0, Math.PI * 0.42), i % 2 ? red : lime));
  for (const p of parts) p.scale.y = 0.75;
  const canopy = group(0, 2.45, ...parts, mesh(new THREE.ConeGeometry(0.05, 0.25, 8), black, 0, 1.04)),
    // What's left of the bike: its one wheel to stand on.
    wheel = mesh(new THREE.TorusGeometry(0.3, 0.07, 10, 24), black, 0, -0.18);
  return {
    umbrella: {
      root: group(0.02, 0, canopy, mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 8), black, 0, 2.6), wheel),
      move: (t) => {
        canopy.rotation.y = t * 1.5;
        canopy.scale.setScalar(1 + Math.sin(t * 8) * 0.04);
      },
    },
  };
}
function limo(): Record<string, Prop> {
  const paintwork = mat("#17141f", 0.15, { metalness: 0.4 }),
    glass = mat("#8fd8ff", 0.1, { emissive: "#3f9fd0", emissiveIntensity: 0.5 }),
    chrome = mat("#e8edf5", 0.2);
  const parts: THREE.Object3D[] = [mesh(new THREE.BoxGeometry(3.2, 0.42, 0.5), paintwork, 0, 0.72), mesh(new THREE.BoxGeometry(2.3, 0.26, 0.44), paintwork, -0.1, 1), mesh(new THREE.BoxGeometry(3.24, 0.05, 0.53), chrome, 0, 0.64)];
  for (let i = 0; i < 5; i++) parts.push(mesh(new THREE.BoxGeometry(0.34, 0.16, 0.46), glass, -1 + i * 0.45, 1.01));
  parts.push(mesh(new THREE.SphereGeometry(0.09, 10, 8), mat("#fff6c8", 0.3, { emissive: "#ffe27a", emissiveIntensity: 1.4 }), 1.6, 0.78, 0.17));
  return { limo: { root: group(0, 0, ...parts) } };
}
/** A flat picture of a fish that swims: the tail end swings most. */
function swimmer(url: string, length: number, height: number) {
  // The art faces left; mirrored so it swims the way PJ is going.
  const geo = new THREE.PlaneGeometry(length, height, 16, 1).rotateY(Math.PI),
    rest = (geo.attributes.position.array as Float32Array).slice(),
    m = mesh(geo, new THREE.MeshBasicMaterial({ map: photo(url), transparent: true, alphaTest: 0.1, side: THREE.DoubleSide, toneMapped: false }));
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
  const { m, swim } = swimmer(bluegillPhoto, 2.5, 1.83);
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
  const scales = mat("#1fc7a0", 0.25),
    fin = mat("#ff8fc7", 0.35, { side: THREE.DoubleSide }),
    links = Array.from({ length: 8 }, (_, i) => mesh(new THREE.SphereGeometry(0.24 - i * 0.022, 14, 10), scales)),
    flukes = [1, -1].map((s) => {
      const f = mesh(new THREE.SphereGeometry(0.34, 12, 8), fin);
      f.scale.set(1, 0.45, 0.16);
      f.rotation.z = s * 0.6;
      f.position.set(-0.22, s * -0.17, 0);
      return f;
    }),
    tail = group(0, 0, ...flukes);
  return {
    mermaid: {
      root: group(0, 0, ...links, tail),
      move: (t) => {
        const at = (i: number) => [-0.12 - i * 0.2, 1.33 - i * 0.03 + Math.sin(t * 8 - i * 0.55) * 0.045 * i] as const;
        links.forEach((l, i) => l.position.set(...at(i), 0));
        const [x, y] = at(7.6);
        tail.position.set(x, y, 0);
        tail.rotation.z = Math.cos(t * 8 - 4.2) * 0.6;
      },
    },
  };
}
function jellyfish(): Record<string, Prop> {
  const jelly = mat("#ff8fe0", 0.2, { transparent: true, opacity: 0.62, side: THREE.DoubleSide, emissive: "#c23fa8", emissiveIntensity: 0.5, depthWrite: false }),
    dome = mesh(new THREE.SphereGeometry(1.05, 26, 12, 0, Math.PI * 2, 0, Math.PI / 2), jelly, 0, 2.15),
    arms = Array.from({ length: 9 }, (_, i) => Array.from({ length: 8 }, (_, k) => mesh(new THREE.SphereGeometry(0.085 - k * 0.007, 7, 5), jelly, Math.cos(i * 0.7) * 0.8, 2.1 - k * 0.22, Math.sin(i * 0.7) * 0.8)));
  return {
    jellyfish: {
      root: group(0, 0, dome, ...arms.flat()),
      move: (t) => {
        const beat = Math.sin(t * 6);
        dome.scale.set(1 + beat * 0.1, 0.85 - beat * 0.12, 1 + beat * 0.1);
        arms.forEach((arm, i) => arm.forEach((b, k) => (b.position.x = Math.cos(i * 0.7) * (0.85 + beat * 0.08) + Math.sin(t * 6 - k * 0.7 + i) * 0.04 * k)));
      },
    },
  };
}
function trophy(): Record<string, Prop> {
  const { m, swim } = swimmer(landTroutPhoto, 2.9, 1),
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
  const pink = mat("#ff8f9d", 0.35),
    band = mat("#e0607a", 0.35),
    links = Array.from({ length: 9 }, (_, i) => mesh(new THREE.SphereGeometry(0.25 - Math.abs(i - 5) * 0.012, 14, 10), i === 6 ? band : pink));
  return {
    bait: {
      root: group(0, 0, ...links),
      move: (t) => links.forEach((l, i) => l.position.set(Math.sin(t * 12 + (i - 4) * 0.5) * 0.28, 0.35 + i * 0.165, 0)),
    },
  };
}
