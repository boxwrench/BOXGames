import * as T from "three";
import { box } from "./monster";
// Containment drones: small quadcopters that keep their distance and lob slow, dodgeable plasma.
export interface Drone {
  mesh: T.Group;
  body: T.Group;
  eye: T.MeshBasicMaterial;
  rotors: T.Object3D[];
  angle: number;
  cooldown: number;
  dying: number;
  spin: T.Vector3;
  velocity: T.Vector3;
}
export interface Orb {
  mesh: T.Mesh<T.SphereGeometry, T.MeshBasicMaterial>;
  velocity: T.Vector3;
  life: number;
  reflected: boolean;
}
const orbGeo = new T.SphereGeometry(0.34, 16, 10);
export function makeDrone(): Drone {
  const mesh = new T.Group(),
    body = new T.Group();
  mesh.add(body);
  body.scale.setScalar(1.3);
  const shell = new T.Mesh(
    new T.SphereGeometry(0.62, 20, 12),
    new T.MeshStandardMaterial({ color: "#2b3238", roughness: 0.35, metalness: 0.5 }),
  );
  shell.scale.y = 0.62;
  shell.castShadow = true;
  body.add(shell);
  box(body, [1.9, 0.08, 0.16], [0, 0.05, 0], "#e8e3d4", 0.5).rotation.y = Math.PI / 4;
  box(body, [1.9, 0.08, 0.16], [0, 0.05, 0], "#e8e3d4", 0.5).rotation.y = -Math.PI / 4;
  const stripe = box(body, [1.02, 0.1, 0.5], [0, 0.26, 0], "#f2b632", 0.5);
  stripe.scale.set(0.9, 0.12, 0.9);
  const eye = new T.MeshBasicMaterial({ color: new T.Color("#ff3b2f").multiplyScalar(2), toneMapped: false });
  const lens = new T.Mesh(new T.SphereGeometry(0.2, 14, 10), eye);
  lens.position.set(0, -0.05, 0.52);
  body.add(lens);
  const rotors: T.Object3D[] = [];
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2,
      rotor = new T.Mesh(
        new T.CylinderGeometry(0.42, 0.42, 0.02, 18),
        new T.MeshBasicMaterial({ color: "#dfe7ea", transparent: true, opacity: 0.35, depthWrite: false }),
      );
    rotor.position.set(Math.cos(a) * 0.9, 0.16, Math.sin(a) * 0.9);
    body.add(rotor);
    rotors.push(rotor);
  }
  return { mesh, body, eye, rotors, angle: 0, cooldown: 2.2, dying: -1, spin: new T.Vector3(), velocity: new T.Vector3() };
}
export function makeOrb(from: T.Vector3, velocity: T.Vector3): Orb {
  const mesh = new T.Mesh(
    orbGeo,
    new T.MeshBasicMaterial({ color: new T.Color("#ff4a2e").multiplyScalar(2.6), toneMapped: false, transparent: true }),
  );
  mesh.position.copy(from);
  return { mesh, velocity, life: 0, reflected: false };
}
