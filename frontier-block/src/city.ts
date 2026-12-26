import * as T from "three";
import { makeLandmarks } from "./landmarks";
import { box, cubeGeo } from "./monster";
import { mulberry32, type Kind } from "./rules";
export interface Building {
  mesh: T.Group;
  x: number;
  z: number;
  w: number;
  d: number;
  height: number;
  health: number;
  maxHealth: number;
  color: string;
  kind: Kind;
  shake: number;
  /** Tinted for hit flashes and target highlight; windows glow separately. */
  mats: T.MeshStandardMaterial[];
  windows?: T.MeshStandardMaterial;
  flash: number;
  highlight: number;
  baseY: number;
  /** 0→1 while a new block rises from the ground; <0 is a stagger delay. */
  rise: number;
  /** −1 while standing, 0→1 while collapsing, 2 once gone. */
  collapse: number;
  tilt: T.Vector2;
  lean: T.Vector2;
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
export const GRID = 10.4;
export function sign(parent: T.Object3D, text: string, pos: number[], color = "#c0392b", width = 2) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = "#fff9e5";
  ctx.font = "bold 68px Ubuntu, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(text, 256, 88);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  const m = new T.Mesh(new T.PlaneGeometry(width, width / 4), new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide }));
  m.position.set(...(pos as [number, number, number]));
  parent.add(m);
  return m;
}
const lot = (i: number) => ({ x: ((i % 4) - 1.5) * GRID, z: (Math.floor(i / 4) - 1.5) * GRID });
/** Scenery that never changes during a run: terrain, streets, trees, lamps and the bay panorama. */
export function makeCity() {
  const root = new T.Group();
  root.add(makeLandmarks());
  const matrix = new T.Matrix4();
  const tilt = (m: T.Mesh) => (m.rotation.z = (4 * Math.PI) / 180);
  tilt(box(root, [47, 0.7, 47], [0, -0.48, 0], "#b9c993"));
  for (let i = -2; i <= 2; i++) {
    const x = i * GRID;
    tilt(box(root, [4.5, 0.06, 46], [x, elevation(x) - 0.1, 0], "#dcd6c4"));
    tilt(box(root, [46, 0.055, 4.5], [0, -0.1, x], "#dcd6c4"));
    tilt(box(root, [3.65, 0.07, 46], [x, elevation(x) - 0.085, 0], "#7f878a"));
    tilt(box(root, [46, 0.065, 3.65], [0, -0.08, x], "#7f878a"));
  }
  const marks: T.Vector3[] = [];
  for (let i = -2; i <= 2; i++)
    for (let j = -2; j <= 2; j++)
      for (let k = -2; k <= 2; k++) {
        const x = i * GRID,
          z = j * GRID;
        marks.push(new T.Vector3(x + k * 0.43, elevation(x + k * 0.43) - 0.032, z + 2.25));
        marks.push(new T.Vector3(x + 2.25, elevation(x + 2.25) - 0.03, z + k * 0.43));
      }
  const crossings = new T.InstancedMesh(cubeGeo, new T.MeshStandardMaterial({ color: "#f4f1e2" }), marks.length);
  marks.forEach((p, i) => {
    matrix.compose(p, new T.Quaternion(), new T.Vector3(i % 2 ? 0.8 : 0.2, 0.035, i % 2 ? 0.2 : 0.8));
    crossings.setMatrixAt(i, matrix);
  });
  crossings.receiveShadow = true;
  root.add(crossings);
  // Dashed centre lines on every street.
  const dashes: T.Vector3[] = [];
  for (let i = -2; i <= 2; i++)
    for (let s = -21; s <= 21; s += 1.6) {
      if (Math.abs(s - Math.round(s / GRID) * GRID) < 2.6) continue;
      dashes.push(new T.Vector3(i * GRID, elevation(i * GRID) - 0.045, s), new T.Vector3(s, elevation(s) - 0.04, i * GRID));
    }
  const lines = new T.InstancedMesh(cubeGeo, new T.MeshStandardMaterial({ color: "#f2d27a" }), dashes.length);
  dashes.forEach((p, i) => {
    matrix.compose(p, new T.Quaternion(), new T.Vector3(i % 2 ? 0.7 : 0.08, 0.03, i % 2 ? 0.08 : 0.7));
    lines.setMatrixAt(i, matrix);
  });
  root.add(lines);
  for (const offset of [-0.65, 0.65]) tilt(box(root, [0.05, 0.025, 44], [offset, elevation(offset) + 0.005, 0], "#5b625f"));
  const streetNames = ["MARKET ST", "HOWARD ST", "FOLSOM ST", "MISSION ST"];
  for (let i = 0; i < 4; i++) {
    const g = new T.Group();
    g.position.set(-20.1, elevation(-20.1), -15.6 + i * GRID);
    root.add(g);
    box(g, [0.07, 2.6, 0.07], [0, 1.3, 0], "#4f6152");
    sign(g, streetNames[i], [0.58, 2.4, 0.06], "#2f6a5e", 1.5);
  }
  for (let i = 0; i < 16; i++) {
    const { x, z } = lot(i);
    box(root, [4.25, 0.16, 4.25], [x, elevation(x) - 0.015, z], "#ece6d3");
    const tx = x - 3.25,
      tz = z + 2.8;
    box(root, [0.17, 1.3, 0.17], [tx, elevation(tx) + 0.65, tz], "#7a6a52");
    for (const [dy, r] of [
      [1.7, 0.85],
      [2.35, 0.62],
    ]) {
      const tree = new T.Mesh(
        new T.IcosahedronGeometry(r, 0),
        new T.MeshStandardMaterial({ color: i % 2 ? "#5f8f58" : "#79a35c", roughness: 0.9, flatShading: true }),
      );
      tree.position.set(tx, elevation(tx) + dy, tz);
      tree.rotation.set(i, i * 2, 0);
      tree.castShadow = true;
      root.add(tree);
    }
    if (i % 3 === 0) {
      const lx = x + 2.4,
        lz = z + 2.7;
      box(root, [0.09, 2.7, 0.09], [lx, elevation(lx) + 1.3, lz], "#43564b");
      const lamp = box(root, [0.55, 0.2, 0.35], [lx, elevation(lx) + 2.65, lz], "#fff0c2");
      (lamp.material as T.MeshStandardMaterial).emissive.set("#ffcf7a");
      (lamp.material as T.MeshStandardMaterial).emissiveIntensity = 0.6;
    }
  }
  return { root };
}
// Painted-lady pastels with enough saturation to survive warm light.
const palette = ["#f59d8f", "#86bde6", "#f5d06f", "#95d19a", "#c3a2ec", "#f6b27a", "#7fd1c7"];
export type Block = ReturnType<typeof makeBlock>;
/** One destructible block: sixteen buildings (one golden tower, gas stations) plus traffic. */
export function makeBlock(seed: number, wave: number) {
  const random = mulberry32(seed),
    root = new T.Group(),
    buildings: Building[] = [],
    cars: Car[] = [],
    matrix = new T.Matrix4(),
    extra = Math.min(3, wave - 1);
  const slots = Array.from({ length: 15 }, (_, i) => i);
  const take = () => slots.splice(Math.floor(random() * slots.length), 1)[0];
  const golden = take(),
    gas = new Set(Array.from({ length: Math.min(3, wave) }, take));
  for (let i = 0; i < 16; i++) {
    const { x, z } = lot(i),
      kind: Kind = i === golden ? "golden" : gas.has(i) ? "gas" : "normal",
      mesh = new T.Group(),
      baseY = elevation(x) + 0.08;
    mesh.position.set(x, baseY, z);
    root.add(mesh);
    let w: number, d: number, height: number, health: number, color: string, windows: T.MeshStandardMaterial | undefined;
    if (kind === "gas") {
      w = 3.3;
      d = 3.0;
      height = 1.9;
      health = 2;
      color = "#e0533b";
      box(mesh, [3.4, 0.12, 3.1], [0, 0.06, 0], "#d6d0bf");
      box(mesh, [2.3, 1.1, 1.2], [0, 0.6, -0.85], "#f6f2e8");
      box(mesh, [2.32, 0.22, 1.22], [0, 1.02, -0.85], color);
      box(mesh, [0.5, 0.7, 0.05], [0.5, 0.45, -0.24], "#3d5559");
      box(mesh, [3.2, 0.24, 1.9], [0, 1.78, 0.6], "#f8f5ec");
      box(mesh, [3.26, 0.12, 1.96], [0, 1.64, 0.6], color);
      for (const s of [-1, 1]) {
        box(mesh, [0.14, 1.6, 0.14], [s * 1.25, 0.85, 0.6], "#dedad0");
        const pump = box(mesh, [0.32, 0.62, 0.26], [s * 0.55, 0.37, 0.6], "#e5a43a");
        (pump.material as T.MeshStandardMaterial).emissive.set("#ff7a2a");
        (pump.material as T.MeshStandardMaterial).emissiveIntensity = 0.25;
      }
      box(mesh, [0.1, 2.6, 0.1], [1.5, 1.3, -1.35], "#6d6f68");
      sign(mesh, "GAS", [1.5, 2.55, -1.28], color, 1);
    } else {
      const tower = i === 15,
        floors = (tower ? 5 : 2 + Math.floor(random() * 4)) + extra + (kind === "golden" ? 2 : 0);
      w = 2.65 + random() * 0.65;
      d = 2.45 + random() * 0.75;
      height = floors * 0.83 + 0.35;
      health = floors + 1 + (kind === "golden" ? 1 : 0);
      color = kind === "golden" ? "#f2c14e" : palette[Math.floor(random() * palette.length)];
      box(mesh, [w, 0.25, d], [0, 0.13, 0], "#efe8d4");
      if (tower) {
        const pyramid = new T.Mesh(
          new T.CylinderGeometry(0.12, w * 0.7, height + 2.5, 4),
          new T.MeshStandardMaterial({ color: "#f1ead8", roughness: 0.8 }),
        );
        pyramid.rotation.y = Math.PI / 4;
        pyramid.position.y = (height + 2.5) / 2;
        pyramid.castShadow = pyramid.receiveShadow = true;
        mesh.add(pyramid);
        box(mesh, [0.07, 1, 0.07], [0, height + 2.8, 0], "#756d61");
        height += 1.2;
      } else {
        const body = box(mesh, [w, height, d], [0, height / 2, 0], color);
        box(mesh, [w + 0.22, 0.18, d + 0.22], [0, height, 0], "#fbf4df");
        box(mesh, [w + 0.12, 0.12, d + 0.12], [0, 0.32, 0], "#fdf6e4");
        // Floor bands give each storey some rhythm.
        for (let f = 1; f < floors; f++) box(mesh, [w + 0.06, 0.06, d + 0.06], [0, 0.35 + f * 0.83, 0], "#fff6e2");
        if (kind === "golden") {
          const m = body.material as T.MeshStandardMaterial;
          m.metalness = 0.65;
          m.roughness = 0.28;
          const crown = new T.Mesh(
            new T.ConeGeometry(w * 0.5, 1.6, 4),
            new T.MeshStandardMaterial({ color: "#ffd35c", metalness: 0.7, roughness: 0.25, emissive: "#b37a00", emissiveIntensity: 0.4 }),
          );
          crown.rotation.y = Math.PI / 4;
          crown.position.y = height + 0.95;
          crown.castShadow = true;
          mesh.add(crown);
          const orb = new T.Mesh(
            new T.SphereGeometry(0.22, 16, 10),
            new T.MeshStandardMaterial({ color: "#fff2b0", emissive: "#ffd35c", emissiveIntensity: 2.2 }),
          );
          orb.position.y = height + 1.9;
          mesh.add(orb);
        }
      }
      windows = new T.MeshStandardMaterial({ color: "#3f5f66", roughness: 0.35, metalness: 0.1, emissive: "#ffc46b", emissiveIntensity: 0.22 });
      const panes = new T.InstancedMesh(cubeGeo, windows, floors * 12);
      let n = 0;
      for (let f = 0; f < floors; f++)
        for (let side = 0; side < 4; side++)
          for (let a = -1; a <= 1; a++) {
            const y = 0.7 + f * 0.83,
              front = side < 2;
            matrix.compose(
              new T.Vector3(
                front ? a * w * 0.27 : (side === 2 ? -1 : 1) * (w / 2 + 0.015),
                y,
                front ? (side === 0 ? 1 : -1) * (d / 2 + 0.015) : a * d * 0.27,
              ),
              new T.Quaternion(),
              new T.Vector3(front ? 0.42 : 0.035, 0.43, front ? 0.035 : 0.42),
            );
            panes.setMatrixAt(n++, matrix);
          }
      if (!tower) mesh.add(panes);
      else panes.dispose();
      box(mesh, [0.47, 0.78, 0.07], [0, 0.4, d / 2 + 0.04], "#35494b");
      if (i % 3 === 0 && !tower) {
        const awning = box(mesh, [w * 0.8, 0.12, 0.65], [0, 1.12, d / 2 + 0.28], i === 6 ? "#c0392b" : "#3f7f6a");
        awning.rotation.x = 0.12;
      }
      if (i % 4 < 2 && !tower && kind === "normal") {
        box(mesh, [0.9, height * 0.7, 0.48], [0.6, height * 0.51, d / 2 + 0.18], color);
        for (let f = 1; f < floors; f++) {
          box(mesh, [0.66, 0.45, 0.04], [0.6, f * 0.83 + 0.5, d / 2 + 0.44], "#4d6d72");
          box(mesh, [1.05, 0.09, 0.65], [0.6, f * 0.83 + 0.22, d / 2 + 0.22], "#fff5df");
        }
        const gable = new T.Mesh(
          new T.CylinderGeometry(0, w * 0.73, 0.95, 4),
          new T.MeshStandardMaterial({ color: i % 2 ? "#4f6f73" : "#a0655d", roughness: 0.85 }),
        );
        gable.rotation.y = Math.PI / 4;
        gable.scale.z = d / w;
        gable.position.y = height + 0.51;
        gable.castShadow = true;
        mesh.add(gable);
        for (let f = 0; f < floors; f++)
          for (const side of [-1, 1]) {
            box(mesh, [0.54, 0.055, 0.09], [side * w * 0.27, 0.95 + f * 0.83, d / 2 + 0.04], "#fff5df");
            box(mesh, [0.045, 0.47, 0.09], [side * w * 0.27, 0.7 + f * 0.83, d / 2 + 0.05], "#fff5df");
          }
        for (let step = 0; step < 3; step++) box(mesh, [0.9, 0.09, 0.23], [0, 0.07 + step * 0.07, d / 2 + 0.65 - step * 0.19], "#ded7c0");
      }
      if (random() > 0.4 && !tower && kind === "normal") {
        box(mesh, [0.7, 0.35, 0.65], [0.3, height + 0.2, -0.3], "#9a9f93");
        box(mesh, [0.12, 0.5, 0.12], [-0.6, height + 0.3, 0.4], "#8b6d5a");
      }
      if (i === 6) sign(mesh, "MUNI", [0, 1.7, d / 2 + 0.4]);
    }
    const mats: T.MeshStandardMaterial[] = [];
    mesh.traverse((o) => {
      // Materials that already glow (pumps, the golden crown) keep their own emissive.
      if (o instanceof T.Mesh && o.material instanceof T.MeshStandardMaterial && o.material !== windows && !o.material.emissive.getHex())
        mats.push(o.material);
    });
    buildings.push({
      mesh,
      x,
      z,
      w,
      d,
      height,
      health,
      maxHealth: health,
      color,
      kind,
      shake: 0,
      mats,
      windows,
      flash: 0,
      highlight: 0,
      baseY,
      rise: 1,
      collapse: -1,
      tilt: new T.Vector2(),
      lean: new T.Vector2(random() - 0.5, random() - 0.5).normalize(),
    });
  }
  // Traffic: each lane carries at most one car, so cars never rear-end one another.
  const lanes: { axis: "x" | "z"; dir: 1 | -1; at: number }[] = [];
  for (let i = -2; i <= 2; i++)
    for (const axis of ["x", "z"] as const) for (const dir of [1, -1] as const) lanes.push({ axis, dir, at: i * GRID + (axis === "z" ? dir : -dir) * 0.85 });
  const bodies = ["#e9ece2", "#c9523f", "#5f96a6", "#40505a", "#8fbf72", "#f0a04b"];
  for (let i = 0; i < 13; i++) {
    const mesh = new T.Group(),
      feature = i < 3,
      driving = i >= 5;
    box(mesh, [0.95, 0.48, 1.8], [0, 0.48, 0], feature ? "#f2c23a" : bodies[i % bodies.length], 0.45);
    box(mesh, [0.8, 0.42, 1], [0, 0.91, -0.08], i === 0 ? "#c0392b" : "#5d8790", 0.3);
    for (const s of [-1, 1]) {
      const light = box(mesh, [0.2, 0.12, 0.05], [s * 0.3, 0.52, 0.91], "#fff6d0");
      (light.material as T.MeshStandardMaterial).emissive.set("#fff2b8");
      (light.material as T.MeshStandardMaterial).emissiveIntensity = 1.2;
    }
    if (i === 0) {
      box(mesh, [1.14, 0.13, 2.05], [0, 1.27, 0], "#e6c793");
      sign(mesh, "SF", [0, 0.95, 0.91], "#b04732", 0.65);
    }
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        const wheel = new T.Mesh(new T.CylinderGeometry(0.23, 0.23, 0.14, 10), new T.MeshStandardMaterial({ color: "#2c3432" }));
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(a * 0.5, 0.25, b * 0.57);
        mesh.add(wheel);
      }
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
    cars.push({
      mesh,
      status: driving ? "driving" : "parked",
      velocity: new T.Vector3(),
      life: 0,
      start: new T.Vector3(),
      axis,
      dir,
      speed: 2.2 + random() * 2,
      panic: 0,
    });
  }
  return { root, buildings, cars };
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
