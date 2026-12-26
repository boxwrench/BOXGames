import * as THREE from "three";
/** Removes props and frees their GPU memory. Textures are shared between omens, so they are kept. */
export function discard(...props: THREE.Object3D[]) {
  for (const prop of props) {
    prop.removeFromParent();
    prop.traverse((o) => {
      // Every sprite shares three.js's one geometry, so only meshes free theirs.
      if (o instanceof THREE.Mesh) o.geometry.dispose();
      if (o instanceof THREE.InstancedMesh) o.dispose();
      if (o instanceof THREE.Mesh || o instanceof THREE.Sprite) for (const m of [o.material].flat() as THREE.Material[]) m.dispose();
    });
  }
}
