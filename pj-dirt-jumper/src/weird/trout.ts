import * as THREE from "three";
import type { Deck } from "../track/track";
import landTroutPhoto from "../assets/landtrout.webp";
import { discard } from "../render/discard";
import type { FX } from "../render/fx";
/** Outline of the user's Land Trout art, in pixels of the 1000 × 625 image: [x, back, belly]. */
const OUTLINE = [
    [6, 298, 332],
    [60, 272, 362],
    [150, 242, 402],
    [250, 214, 434],
    [350, 200, 450],
    [470, 195, 453],
    [560, 207, 440],
    [650, 226, 424],
    [750, 262, 390],
    [850, 284, 366],
    [890, 282, 372],
  ] as const,
  /** Pieces of the art that stand up from or hang off the body: [x0, y0, x1, y1, z]. */
  FINS = [
    [465, 100, 658, 232, -1.7],
    [750, 246, 808, 280, -1.2],
    [845, 180, 1000, 450, -0.9],
    [212, 388, 360, 505, 4.6],
    [518, 434, 634, 520, 4.2],
  ] as const,
  COLS = 90,
  ROWS = 14,
  DEEP = 24;
/** The Land Trout close up: the user's art wrapped around a body whose back is the line PJ rides. */
export class TroutRide {
  readonly root = new THREE.Group();
  private deck?: Deck;
  private body?: THREE.Group;
  private t = 0;
  private gone = 0;
  private tex = (() => {
    const t = new THREE.TextureLoader().load(landTroutPhoto);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  })();
  constructor(private fx: FX) {}
  get active() {
    return !!this.deck;
  }
  clear() {
    if (this.body) discard(this.body);
    this.body = this.deck = undefined;
  }
  start(deck: Deck) {
    this.clear();
    this.deck = deck;
    this.t = this.gone = 0;
    const g = new THREE.Group(),
      { x0, x1, line } = deck,
      px = (x: number) => 6 + ((x - x0) / (x1 - x0)) * 884,
      at = (p: number, k: 1 | 2) => {
        const i = Math.max(
            1,
            OUTLINE.findIndex((o) => o[0] >= p),
          ),
          a = OUTLINE[i - 1],
          b = OUTLINE[i];
        return a[k] + ((b[k] - a[k]) * (p - a[0])) / (b[0] - a[0]);
      },
      pos: number[] = [],
      uv: number[] = [],
      index: number[] = [];
    for (let i = 0; i <= COLS; i++) {
      const x = x0 + ((x1 - x0) * i) / COLS,
        p = px(x),
        back = at(p, 1),
        belly = at(p, 2),
        // As thick as the art says, and wide enough for the bike everywhere.
        size = (belly - back) / 258,
        wide = 1.7 + 3.4 * size;
      for (let j = 0; j <= ROWS; j++) {
        const a = -0.9 + (j / ROWS) * (0.9 + Math.PI * 0.62),
          s = Math.sin(a);
        pos.push(x, line.heightAt(Math.min(x, x1 - 1e-4)) - (1 - Math.cos(a)) * DEEP * 0.5 * (0.35 + 0.65 * size), s * wide);
        uv.push(p / 1000, 1 - (back + 3 + (belly - back - 6) * Math.min(1, (1 - Math.cos(a)) / 1.35)) / 625);
      }
    }
    for (let i = 0; i < COLS; i++)
      for (let j = 0; j < ROWS; j++) {
        const a = i * (ROWS + 1) + j,
          b = a + ROWS + 1;
        index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(index);
    geo.computeVertexNormals();
    const skin = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.38, side: THREE.DoubleSide, emissive: "#ffffff", emissiveMap: this.tex, emissiveIntensity: 0.22 }));
    skin.receiveShadow = true;
    g.add(skin);
    const flat = new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, color: "#e8e0d8" }),
      metres = (x1 - x0) / 884;
    for (const [a, top, b, bottom, z] of FINS) {
      const w = (b - a) * metres,
        // Fins keep their shape but not their full height, or the dorsal would hide the sky.
        h = (bottom - top) * metres * 0.62,
        plane = new THREE.PlaneGeometry(w, h),
        u = plane.attributes.uv as THREE.BufferAttribute,
        mid = (a + b) / 2,
        x = x0 + (mid - 6) * metres,
        on = Math.min(x, x1 - 0.1),
        // Where this piece's middle sits against the back line in the art.
        y = line.heightAt(on) + (at(Math.min(mid, 889), 1) - (top + bottom) / 2) * metres * 0.62;
      for (let k = 0; k < 4; k++) u.setXY(k, u.getX(k) ? b / 1000 : a / 1000, u.getY(k) ? 1 - top / 625 : 1 - bottom / 625);
      const fin = new THREE.Mesh(plane, flat);
      fin.position.set(x, y, z);
      g.add(fin);
    }
    // Some of its forest is real: pines along the far shoulder.
    const pine = new THREE.ConeGeometry(0.7, 3, 6),
      trees = new THREE.InstancedMesh(pine, new THREE.MeshStandardMaterial({ color: "#244a33", roughness: 0.95, flatShading: true }), 26),
      m = new THREE.Matrix4();
    for (let i = 0; i < 26; i++) {
      const x = x0 + (x1 - x0) * (0.2 + 0.62 * (i / 26)) + Math.sin(i * 7) * 1.2,
        s = 0.55 + Math.abs(Math.sin(i * 3.7)) * 0.75;
      m.makeScale(s, s, s).setPosition(x, line.heightAt(x) + s * 1.1 - 0.4, -2.3 - Math.abs(Math.sin(i * 5.3)) * 0.8);
      trees.setMatrixAt(i, m);
    }
    trees.castShadow = true;
    g.add(trees);
    this.body = g;
    this.root.add(g);
    this.pose(0);
  }
  private pose(up: number) {
    this.body!.position.y = -16 * (1 - up);
  }
  /** Rises, waits for PJ, and dives once he's gone. Returns true when it has finished and can be forgotten. */
  update(dt: number, x: number, groundAt: (x: number) => number) {
    if (!this.deck || !this.body) return false;
    this.t += dt;
    const { x0, x1 } = this.deck;
    if (x > x1 + 6) this.gone += dt;
    const rise = Math.min(1, this.t / 1.5),
      dive = Math.min(1, this.gone / 1.6);
    this.pose(1 - Math.pow(1 - rise, 3) - dive * dive);
    // Earth pours off it as it comes up, and it ploughs a bow wave while it swims.
    if (rise < 1 || dive > 0) for (let i = 0; i < 2; i++) this.churn(x0 + Math.random() * (x1 - x0), groundAt, 3);
    else if (Math.random() < 0.35) this.churn(x + (Math.random() - 0.3) * 30, groundAt, 2);
    if (this.gone < 1.7) return false;
    this.clear();
    return true;
  }
  private churn(x: number, groundAt: (x: number) => number, size: number) {
    this.fx.dust(new THREE.Vector3(x, groundAt(x) + 0.5, 3.5 + Math.random() * 2), 1, { size, spread: 1.5, rise: 2, life: 1.2, color: "#b88a5a", alpha: 0.6 });
  }
}
