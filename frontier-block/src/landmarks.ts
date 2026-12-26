import * as T from "three";
import { box, cubeGeo } from "./monster";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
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
    const m = new T.Mesh(new T.CylinderGeometry(width, width, a.distanceTo(b), 5), material(color));
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    parent.add(m);
    return m;
  };
  const bay = mesh(new T.PlaneGeometry(145, 82), "#5fa6c2", [-28, -2.15, -30]);
  bay.rotation.x = -Math.PI / 2;
  bay.rotation.z = Math.PI / 4;
  // Thin painted bands read as calm bay water, without a costly water shader.
  for (let i = 0; i < 28; i++) {
    const x = -65 + ((i * 19) % 100),
      z = -61 + ((i * 13) % 38);
    box(root, [2 + (i % 6), 0.015, 0.06], [x, -2.12, z], "#a8d8e2");
  }
  for (let i = 0; i < 9; i++) {
    const hill = mesh(
      new T.SphereGeometry(1, 16, 10),
      i % 2 ? "#8fb27a" : "#76a06a",
      [-75 + i * 9, -1, -44 - (i % 3) * 8],
      [12, 5 + (i % 3) * 2, 9],
    );
    hill.rotation.y = 0.5;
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
  mesh(new T.SphereGeometry(1, 16, 8), "#a9ad8c", [-39, -1.7, -8], [6, 1.2, 3.3]);
  box(root, [5.7, 1.5, 2.4], [-39, -0.1, -8], "#d9d3b8");
  box(root, [6, 0.18, 2.7], [-39, 0.72, -8], "#8f9a8e");
  for (let i = 0; i < 9; i++) box(root, [0.22, 0.4, 0.03], [-41.3 + i * 0.57, 0.05, -6.78], "#748580");
  mesh(new T.CylinderGeometry(0.28, 0.43, 2.8, 8), "#e8dfc6", [-36.4, 0.6, -8]);
  box(root, [0.65, 0.5, 0.65], [-36.4, 2.2, -8], "#7c8981");
  // A waterfront connecting the diorama to a miniature downtown skyline.
  // Continuous mainland covers the entire skyline footprint (x -29..31, z -45..-23).
  // Top matches tower foundations at -1.4; only Alcatraz is a separate island.
  box(root, [60, 1.5, 22], [1, -2.15, -34], "#d5d3bc");
  box(root, [8, 1.5, 16], [-26, -2.15, -18], "#d5d3bc");
  box(root, [60, .18, .45], [1, -1.42, -44.8], "#a8af99");
  box(root, [.45, .18, 22], [-28.8, -1.42, -34], "#a8af99");
  box(root, [.45, .18, 16], [-29.8, -1.42, -18], "#a8af99");
  box(root, [48, .04, 2.3], [2, -1.37, -25.2], "#abb6a9");
  box(root, [5, .4, 2.5], [-32, -1.6, -27], "#c2bba5");
  const skyline = new T.Group();
  root.add(skyline);
  for (let i = 0; i < 14; i++) {
    const x = -10 + i * 2.65,
      z = -34 - (i % 3) * 3,
      h = 3 + ((i * 7) % 9);
    box(skyline, [1.8, h, 2], [x, h / 2 - 1.4, z], i % 2 ? "#b7c8c4" : "#c4cec1");
    for (let f = 0; f < h; f += 1.3) box(skyline, [1.84, 0.12, 2.04], [x, f - 1, z], "#dce0cf");
  }
  // Salesforce Tower: tapering blue glass and a rounded crown.
  const tower = mesh(new T.CylinderGeometry(1.35, 2.2, 17, 24), "#8baab1", [0, 7.1, -38]);
  mesh(new T.SphereGeometry(1, 24, 12), "#d0dcd5", [0, 15.6, -38], [1.35, 1.9, 1.35]);
  for (let i = 0; i < 23; i++) {
    const r = 2.18 - i * 0.036;
    const band = mesh(new T.TorusGeometry(r, 0.045, 4, 24), "#d6e1da", [0, -1.1 + i * 0.72, -38]);
    band.rotation.x = Math.PI / 2;
  }
  tower.name = "Salesforce Tower";
  // Transamerica Pyramid with its unmistakable winged base and spire.
  const pyramid = mesh(new T.CylinderGeometry(0.08, 2.2, 13, 4), "#f1e9d1", [11, 5, -33]);
  pyramid.rotation.y = Math.PI / 4;
  box(root, [0.1, 2.2, 0.1], [11, 12.5, -33], "#dfd8c7");
  for (const side of [-1, 1]) box(root, [0.52, 4.2, 1.1], [11 + side * 1.2, 3.1, -33], "#e0d8bf");
  // Coit Tower perched on Telegraph Hill.
  mesh(new T.SphereGeometry(1, 18, 10), "#86ad72", [-24, -1.1, -17], [5.3, 2.9, 4]);
  mesh(new T.CylinderGeometry(0.75, 1, 6, 12), "#e5d8b6", [-24, 4.2, -17]);
  mesh(new T.CylinderGeometry(0.98, 0.85, 0.8, 12), "#ece2c4", [-24, 7.5, -17]);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    box(root, [0.18, 0.5, 0.18], [-24 + Math.cos(a) * 0.83, 7.5, -17 + Math.sin(a) * 0.83], "#7e8f81");
  }
  // Ferry Building clock tower and Embarcadero pier.
  box(root, [7, 1.4, 2], [-13, -0.7, -28], "#e3d9ba");
  box(root, [1.2, 5, 1.2], [-13, 1.8, -28], "#e6dcc1");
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
  // Batch the static skyline by material; landmarks add ~30 draws, not hundreds.
  root.updateMatrixWorld(true);
  const batches = new Map<string, { material: T.Material; parts: T.BufferGeometry[] }>(),
    oldGeometry = new Set<T.BufferGeometry>(),
    oldMaterial = new Set<T.Material>();
  root.traverse((object) => {
    if (!(object instanceof T.Mesh)) return;
    const mat = object.material as T.MeshStandardMaterial,
      key = mat.color.getHexString() + ":" + mat.side;
    if (!batches.has(key)) batches.set(key, { material: mat, parts: [] });
    else if (batches.get(key)!.material !== mat) oldMaterial.add(mat);
    let geometry = object.geometry.clone().applyMatrix4(object.matrixWorld);
    if (geometry.index) {
      const expanded = geometry.toNonIndexed();
      geometry.dispose();
      geometry = expanded;
    }
    batches.get(key)!.parts.push(geometry);
    if (object.geometry !== cubeGeo) oldGeometry.add(object.geometry);
  });
  root.clear();
  for (const batch of batches.values()) {
    const geometry = mergeGeometries(batch.parts);
    batch.parts.forEach((part) => part.dispose());
    if (geometry) root.add(new T.Mesh(geometry, batch.material));
  }
  oldGeometry.forEach((g) => g.dispose());
  oldMaterial.forEach((m) => m.dispose());
  return root;
}
