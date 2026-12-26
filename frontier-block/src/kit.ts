import * as T from "three";
import { SURFACES, type Surface } from "./surfaces";
export { clay } from "./surfaces";
export const cubeGeo = new T.BoxGeometry(1, 1, 1);
const dummy = new T.MeshBasicMaterial();
/** A coloured block of a model that will be baked. `glow` is the light it gives off after dark. */
export function part(parent: T.Object3D, size: number[], pos: number[], color: T.ColorRepresentation, glow?: T.ColorRepresentation, geo: T.BufferGeometry = cubeGeo) {
  const m = new T.Mesh(geo, dummy);
  m.scale.set(size[0], size[1], size[2]);
  m.position.set(pos[0], pos[1], pos[2]);
  m.userData = { color, glow };
  parent.add(m);
  return m;
}
/** Says what a part is made of (see surfaces.ts). */
export function clad(m: T.Mesh, surface: Surface) {
  m.userData.surface = surface;
  return m;
}
const c = new T.Color(),
  v = new T.Vector3(),
  normals = new T.Matrix3(),
  cube = cubeGeo.toNonIndexed();
/** Collapses a group of parts into a single mesh: one draw call however detailed the model is. */
export function bake(group: T.Object3D, material: T.Material) {
  group.updateMatrixWorld(true);
  const inverse = group.matrixWorld.clone().invert(),
    parts: { m: T.Mesh; geo: T.BufferGeometry }[] = [];
  let total = 0;
  group.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    const own = o.geometry as T.BufferGeometry,
      geo = own === cubeGeo ? cube : own.index ? own.toNonIndexed() : own;
    parts.push({ m: o, geo });
    total += geo.attributes.position.count;
  });
  const position = new Float32Array(total * 3),
    normal = new Float32Array(total * 3),
    color = new Float32Array(total * 3),
    glow = new Float32Array(total * 3),
    face = new Float32Array(total * 4),
    kind = new Float32Array(total),
    matrix = new T.Matrix4();
  let at = 0;
  parts.forEach(({ m, geo }, index) => {
    const n = geo.attributes.position.count,
      P = geo.attributes.position.array,
      N = geo.attributes.normal.array,
      uv = geo.attributes.uv?.array,
      lit = m.userData.glow,
      /** Optional: colours the part by position instead of all one colour. */
      paint = m.userData.paint as ((at: T.Vector3, out: T.Color) => void) | undefined,
      // The whole number is the surface; the fraction makes this part's grain, blinds and bricks its own.
      k = Math.max(0, SURFACES.indexOf(m.userData.surface)) + (m.userData.layer ?? 0.05 + ((index * 0.618034 + total * 0.0371) % 1) * 0.9);
    matrix.multiplyMatrices(inverse, m.matrixWorld);
    normals.getNormalMatrix(matrix);
    c.set(m.userData.color ?? "#ffffff");
    for (let i = 0; i < n; i++) {
      const j = (at + i) * 3;
      v.fromArray(P, i * 3).applyMatrix4(matrix).toArray(position, j);
      v.fromArray(N, i * 3).applyMatrix3(normals).normalize().toArray(normal, j);
      paint?.(v.fromArray(position, j), c);
      c.toArray(color, j);
      kind[at + i] = k;
      if (geo === cube) {
        // Where on its face this corner is, and how big the face is: x, y, half width, half height.
        const nx = Math.abs(N[i * 3]) > 0.5,
          ny = Math.abs(N[i * 3 + 1]) > 0.5,
          w = nx ? m.scale.z : m.scale.x,
          h = ny ? m.scale.z : m.scale.y;
        face.set([(uv[i * 2] - 0.5) * w, (uv[i * 2 + 1] - 0.5) * h, w / 2, h / 2], (at + i) * 4);
      }
    }
    if (lit) {
      c.set(lit);
      for (let i = 0; i < n; i++) c.toArray(glow, (at + i) * 3);
    }
    at += n;
    if (geo !== cube && geo !== m.geometry) geo.dispose();
    if (m.geometry !== cubeGeo) m.geometry.dispose();
  });
  const out = new T.BufferGeometry();
  for (const [name, array, size] of [["position", position, 3], ["normal", normal, 3], ["color", color, 3], ["glow", glow, 3], ["face", face, 4], ["kind", kind, 1]] as const)
    out.setAttribute(name, new T.BufferAttribute(array, size));
  const mesh = new T.Mesh(out, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
