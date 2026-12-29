import * as THREE from "three";
/** Painted reflections (sky, horizon, warm ground), so chrome looks like chrome without a real environment map. */
let chrome: THREE.MeshMatcapMaterial | undefined;
export function chromeMat() {
  if (chrome) return chrome;
  const el = document.createElement("canvas"),
    c = el.getContext("2d")!,
    g = c.createLinearGradient(0, 0, 0, 256);
  el.width = el.height = 256;
  for (const [at, color] of [[0, "#ffffff"], [0.2, "#bfe3ff"], [0.42, "#5a8fd0"], [0.5, "#f8fbff"], [0.54, "#2a2036"], [0.66, "#7a4a4a"], [0.84, "#ffc79a"], [1, "#fff1dc"]] as const) g.addColorStop(at, color);
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 256);
  c.fillStyle = "#ffffffdd";
  c.beginPath();
  c.ellipse(92, 58, 34, 16, -0.4, 0, Math.PI * 2);
  c.fill();
  const matcap = new THREE.CanvasTexture(el);
  matcap.colorSpace = THREE.SRGBColorSpace;
  return (chrome = new THREE.MeshMatcapMaterial({ matcap, side: THREE.DoubleSide }));
}
const Z = new THREE.Vector3(0, 0, 1),
  along = new THREE.Vector3(),
  out = new THREE.Vector3();
/** A bendy tube whose spine and thickness change every frame: tails, worms, tentacles, taffy. Its spine stays mostly side-on. */
export class FlexTube {
  readonly mesh: THREE.Mesh;
  private position: THREE.BufferAttribute;
  private normal: THREE.BufferAttribute;
  constructor(
    private rings: number,
    private sides: number,
    material: THREE.Material,
  ) {
    const count = rings * (sides + 1),
      uv = new Float32Array(count * 2),
      index: number[] = [],
      geo = new THREE.BufferGeometry();
    for (let i = 0; i < rings; i++)
      for (let k = 0; k <= sides; k++) {
        uv.set([k / sides, i / (rings - 1)], (i * (sides + 1) + k) * 2);
        if (i === rings - 1 || k === sides) continue;
        const a = i * (sides + 1) + k,
          b = a + sides + 1;
        index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    this.position = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    this.normal = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    geo.setAttribute("position", this.position).setAttribute("normal", this.normal).setAttribute("uv", new THREE.BufferAttribute(uv, 2)).setIndex(index);
    material.side = THREE.DoubleSide;
    this.mesh = new THREE.Mesh(geo, material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
  }
  /** Bends it along the points (one per ring); `radius` gets 0 at the first and 1 at the last. */
  set(points: readonly THREE.Vector3[], radius: (u: number) => number) {
    for (let i = 0; i < this.rings; i++) {
      const p = points[i],
        r = radius(i / (this.rings - 1));
      along.copy(points[Math.min(i + 1, this.rings - 1)]).sub(points[Math.max(i - 1, 0)]).setZ(0).normalize();
      for (let k = 0; k <= this.sides; k++) {
        const a = (k / this.sides) * Math.PI * 2,
          at = i * (this.sides + 1) + k;
        out.set(-along.y, along.x, 0).multiplyScalar(Math.cos(a)).addScaledVector(Z, Math.sin(a));
        this.normal.setXYZ(at, out.x, out.y, out.z);
        this.position.setXYZ(at, p.x + out.x * r, p.y + out.y * r, p.z + out.z * r);
      }
    }
    this.position.needsUpdate = this.normal.needsUpdate = true;
  }
}
/** A domed top in coloured panels with a scalloped rim: an umbrella, or a jellyfish. */
export function canopy(o: { radius: number; height: number; panels: number; scallop: number; colors: string[]; roughness: number; more?: THREE.MeshStandardMaterialParameters }) {
  const ROWS = 10,
    COLS = 6,
    position: number[] = [],
    color: number[] = [],
    index: number[] = [];
  for (let p = 0; p < o.panels; p++) {
    const c = new THREE.Color(o.colors[p % o.colors.length]),
      base = position.length / 3;
    for (let i = 0; i <= ROWS; i++)
      for (let k = 0; k <= COLS; k++) {
        const u = i / ROWS,
          f = k / COLS,
          a = ((p + f) / o.panels) * Math.PI * 2,
          // Between ribs the cloth dips in, and its rim curves up.
          sag = Math.sin(f * Math.PI),
          r = o.radius * Math.sin((u * Math.PI) / 2) * (1 - 0.05 * u * sag);
        position.push(Math.cos(a) * r, o.height * Math.cos((u * Math.PI) / 2) + o.scallop * u ** 6 * sag, Math.sin(a) * r);
        const shade = 1 - 0.3 * u * (1 - sag);
        color.push(c.r * shade, c.g * shade, c.b * shade);
        if (i === ROWS || k === COLS) continue;
        const v = base + i * (COLS + 1) + k;
        index.push(v, v + 1, v + COLS + 1, v + COLS + 1, v + 1, v + COLS + 2);
      }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3)).setAttribute("color", new THREE.Float32BufferAttribute(color, 3)).setIndex(index);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: o.roughness, side: THREE.DoubleSide, ...o.more }));
  m.castShadow = !o.more?.transparent;
  return m;
}
