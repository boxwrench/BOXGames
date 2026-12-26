import * as THREE from "three";
const v = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
/** Where PJ's body goes. Everything is in the bike's space: wheels at y 0.34, saddle at (−0.24, 0.98), bars at (0.45, 1.1). */
export interface Pose {
  hip: THREE.Vector3;
  /** From hip to shoulders. */
  lean: THREE.Vector3;
  /** Left, right. */
  feet: [THREE.Vector3, THREE.Vector3];
  hands: [THREE.Vector3, THREE.Vector3];
  /** Which way the knees bend. */
  knees: THREE.Vector3;
  head: number;
}
/** Sitting on the bike: c is how deep the crouch is, 0…1. */
export const ridingPose = (c: number): Pose => ({
  hip: v(-0.14, 1.22 - c * 0.38),
  lean: v(0.3 + c * 0.12, 0.5 - c * 0.14),
  feet: [v(0.02, 0.42, -0.12), v(0.02, 0.42, 0.12)],
  hands: [v(0.45, 1.1, -0.26), v(0.45, 1.1, 0.26)],
  knees: v(1, 0),
  head: 1,
});
const sin = Math.sin,
  cos = Math.cos;
/** Each trick bends the riding pose its own way; t is seconds, for anything that moves. */
export const POSES: Record<string, (p: Pose, t: number) => void> = {
  superman(p) {
    p.hip = v(-0.35, 1.3);
    p.lean = v(0.55, 0.12);
    p.feet = [v(-1.15, 1.3, -0.19), v(-1.15, 1.3, 0.19)];
    p.knees = v(0, -1);
  },
  tailwhip(p) {
    p.hip.y += 0.15;
    p.feet = [v(0.05, 0.85, -0.36), v(0.05, 0.85, 0.36)];
  },
  nohander(p, t) {
    p.hands = [v(0.05, 1.98 + sin(t * 14) * 0.06, -0.62), v(0.05, 1.98 - sin(t * 14) * 0.06, 0.62)];
  },
  cancan(p, t) {
    p.hip = v(-0.2, 1.32);
    p.feet[1] = v(0.68, 1.5 + sin(t * 12) * 0.22, 0.42);
  },
  barspin(p) {
    p.hands = [v(0.42, 1.5, -0.47), v(0.42, 1.5, 0.47)];
  },
  fishslap(p, t) {
    const s = sin(t * 16);
    p.hands[1] = v(0.62 + s * 0.12, 1.62 + s * 0.2, 0.4);
  },
  bellyflop(p, t) {
    p.hip = v(-0.15, 1.85);
    p.lean = v(0.6, -0.02);
    p.feet = [v(-0.95, 1.95 + sin(t * 22) * 0.14, -0.48), v(-0.95, 1.95 - sin(t * 22) * 0.14, 0.48)];
    p.hands = [v(1, 1.9 - sin(t * 22) * 0.1, -0.68), v(1, 1.9 + sin(t * 22) * 0.1, 0.68)];
  },
  propeller(p) {
    p.hip = v(-0.1, 1.75);
    p.feet = [v(0.1, 1.2, -0.3), v(0.1, 1.2, 0.3)];
    p.hands = [v(0.55, 1.95, -0.57), v(0.55, 1.95, 0.57)];
  },
  bobblehead(p, t) {
    p.lean = v(0.12, 0.52);
    p.hands = [v(0.5, 1.45 + sin(t * 20) * 0.12, -0.45), v(0.5, 1.45 - sin(t * 20) * 0.12, 0.45)];
    p.head = 2.7;
  },
  surf(p, t) {
    p.hip = v(-0.02 + sin(t * 7) * 0.05, 1.32);
    p.lean = v(0.14, 0.5);
    p.feet = [v(-0.42, 0.72), v(0.42, 0.72)];
    p.hands = [v(-0.62, 1.75 + sin(t * 7) * 0.12, 0.05), v(0.78, 1.72 - sin(t * 7) * 0.12, 0.1)];
  },
  paper(p) {
    p.hip = v(-0.24, 1.13);
    p.lean = v(-0.26, 0.5);
    p.feet = [v(0.6, 1.3, -0.1), v(0.62, 1.42, 0.1)];
    p.hands = [v(0.12, 1.62, -0.3), v(0.12, 1.62, 0.3)];
    p.knees = v(0, 1);
  },
  nap(p, t) {
    const breath = sin(t * 5) * 0.03;
    p.hip = v(0.02, 1.2 + breath);
    p.lean = v(-0.6, 0.06 + breath);
    p.feet = [v(0.85, 1.2, -0.1), v(0.85, 1.3, 0.1)];
    p.hands = [v(-0.3, 1.42, -0.1), v(-0.25, 1.44, 0.16)];
    p.knees = v(0, 1);
  },
  taffy(p, t) {
    const sway = sin(t * 9);
    p.hip = v(sway * 0.12, 1.95);
    p.lean = v(sway * 0.4, 1.35);
    p.hands = [v(0.25 + sway * 0.9, 4.25, -0.35), v(-0.05 + sway * 0.9, 4.15, 0.35)];
  },
  wings(p) {
    p.hip = v(-0.2, 1.3);
    p.lean = v(0.48, 0.32);
  },
  picnic(p, t) {
    p.hip = v(-0.42, 1.46);
    p.lean = v(0.04, 0.58);
    p.feet = [v(0.12, 1.36, -0.22), v(0.18, 1.36, 0.24)];
    p.hands = [v(-0.1, 1.42, -0.32), v(-0.08, 1.95 + sin(t * 11) * 0.09, 0.2)];
    p.knees = v(0.2, 1);
  },
  bath(p, t) {
    const s = sin(t * 14) * 0.16;
    p.hip = v(-0.34, 0.86);
    p.lean = v(-0.1, 0.56);
    p.feet = [v(0.72, 1.22, -0.14), v(0.76, 1.3, 0.14)];
    p.hands = [v(-0.25 + s, 1.9, -0.2), v(-0.2 - s, 1.95, 0.24)];
    p.knees = v(0, 1);
  },
  umbrella(p, t) {
    const s = sin(t * 5) * 0.2;
    p.hip = v(s * 0.3, 1);
    p.lean = v(-s * 0.2, 0.56);
    p.feet = [v(s - 0.16, 0.12, -0.14), v(s + 0.18, 0.2, 0.14)];
    p.hands = [v(0.02, 2.05, -0.03), v(0.02, 1.9, 0.05)];
  },
  limo(p, t) {
    p.hip = v(-0.12, 1.05);
    p.lean = v(-0.16, 0.55);
    p.feet = [v(0.1, 0.7, -0.12), v(0.1, 0.7, 0.12)];
    p.hands = [v(-0.45, 1.82, -0.3), v(0.4, 1.95 + sin(t * 10) * 0.1, 0.4)];
  },
  bikefish(p, t) {
    p.hip = v(-0.05, 1.35);
    p.lean = v(-0.12 + sin(t * 10) * 0.12, 0.56);
    p.feet = [v(0.2, 0.75, -0.3), v(0.2, 0.75, 0.3)];
    p.hands = [v(0.4, 1.42, 0), v(-0.35 + cos(t * 13) * 0.2, 2.3, 0.3 + sin(t * 13) * 0.2)];
  },
  disco(p, t) {
    const beat = sin(t * 9) > 0;
    p.hip = v(beat ? -0.24 : -0.04, 1.42);
    p.lean = v(beat ? 0.12 : -0.1, 0.54);
    p.feet = [v(-0.25, 0.98, -0.16), v(0.35, 1.05, 0.16)];
    p.hands = beat ? [v(-0.35, 1.35, -0.3), v(0.62, 2.45, 0.35)] : [v(-0.45, 1.45, -0.3), v(0.6, 1.25, 0.4)];
  },
  funsize(p, t) {
    p.hands = [v(0.1, 1.95 + sin(t * 24) * 0.1, -0.5), v(0.1, 1.95 - sin(t * 24) * 0.1, 0.5)];
    p.head = 1.35;
  },
  pinwheel(p) {
    p.hip = v(-0.05, 1.35);
    p.lean = v(0.1, 0.56);
    p.hands = [v(-0.35, 2.3, -0.5), v(0.5, 2.3, 0.5)];
  },
  mermaid(p, t) {
    p.hip = v(-0.1, 1.38);
    p.lean = v(0.38, 0.42);
    p.hands = [v(0.9, 1.75 + sin(t * 5) * 0.2, -0.45), v(0.9, 1.75 - sin(t * 5) * 0.2, 0.45)];
  },
  jellyfish(p, t) {
    const s = sin(t * 4) * 0.12;
    p.hip = v(0, 1.3);
    p.lean = v(0, 0.58);
    p.feet = [v(s - 0.1, 0.5, -0.2), v(0.14 - s, 0.56, 0.2)];
    p.hands = [v(-0.5, 2.1 + s, -0.35), v(0.55, 2.1 + s, 0.35)];
  },
  trophy(p) {
    p.hip = v(-0.05, 1.42);
    p.lean = v(0.02, 0.58);
    p.feet = [v(-0.22, 1, -0.1), v(0.32, 1.02, 0.1)];
    p.hands = [v(-0.5, 1.72, 0.5), v(0.62, 1.72, 0.5)];
  },
  bait(p, t) {
    p.hip = v(sin(t * 12) * 0.25, 1.15);
    p.lean = v(sin(t * 12 + 1.5) * 0.25, 0.56);
    p.feet = [v(sin(t * 12 - 1.5) * 0.35, 0.45, -0.06), v(sin(t * 12 - 1.5) * 0.35, 0.45, 0.06)];
    p.hands = [v(-0.4, 1.9 + sin(t * 25) * 0.15, -0.4), v(0.5, 1.9 - sin(t * 25) * 0.15, 0.4)];
  },
  figurehead(p) {
    p.hip = v(0.1, 1.35);
    p.lean = v(0.5, 0.36);
    p.feet = [v(-0.35, 0.8, -0.1), v(-0.5, 0.95, 0.1)];
    p.hands = [v(-0.25, 1.75, -0.5), v(-0.25, 1.75, 0.5)];
  },
};
