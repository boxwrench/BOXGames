import * as T from "three";
import { bake, clad, clay, part } from "./kit";
import type { Surface } from "./surfaces";
import type { District, Style } from "./districts";
export const FLOOR = 0.83;
const WARM = ["#ffb347", "#ffd98a", "#ff9a5a", "#8fe0ff"];
export interface Tower {
  root: T.Group;
  /** Bottom to top; the roof rides on the last one. */
  storeys: T.Object3D[];
  material: T.MeshStandardMaterial;
  height: number;
}
export function sign(parent: T.Object3D, text: string, pos: number[], color = "#c0392b", width = 2) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = "#fff9e5";
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 108);
  ctx.fillStyle = "#fff9e5";
  ctx.font = "800 68px Ubuntu, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(text, 256, 88, 460);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  const m = new T.Mesh(new T.PlaneGeometry(width, width / 4), new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide }));
  m.position.set(pos[0], pos[1], pos[2]);
  parent.add(m);
  return m;
}
/** Turns a scratch group into one baked mesh and keeps any textured signs as they are. */
export function finish(scratch: T.Group, material: T.Material) {
  const signs = scratch.children.filter((o) => o instanceof T.Mesh && (o.material as T.MeshBasicMaterial).map);
  signs.forEach((s) => scratch.remove(s));
  const mesh = bake(scratch, material);
  if (signs.length) mesh.add(...signs);
  return mesh;
}
const cylinder = (sides = 10, top = 1) => new T.CylinderGeometry(top, 1, 1, sides);
const shade = (hex: string, by: number) => "#" + new T.Color(hex).offsetHSL(0, 0, by).getHexString();
/** A building as a stack of separate storeys, so hits can knock it crooked before it goes over. */
export function makeTower(o: { w: number; d: number; floors: number; style: Style; color: string; district: District; golden: boolean; random: () => number }): Tower {
  const { w, d, floors, style, color, district, golden, random } = o,
    root = new T.Group(),
    material = clay(golden ? 0.3 : 0.74, golden ? 0.5 : 0),
    storeys: T.Object3D[] = [],
    chance = (p: number) => random() < p,
    trim = golden ? "#fff0b0" : district.trim,
    dim = shade(trim, -0.14),
    /** Stonework picks up some of the wall's own colour, so the building reads as that colour. */
    stone = "#" + new T.Color(trim).lerp(new T.Color(color), 0.5).getHexString(),
    roof = golden ? "#ffcf4a" : district.roofs[Math.floor(random() * district.roofs.length)],
    accent = golden ? "#e8a020" : district.roofs[Math.floor(random() * district.roofs.length)],
    iron = "#2c343c",
    skin: Surface = golden ? "plaster" : style === "victorian" ? "siding" : style === "eaves" || style === "glass" ? "plaster" : chance(0.75) ? "brick" : "plaster",
    lit = () => (chance(0.62) ? WARM[Math.floor(random() * WARM.length)] : undefined),
    shop = !golden && style !== "glass" && chance(style === "victorian" ? 0.35 : 0.75),
    escape = style === "brick" && !golden && floors > 2 && chance(0.7);
  /** Puts something on one of the four walls: `along` runs across the wall, `out` is how far it stands proud. */
  const on = (g: T.Object3D, side: number, along: number, y: number, out: number, size: number[], tint: string, glow?: string) =>
    side < 2
      ? part(g, [size[0], size[1], size[2]], [along, y, (side ? -1 : 1) * (d / 2 + out)], tint, glow)
      : part(g, [size[2], size[1], size[0]], [(side === 2 ? 1 : -1) * (w / 2 + out), y, along], tint, glow);
  const sash = (g: T.Object3D, side: number, along: number, y: number, ww: number, h: number, out = 0) => {
    on(g, side, along, y, out + 0.015, [ww + 0.08, h + 0.08, 0.07], trim);
    clad(on(g, side, along, y, out + 0.03, [ww, h, 0.07], "#38566c", lit()), "window");
    on(g, side, along, y - h / 2 - 0.05, out + 0.07, [ww + 0.12, 0.045, 0.13], dim);
    on(g, side, along, y + h / 2 + 0.075, out + 0.05, [ww + 0.12, 0.05, 0.1], trim);
  };
  /** A cornice: a deep ledge on a row of little brackets. */
  const cornice = (g: T.Object3D, y: number, deep: number, tint = trim) => {
    part(g, [w + deep * 2, 0.09, d + deep * 2], [0, y, 0], tint);
    part(g, [w + deep * 1.3, 0.07, d + deep * 1.3], [0, y - 0.08, 0], shade(tint, -0.06));
    for (let side = 0; side < 4; side++) {
      const run = side < 2 ? w : d,
        n = Math.round(run / 0.36);
      for (let i = 0; i <= n; i++) on(g, side, (i / n - 0.5) * (run - 0.08), y - 0.18, deep * 0.35, [0.08, 0.15, deep * 0.7], dim);
    }
  };
  for (let f = 0; f < floors; f++) {
    const g = new T.Group(),
      ground = !f,
      top = f === floors - 1;
    if (style === "glass") {
      // Curtain wall: a bright frame of fins around big reflective panes.
      clad(part(g, [w * 0.97, FLOOR, d * 0.97], [0, FLOOR / 2, 0], shade(color, -0.2)), "plaster");
      part(g, [w + 0.12, 0.12, d + 0.12], [0, 0.06, 0], trim);
      for (let side = 0; side < 4; side++) {
        const run = side < 2 ? w : d,
          n = 5;
        for (let i = 0; i < n; i++) clad(on(g, side, ((i + 0.5) / n - 0.5) * run * 0.97, 0.47, -0.01, [(run / n) * 0.9, 0.66, 0.05], shade(color, -0.06), lit()), "window");
        for (let i = 0; i <= n; i++) on(g, side, (i / n - 0.5) * run * 0.97, FLOOR / 2, 0.03, [0.05, FLOOR, 0.1], i % n ? shade(trim, -0.08) : trim);
      }
      if (ground) for (const s of [-1, 1]) clad(part(g, [0.16, FLOOR, 0.16], [s * w * 0.34, FLOOR / 2, d / 2 + 0.34], dim, undefined, cylinder(8)), "gloss").scale.set(0.09, FLOOR, 0.09);
      if (ground) part(g, [w * 0.9, 0.1, 0.62], [0, FLOOR + 0.03, d / 2 + 0.22], trim);
    } else {
      clad(part(g, [w, FLOOR, d], [0, FLOOR / 2, 0], f % 2 ? color : shade(color, 0.015)), ground && shop ? "plaster" : skin);
      part(g, [w + 0.07, 0.06, d + 0.07], [0, 0.03, 0], f === 1 ? trim : stone);
      // Corner stones or corner boards.
      for (const x of [-1, 1])
        for (const z of [-1, 1])
          if (style === "victorian" || golden) part(g, [0.1, FLOOR, 0.1], [x * (w / 2 - 0.03), FLOOR / 2, z * (d / 2 - 0.03)], trim);
          else if (skin === "brick") for (let q = 0; q < 3; q++) part(g, [q % 2 ? 0.16 : 0.26, 0.15, q % 2 ? 0.26 : 0.16], [x * (w / 2 - 0.05), 0.2 + q * 0.26, z * (d / 2 - 0.05)], stone);
      for (let side = 0; side < 4; side++) {
        const run = side < 2 ? w : d,
          bay = style === "victorian" && f && side === 0;
        for (let a = -1; a <= 1; a++) {
          if (ground && side === 0) continue; // the front door, below
          if (bay && a === 1) continue;
          if (ground && shop && side === 2) {
            if (!a) clad(on(g, side, 0, 0.42, 0.02, [run * 0.74, 0.5, 0.06], "#38566c", "#ffd98a"), "window");
            continue;
          }
          sash(g, side, a * run * 0.31, 0.45, 0.36, 0.44);
        }
      }
      if (style === "victorian" && f) {
        // The bay window every San Francisco landlord charges extra for.
        const x = w * 0.24;
        clad(part(g, [0.84, FLOOR, 0.42], [x, FLOOR / 2, d / 2 + 0.16], shade(color, 0.04)), "siding");
        for (const s of [-1, 1]) {
          const wing = clad(part(g, [0.34, FLOOR, 0.34], [x + s * 0.42, FLOOR / 2, d / 2 + 0.05], shade(color, 0.02)), "siding");
          wing.rotation.y = Math.PI / 4;
          clad(part(g, [0.05, 0.46, 0.2], [x + s * 0.55, 0.45, d / 2 + 0.17], "#38566c", lit()), "window").rotation.y = s * -0.78;
        }
        sash(g, 0, x, 0.45, 0.46, 0.46, 0.38);
        part(g, [1.14, 0.08, 0.66], [x, 0.04, d / 2 + 0.17], trim);
        part(g, [0.94, 0.12, 0.06], [x, 0.13, d / 2 + 0.39], accent);
      }
      if (style === "eaves" && f) {
        // Tiled skirt roofs with turned-up corners and paper lanterns.
        for (let side = 0; side < 4; side++) {
          const run = (side < 2 ? w : d) + 0.62,
            tile = clad(on(g, side, 0, 0.05, 0.16, [run, 0.06, 0.44], roof), "shingle");
          if (side < 2) tile.rotation.x = (side ? -1 : 1) * 0.42;
          else tile.rotation.z = (side === 2 ? -1 : 1) * 0.42;
          on(g, side, 0, -0.04, 0.35, [run + 0.02, 0.05, 0.05], "#ffd36a");
        }
        for (const x of [-1, 1])
          for (const z of [-1, 1]) {
            part(g, [0.13, 0.13, 0.13], [x * (w / 2 + 0.34), 0.03, z * (d / 2 + 0.34)], "#ffd36a").rotation.set(0.6, 0.78, 0);
            if (z > 0) {
              part(g, [0.15, 0.19, 0.15], [x * (w / 2 + 0.3), -0.2, z * (d / 2 + 0.3)], "#ff4a3a", "#ff5a2a", new T.SphereGeometry(1, 10, 8)).scale.set(0.13, 0.15, 0.13);
              part(g, [0.09, 0.03, 0.09], [x * (w / 2 + 0.3), -0.06, z * (d / 2 + 0.3)], "#ffd36a");
            }
          }
        // A balcony rail in lucky red.
        if (f % 2) {
          part(g, [w * 0.92, 0.04, 0.05], [0, 0.36, d / 2 + 0.2], "#c8322a");
          for (let i = 0; i < 9; i++) part(g, [0.035, 0.26, 0.035], [(i / 8 - 0.5) * w * 0.9, 0.23, d / 2 + 0.2], "#c8322a");
        }
      }
      if (escape && f) {
        // Fire escape: landing, rail and a ladder down to the next one.
        const x = -w * 0.16,
          z = d / 2 + 0.24;
        part(g, [1.5, 0.035, 0.42], [x, 0.14, z], iron);
        part(g, [1.5, 0.03, 0.03], [x, 0.46, z + 0.2], iron);
        for (let i = 0; i < 7; i++) part(g, [0.025, 0.32, 0.025], [x + (i / 6 - 0.5) * 1.47, 0.3, z + 0.2], iron);
        for (const s of [-1, 1]) part(g, [0.03, 0.03, 0.4], [x + s * 0.74, 0.46, z], iron);
        const way = f % 2 ? 1 : -1;
        for (const s of [-0.1, 0.1]) part(g, [0.03, 1, 0.03], [x + way * 0.2, -0.27, z + s], iron).rotation.z = way * 0.75;
        for (let i = 0; i < 5; i++) part(g, [0.12, 0.02, 0.2], [x + way * (0.5 - i * 0.15), 0.06 - i * 0.16, z], iron);
      }
      // Somebody's air conditioner, somebody's window box.
      if (f && style !== "eaves") {
        if (chance(0.45)) clad(on(g, 2, d * 0.31, 0.3, 0.14, [0.34, 0.24, 0.26], "#c9ced0"), "ribbed");
        if (chance(0.4)) {
          on(g, 0, -w * 0.31, 0.2, 0.13, [0.5, 0.11, 0.15], "#8a5636");
          clad(on(g, 0, -w * 0.31, 0.29, 0.13, [0.46, 0.12, 0.17], chance(0.5) ? "#5fae4a" : "#e8607a"), "leaves");
        }
      }
    }
    if (ground) {
      clad(part(g, [w + 0.16, 0.16, d + 0.16], [0, 0.08, 0], "#a9a294"), "slabs");
      const front = d / 2;
      if (style === "glass") {
        clad(part(g, [0.9, 0.62, 0.08], [0, 0.42, front + 0.04], "#4a6a80", "#ffe0a0"), "window");
      } else if (shop) {
        // Shopfront: big lit panes, a panelled base, a name board and a striped awning.
        const door = chance(0.5) ? 1 : -1;
        part(g, [w * 0.94, 0.7, 0.05], [0, 0.42, front + 0.01], accent);
        for (const a of [-1, 0, 1])
          if (a !== door) clad(part(g, [w * 0.27, 0.44, 0.06], [a * w * 0.3, 0.47, front + 0.03], "#38566c", "#ffd98a"), "window");
        clad(part(g, [0.42, 0.62, 0.06], [door * w * 0.3, 0.42, front + 0.03], "#4a3040", "#ffb870"), "window");
        part(g, [w * 0.98, 0.13, 0.12], [0, FLOOR - 0.02, front + 0.06], trim);
        const stripes = 9;
        for (let i = 0; i < stripes; i++) {
          const x = ((i + 0.5) / stripes - 0.5) * w * 0.94,
            tint = i % 2 ? "#fff6e4" : accent;
          part(g, [(w * 0.94) / stripes, 0.045, 0.6], [x, FLOOR - 0.13, front + 0.3], tint).rotation.x = 0.42;
          part(g, [(w * 0.94) / stripes, 0.1, 0.03], [x, FLOOR - 0.29, front + 0.57], tint);
        }
        if (chance(0.6)) for (const s of [-1, 1]) {
          clad(part(g, [0.26, 0.2, 0.26], [s * w * 0.46, 0.18, front + 0.42], "#b5653c"), "wood");
          clad(part(g, [0.2, 0.24, 0.2], [s * w * 0.46, 0.38, front + 0.42], "#5fae4a", undefined, new T.IcosahedronGeometry(1, 1)), "leaves");
        }
      } else {
        // A stoop, a panelled door with a fanlight, and a small porch.
        for (let i = 0; i < 3; i++) clad(part(g, [0.8 - i * 0.06, 0.07, 0.6 - i * 0.17], [0, 0.035 + i * 0.07, front + 0.3 - i * 0.085], "#cfc6b2"), "slabs");
        part(g, [0.62, 0.68, 0.07], [0, 0.46, front + 0.02], trim);
        clad(part(g, [0.44, 0.52, 0.08], [0, 0.42, front + 0.035], accent), "wood");
        clad(part(g, [0.44, 0.1, 0.08], [0, 0.74, front + 0.035], "#38566c", "#ffd98a"), "window");
        part(g, [0.94, 0.07, 0.36], [0, FLOOR, front + 0.17], trim);
        for (const s of [-1, 1]) part(g, [0.07, 0.72, 0.07], [s * 0.4, 0.46, front + 0.3], trim);
        for (const a of [-1, 1]) sash(g, 0, a * w * 0.33, 0.47, 0.42, 0.44);
      }
    }
    if (top) roofline(g);
    const storey = finish(g, material);
    storey.position.y = f * FLOOR + 0.08;
    root.add(storey);
    storeys.push(storey);
  }
  function roofline(g: T.Group) {
    const y = FLOOR;
    if (style === "victorian" && !golden) {
      cornice(g, y + 0.02, 0.16);
      // A steep shingled roof with a decorated front gable.
      const hip = clad(part(g, [1, 1, d / w], [0, y + 0.52, 0], roof, undefined, new T.CylinderGeometry(w * 0.12, w * 0.75, 0.95, 4)), "shingle");
      hip.rotation.y = Math.PI / 4;
      const tri = new T.Shape([new T.Vector2(-0.95, 0), new T.Vector2(0.95, 0), new T.Vector2(0, 1.05)]);
      const slab = (scale: number, z: number, tint: string, kind: Surface) =>
        clad(part(g, [scale, scale, 1], [0, y + 0.06 + (1 - scale) * 0.3, z], tint, undefined, new T.ExtrudeGeometry(tri, { depth: 0.5, bevelEnabled: false })), kind);
      slab(1.12, d / 2 - 0.42, trim, "plain");
      slab(0.95, d / 2 - 0.36, shade(color, 0.03), "siding");
      clad(part(g, [0.17, 0.05, 0.17], [0, y + 0.42, d / 2 + 0.14], "#38566c", "#ffd98a", cylinder(16)), "window").rotation.x = Math.PI / 2;
      part(g, [0.05, 0.4, 0.05], [0, y + 1.32, d / 2 - 0.12], trim);
      clad(part(g, [0.34, 0.8, 0.34], [-w * 0.28, y + 0.62, -d * 0.2], "#a5543f"), "brick");
      part(g, [0.42, 0.07, 0.42], [-w * 0.28, y + 1.03, -d * 0.2], dim);
      return;
    }
    if (style === "eaves") {
      const cap = clad(part(g, [1, 1, (d + 0.2) / (w + 0.2)], [0, y + 0.42, 0], roof, undefined, new T.CylinderGeometry(w * 0.16, w * 0.94, 0.75, 4)), "shingle");
      cap.rotation.y = Math.PI / 4;
      part(g, [w + 0.72, 0.07, d + 0.72], [0, y + 0.03, 0], "#ffd36a");
      part(g, [w * 0.5, 0.13, 0.16], [0, y + 0.85, 0], "#c8322a");
      for (const s of [-1, 1]) part(g, [0.13, 0.3, 0.13], [s * w * 0.26, y + 0.94, 0], "#ffd36a").rotation.z = s * -0.5;
      return;
    }
    cornice(g, y + 0.02, style === "glass" ? 0.07 : 0.17, trim);
    // Parapet around a gravel roof.
    clad(part(g, [w - 0.06, 0.05, d - 0.06], [0, y + 0.08, 0], shade(roof, 0.05)), "asphalt");
    for (let side = 0; side < 4; side++) on(g, side, 0, y + 0.17, -0.04, [(side < 2 ? w : d) + 0.04, 0.22, 0.1], golden ? trim : shade(color, -0.06));
    if (golden) {
      const crown = clad(part(g, [1, 1, 1], [0, y + 1.05, 0], "#ffd35c", "#5a3a00", new T.ConeGeometry(w * 0.54, 1.7, 4)), "shingle");
      crown.rotation.y = Math.PI / 4;
      for (const x of [-1, 1]) for (const z of [-1, 1]) part(g, [0.13, 0.5, 0.13], [x * (w / 2 - 0.1), y + 0.4, z * (d / 2 - 0.1)], "#fff2b0", "#ffe07a");
      part(g, [0.24, 0.24, 0.24], [0, y + 2, 0], "#fff2b0", "#ffe07a", new T.SphereGeometry(1, 12, 8));
      return;
    }
    // Roof clutter: plant room, vents, ducts, a dish and sometimes a water tank.
    clad(part(g, [0.7, 0.5, 0.62], [w * 0.22, y + 0.34, -d * 0.22], shade(color, -0.1)), "plaster");
    part(g, [0.78, 0.06, 0.7], [w * 0.22, y + 0.6, -d * 0.22], dim);
    clad(part(g, [0.5, 0.3, 0.42], [-w * 0.05, y + 0.26, -d * 0.27], "#b9c0c2"), "ribbed");
    part(g, [0.16, 0.03, 0.16], [-w * 0.05, y + 0.42, -d * 0.27], iron, undefined, cylinder(12));
    clad(part(g, [0.13, 0.13, d * 0.45], [w * 0.34, y + 0.2, d * 0.14], "#a9b1b4"), "ribbed");
    for (let i = 0; i < 3; i++) part(g, [0.05, 0.3, 0.05], [-w * 0.1 + i * 0.3, y + 0.25, d * 0.28], "#8b9498", undefined, cylinder(8));
    if (chance(0.5)) {
      const tx = -w * 0.27,
        tz = d * 0.04;
      for (const a of [-1, 1]) for (const b of [-1, 1]) part(g, [0.05, 0.5, 0.05], [tx + a * 0.2, y + 0.33, tz + b * 0.2], "#4a3a32");
      clad(part(g, [0.33, 0.6, 0.33], [tx, y + 0.86, tz], "#9a6238", undefined, cylinder(14)), "wood");
      for (const h of [0.7, 1]) part(g, [0.345, 0.03, 0.345], [tx, y + h, tz], iron, undefined, cylinder(14));
      clad(part(g, [0.4, 0.28, 0.4], [tx, y + 1.3, tz], roof, undefined, new T.ConeGeometry(1, 1, 14)), "shingle");
    } else if (chance(0.5)) {
      // A roof garden.
      for (const s of [-1, 1]) {
        clad(part(g, [0.7, 0.14, 0.3], [-w * 0.24, y + 0.18, s * 0.34], "#8a5636"), "wood");
        clad(part(g, [0.64, 0.2, 0.26], [-w * 0.24, y + 0.3, s * 0.34], "#5fae4a"), "leaves");
      }
    } else {
      part(g, [0.04, 1.1, 0.04], [-w * 0.3, y + 0.65, -d * 0.1], iron);
      for (let i = 0; i < 3; i++) part(g, [0.5 - i * 0.12, 0.03, 0.03], [-w * 0.3, y + 0.75 + i * 0.18, -d * 0.1], iron);
    }
    if (chance(0.45)) {
      const board = y + 0.72;
      sign(g, district.signs[Math.floor(random() * district.signs.length)], [0, board, d / 2 + 0.03], accent, 2.5);
      part(g, [2.6, 0.72, 0.05], [0, board, d / 2 - 0.01], iron);
      for (const s of [-1, 1]) part(g, [0.05, 0.5, 0.05], [s * 1, y + 0.3, d / 2 - 0.12], iron);
    }
  }
  return { root, storeys, material, height: floors * FLOOR + 0.2 };
}
/** A gas station: small, cheerful, and a very bad idea. */
export function makeGas(): Tower {
  const g = new T.Group(),
    material = clay(0.6),
    red = "#ff4a34",
    white = "#fffaf0";
  clad(part(g, [3.4, 0.12, 3.1], [0, 0.06, 0], "#b9b4a6"), "slabs");
  for (let i = 0; i < 8; i++) part(g, [0.2, 0.012, 0.09], [-1.5 + i * 0.43, 0.125, 1.45], i % 2 ? "#2c343c" : "#ffd23f");
  // Shop with a lit front.
  clad(part(g, [2.3, 1.1, 1.2], [0, 0.66, -0.85], white), "plaster");
  part(g, [2.42, 0.1, 1.32], [0, 1.25, -0.85], "#d8d2c4");
  part(g, [2.36, 0.2, 1.26], [0, 1.09, -0.85], red, "#7a1a0a");
  for (const x of [-0.72, -0.1]) clad(part(g, [0.56, 0.56, 0.06], [x, 0.6, -0.24], "#38566c", "#ffd98a"), "window");
  clad(part(g, [0.42, 0.76, 0.06], [0.68, 0.5, -0.24], "#4a6a80", "#ffe6b0"), "window");
  clad(part(g, [0.5, 0.26, 0.4], [0.5, 1.42, -1], "#b9c0c2"), "ribbed");
  clad(part(g, [0.34, 0.5, 0.26], [-0.98, 0.38, -0.1], "#e6f2f6", "#bfe8ff"), "gloss");
  // Canopy on two posts, lights underneath.
  part(g, [3.2, 0.2, 1.9], [0, 1.8, 0.6], white);
  part(g, [3.26, 0.1, 1.96], [0, 1.72, 0.6], red, "#ff5a2a");
  part(g, [3.24, 0.04, 1.94], [0, 1.86, 0.6], "#ffc23a", "#7a4a00");
  clad(part(g, [3, 0.04, 1.7], [0, 1.915, 0.6], "#c9c4b8"), "asphalt");
  for (const x of [-1, 0, 1]) part(g, [0.4, 0.03, 0.4], [x, 1.66, 0.6], "#fffbe8", "#fff2c8");
  for (const s of [-1, 1]) {
    clad(part(g, [0.15, 1.56, 0.15], [s * 1.25, 0.88, 0.6], "#e8e2d4"), "gloss");
    part(g, [0.7, 0.1, 0.5], [s * 0.6, 0.16, 0.6], "#d8d2c4");
    // Pumps with a screen, a stripe and a hose.
    clad(part(g, [0.34, 0.68, 0.28], [s * 0.6, 0.53, 0.6], "#ffb52e", "#7a3a0a"), "gloss");
    part(g, [0.36, 0.1, 0.3], [s * 0.6, 0.9, 0.6], red, "#ff5a2a");
    for (const z of [-1, 1]) clad(part(g, [0.2, 0.16, 0.03], [s * 0.6, 0.68, 0.6 + z * 0.14], "#22303a", "#9fe8ff"), "window");
    part(g, [0.13, 0.13, 0.13], [s * 0.82, 0.5, 0.6], "#22282e", undefined, new T.TorusGeometry(1, 0.22, 6, 14)).rotation.y = Math.PI / 2;
  }
  // Tyres and a propane cage. What could go wrong.
  for (let i = 0; i < 3; i++) part(g, [0.17, 0.09, 0.17], [1.42, 0.18 + i * 0.1, -0.5], "#23282e", undefined, cylinder(14));
  for (let i = 0; i < 3; i++) part(g, [0.1, 0.32, 0.1], [-1.42, 0.3, -1.2 + i * 0.24], "#e8eef0", undefined, cylinder(10));
  part(g, [0.1, 2.6, 0.1], [1.5, 1.3, -1.35], "#6d6f68");
  part(g, [1.3, 0.42, 0.06], [1.5, 2.6, -1.32], "#2c343c");
  sign(g, "GAS", [1.5, 2.6, -1.28], red, 1.2);
  const mesh = finish(g, material),
    root = new T.Group();
  root.add(mesh);
  return { root, storeys: [mesh], material, height: 1.9 };
}
/** What's left: one heap of the building's own walls, with beams and pipes poking out. */
export function makeRubble(w: number, d: number, color: string, material: T.Material) {
  const g = new T.Group(),
    rnd = Math.random;
  clad(part(g, [w * 0.98, 0.2, d * 0.98], [0, 0.07, 0], "#8a8072"), "asphalt");
  for (let i = 0; i < 26; i++) {
    const r = Math.sqrt(rnd()),
      a = rnd() * 6.283,
      big = i < 9,
      s = big ? 0.5 + rnd() * 0.6 : 0.14 + rnd() * 0.24,
      m = part(g, [s, s * (big ? 0.35 : 0.8), s * (0.6 + rnd() * 0.5)], [Math.cos(a) * r * w * 0.45, 0.18 + (1 - r) * 0.55 * rnd(), Math.sin(a) * r * d * 0.45], i % 3 === 2 ? "#b8ac98" : color);
    clad(m, i % 3 === 2 ? "plaster" : "brick").rotation.set((rnd() - 0.5) * 1.4, rnd() * 3, (rnd() - 0.5) * 1.4);
  }
  for (let i = 0; i < 6; i++) {
    const m = part(g, [0.07, 0.9 + rnd() * 0.7, 0.07], [(rnd() - 0.5) * w * 0.6, 0.45, (rnd() - 0.5) * d * 0.6], i % 2 ? "#7a5638" : "#5a646c");
    clad(m, i % 2 ? "wood" : "ribbed").rotation.set((rnd() - 0.5) * 2, 0, (rnd() - 0.5) * 2);
  }
  return bake(g, material);
}
