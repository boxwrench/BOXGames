import * as T from "three";
import { box } from "./monster";
import { bake, clad, clay } from "./kit";
import { mulberry32 } from "./rules";
// A compressed, theatrical SF panorama. These are scenery, outside the playable grid.
export function makeLandmarks() {
  const root = new T.Group();
  root.name = "San Francisco panorama";
  const material = (color: string) => new T.MeshStandardMaterial({ color, roughness: 0.9 });
  const mesh = (geometry: T.BufferGeometry, color: string, pos: number[], scale = [1, 1, 1], parent: T.Object3D = root) => {
    const m = new T.Mesh(geometry, material(color));
    m.position.set(...(pos as [number, number, number]));
    m.scale.set(...(scale as [number, number, number]));
    parent.add(m);
    return m;
  };
  const beam = (parent: T.Object3D, a: T.Vector3, b: T.Vector3, width: number, color: string) => {
    const m = new T.Mesh(new T.CylinderGeometry(width, width, a.distanceTo(b), 6), material(color));
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    parent.add(m);
    return m;
  };
  const random = mulberry32(1906),
    pick = <X>(list: X[]) => list[Math.floor(random() * list.length)];
  for (let i = 0; i < 9; i++) {
    const at = [-75 + i * 9, -1, -44 - (i % 3) * 8],
      size = [12, 5 + (i % 3) * 2, 9],
      hill = clad(mesh(new T.SphereGeometry(1, 28, 16), i % 2 ? "#7f9c5a" : "#6c8f54", at, size), "grass");
    hill.rotation.y = 0.5;
    // Rows of little houses and cypresses climbing the slopes.
    for (let k = 0; k < 46; k++) {
      const a = 0.2 + random() * 2.3,
        ring = Math.floor(random() * 5) / 5,
        r = 0.4 + ring * 0.52,
        lx = Math.cos(a) * r,
        lz = Math.sin(a) * r,
        ly = Math.sqrt(Math.max(0, 1 - r * r)),
        c = Math.cos(0.5),
        q = Math.sin(0.5),
        x = at[0] + lx * size[0] * c + lz * size[2] * q,
        z = at[2] - lx * size[0] * q + lz * size[2] * c,
        y = at[1] + ly * size[1];
      if (k % 3) {
        const h = 0.55 + random() * 0.5;
        clad(box(root, [0.7, h + 0.5, 0.7], [x, y + h / 2 - 0.2, z], pick(["#e8d8c0", "#e0a890", "#a8c4d0", "#e8cf90", "#c8d8b8", "#f0ece0"])), "tower");
        mesh(new T.ConeGeometry(0.62, 0.36, 4), pick(["#a5543f", "#6a6f78", "#8a5a48"]), [x, y + h + 0.22, z]).rotation.y = Math.PI / 4;
      } else clad(mesh(new T.ConeGeometry(0.34, 1.5, 7), "#3f6b42", [x, y + 0.6, z]), "leaves");
    }
  }
  const bridge = new T.Group();
  bridge.position.set(-34, -1.7, -28);
  bridge.rotation.y = Math.PI / 4;
  root.add(bridge);
  const red = "#bf543c";
  box(bridge, [66, 0.55, 3.0], [0, 3.6, 0], red);
  box(bridge, [66, 0.07, 2.3], [0, 3.91, 0], "#667878");
  for (const x of [-18, 18]) {
    for (const z of [-1.7, 1.7]) {
      box(bridge, [0.95, 16, 0.8], [x, 8, z], red);
      box(bridge, [1.35, 0.45, 1], [x, 16, z], red);
    }
    for (const y of [4.8, 8.1, 11.4, 14.7]) box(bridge, [0.75, 0.65, 3.8], [x, y, 0], red);
    for (const z of [-1.7, 1.7]) box(bridge, [2.7, 2, 2.6], [x, -0.1, z], "#969e8d");
  }
  for (const z of [-1.7, 1.7]) {
    const points: T.Vector3[] = [];
    for (let x = -33; x <= 33; x += 1) {
      const y = Math.abs(x) <= 18 ? 6.3 + 9.5 * Math.pow(x / 18, 2) : 15.8 - (Math.abs(x) - 18) * 0.76;
      points.push(new T.Vector3(x, y, z));
      if (x % 2 === 0) beam(bridge, new T.Vector3(x, 3.9, z), new T.Vector3(x, y, z), 0.045, red);
    }
    const cable = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points), 90, 0.095, 6, false), material(red));
    bridge.add(cable);
  }
  // Alcatraz: rocky island, low cellhouse, and the lighthouse.
  clad(mesh(new T.SphereGeometry(1, 28, 14), "#8f8a6c", [-39, -1.7, -8], [6, 1.2, 3.3]), "grass");
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * 6.28;
    clad(mesh(new T.IcosahedronGeometry(0.4 + random() * 0.35, 0), "#8d8576", [-39 + Math.cos(a) * 5.7, -2.1, -8 + Math.sin(a) * 3.1]), "plaster");
  }
  for (let i = 0; i < 9; i++) clad(mesh(new T.IcosahedronGeometry(0.4, 1), "#5a8a48", [-43.4 + i * 0.95, -0.72, -5.9 + (i % 2) * 0.4]), "leaves");
  clad(box(root, [5.7, 1.5, 2.4], [-39, -0.1, -8], "#d9d3b8"), "tower");
  box(root, [6, 0.18, 2.7], [-39, 0.72, -8], "#8f9a8e");
  for (let i = 0; i < 9; i++) box(root, [0.22, 0.4, 0.03], [-41.3 + i * 0.57, 0.05, -6.78], "#748580");
  mesh(new T.CylinderGeometry(0.28, 0.43, 2.8, 8), "#e8dfc6", [-36.4, 0.6, -8]);
  box(root, [0.65, 0.5, 0.65], [-36.4, 2.2, -8], "#7c8981");
  // A waterfront connecting the diorama to a miniature downtown skyline.
  // Continuous mainland covers the entire skyline footprint (x -29..31, z -45..-23).
  // Top matches tower foundations at -1.4; only Alcatraz is a separate island.
  clad(box(root, [60, 1.5, 22], [1, -2.15, -34], "#a9a294"), "slabs");
  clad(box(root, [8, 1.5, 16], [-26, -2.15, -18], "#a9a294"), "slabs");
  for (const z of [-25.2, -31.6, -36.6]) clad(box(root, [56, 0.04, 1.7], [1, -1.38, z], "#5b636d"), "asphalt");
  for (let i = 0; i < 9; i++) clad(box(root, [1.1, 0.045, 18], [-24 + i * 6.4, -1.375, -34], "#5b636d"), "asphalt");
  // Piers reaching into the bay, each with its shed.
  for (let i = 0; i < 7; i++) {
    const x = -5 + i * 5.4;
    clad(box(root, [1.9, 0.3, 4.6], [x, -1.65, -21.2], "#8a7a66"), "wood");
    clad(box(root, [1.5, 0.7, 3.4], [x, -1.15, -21.5], pick(["#e8dfca", "#c9d6d8", "#e4c8a8"])), "ribbed");
    clad(box(root, [1.65, 0.1, 3.6], [x, -0.76, -21.5], "#7f8d92"), "ribbed");
  }
  for (let i = 0; i < 26; i++) clad(mesh(new T.IcosahedronGeometry(0.55, 1), pick(["#4f8f48", "#6aa348", "#3d7f4a"]), [-26 + i * 2.2, -0.85, -24.1]), "leaves");
  // Downtown: four rows of towers, low by the water and tall behind, each with its own shape and top.
  const skyline = new T.Group();
  root.add(skyline);
  const stone = ["#c8bda8", "#b7c8d0", "#d4c0a0", "#9fb2bd", "#c9a68c", "#dcd6c8", "#8fa4b4", "#b48f7c"];
  for (let row = 0; row < 4; row++)
    for (let i = 0; i < 19; i++) {
      const x = -26.5 + i * 3.05 + (row % 2) * 1.4 + (random() - 0.5) * 0.5,
        z = -27.9 - row * 4.6;
      // Leave room for the famous ones.
      if (Math.hypot(x - 0, z + 38) < 3.4 || Math.hypot(x - 11, z + 33) < 3 || (x < -8.5 && x > -17.5 && row === 0) || x > 30) continue;
      const w = 1.6 + random() * 0.8,
        d = 1.6 + random() * 0.8,
        tall = (1.4 + row * 1.7 + random() * (2 + row * 1.6)) * (x < -14 ? 0.55 : 1),
        color = pick(stone);
      clad(box(skyline, [w, tall, d], [x, tall / 2 - 1.4, z], color), "tower");
      box(skyline, [w + 0.12, 0.12, d + 0.12], [x, tall - 1.36, z], "#e6dfd0");
      const style = random();
      if (style < 0.4 && tall > 3) {
        // Stepped back near the top.
        const up = tall * 0.32;
        clad(box(skyline, [w * 0.68, up, d * 0.68], [x, tall - 1.4 + up / 2, z], color), "tower");
        box(skyline, [w * 0.74, 0.1, d * 0.74], [x, tall - 1.36 + up, z], "#e6dfd0");
        box(skyline, [0.06, 1.3, 0.06], [x, tall + up - 0.8, z], "#7f8d92");
      } else if (style < 0.55 && row < 2) clad(mesh(new T.ConeGeometry(w * 0.74, 0.8, 4), "#8a5a48", [x, tall - 0.95, z]), "shingle").rotation.y = Math.PI / 4;
      else {
        clad(box(skyline, [w * 0.4, 0.4, d * 0.4], [x + w * 0.15, tall - 1.12, z], "#a8b0b2"), "ribbed");
        box(skyline, [w * 0.2, 0.25, d * 0.3], [x - w * 0.24, tall - 1.2, z], "#8d979b");
      }
    }
  // Salesforce Tower: tapering blue glass and a rounded crown.
  const tower = clad(mesh(new T.CylinderGeometry(1.35, 2.2, 17, 28), "#8fb0bd", [0, 7.1, -38]), "tower");
  mesh(new T.SphereGeometry(1, 24, 12), "#d0dcd5", [0, 15.6, -38], [1.35, 1.9, 1.35]);
  for (let i = 0; i < 23; i++) {
    const r = 2.18 - i * 0.036;
    const band = mesh(new T.TorusGeometry(r, 0.045, 4, 24), "#d6e1da", [0, -1.1 + i * 0.72, -38]);
    band.rotation.x = Math.PI / 2;
  }
  tower.name = "Salesforce Tower";
  // Transamerica Pyramid with its unmistakable winged base and spire.
  const pyramid = clad(mesh(new T.CylinderGeometry(0.08, 2.2, 13, 4), "#e6dcc4", [11, 5, -33]), "tower");
  pyramid.rotation.y = Math.PI / 4;
  box(root, [0.1, 2.2, 0.1], [11, 12.5, -33], "#dfd8c7");
  for (const side of [-1, 1]) box(root, [0.52, 4.2, 1.1], [11 + side * 1.2, 3.1, -33], "#e0d8bf");
  // Coit Tower perched on Telegraph Hill.
  clad(mesh(new T.SphereGeometry(1, 32, 18), "#76994f", [-24, -1.1, -17], [5.3, 2.9, 4]), "grass");
  for (let i = 0; i < 40; i++) {
    const a = random() * 6.28,
      r = 0.32 + random() * 0.6,
      y = -1.1 + Math.sqrt(1 - r * r) * 2.9;
    clad(mesh(new T.IcosahedronGeometry(0.4 + random() * 0.3, 1), pick(["#3f7f45", "#57923f", "#4d8a52"]), [-24 + Math.cos(a) * r * 5.3, y + 0.15, -17 + Math.sin(a) * r * 4]), "leaves");
  }
  clad(mesh(new T.CylinderGeometry(0.75, 1, 6, 20), "#e5d8b6", [-24, 4.2, -17]), "plaster");
  for (let i = 0; i < 12; i++) box(root, [0.09, 5.6, 0.09], [-24 + Math.cos((i * Math.PI) / 6) * 0.86, 4.2, -17 + Math.sin((i * Math.PI) / 6) * 0.86], "#d2c4a0");
  mesh(new T.CylinderGeometry(0.98, 0.85, 0.8, 12), "#ece2c4", [-24, 7.5, -17]);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    box(root, [0.18, 0.5, 0.18], [-24 + Math.cos(a) * 0.83, 7.5, -17 + Math.sin(a) * 0.83], "#7e8f81");
  }
  // Ferry Building clock tower and Embarcadero pier.
  clad(box(root, [7.4, 1.4, 2], [-13, -0.7, -28], "#e3d9ba"), "tower");
  box(root, [7.6, 0.12, 2.2], [-13, 0.05, -28], "#c9bfa4");
  clad(box(root, [1.2, 5, 1.2], [-13, 1.8, -28], "#e6dcc1"), "tower");
  mesh(new T.ConeGeometry(0.96, 1.4, 4), "#758f87", [-13, 5, -28]).rotation.y = Math.PI / 4;
  const clock = mesh(new T.CircleGeometry(0.42, 20), "#f9f3df", [-13, 3.5, -27.38]);
  const hand = box(root, [0.035, 0.32, 0.035], [-13, 3.57, -27.34], "#516960");
  hand.rotation.z = 0.4;
  clock.name = "Ferry Building clock";
  // A sailboat and a red tug, small enough to leave the landmarks in charge.
  const boat = new T.Group();
  boat.position.set(-28, -1.9, -17);
  root.add(boat);
  box(boat, [1.1, 0.3, 2.5], [0, 0, 0], "#fff1d7");
  box(boat, [0.06, 3, 0.06], [0, 1.5, 0], "#7d908c");
  const sail = new T.Shape();
  sail.moveTo(0, 0);
  sail.lineTo(0, 2.7);
  sail.lineTo(1.2, 0);
  sail.closePath();
  const sailMesh = new T.Mesh(new T.ShapeGeometry(sail), new T.MeshStandardMaterial({ color: "#fff4d8", side: T.DoubleSide }));
  sailMesh.position.y = 0.25;
  boat.add(sailMesh);
  boat.rotation.y = 0.6;
  // More sails out on the bay, and a container ship heading for Oakland.
  for (const [x, z, turn] of [[-47, -17, 2.2], [-31, 4, 0.4], [-52, 2, 1.1], [-36, 14, 2.7]]) {
    const other = boat.clone();
    other.position.set(x, -1.95, z);
    other.rotation.y = turn;
    other.scale.setScalar(0.8);
    root.add(other);
  }
  const ship = new T.Group();
  ship.position.set(-56, -1.9, -14);
  ship.rotation.y = 0.9;
  root.add(ship);
  box(ship, [2.4, 1.1, 11], [0, 0.1, 0], "#2f4a6a");
  box(ship, [2.44, 0.35, 11.04], [0, -0.35, 0], "#a83a30");
  for (let a = 0; a < 6; a++) for (let b = 0; b < 3; b++) for (let h = 0; h < 1 + ((a + b) % 3); h++) clad(box(ship, [0.7, 0.6, 1.3], [(b - 1) * 0.74, 0.95 + h * 0.62, -2.6 + a * 1.36], pick(["#d9584a", "#3f8fc4", "#e8b23f", "#5fa86a", "#e8e2d4"])), "ribbed");
  clad(box(ship, [2, 2.4, 1.2], [0, 1.8, -4.5], "#f4f0e4"), "tower");
  // The whole panorama becomes one mesh.
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    const m = o.material as T.MeshStandardMaterial;
    o.userData.color = "#" + m.color.getHexString();
    m.dispose();
  });
  const paint = clay(0.85);
  paint.side = T.DoubleSide; // the sails
  const panorama = bake(root, paint);
  panorama.castShadow = panorama.receiveShadow = false;
  return panorama;
}
