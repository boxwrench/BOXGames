import * as T from "three";
import { makeLandmarks } from "./landmarks";
import { bake, clad, clay, cubeGeo, part } from "./kit";
import { finish, makeGas, makeTower, sign, type Tower } from "./buildings";
import { districtFor } from "./districts";
import { mulberry32, type Kind } from "./rules";
import { LOT, type Dir } from "./topple";
export interface Building {
  index: number;
  tower: Tower;
  mesh: T.Group;
  x: number;
  z: number;
  w: number;
  d: number;
  floors: number;
  height: number;
  health: number;
  maxHealth: number;
  color: string;
  kind: Kind;
  shake: number;
  flash: number;
  highlight: number;
  baseY: number;
  /** 0→1 while a new block rises from the ground; <0 is a stagger delay. */
  rise: number;
  /** −1 while standing, 0→1 while pancaking, 2 once gone. */
  collapse: number;
  tilt: T.Vector2;
  /** Going over: which way, how far it skids, how long it has been falling, and its place in a domino chain. */
  topple?: { dir: Dir; slide: number; t: number; target: number; chain: number };
}
export interface Car {
  mesh: T.Group;
  status: "parked" | "driving" | "held" | "flying" | "gone";
  velocity: T.Vector3;
  life: number;
  start: T.Vector3;
  axis: "x" | "z";
  dir: 1 | -1;
  speed: number;
  panic: number;
}
export const slope = Math.tan((4 * Math.PI) / 180);
export const elevation = (x: number) => x * slope;
export const GRID = LOT;
const lot = (i: number) => ({ x: ((i % 4) - 1.5) * GRID, z: (Math.floor(i / 4) - 1.5) * GRID });
/** Scenery that never changes during a run: terrain, streets, trees, street furniture and the bay panorama. */
export function makeCity() {
  const root = new T.Group(),
    g = new T.Group(),
    random = mulberry32(41),
    tilt = (m: T.Mesh) => ((m.rotation.z = (4 * Math.PI) / 180), m),
    /** Sits something on the sloping ground. */
    put = (size: number[], x: number, y: number, z: number, color: string, glow?: string, geo?: T.BufferGeometry) => part(g, size, [x, elevation(x) + y, z], color, glow, geo),
    pole = () => new T.CylinderGeometry(1, 1, 1, 8),
    iron = "#2f3f46",
    line = "#f4efe0";
  root.add(makeLandmarks());
  clad(tilt(part(g, [47, 0.7, 47], [0, -0.48, 0], "#7fb457")), "grass");
  // A stone sea wall round the edge of the block.
  for (const e of [-23.6, 23.6]) {
    clad(tilt(part(g, [47.6, 1.1, 0.5], [0, -0.6, e], "#b5aa96")), "slabs");
    clad(part(g, [0.5, 1.1, 47.6], [e, elevation(e) - 0.6, 0], "#b5aa96"), "slabs");
  }
  for (let i = -2; i <= 2; i++) {
    const x = i * GRID;
    clad(tilt(part(g, [4.5, 0.06, 46], [x, elevation(x) - 0.1, 0], "#cfc4ae")), "slabs");
    clad(tilt(part(g, [46, 0.055, 4.5], [0, -0.1, x], "#cfc4ae")), "slabs");
    // Kerbs, then the road itself.
    tilt(part(g, [3.82, 0.075, 46], [x, elevation(x) - 0.09, 0], "#a59c8c"));
    tilt(part(g, [46, 0.07, 3.82], [0, -0.09, x], "#a59c8c"));
    clad(tilt(part(g, [3.65, 0.08, 46], [x, elevation(x) - 0.085, 0], "#59616c")), "asphalt");
    clad(tilt(part(g, [46, 0.075, 3.65], [0, -0.08, x], "#59616c")), "asphalt");
  }
  for (let i = -2; i <= 2; i++)
    for (let j = -2; j <= 2; j++) {
      const x = i * GRID,
        z = j * GRID;
      for (const s of [-1, 1]) {
        for (let k = -3; k <= 3; k++) {
          clad(put([0.27, 0.035, 0.82], x + k * 0.5, -0.028, z + s * 2.3, line), "paint");
          clad(put([0.82, 0.035, 0.27], x + s * 2.3, -0.026, z + k * 0.5, line), "paint");
        }
        // Stop lines, for all the good they do.
        clad(put([1.6, 0.03, 0.14], x + s * 0.9, -0.03, z + s * 2.95, line), "paint");
        clad(put([0.14, 0.03, 1.6], x + s * 2.95, -0.028, z - s * 0.9, line), "paint");
      }
      if ((i + j) % 2 === 0) {
        put([0.27, 0.03, 0.27], x + 0.9, -0.026, z + 3.9, "#3c434b", undefined, new T.CylinderGeometry(1, 1, 1, 16));
        put([0.2, 0.032, 0.2], x + 0.9, -0.024, z + 3.9, "#525a63", undefined, new T.CylinderGeometry(1, 1, 1, 16));
        // Traffic lights.
        const tx = x + 2.08,
          tz = z + 2.08;
        put([0.05, 1.9, 0.05], tx, 0.9, tz, iron, undefined, pole());
        put([0.2, 0.56, 0.18], tx, 1.95, tz, "#22292e");
        for (const [n, c] of [["#ff4a3a", 0], ["#ffc23a", 1], ["#4fe07a", 2]] as const) put([0.11, 0.11, 0.05], tx, 2.12 - c * 0.17, tz + 0.09, n, n);
      }
    }
  // Lane lines on every street.
  for (let i = -2; i <= 2; i++)
    for (let s = -21; s <= 21; s += 1.6) {
      if (Math.abs(s - Math.round(s / GRID) * GRID) < 3.4) continue;
      clad(part(g, [0.09, 0.03, 0.8], [i * GRID, elevation(i * GRID) - 0.034, s], "#ffc63a"), "paint");
      clad(part(g, [0.8, 0.03, 0.09], [s, elevation(s) - 0.03, i * GRID], "#ffc63a"), "paint");
    }
  // Cable car tracks, with the slot the cable runs in.
  for (const [offset, w] of [[-0.62, 0.07], [0.62, 0.07], [0, 0.04]]) clad(tilt(part(g, [w, 0.03, 45], [offset, elevation(offset) + 0.005, 0], w > 0.05 ? "#aab4ba" : "#23292f")), "gloss");
  // Overhead wires for the buses, strung between poles.
  for (const z of [-GRID, GRID])
    for (let i = -2; i < 2; i++) {
      const x = i * GRID + 2.35;
      put([0.055, 3.6, 0.055], x, 1.8, z + 2.3, iron, undefined, pole());
      put([0.03, 0.03, 2.4], x, 3.5, z + 1.15, iron);
    }
  for (const z of [-GRID, GRID]) for (const o of [0.5, 0.9]) tilt(part(g, [45, 0.018, 0.018], [0, 3.45, z + o], "#1c2226"));
  const streetNames = ["MARKET ST", "HOWARD ST", "FOLSOM ST", "MISSION ST"];
  for (let i = 0; i < 4; i++) {
    const y = elevation(-20.1),
      z = -15.6 + i * GRID;
    part(g, [0.07, 2.6, 0.07], [-20.1, y + 1.3, z], "#3f6a5a");
    sign(root, streetNames[i], [-19.52, y + 2.4, z + 0.06], "#1f7a5e", 1.5);
  }
  const greens = ["#4a9a44", "#6cb344", "#38884f", "#7fae3c"],
    blossom = ["#f2a0c0", "#f7c6d8"];
  const tree = (x: number, z: number, size: number, leaves: string) => {
    clad(put([0.9, 0.03, 0.9], x, 0.005, z, "#6a5238"), "grass");
    clad(put([0.1 * size, 1.4 * size, 0.1 * size], x, 0.7 * size, z, "#7a5638", undefined, new T.CylinderGeometry(0.7, 1.2, 1, 7)), "wood");
    // A crown of overlapping clumps, darker underneath and sunlit on top.
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4 + x,
        r = k < 6 ? 0.5 * size : 0.24 * size,
        up = (k < 6 ? 1.55 + (k % 3) * 0.24 : 2.25 + (k % 2) * 0.22) * size,
        s = (k < 6 ? 0.52 : 0.46) * size * (0.85 + random() * 0.3),
        m = put([s, s * 0.88, s], x + Math.cos(a) * r, up, z + Math.sin(a) * r, "#" + new T.Color(leaves).offsetHSL((random() - 0.5) * 0.03, 0, (up / size - 1.9) * 0.07).getHexString(), undefined, new T.IcosahedronGeometry(1, 1));
      clad(m, "leaves").rotation.set(random() * 3, random() * 3, 0);
    }
  };
  for (let i = 0; i < 16; i++) {
    const { x, z } = lot(i);
    clad(put([4.25, 0.16, 4.25], x, -0.015, z, "#d9cdb4"), "slabs");
    // Low hedges round the lawn, with a gap for the path.
    for (const s of [-1, 1]) for (const q of [-1, 1]) {
      clad(put([1.5, 0.26, 0.2], x + s * 1.75, 0.1, z + q * 2.72, "#4d8f42"), "leaves");
      if (random() < 0.6) clad(put([0.2, 0.26, 1.5], x + q * 2.72, 0.1, z + s * 1.75, "#4d8f42"), "leaves");
    }
    clad(put([1, 0.03, 0.9], x, 0.0, z + 2.55, "#d9cdb4"), "slabs");
    tree(x - 3.25, z + 2.8, 0.95 + random() * 0.2, i % 5 === 2 ? blossom[i % 2] : greens[i % 4]);
    if (i % 2) tree(x + 3.15, z - 2.75, 0.62 + random() * 0.15, greens[(i + 1) % 4]);
    for (let k = 0; k < 5; k++) {
      const a = random() * 6.28;
      clad(put([0.16, 0.14, 0.16], x + Math.cos(a) * 2.5, 0.06, z + Math.sign(Math.sin(a)) * 2.45, ["#e8607a", "#ffd23f", "#5fae4a", "#c58cff"][k % 4], undefined, new T.IcosahedronGeometry(1, 1)), "leaves");
    }
    if (i % 3 === 0) {
      // A two-armed street lamp.
      const lx = x + 2.4,
        lz = z + 3.1;
      put([0.13, 0.3, 0.13], lx, 0.12, lz, iron, undefined, pole());
      put([0.05, 2.7, 0.05], lx, 1.35, lz, iron, undefined, pole());
      put([0.9, 0.05, 0.05], lx, 2.66, lz, iron);
      for (const s of [-1, 1]) {
        put([0.15, 0.19, 0.15], lx + s * 0.42, 2.5, lz, "#fff0c2", "#ffcf7a", new T.SphereGeometry(1, 10, 8));
        put([0.12, 0.05, 0.12], lx + s * 0.42, 2.68, lz, iron, undefined, pole());
      }
    }
    // Hydrant, bin, bench, mailbox, news racks: whatever this corner drew.
    const kx = x + 0.6 + random() * 1.4,
      kz = z - 3.12;
    if (i % 4 === 0) {
      put([0.1, 0.36, 0.1], kx, 0.16, kz, "#ff4a34", undefined, pole());
      put([0.13, 0.06, 0.13], kx, 0.33, kz, "#ff4a34", undefined, pole());
      put([0.32, 0.09, 0.09], kx, 0.22, kz, "#ffd23f");
    } else if (i % 4 === 1) {
      clad(put([1, 0.05, 0.3], kx, 0.24, kz, "#a8703f"), "wood");
      clad(put([1, 0.24, 0.05], kx, 0.42, kz - 0.14, "#a8703f"), "wood");
      for (const s of [-1, 1]) put([0.06, 0.24, 0.28], kx + s * 0.4, 0.11, kz, iron);
    } else if (i % 4 === 2) {
      clad(put([0.32, 0.44, 0.28], kx, 0.24, kz, "#2f6fc4"), "gloss");
      clad(put([0.16, 0.32, 0.16], kx, 0.46, kz, "#2f6fc4", undefined, new T.CylinderGeometry(0.9, 0.9, 0.9, 14)), "gloss").rotation.z = Math.PI / 2;
    } else
      for (let k = 0; k < 3; k++) {
        clad(put([0.24, 0.42, 0.24], kx + k * 0.28, 0.2, kz, ["#ff5f6d", "#ffd23f", "#3fc7b8"][k]), "gloss");
        clad(put([0.18, 0.16, 0.02], kx + k * 0.28, 0.3, kz + 0.13, "#38566c"), "window");
      }
  }
  root.add(bake(g, clay(0.88)));
  return { root };
}
export type Block = ReturnType<typeof makeBlock>;
/** One destructible block: sixteen buildings (one golden tower, gas stations) plus traffic. */
export function makeBlock(seed: number, wave: number) {
  const random = mulberry32(seed),
    district = districtFor(wave),
    root = new T.Group(),
    buildings: Building[] = [],
    cars: Car[] = [],
    extra = Math.min(4, wave - 1);
  const slots = Array.from({ length: 15 }, (_, i) => i);
  const take = () => slots.splice(Math.floor(random() * slots.length), 1)[0];
  const golden = take(),
    gas = new Set(Array.from({ length: Math.min(3, wave) }, take));
  for (let i = 0; i < 16; i++) {
    const { x, z } = lot(i),
      kind: Kind = i === golden ? "golden" : gas.has(i) ? "gas" : "normal",
      baseY = elevation(x) + 0.08,
      floors = kind === "gas" ? 1 : 2 + Math.floor(random() * 4) + extra + (kind === "golden" ? 2 : 0),
      w = kind === "gas" ? 3.3 : 2.75 + random() * 0.65,
      d = kind === "gas" ? 3 : 2.6 + random() * 0.7,
      color = kind === "gas" ? "#ff4a34" : kind === "golden" ? "#ffc233" : district.walls[Math.floor(random() * district.walls.length)],
      tower =
        kind === "gas"
          ? makeGas()
          : makeTower({ w, d, floors, style: district.styles[Math.floor(random() * district.styles.length)], color, district, golden: kind === "golden", random: mulberry32((seed ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0) }),
      health = kind === "gas" ? 2 : floors + 1 + (kind === "golden" ? 1 : 0);
    tower.root.position.set(x, baseY, z);
    root.add(tower.root);
    buildings.push({ index: i, tower, mesh: tower.root, x, z, w, d, floors, height: tower.height, health, maxHealth: health, color, kind, shake: 0, flash: 0, highlight: 0, baseY, rise: 1, collapse: -1, tilt: new T.Vector2() });
  }
  // Traffic: each lane carries at most one car, so cars never rear-end one another.
  const lanes: { axis: "x" | "z"; dir: 1 | -1; at: number }[] = [];
  for (let i = -2; i <= 2; i++)
    for (const axis of ["x", "z"] as const) for (const dir of [1, -1] as const) lanes.push({ axis, dir, at: i * GRID + (axis === "z" ? dir : -dir) * 0.85 });
  const bodies = ["#fff3dc", "#ff5a4a", "#2f9fd9", "#3f4f66", "#6fd05f", "#ff9f2f"],
    paint = clay(0.38);
  for (let i = 0; i < 13; i++) {
    const g = new T.Group(),
      mesh = new T.Group(),
      driving = i >= 5,
      taxi = i > 0 && i < 3,
      color = i === 0 ? "#c0392b" : taxi ? "#ffc21f" : bodies[i % bodies.length];
    const van = !taxi && i % 5 === 4,
      dark = "#1f262e",
      gloss = (size: number[], pos: number[], tint = color) => clad(part(g, size, pos, tint), "gloss"),
      glass = (size: number[], pos: number[]) => clad(part(g, size, pos, "#38566c"), "window");
    if (i === 0) {
      // The cable car: open benches in front, a glazed cabin behind.
      gloss([1.1, 0.4, 2.3], [0, 0.42, 0]);
      gloss([1.12, 0.07, 2.32], [0, 0.6, 0], "#ffd98a");
      gloss([1.02, 0.62, 1.05], [0, 0.92, -0.55]);
      for (const s of [-1, 1]) {
        for (const z of [-0.85, -0.55, -0.25]) glass([0.05, 0.36, 0.24], [s * 0.51, 0.98, z]);
        for (const z of [0.12, 0.6, 1.08]) part(g, [0.05, 0.72, 0.05], [s * 0.5, 0.95, z], "#ffd98a");
        clad(part(g, [0.26, 0.08, 0.95], [s * 0.28, 0.72, 0.6], "#a8703f"), "wood");
      }
      gloss([1.26, 0.1, 2.5], [0, 1.33, 0], "#f4ead2");
      gloss([0.7, 0.14, 1.9], [0, 1.44, 0], "#c0392b");
      sign(g, "SF", [0, 1.12, 1.17], "#b04732", 0.65);
    } else {
      gloss([1, 0.3, 1.95], [0, 0.4, 0]);
      gloss([0.94, 0.14, van ? 1.9 : 1.86], [0, 0.6, 0]);
      const h = van ? 0.56 : 0.36,
        len = van ? 1.45 : 1,
        zc = van ? -0.18 : -0.1;
      gloss([0.8, h, len], [0, 0.66 + h / 2, zc]);
      gloss([0.84, 0.06, len - 0.12], [0, 0.68 + h, zc]);
      for (const s of [-1, 1]) {
        glass([0.03, h * 0.66, len * 0.4], [s * 0.405, 0.67 + h / 2, zc + len * 0.23]);
        if (!van || i % 2) glass([0.03, h * 0.66, len * 0.4], [s * 0.405, 0.67 + h / 2, zc - len * 0.23]);
        gloss([0.1, 0.09, 0.07], [s * 0.53, 0.72, zc + len * 0.42]);
      }
      glass([0.7, h * 0.8, 0.04], [0, 0.67 + h / 2, zc + len / 2 + 0.01]).rotation.x = -0.12;
      glass([0.68, h * 0.7, 0.04], [0, 0.67 + h / 2, zc - len / 2 - 0.01]);
      if (taxi) {
        part(g, [0.42, 0.16, 0.2], [0, 1.17, zc], "#fff6d0", "#ffd98a");
        for (let k = 0; k < 8; k++) for (const s of [-1, 1]) part(g, [0.02, 0.08, 0.1], [s * 0.505, 0.44, -0.4 + k * 0.11], k % 2 ? dark : "#ffffff");
      } else if (i % 4 === 3) {
        // Somebody's surfboard.
        for (const z of [-0.3, 0.2]) part(g, [0.8, 0.04, 0.04], [0, 0.75 + h, z], dark);
        clad(part(g, [0.17, 0.035, 0.85], [0.1, 0.8 + h, 0], "#fff3dc", undefined, new T.SphereGeometry(1, 14, 8)), "gloss");
        part(g, [0.035, 0.01, 1.3], [0.1, 0.83 + h, 0], "#ff5a4a");
      }
      for (const z of [-1, 1]) part(g, [0.96, 0.1, 0.09], [0, 0.3, z * 0.99], "#aeb8be");
      part(g, [0.5, 0.09, 0.04], [0, 0.45, 0.98], dark);
      part(g, [0.3, 0.09, 0.03], [0, 0.42, -0.99], "#f4f4ec");
    }
    for (const s of [-1, 1]) {
      part(g, [0.22, 0.13, 0.05], [s * 0.35, 0.47, i ? 0.97 : 1.16], "#fff6d0", "#fff2b8");
      part(g, [0.22, 0.11, 0.05], [s * 0.35, 0.47, i ? -0.97 : -1.16], "#ff3a2a", "#ff2a1a");
      for (const b of [-0.6, 0.6]) {
        part(g, [0.24, 0.17, 0.24], [s * 0.46, 0.24, b], dark, undefined, new T.CylinderGeometry(1, 1, 1, 14)).rotation.z = Math.PI / 2;
        part(g, [0.13, 0.19, 0.13], [s * 0.46, 0.24, b], "#c4ccd0", undefined, new T.CylinderGeometry(1, 1, 1, 8)).rotation.z = Math.PI / 2;
      }
    }
    mesh.add(finish(g, paint));
    let axis: "x" | "z" = "z",
      dir: 1 | -1 = 1;
    if (driving && lanes.length) {
      const lane = lanes.splice(Math.floor(random() * lanes.length), 1)[0];
      axis = lane.axis;
      dir = lane.dir;
      const along = (random() - 0.5) * 44;
      if (axis === "z") mesh.position.set(lane.at, elevation(lane.at), along);
      else mesh.position.set(along, elevation(along), lane.at);
      mesh.rotation.y = axis === "z" ? (dir > 0 ? 0 : Math.PI) : dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    } else {
      const x = (Math.floor(random() * 5) - 2) * GRID + (random() > 0.5 ? 1.45 : -1.45),
        z = (random() - 0.5) * 37;
      mesh.position.set(x, elevation(x), z);
    }
    root.add(mesh);
    cars.push({ mesh, status: driving ? "driving" : "parked", velocity: new T.Vector3(), life: 0, start: new T.Vector3(), axis, dir, speed: 2.2 + random() * 2, panic: 0 });
  }
  return { root, buildings, cars, district, rubble: clay(0.9) };
}
export function dispose(root: T.Object3D) {
  const materials = new Set<T.Material>(),
    geometries = new Set<T.BufferGeometry>();
  root.traverse((o) => {
    if (o instanceof T.Mesh) {
      if (o.geometry !== cubeGeo) geometries.add(o.geometry);
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m);
    }
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => {
    if ("map" in m) (m.map as T.Texture | null)?.dispose();
    m.dispose();
  });
}
